import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { CartService } from './cart.service.js';
import { UpdateCartDto } from './dto/update-cart.dto.js';

@Controller({ path: 'cart', version: '1' })
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly service: CartService) {}

  @Get()
  getCart(@Req() req: any) {
    return this.service.getCart(req.user.userId);
  }

  @Put()
  saveCart(@Req() req: any, @Body() body: UpdateCartDto) {
    return this.service.saveCart(req.user.userId, body);
  }
}
