import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ParseIntPipe } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BatchesService } from './batches.service';
import { ReceiveBatchDto } from './dto/receive-batch.dto';

@Controller('batches')
@UseGuards(JwtAuthGuard)
export class BatchesController {
  constructor(private readonly service: BatchesService) {}

  @Get()
  findAll(@Query('medicineId', new ParseIntPipe({ optional: true })) medicineId?: number) {
    return this.service.findAll(medicineId);
  }

  @Post()
  receive(@Req() req: { user: { id: number } }, @Body() dto: ReceiveBatchDto) {
    return this.service.receive(req.user.id, dto);
  }
}