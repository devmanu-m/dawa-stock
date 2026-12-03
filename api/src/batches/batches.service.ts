import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReceiveBatchDto } from './dto/receive-batch.dto';

@Injectable()
export class BatchesService {
  constructor(private readonly prisma: PrismaService) {}

  // Stock still on the shelf, soonest expiry first
  findAll(medicineId?: number) {
    return this.prisma.batch.findMany({
      where: { quantity: { gt: 0 }, ...(medicineId ? { medicineId } : {}) },
      include: { medicine: { select: { name: true, unit: true } } },
      orderBy: { expiryDate: 'asc' },
    });
  }

  // Receiving stock creates the batch and its RECEIVE movement in one step
  async receive(userId: number, dto: ReceiveBatchDto) {
    const batchNumber = dto.batchNumber.trim();
    if (batchNumber === '') {
      throw new BadRequestException('batchNumber cannot be empty');
    }

    const expiryDate = new Date(dto.expiryDate);
    if (expiryDate.getTime() <= Date.now()) {
      throw new BadRequestException('Cannot receive stock that has already expired');
    }

    const medicine = await this.prisma.medicine.findUnique({ where: { id: dto.medicineId } });
    if (!medicine) {
      throw new NotFoundException(`Medicine ${dto.medicineId} not found`);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const batch = await tx.batch.create({
          data: { medicineId: dto.medicineId, batchNumber, quantity: dto.quantity, expiryDate },
          include: { medicine: { select: { name: true, unit: true } } },
        });
        await tx.stockMovement.create({
          data: {
            type: MovementType.RECEIVE,
            medicineId: dto.medicineId,
            batchId: batch.id,
            quantity: dto.quantity,
            reason: dto.reason ?? 'Delivery received',
            userId,
          },
        });
        return batch;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          `Batch ${batchNumber} already exists for ${medicine.name}. Use a different batch number.`,
        );
      }
      throw error;
    }
  }
}