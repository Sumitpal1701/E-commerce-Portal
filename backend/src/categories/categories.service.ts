import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Product } from '../products/schemas/product.schema.js';
import { Category } from './schemas/category.schema.js';

@Injectable()
export class CategoriesService implements OnModuleInit {
  constructor(
    @InjectModel(Category.name) private readonly categories: Model<Category>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
  ) {}

  async onModuleInit() {
    const names = await this.products.distinct('category', {
      category: { $type: 'string', $ne: '' },
    });
    const operations = names
      .map((name) => String(name).trim())
      .filter(Boolean)
      .map((name) => ({
        updateOne: {
          filter: { name },
          update: { $setOnInsert: { name } },
          upsert: true,
        },
      }));

    if (operations.length) {
      await this.categories.bulkWrite(operations);
    }
  }

  async ensureCategory(name: string) {
    const normalizedName = name.trim();
    if (!normalizedName) return;
    await this.categories.updateOne(
      { name: normalizedName },
      { $setOnInsert: { name: normalizedName } },
      { upsert: true },
    ).exec();
  }

  list() {
    return this.categories.find().sort({ name: 1 }).lean().exec();
  }
}
