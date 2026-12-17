import mongoose from "mongoose";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is missing. Check backend/.env (contents are not printed).");
  process.exit(1);
}

const rl = createInterface({ input, output });
const email = (await rl.question("Enter the email of your existing registered account to make Admin: ")).trim().toLowerCase();
rl.close();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Please enter a valid email address.");
  process.exit(1);
}

const demoProducts = [
 
  { name: "Classic Running Shoes", description: "Lightweight everyday running shoes designed for comfort and daily training.", price: 2499, stock: 24, category: "Fashion", imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900", isActive: true },
  { name: "Smart Watch", description: "Modern smartwatch for notifications, activity tracking and everyday use.", price: 3299, stock: 18, category: "Electronics", imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900", isActive: true },
  { name: "Travel Backpack", description: "Spacious and durable backpack for office, college and weekend travel.", price: 1499, stock: 42, category: "Accessories", imageUrl: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900", isActive: true },
  { name: "Ceramic Coffee Mug", description: "Minimal ceramic mug suitable for coffee, tea and everyday use.", price: 399, stock: 60, category: "Home & Kitchen", imageUrl: "https://images.unsplash.com/photo-1514228742587-6b1558f07e7d?w=900", isActive: true },
  { name: "Sunglasses", description: "Classic everyday sunglasses with a lightweight frame.", price: 899, stock: 28, category: "Fashion", imageUrl: "https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=900", isActive: true },
  { name: "Desk Lamp", description: "Compact modern desk lamp for study tables and workspaces.", price: 1199, stock: 16, category: "Home & Kitchen", imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=900", isActive: true },
  { name: "Wireless Mouse", description: "Ergonomic wireless mouse for work, study and everyday computing.", price: 699, stock: 50, category: "Electronics", imageUrl: "https://images.unsplash.com/photo-1527814050087-3793815479db?w=900", isActive: true }
];

try {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB database connection is not ready.");

  const users = db.collection("users");
  const user = await users.findOne({ email });
  if (!user) {
    throw new Error(`No registered user found for ${email}. Register this account on the website first, then run this script again.`);
  }

  const adminCount = await users.countDocuments({ role: "admin" });
  if (user.role !== "admin" && adminCount > 0) {
    throw new Error(`An admin account already exists (${adminCount}). For safety this script will not silently replace or demote an existing admin.`);
  }

  if (user.role !== "admin") {
    await users.updateOne({ _id: user._id }, { $set: { role: "admin" } });
    console.log(`Admin role assigned to ${email}. Your existing password is unchanged.`);
  } else {
    console.log(`${email} is already an admin.`);
  }

  const products = db.collection("products");
  const activeCount = await products.countDocuments({ isActive: true });
  if (activeCount === 0) {
    const now = new Date();
    await products.insertMany(demoProducts.map(p => ({ ...p, createdAt: now, updatedAt: now })));
    console.log(`${demoProducts.length} demo products inserted.`);
  } else {
    console.log(`${activeCount} active products already exist. Demo products were not duplicated.`);
  }

  console.log("STORE SETUP COMPLETE. Log out of the website, then log in again to receive a fresh Admin token.");
} catch (error) {
  console.error("Store setup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}