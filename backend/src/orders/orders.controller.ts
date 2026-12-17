import { Body, Controller, Get, Patch, Post, Param, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { OrdersService } from './orders.service.js';
import { CreateReturnRequestDto } from './dto/create-return-request.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';

interface AuthenticatedRequest {
  user: { userId: string };
}

@Controller({ path: 'orders', version: '1' })
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly service: OrdersService) {}
  @Post('checkout') checkout(@Req() req: AuthenticatedRequest, @Body() body: CreateOrderDto) { return this.service.checkout(req.user.userId, body); }
  @Get('my') mine(@Req() req: AuthenticatedRequest) { return this.service.myOrders(req.user.userId); }
  @Patch(':id/cancel') cancel(@Param('id') id: string, @Req() req: AuthenticatedRequest) { return this.service.cancelOrder(req.user.userId, id); }
  @Post(':id/return') requestReturn(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: CreateReturnRequestDto) {
    return this.service.requestReturn(req.user.userId, id, body.reason);
  }
  @Get() @UseGuards(AdminGuard) all() { return this.service.allOrders(); }
  @Patch(':id/status') @UseGuards(AdminGuard) status(@Param('id') id: string, @Body() body: UpdateOrderStatusDto) { return this.service.updateStatus(id, body.status); }
}