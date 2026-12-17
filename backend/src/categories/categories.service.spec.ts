import type { Model } from 'mongoose';
import { CategoriesService } from './categories.service.js';
import { Category } from './schemas/category.schema.js';
import { Product } from '../products/schemas/product.schema.js';

describe('CategoriesService', () => {
  function createService() {
    const categoryModel = {
      bulkWrite: vi.fn().mockResolvedValue({}),
      updateOne: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ upsertedCount: 1 }),
      }),
    };
    const productModel = {
      distinct: vi.fn().mockResolvedValue(['Home', 'Accessories', '']),
    };
    const service = new CategoriesService(
      categoryModel as unknown as Model<Category>,
      productModel as unknown as Model<Product>,
    );
    return { service, categoryModel, productModel };
  }

  it('backfills category documents from existing product categories at startup', async () => {
    const { service, categoryModel, productModel } = createService();

    await service.onModuleInit();

    expect(productModel.distinct).toHaveBeenCalledWith('category', {
      category: { $type: 'string', $ne: '' },
    });
    expect(categoryModel.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { name: 'Home' },
          update: { $setOnInsert: { name: 'Home' } },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { name: 'Accessories' },
          update: { $setOnInsert: { name: 'Accessories' } },
          upsert: true,
        },
      },
    ]);
  });

  it('stores categories when products are added or updated', async () => {
    const { service, categoryModel } = createService();

    await service.ensureCategory('  Home  ');

    expect(categoryModel.updateOne).toHaveBeenCalledWith(
      { name: 'Home' },
      { $setOnInsert: { name: 'Home' } },
      { upsert: true },
    );
  });
});
