import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Order, OrderSchema } from './schemas/order.schema.js';
import { Product, ProductSchema } from '../products/schemas/product.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { Cart, CartSchema } from '../cart/schemas/cart.schema.js';
import { OrdersService } from './orders.service.js';
import { OrdersController } from './orders.controller.js';
import { AdminController } from './admin.controller.js';
import { CouponsModule } from '../coupons/coupons.module.js';
@Module({
  imports: [CouponsModule, MongooseModule.forFeature([
    { name: Order.name, schema: OrderSchema },
    { name: Product.name, schema: ProductSchema },
    { name: User.name, schema: UserSchema },
    { name: Cart.name, schema: CartSchema },
  ])],
  controllers: [OrdersController, AdminController],
  providers: [OrdersService],
})
export class OrdersModule {}