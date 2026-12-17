"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { Product } from "@/lib/cart";

interface ProductForm {
  name: string;
  sku: string;
  description: string;
  price: string;
  costPrice: string;
  stock: string;
  lowStockThreshold: string;
  category: string;
  imageUrl: string;
}

const initialForm: ProductForm = {
  name: "",
  sku: "",
  description: "",
  price: "",
  costPrice: "",
  stock: "",
  lowStockThreshold: "5",
  category: "",
  imageUrl: "",
};

export default function NewProductPage() {
  const router = useRouter();
  const [form, setForm] = useState(initialForm);
  const [authorized, setAuthorized] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken");
    const savedUser = sessionStorage.getItem("user");
    if (!token || !savedUser) {
      router.replace("/login");
      return;
    }

    try {
      if ((JSON.parse(savedUser) as { role?: string }).role !== "admin") {
        router.replace("/dashboard");
        return;
      }
    } catch {
      sessionStorage.clear();
      router.replace("/login");
      return;
    }

    // Session role is only available after hydration in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuthorized(true);
  }, [router]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");

    try {
      await apiRequest<{ message: string; product: Product }>("/products", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
          description: form.description.trim(),
          price: Number(form.price),
          ...(form.costPrice.trim() ? { costPrice: Number(form.costPrice) } : {}),
          stock: Number(form.stock),
          lowStockThreshold: Number(form.lowStockThreshold),
          category: form.category.trim(),
          ...(form.imageUrl.trim() ? { imageUrl: form.imageUrl.trim() } : {}),
        }),
      });
      router.push("/admin/products");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add product.");
    } finally {
      setCreating(false);
    }
  }

  if (!authorized) {
    return (
      <main className="grid min-h-screen place-items-center text-slate-500">
        Checking admin access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link href="/admin/products" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Products
        </Link>
        <header className="mb-6 mt-5">
          <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
          <h1 className="mt-1 text-3xl font-black">Add a product</h1>
          <p className="mt-1 text-slate-500">Add a product to your catalog and make it available in the store.</p>
        </header>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}

        <form onSubmit={createProduct} className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold">
              Product name
              <input
                required
                minLength={2}
                maxLength={150}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. Classic wrist watch"
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
            <label className="space-y-2 text-sm font-semibold">
              Category
              <input
                required
                maxLength={100}
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                placeholder="e.g. Accessories"
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold">
              SKU <span className="font-normal text-slate-500">(optional; generated if blank)</span>
              <input
                maxLength={64}
                value={form.sku}
                onChange={(event) => setForm({ ...form, sku: event.target.value })}
                placeholder="e.g. WATCH-001"
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
            <label className="space-y-2 text-sm font-semibold">
              Low-stock alert threshold
              <input
                required
                type="number"
                min="0"
                step="1"
                value={form.lowStockThreshold}
                onChange={(event) => setForm({ ...form, lowStockThreshold: event.target.value })}
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <label className="block space-y-2 text-sm font-semibold">
            Description
            <textarea
              required
              maxLength={2000}
              rows={4}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Describe the product"
              className="w-full resize-y rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
            />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold">
              Price (₹)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(event) => setForm({ ...form, price: event.target.value })}
                placeholder="0.00"
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
            <label className="space-y-2 text-sm font-semibold">
              Stock quantity
              <input
                required
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(event) => setForm({ ...form, stock: event.target.value })}
                placeholder="0"
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <label className="block space-y-2 text-sm font-semibold">
            Cost price (₹) <span className="font-normal text-slate-500">(optional; used for profit analytics)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.costPrice}
              onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
              placeholder="Leave blank until known"
              className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
            />
          </label>

          <label className="block space-y-2 text-sm font-semibold">
            Product image URL <span className="font-normal text-slate-500">(optional)</span>
            <input
              type="url"
              maxLength={1000}
              value={form.imageUrl}
              onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
              placeholder="https://example.com/product-image.jpg"
              className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
            />
            <span className="block font-normal text-slate-500">
              Add a publicly accessible image link; leave blank to use the default product image.
            </span>
          </label>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            <Plus size={18} /> {creating ? "Adding product..." : "Add product"}
          </button>
        </form>
      </div>
    </main>
  );
}
