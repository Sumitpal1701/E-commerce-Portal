import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from '../products/schemas/product.schema.js';
import { CartController } from './cart.controller.js';
import { CartService } from './cart.service.js';
import { Cart, CartSchema } from './schemas/cart.schema.js';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Cart.name, schema: CartSchema },
    { name: Product.name, schema: ProductSchema },
  ])],
  controllers: [CartController],
  providers: [CartService],
})
export class CartModule {}
