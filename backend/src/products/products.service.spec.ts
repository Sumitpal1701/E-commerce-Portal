import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Product, ProductSchema } from './schemas/product.schema.js';
import { ProductsService } from './products.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import { InventoryMovement, InventoryMovementType } from './schemas/inventory-movement.schema.js';
import { Types } from 'mongoose';

describe('ProductsService', () => {
  let service: ProductsService;
  const productModel = {
    create: vi.fn(),
    findOneAndUpdate: vi.fn(),
    exists: vi.fn(),
    updateOne: vi.fn(),
  };
  const movementModel = { create: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getModelToken(Product.name), useValue: productModel },
        { provide: getModelToken(InventoryMovement.name), useValue: movementModel },
        { provide: CategoriesService, useValue: { ensureCategory: vi.fn() } },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('keeps product cost price private from storefront queries', () => {
    expect(ProductSchema.path('costPrice').options.select).toBe(false);
  });

  it('creates products with a generated SKU and default low-stock threshold', async () => {
    const product = { _id: new Types.ObjectId(), name: 'Test product' };
    productModel.create.mockResolvedValue(product);

    await expect(service.create({
      name: 'Test product',
      description: 'A test product',
      price: 20,
      stock: 8,
      category: 'Tests',
    })).resolves.toEqual({ message: 'Product created successfully', product });

    expect(productModel.create).toHaveBeenCalledWith(expect.objectContaining({
      sku: expect.stringMatching(/^NC-[A-F0-9]{12}$/),
      lowStockThreshold: 5,
    }));
  });

  it('removes products from the storefront without deleting their records', async () => {
    productModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ _id: 'product-id', isActive: false }),
    });

    await expect(service.remove('product-id')).resolves.toEqual({
      message: 'Product deleted successfully',
    });
    expect(productModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'product-id', isActive: true },
      { $set: { isActive: false } },
      { new: true },
    );
  });

  it('reports products that are already removed or missing', async () => {
    productModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    await expect(service.remove('product-id')).rejects.toThrow('Product not found');
  });

  it('records stock-in movements against the updated product balance', async () => {
    const productId = new Types.ObjectId();
    const product = { _id: productId, stock: 12 };
    const movement = { _id: new Types.ObjectId() };
    productModel.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue(product) });
    movementModel.create.mockResolvedValue(movement);

    await expect(service.adjustStock(
      productId.toString(),
      new Types.ObjectId().toString(),
      { type: InventoryMovementType.STOCK_IN, quantity: 2, reason: 'Supplier restock' },
    )).resolves.toEqual({ product, movement });

    expect(productModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: productId.toString(), isActive: true },
      { $inc: { stock: 2 } },
      { new: true, runValidators: true },
    );
    expect(movementModel.create).toHaveBeenCalledWith(expect.objectContaining({
      type: InventoryMovementType.STOCK_IN,
      quantity: 2,
      previousStock: 10,
      newStock: 12,
      reason: 'Supplier restock',
    }));
  });

  it('does not allow stock out beyond the current available quantity', async () => {
    const productId = new Types.ObjectId();
    productModel.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    productModel.exists.mockResolvedValue(true);

    await expect(service.adjustStock(
      productId.toString(),
      new Types.ObjectId().toString(),
      { type: InventoryMovementType.STOCK_OUT, quantity: 2, reason: 'Damaged item' },
    )).rejects.toThrow('Stock out quantity cannot exceed available stock.');
    expect(movementModel.create).not.toHaveBeenCalled();
  });

  it('rolls back a stock change if its audit record cannot be saved', async () => {
    const productId = new Types.ObjectId();
    productModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ _id: productId, stock: 12 }),
    });
    movementModel.create.mockRejectedValue(new Error('ledger unavailable'));
    productModel.updateOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
    });

    await expect(service.adjustStock(
      productId.toString(),
      new Types.ObjectId().toString(),
      { type: InventoryMovementType.STOCK_IN, quantity: 2, reason: 'Supplier restock' },
    )).rejects.toThrow('ledger unavailable');
    expect(productModel.updateOne).toHaveBeenCalledWith(
      { _id: productId },
      { $inc: { stock: -2 } },
    );
  });
});
