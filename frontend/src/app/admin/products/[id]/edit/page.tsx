"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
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

export default function EditProductPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center text-slate-500">Loading product...</main>}>
      <EditProductForm />
    </Suspense>
  );
}

function EditProductForm() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [form, setForm] = useState<ProductForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const savedUser = sessionStorage.getItem("user");
    if (!sessionStorage.getItem("accessToken") || !savedUser) {
      router.replace("/login");
      return () => {
        active = false;
      };
    }

    try {
      if ((JSON.parse(savedUser) as { role?: string }).role !== "admin") {
        router.replace("/dashboard");
        return () => {
          active = false;
        };
      }
    } catch {
      sessionStorage.clear();
      router.replace("/login");
      return () => {
        active = false;
      };
    }

    void apiRequest<Product>(`/products/admin/${encodeURIComponent(id)}`)
      .then((product) => {
        if (!active) return;
        setForm({
          name: product.name,
          sku: product.sku || "",
          description: product.description,
          price: String(product.price),
          costPrice: product.costPrice === undefined ? "" : String(product.costPrice),
          stock: String(product.stock),
          lowStockThreshold: String(product.lowStockThreshold ?? 5),
          category: product.category,
          imageUrl: product.imageUrl || "",
        });
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load product.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, router]);

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setError("");
    try {
      await apiRequest<{ message: string; product: Product }>(`/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.name.trim(),
          ...(form.sku.trim() ? { sku: form.sku.trim() } : {}),
          description: form.description.trim(),
          price: Number(form.price),
          ...(form.costPrice.trim() ? { costPrice: Number(form.costPrice) } : {}),
          stock: Number(form.stock),
          lowStockThreshold: Number(form.lowStockThreshold),
          category: form.category.trim(),
          imageUrl: form.imageUrl.trim(),
        }),
      });
      router.push("/admin/products");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update product.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link href="/admin/products" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Products
        </Link>
        <header className="mb-6 mt-5">
          <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
          <h1 className="mt-1 text-3xl font-black">Edit product</h1>
          <p className="mt-1 text-slate-500">Update product details, price, stock, category, or image.</p>
        </header>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
        {loading ? (
          <p className="py-12 text-center text-slate-500">Loading product...</p>
        ) : form ? (
          <form onSubmit={saveProduct} className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-semibold">
                Product name
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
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
                className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
              />
            </label>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-semibold">
                SKU
                <input
                  maxLength={64}
                  value={form.sku}
                  onChange={(event) => setForm({ ...form, sku: event.target.value })}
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
                  className="w-full rounded-lg border px-3 py-2.5 font-normal outline-none focus:border-indigo-500"
                />
              </label>
            </div>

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
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                <Save size={18} /> {saving ? "Saving..." : "Save changes"}
              </button>
              <Link href="/admin/products" className="rounded-xl border px-5 py-3 font-semibold hover:bg-slate-50">
                Cancel
              </Link>
            </div>
          </form>
        ) : (
          <p className="rounded-xl border bg-white p-5 text-slate-600">Product details could not be loaded.</p>
        )}
      </div>
    </main>
  );
}
