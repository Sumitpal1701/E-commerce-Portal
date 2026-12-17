
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { Product, ProductSchema } from './schemas/product.schema.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { InventoryMovement, InventoryMovementSchema } from './schemas/inventory-movement.schema.js';
import { Order, OrderSchema } from '../orders/schemas/order.schema.js';
import { ProductReview, ProductReviewSchema } from './schemas/product-review.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { ProductReviewsService } from './product-reviews.service.js';

@Module({
  imports: [
    CategoriesModule,
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },
      {
        name: InventoryMovement.name,
        schema: InventoryMovementSchema,
      },
      { name: Order.name, schema: OrderSchema },
      { name: ProductReview.name, schema: ProductReviewSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [ProductsController],
  providers: [ProductsService, ProductReviewsService],
  exports: [ProductsService],
})
export class ProductsModule {}
