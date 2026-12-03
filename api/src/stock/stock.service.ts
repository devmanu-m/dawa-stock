import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DispenseDto } from './dto/dispense.dto';
import { WriteOffDto } from './dto/write-off.dto';
import { planDispense } from './plan-dispense';

const DAY_MS = 24 * 60 * 60 * 1000;

type BatchWithMedicine = Prisma.BatchGetPayload<{
  include: { medicine: { select: { name: true; unit: true } } };
}>;

function view(batch: BatchWithMedicine, now: number) {
  return {
    batchId: batch.id,
    batchNumber: batch.batchNumber,
    medicine: batch.medicine.name,
    unit: batch.medicine.unit,
    quantity: batch.quantity,
    expiryDate: batch.expiryDate,
    daysLeft: Math.ceil((batch.expiryDate.getTime() - now) / DAY_MS),
  };
}
type BatchView = ReturnType<typeof view>;

@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  // Dispense: the pure planDispense function decides, this method applies the plan
  async dispense(userId: number, dto: DispenseDto) {
    const medicine = await this.prisma.medicine.findUnique({ where: { id: dto.medicineId } });
    if (!medicine) {
      throw new NotFoundException(`Medicine ${dto.medicineId} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      // Lock this medicine's row, so two dispenses of the same medicine run one after
      // the other. Without it, both could read the same stock and both take it.
      await tx.$queryRaw`SELECT id FROM "Medicine" WHERE id = ${dto.medicineId} FOR UPDATE`;

      const batches = await tx.batch.findMany({
        where: { medicineId: dto.medicineId, quantity: { gt: 0 } },
      });
      const plan = planDispense(batches, dto.quantity, new Date());

      if (!plan.ok) {
        if (plan.reason === 'INVALID_QUANTITY') throw new BadRequestException(plan.message);
        throw new ConflictException(plan.message);
      }

      for (const line of plan.lines) {
        await tx.batch.update({
          where: { id: line.batchId },
          data: { quantity: { decrement: line.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            type: MovementType.DISPENSE,
            medicineId: dto.medicineId,
            batchId: line.batchId,
            quantity: line.quantity,
            reason: dto.reason ?? 'Dispensed',
            userId,
          },
        });
      }

      return {
        medicine: medicine.name,
        unit: medicine.unit,
        total: plan.total,
        lines: plan.lines,
        summary: plan.lines
          .map(
            (line) =>
              `${line.quantity} from batch ${line.batchNumber} (expires ${line.expiryDate.toISOString().slice(0, 10)})`,
          )
          .join(', '),
      };
    });
  }

  // Write off the whole remaining quantity of one batch (expired, damaged, recalled...)
  async writeOff(userId: number, dto: WriteOffDto) {
    const reason = dto.reason.trim();
    if (reason.length < 3) {
      throw new BadRequestException('A reason of at least 3 characters is required');
    }

    const batch = await this.prisma.batch.findUnique({ where: { id: dto.batchId } });
    if (!batch) {
      throw new NotFoundException(`Batch ${dto.batchId} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Medicine" WHERE id = ${batch.medicineId} FOR UPDATE`;

      const current = await tx.batch.findUnique({ where: { id: dto.batchId } });
      if (!current || current.quantity === 0) {
        throw new ConflictException('This batch is already empty');
      }

      await tx.batch.update({ where: { id: current.id }, data: { quantity: 0 } });
      await tx.stockMovement.create({
        data: {
          type: MovementType.WRITE_OFF,
          medicineId: current.medicineId,
          batchId: current.id,
          quantity: current.quantity,
          reason,
          userId,
        },
      });

      return { batchId: current.id, batchNumber: current.batchNumber, writtenOff: current.quantity, reason };
    });
  }

  // Write off every expired batch that still has units
  async writeOffExpired(userId: number) {
    const expired = await this.prisma.batch.findMany({
      where: { quantity: { gt: 0 }, expiryDate: { lte: new Date() } },
    });

    return this.prisma.$transaction(async (tx) => {
      let batches = 0;
      let units = 0;
      for (const batch of expired) {
        // Only write it off if nobody changed it in the meantime
        const done = await tx.batch.updateMany({
          where: { id: batch.id, quantity: batch.quantity },
          data: { quantity: 0 },
        });
        if (done.count === 0) continue;

        await tx.stockMovement.create({
          data: {
            type: MovementType.WRITE_OFF,
            medicineId: batch.medicineId,
            batchId: batch.id,
            quantity: batch.quantity,
            reason: 'Expired',
            userId,
          },
        });
        batches += 1;
        units += batch.quantity;
      }
      return { batches, units };
    });
  }

  // The history. Rows are only ever added, so any stock count can be explained.
  async movements(medicineId: number | undefined, type: string | undefined, page: number, limit: number) {
    const allowed = Object.values(MovementType) as string[];
    if (type !== undefined && !allowed.includes(type)) {
      throw new BadRequestException(`type must be one of: ${allowed.join(', ')}`);
    }

    const where: Prisma.StockMovementWhereInput = {};
    if (medicineId) where.medicineId = medicineId;
    if (type) where.type = type as MovementType;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: {
          medicine: { select: { name: true, unit: true } },
          batch: { select: { batchNumber: true } },
          user: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Expired stock, batches expiring in bands of 30, 60 and 90 days, and low stock
  async dashboard() {
    const now = Date.now();

    const batches = await this.prisma.batch.findMany({
      where: { quantity: { gt: 0 } },
      include: { medicine: { select: { name: true, unit: true } } },
      orderBy: { expiryDate: 'asc' },
    });

    const expired: BatchView[] = [];
    const within30Days: BatchView[] = [];
    const within60Days: BatchView[] = [];
    const within90Days: BatchView[] = [];
    const inDate = new Map<number, number>();

    for (const batch of batches) {
      const item = view(batch, now);
      if (batch.expiryDate.getTime() <= now) {
        expired.push(item);
        continue;
      }
      inDate.set(batch.medicineId, (inDate.get(batch.medicineId) ?? 0) + batch.quantity);
      if (item.daysLeft <= 30) within30Days.push(item);
      else if (item.daysLeft <= 60) within60Days.push(item);
      else if (item.daysLeft <= 90) within90Days.push(item);
    }

    // Low stock counts in-date units only, and the biggest shortfall comes first
    const tracked = await this.prisma.medicine.findMany({ where: { reorderLevel: { gt: 0 } } });
    const lowStock = tracked
      .map((medicine) => ({
        id: medicine.id,
        name: medicine.name,
        unit: medicine.unit,
        reorderLevel: medicine.reorderLevel,
        inDateStock: inDate.get(medicine.id) ?? 0,
      }))
      .filter((medicine) => medicine.inDateStock < medicine.reorderLevel)
      .sort((a, b) => b.reorderLevel - b.inDateStock - (a.reorderLevel - a.inDateStock));

    return {
      counts: {
        expired: expired.length,
        within30Days: within30Days.length,
        within60Days: within60Days.length,
        within90Days: within90Days.length,
        lowStock: lowStock.length,
      },
      expired,
      expiringSoon: { within30Days, within60Days, within90Days },
      lowStock,
    };
  }
}