
import {
  Injectable,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model, Types } from 'mongoose';

import { Product } from './schemas/product.schema.js';
import { CategoriesService } from '../categories/categories.service.js';
import {
  InventoryMovement,
  InventoryMovementType,
} from './schemas/inventory-movement.schema.js';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto.js';

function isDuplicateKeyError(cause: unknown): cause is { code: number } {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,
    @InjectModel(InventoryMovement.name)
    private readonly inventoryMovements: Model<InventoryMovement>,
    private readonly categoriesService: CategoriesService,
  ) {}

  async create(data: {
    name: string;
    description: string;
    price: number;
    costPrice?: number;
    stock: number;
    sku?: string;
    lowStockThreshold?: number;
    category: string;
    imageUrl?: string;
  }) {
    await this.categoriesService.ensureCategory(data.category);
    const sku = data.sku?.trim().toUpperCase() || `NC-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    let product: Product;
    try {
      product = await this.productModel.create({
        ...data,
        sku,
        lowStockThreshold: data.lowStockThreshold ?? 5,
      });
    } catch (cause) {
      if (isDuplicateKeyError(cause)) throw new ConflictException('SKU is already in use.');
      throw cause;
    }

    return {
      message: 'Product created successfully',
      product,
    };
  }

  async findAll() {
    return this.productModel
      .find({ isActive: true })
      .sort({ createdAt: -1 })
      .exec();
  }

  findAllForAdmin() {
    return this.productModel
      .find({ isActive: true })
      .select('+costPrice')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOneForAdmin(id: string) {
    const product = await this.productModel
      .findOne({ _id: id, isActive: true })
      .select('+costPrice')
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async findOne(id: string) {
    const product = await this.productModel
      .findOne({ _id: id, isActive: true })
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  findLowStock() {
    return this.productModel
      .find({
        isActive: true,
        $expr: {
          $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }],
        },
      })
      .sort({ stock: 1, name: 1 })
      .lean()
      .exec();
  }

  async findInventoryMovements(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Product not found');
    }

    const product = await this.productModel.findOne({ _id: id, isActive: true }).exec();
    if (!product) throw new NotFoundException('Product not found');

    return this.inventoryMovements
      .find({ productId: new Types.ObjectId(id) })
      .populate('actorUserId', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();
  }

  async adjustStock(id: string, actorUserId: string, data: CreateInventoryMovementDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Product not found');
    }
    const reason = data.reason.trim();
    if (reason.length < 3) {
      throw new BadRequestException('Please provide a reason of at least 3 characters.');
    }

    const isStockIn = data.type === InventoryMovementType.STOCK_IN;
    const delta = isStockIn ? data.quantity : -data.quantity;
    const product = await this.productModel.findOneAndUpdate(
      {
        _id: id,
        isActive: true,
        ...(isStockIn ? {} : { stock: { $gte: data.quantity } }),
      },
      { $inc: { stock: delta } },
      { new: true, runValidators: true },
    ).exec();

    if (!product) {
      const exists = await this.productModel.exists({ _id: id, isActive: true });
      if (!exists) throw new NotFoundException('Product not found');
      throw new BadRequestException('Stock out quantity cannot exceed available stock.');
    }

    try {
      const movement = await this.inventoryMovements.create({
        productId: product._id,
        actorUserId: new Types.ObjectId(actorUserId),
        type: data.type,
        quantity: data.quantity,
        previousStock: product.stock - delta,
        newStock: product.stock,
        reason,
      });
      return { product, movement };
    } catch (cause) {
      const rollback = await this.productModel.updateOne(
        { _id: product._id },
        { $inc: { stock: -delta } },
      ).exec();
      if (rollback.modifiedCount !== 1) {
        throw new InternalServerErrorException(
          'The stock change could not be recorded or rolled back. Contact support.',
        );
      }
      throw cause;
    }
  }

  async update(
    id: string,
    actorUserId: string,
    data: Partial<{
      name: string;
      description: string;
      price: number;
      costPrice: number;
      stock: number;
      sku: string;
      lowStockThreshold: number;
      category: string;
      imageUrl: string;
    }>,
  ) {
    const targetStock = data.stock;
    let product: Product | null;
    let previousStock: number | undefined;
    try {
      if (data.stock !== undefined) {
        const existing = await this.productModel.findOne({ _id: id, isActive: true }).exec();
        if (!existing) throw new NotFoundException('Product not found');
        previousStock = existing.stock;
        product = await this.productModel.findOneAndUpdate(
          { _id: id, isActive: true, stock: existing.stock },
          { $set: data },
          { new: true, runValidators: true },
        ).exec();
        if (!product) {
          throw new ConflictException('Product stock changed. Reload the product and try again.');
        }
      } else {
        product = await this.productModel.findOneAndUpdate(
          { _id: id, isActive: true },
          { $set: data },
          { new: true, runValidators: true },
        ).exec();
      }
    } catch (cause) {
      if (isDuplicateKeyError(cause) && data.sku) {
        throw new ConflictException('SKU is already in use.');
      }
      throw cause;
    }

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (previousStock !== undefined && targetStock !== undefined && targetStock !== previousStock) {
      const delta = targetStock - previousStock;
      const productId = (product as Product & { _id: Types.ObjectId })._id;
      try {
        await this.inventoryMovements.create({
          productId,
          actorUserId: new Types.ObjectId(actorUserId),
          type: InventoryMovementType.ADJUSTMENT,
          quantity: Math.abs(delta),
          previousStock,
          newStock: targetStock,
          reason: 'Stock adjusted from product editor',
        });
      } catch (cause) {
        const rollback = await this.productModel.updateOne(
          { _id: productId },
          { $inc: { stock: -delta } },
        ).exec();
        if (rollback.modifiedCount !== 1) {
          throw new InternalServerErrorException(
            'The stock change could not be recorded or rolled back. Contact support.',
          );
        }
        throw cause;
      }
    }

    if (data.category) {
      await this.categoriesService.ensureCategory(data.category);
    }

    return {
      message: 'Product updated successfully',
      product,
    };
  }

  async remove(id: string) {
    const product = await this.productModel
      .findOneAndUpdate(
        { _id: id, isActive: true },
        { $set: { isActive: false } },
        { new: true },
      )
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      message: 'Product deleted successfully',
    };
  }
}
