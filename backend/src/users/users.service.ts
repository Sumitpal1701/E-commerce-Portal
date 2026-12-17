import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { User } from './schemas/user.schema.js';
import type { UserDocument } from './schemas/user.schema.js';
import { UserRole } from './schemas/user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(data: {
    name: string;
    email: string;
    password: string;
  }): Promise<UserDocument> {
    return this.userModel.create({
      ...data,
      email: data.email.toLowerCase().trim(),
    });
  }

  async findByEmail(
    email: string,
    includePassword = false,
  ): Promise<UserDocument | null> {
    const query = this.userModel.findOne({
      email: email.toLowerCase().trim(),
    });

    if (includePassword) {
      query.select('+password +refreshTokenHash');
    }

    return query.exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async setRefreshTokenHash(
    id: string,
    hash: string | null,
  ): Promise<void> {
    await this.userModel.findByIdAndUpdate(
      id,
      { refreshTokenHash: hash },
    ).exec();
  }

  findCustomers() {
    return this.userModel
      .find({ role: UserRole.CUSTOMER })
      .select('name email createdAt')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }
}
