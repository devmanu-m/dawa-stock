import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMedicineDto } from './dto/create-medicine.dto';
import { UpdateMedicineDto } from './dto/update-medicine.dto';

type MedicineWithBatches = Prisma.MedicineGetPayload<{ include: { batches: true } }>;

// Adds the stock figures the dashboard needs. Expired stock is never counted as usable.
function withStock(medicine: MedicineWithBatches) {
  const now = Date.now();
  let inDateStock = 0;
  let expiredStock = 0;
  for (const batch of medicine.batches) {
    if (batch.expiryDate.getTime() > now) inDateStock += batch.quantity;
    else expiredStock += batch.quantity;
  }
  return {
    id: medicine.id,
    name: medicine.name,
    unit: medicine.unit,
    reorderLevel: medicine.reorderLevel,
    inDateStock,
    expiredStock,
    belowReorder: inDateStock < medicine.reorderLevel,
  };
}

@Injectable()
export class MedicinesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string) {
    const medicines = await this.prisma.medicine.findMany({
      where: search ? { name: { contains: search, mode: 'insensitive' } } : {},
      include: { batches: { where: { quantity: { gt: 0 } } } },
      orderBy: { name: 'asc' },
    });
    return medicines.map(withStock);
  }

  async findOne(id: number) {
    const medicine = await this.prisma.medicine.findUnique({
      where: { id },
      include: { batches: { where: { quantity: { gt: 0 } }, orderBy: { expiryDate: 'asc' } } },
    });
    if (!medicine) {
      throw new NotFoundException(`Medicine ${id} not found`);
    }
    return { ...withStock(medicine), batches: medicine.batches };
  }

  async create(dto: CreateMedicineDto) {
    try {
      return await this.prisma.medicine.create({
        data: { name: dto.name.trim(), unit: dto.unit.trim(), reorderLevel: dto.reorderLevel ?? 0 },
      });
    } catch (error) {
      this.handleDuplicate(error);
      throw error;
    }
  }

  async update(id: number, dto: UpdateMedicineDto) {
    await this.findOne(id);
    try {
      return await this.prisma.medicine.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          unit: dto.unit?.trim(),
          reorderLevel: dto.reorderLevel,
        },
      });
    } catch (error) {
      this.handleDuplicate(error);
      throw error;
    }
  }

  // A medicine with stock history cannot be deleted, because the history must stay explainable
  async remove(id: number) {
    await this.findOne(id);
    const movements = await this.prisma.stockMovement.count({ where: { medicineId: id } });
    const batches = await this.prisma.batch.count({ where: { medicineId: id } });
    if (movements > 0 || batches > 0) {
      throw new ConflictException('This medicine has stock history and cannot be deleted');
    }
    return this.prisma.medicine.delete({ where: { id } });
  }

  private handleDuplicate(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('A medicine with that name already exists');
    }
  }
}