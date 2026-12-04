import { jest } from '@jest/globals';
import './setup-env';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(60000);

const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);
const PASSWORD = 'Password123!';

describe('Dawa Stock (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = '';

  const http = () => request(app.getHttpServer());
  const authed = () => ({ Authorization: `Bearer ${token}` });

  async function clean() {
    await prisma.stockMovement.deleteMany();
    await prisma.batch.deleteMany();
    await prisma.medicine.deleteMany();
    await prisma.user.deleteMany();
  }

  // Creates a medicine and its batches: [batch number, quantity, days until expiry]
  async function makeStock(
    name: string,
    unit: string,
    reorderLevel: number,
    batches: [string, number, number][],
  ) {
    const medicine = await prisma.medicine.create({ data: { name, unit, reorderLevel } });
    for (const [batchNumber, quantity, days] of batches) {
      await prisma.batch.create({
        data: { medicineId: medicine.id, batchNumber, quantity, expiryDate: inDays(days) },
      });
    }
    return medicine.id;
  }

  const quantityOf = async (medicineId: number, batchNumber: string) =>
    (await prisma.batch.findFirstOrThrow({ where: { medicineId, batchNumber } })).quantity;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
    prisma = app.get(PrismaService);
    await clean();
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
    await app.close();
  });

  describe('accounts', () => {
    it('has registration open on a fresh install', async () => {
      const res = await http().get('/auth/status').expect(200);
      expect(res.body.registrationOpen).toBe(true);
    });

    it('lets only one of two simultaneous sign-ups succeed', async () => {
      const signUp = (n: number) =>
        http()
          .post('/auth/register')
          .send({ email: `owner${n}@example.com`, name: 'Owner', password: PASSWORD });
      const results = await Promise.all([signUp(1), signUp(2)]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 403]);
      expect(await prisma.user.count()).toBe(1);
    });

    it('closes registration after the first account', async () => {
      await http()
        .post('/auth/register')
        .send({ email: 'late@example.com', name: 'Late', password: PASSWORD })
        .expect(403);
      const status = await http().get('/auth/status').expect(200);
      expect(status.body.registrationOpen).toBe(false);
    });

    it('stores a bcrypt hash and never the password', async () => {
      const user = await prisma.user.findFirstOrThrow();
      expect(user.passwordHash).not.toBe(PASSWORD);
      expect(user.passwordHash.startsWith('$2')).toBe(true);
    });

    it('rejects a wrong password and an unknown email', async () => {
      const user = await prisma.user.findFirstOrThrow();
      await http().post('/auth/login').send({ email: user.email, password: 'wrong-password' }).expect(401);
      await http().post('/auth/login').send({ email: 'nobody@example.com', password: PASSWORD }).expect(401);
    });

    it('logs in with the right password', async () => {
      const user = await prisma.user.findFirstOrThrow();
      const res = await http().post('/auth/login').send({ email: user.email, password: PASSWORD }).expect(200);
      token = res.body.access_token;
      expect(token.length).toBeGreaterThan(100);
    });

    it('protects every stock route without a token', async () => {
      await http().get('/medicines').expect(401);
      await http().get('/batches').expect(401);
      await http().get('/stock/dashboard').expect(401);
      await http().get('/stock/movements').expect(401);
      await http().post('/stock/dispense').send({ medicineId: 1, quantity: 1 }).expect(401);
    });

    it('rejects a forged token', async () => {
      await http().get('/medicines').set({ Authorization: 'Bearer not.a.real-token' }).expect(401);
    });
  });

  describe('stock', () => {
    let amoxId: number;
    let cetId: number;
    let salId: number;

    const dispense = (medicineId: number, quantity: number) =>
      http().post('/stock/dispense').set(authed()).send({ medicineId, quantity });

    beforeAll(async () => {
      amoxId = await makeStock('Amoxicillin 500mg', 'capsules', 100, [
        ['A12', 30, 25],
        ['B07', 200, 300],
      ]);
      cetId = await makeStock('Cetirizine 10mg', 'tablets', 60, [
        ['C44', 90, 200],
        ['C21', 30, -15], // already expired
      ]);
      salId = await makeStock('Salbutamol Inhaler', 'inhalers', 10, [['S03', 6, 80]]);
    });

    it('takes from the batch that expires first and splits across batches', async () => {
      const res = await dispense(amoxId, 50).expect(201);
      const lines = res.body.lines.map((l: { batchNumber: string; quantity: number }) => [l.batchNumber, l.quantity]);
      expect(lines).toEqual([['A12', 30], ['B07', 20]]);
      expect(await quantityOf(amoxId, 'A12')).toBe(0);
      expect(await quantityOf(amoxId, 'B07')).toBe(180);
      expect(await prisma.stockMovement.count({ where: { medicineId: amoxId, type: 'DISPENSE' } })).toBe(2);
    });

    it('refuses to dispense more than the in-date stock and changes nothing', async () => {
      const res = await dispense(amoxId, 500).expect(409);
      expect(res.body.message).toContain('180');
      expect(await quantityOf(amoxId, 'B07')).toBe(180);
    });

    it('never dispenses expired stock', async () => {
      const refused = await dispense(cetId, 100).expect(409);
      expect(refused.body.message).toContain('90'); // the 30 expired units do not count
      const res = await dispense(cetId, 90).expect(201);
      expect(res.body.lines.map((l: { batchNumber: string }) => l.batchNumber)).toEqual(['C44']);
      expect(await quantityOf(cetId, 'C21')).toBe(30); // untouched
    });

    it('rejects invalid quantities and unknown medicines', async () => {
      for (const quantity of [0, -5, 1.5]) {
        await dispense(amoxId, quantity).expect(400);
      }
      await dispense(999999, 1).expect(404);
    });

    it('lets only one of two simultaneous dispenses take the last units', async () => {
      // 6 inhalers exist and each request wants 4, so exactly one can succeed
      const results = await Promise.all([dispense(salId, 4), dispense(salId, 4)]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await quantityOf(salId, 'S03')).toBe(2);
      const taken = await prisma.stockMovement.aggregate({
        where: { medicineId: salId, type: 'DISPENSE' },
        _sum: { quantity: true },
      });
      expect(taken._sum.quantity).toBe(4);
    });

    it('records only the successful dispenses in the history', async () => {
      const res = await http().get('/stock/movements?type=DISPENSE').set(authed()).expect(200);
      expect(res.body.meta.total).toBe(4); // amoxicillin x2, cetirizine x1, salbutamol x1
    });

    it('requires a reason to write off a batch', async () => {
      const batch = await prisma.batch.findFirstOrThrow({ where: { medicineId: cetId, batchNumber: 'C21' } });
      await http().post('/stock/write-off').set(authed()).send({ batchId: batch.id }).expect(400);
    });

    it('writes off expired stock once and records the reason', async () => {
      const first = await http().post('/stock/write-off/expired').set(authed()).expect(201);
      expect(first.body).toEqual({ batches: 1, units: 30 });
      expect(await quantityOf(cetId, 'C21')).toBe(0);
      const movement = await prisma.stockMovement.findFirstOrThrow({ where: { type: 'WRITE_OFF' } });
      expect(movement.reason).toBe('Expired');

      const second = await http().post('/stock/write-off/expired').set(authed()).expect(201);
      expect(second.body).toEqual({ batches: 0, units: 0 });
    });

    it('receives stock, but not expired stock or a repeated batch number', async () => {
      const delivery = (batchNumber: string, expiryDate: Date) =>
        http()
          .post('/batches')
          .set(authed())
          .send({ medicineId: amoxId, batchNumber, quantity: 100, expiryDate: expiryDate.toISOString() });

      await delivery('A99', inDays(200)).expect(201);
      expect(await prisma.stockMovement.count({ where: { medicineId: amoxId, type: 'RECEIVE' } })).toBe(1);
      await delivery('A99', inDays(200)).expect(409);
      await delivery('A98', inDays(-5)).expect(400);
    });

    it('shows low stock on the dashboard and counts no expired stock after the write-off', async () => {
      const res = await http().get('/stock/dashboard').set(authed()).expect(200);
      expect(res.body.counts.expired).toBe(0);
      const low = res.body.lowStock.map((m: { name: string }) => m.name);
      expect(low).toContain('Salbutamol Inhaler'); // 2 in date, reorder level 10
      expect(low).not.toContain('Amoxicillin 500mg'); // 280 in date, reorder level 100
    });
  });
});