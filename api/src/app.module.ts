import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BatchesModule } from './batches/batches.module';
import { MedicinesModule } from './medicines/medicines.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, AuthModule, MedicinesModule, BatchesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}