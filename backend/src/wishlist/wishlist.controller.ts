import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { UpdateWishlistDto } from './dto/update-wishlist.dto.js';
import { WishlistService } from './wishlist.service.js';

@Controller({ path: 'wishlist', version: '1' })
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(private readonly service: WishlistService) {}

  @Get()
  getWishlist(@Req() req: any) {
    return this.service.getWishlist(req.user.userId);
  }

  @Put()
  saveWishlist(@Req() req: any, @Body() body: UpdateWishlistDto) {
    return this.service.saveWishlist(req.user.userId, body);
  }
}
