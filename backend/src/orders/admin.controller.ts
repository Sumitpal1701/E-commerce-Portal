import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { OrdersService } from './orders.service.js';
import { ReviewReturnRequestDto } from './dto/create-return-request.dto.js';
import { RecordRefundDto } from './dto/record-refund.dto.js';
import { UpdateShipmentDto } from './dto/update-shipment.dto.js';
@Controller({ path: 'admin', version: '1' })
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly service: OrdersService) {}
  @Get('overview') overview() { return this.service.overview(); }
  @Get('customers') customers() { return this.service.customersList(); }
  @Get('orders/:id') order(@Param('id') id: string) { return this.service.orderDetails(id); }
  @Patch('orders/:id/shipment') updateShipment(
    @Param('id') id: string,
    @Body() body: UpdateShipmentDto,
  ) {
    return this.service.updateShipment(id, body.shipmentId);
  }
  @Get('returns') returns() { return this.service.returnRequests(); }
  @Patch('orders/:id/return') reviewReturn(
    @Param('id') id: string,
    @Body() body: ReviewReturnRequestDto,
  ) {
    return this.service.reviewReturnRequest(id, body.status, body.adminNote);
  }
  @Patch('orders/:id/refund') recordRefund(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: RecordRefundDto,
  ) {
    return this.service.recordManualRefund(id, req.user.userId, body);
  }
}