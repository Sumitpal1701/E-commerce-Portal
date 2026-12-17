
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { ProductsService } from './products.service.js';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto.js';
import { ProductReviewsService } from './product-reviews.service.js';
import { CreateProductReviewDto } from './dto/create-product-review.dto.js';

interface AuthenticatedProductRequest {
  user: { userId: string };
}

@Controller({
  path: 'products',
  version: '1',
})
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly reviewsService: ProductReviewsService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, AdminGuard)
  create(@Body() body: CreateProductDto) {
    return this.productsService.create(body);
  }

  @Get('inventory/low-stock')
  @UseGuards(JwtAuthGuard, AdminGuard)
  lowStock() {
    return this.productsService.findLowStock();
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, AdminGuard)
  findAllForAdmin() {
    return this.productsService.findAllForAdmin();
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  findOneForAdmin(@Param('id') id: string) {
    return this.productsService.findOneForAdmin(id);
  }

  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Get(':id/reviews')
  listReviews(@Param('id') id: string) {
    return this.reviewsService.list(id);
  }

  @Post(':id/reviews')
  @UseGuards(JwtAuthGuard)
  createReview(
    @Param('id') id: string,
    @Req() req: AuthenticatedProductRequest,
    @Body() body: CreateProductReviewDto,
  ) {
    return this.reviewsService.create(req.user.userId, id, body);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  update(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: UpdateProductDto,
  ) {
    return this.productsService.update(id, req.user.userId, body);
  }

  @Post(':id/inventory-movements')
  @UseGuards(JwtAuthGuard, AdminGuard)
  adjustStock(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: CreateInventoryMovementDto,
  ) {
    return this.productsService.adjustStock(id, req.user.userId, body);
  }

  @Get(':id/inventory-movements')
  @UseGuards(JwtAuthGuard, AdminGuard)
  inventoryMovements(@Param('id') id: string) {
    return this.productsService.findInventoryMovements(id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }
}
