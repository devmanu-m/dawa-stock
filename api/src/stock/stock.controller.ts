import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DispenseDto } from './dto/dispense.dto';
import { WriteOffDto } from './dto/write-off.dto';
import { StockService } from './stock.service';

interface AuthRequest {
  user: { id: number };
}

// Every route needs a login
@Controller('stock')
@UseGuards(JwtAuthGuard)
export class StockController {
  constructor(private readonly service: StockService) {}

  @Get('dashboard')
  dashboard() {
    return this.service.dashboard();
  }

  @Get('movements')
  movements(
    @Query('medicineId', new ParseIntPipe({ optional: true })) medicineId?: number,
    @Query('type') type?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ) {
    return this.service.movements(medicineId, type, Math.max(page, 1), Math.min(Math.max(limit, 1), 100));
  }

  @Post('dispense')
  dispense(@Req() req: AuthRequest, @Body() dto: DispenseDto) {
    return this.service.dispense(req.user.id, dto);
  }

  @Post('write-off')
  writeOff(@Req() req: AuthRequest, @Body() dto: WriteOffDto) {
    return this.service.writeOff(req.user.id, dto);
  }

  @Post('write-off/expired')
  writeOffExpired(@Req() req: AuthRequest) {
    return this.service.writeOffExpired(req.user.id);
  }
}