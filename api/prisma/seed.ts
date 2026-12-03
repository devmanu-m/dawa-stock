import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;

const medicines: { name: string; unit: string; reorderLevel: number }[] = [
  { name: 'Amoxicillin 500mg', unit: 'capsules', reorderLevel: 100 },
  { name: 'Paracetamol 500mg', unit: 'tablets', reorderLevel: 200 },
  { name: 'Ibuprofen 400mg', unit: 'tablets', reorderLevel: 100 },
  { name: 'Oral Rehydration Salts', unit: 'sachets', reorderLevel: 50 },
  { name: 'Cetirizine 10mg', unit: 'tablets', reorderLevel: 60 },
  { name: 'Metformin 500mg', unit: 'tablets', reorderLevel: 120 },
  { name: 'Salbutamol Inhaler', unit: 'inhalers', reorderLevel: 10 },
  { name: 'Zinc 20mg', unit: 'tablets', reorderLevel: 80 },
];

// [medicine, batch number, quantity, days until expiry (negative = already expired)]
const batches: [string, string, number, number][] = [
  ['Amoxicillin 500mg', 'A12', 30, 25],
  ['Amoxicillin 500mg', 'B07', 200, 300],
  ['Paracetamol 500mg', 'P301', 150, 400],
  ['Paracetamol 500mg', 'P302', 400, 700],
  ['Ibuprofen 400mg', 'I88', 60, 150],
  ['Oral Rehydration Salts', 'O15', 40, 12],
  ['Cetirizine 10mg', 'C44', 90, 200],
  ['Cetirizine 10mg', 'C21', 30, -15],
  ['Metformin 500mg', 'M09', 300, 500],
  ['Salbutamol Inhaler', 'S03', 6, 80],
  ['Zinc 20mg', 'Z17', 100, 55],
];

async function main() {
  // Clear old data, children first, so the seed can be run again safely
  await prisma.stockMovement.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.medicine.deleteMany();
  await prisma.user.deleteMany();

  // Demo account for testing only. The password is stored as a bcrypt hash.
  const user = await prisma.user.create({
    data: {
      email: 'pharmacist@example.com',
      name: 'Pam Pharmacist',
      passwordHash: await bcrypt.hash('Pharmacist123!', 10),
    },
  });

  const medicineIdByName: Record<string, number> = {};
  for (const medicine of medicines) {
    const created = await prisma.medicine.create({ data: medicine });
    medicineIdByName[medicine.name] = created.id;
  }

  for (const [medicineName, batchNumber, quantity, days] of batches) {
    const medicineId = medicineIdByName[medicineName];
    const batch = await prisma.batch.create({
      data: {
        medicineId,
        batchNumber,
        quantity,
        expiryDate: new Date(Date.now() + days * DAY_MS),
      },
    });
    // Every batch starts with a RECEIVE movement, so the history explains the stock
    await prisma.stockMovement.create({
      data: {
        type: 'RECEIVE',
        medicineId,
        batchId: batch.id,
        quantity,
        reason: 'Opening stock',
        userId: user.id,
      },
    });
  }

  console.log(
    `Seeded ${await prisma.user.count()} user, ${await prisma.medicine.count()} medicines and ${await prisma.batch.count()} batches.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });