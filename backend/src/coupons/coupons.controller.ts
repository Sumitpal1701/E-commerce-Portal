import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { CreateCouponDto, SetCouponActiveDto, ValidateCouponDto } from './dto/create-coupon.dto.js';
import { CouponsService } from './coupons.service.js';

@Controller({ path: 'coupons', version: '1' })
export class CouponsController {
  constructor(private readonly service: CouponsService) {}

  @Post('validate')
  @UseGuards(JwtAuthGuard)
  validate(@Body() body: ValidateCouponDto) {
    return this.service.validateCode(body.code, body.subtotal);
  }

  @Get()
  @UseGuards(JwtAuthGuard, AdminGuard)
  list() {
    return this.service.findAll();
  }

  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  create(@Body() body: CreateCouponDto) {
    return this.service.create(body);
  }

  @Patch(':id/active')
  @UseGuards(JwtAuthGuard, AdminGuard)
  setActive(@Param('id') id: string, @Body() body: SetCouponActiveDto) {
    return this.service.setActive(id, body.isActive);
  }
}
