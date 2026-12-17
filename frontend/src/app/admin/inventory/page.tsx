"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, History, Package, Search, TrendingDown, TrendingUp } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { Product } from "@/lib/cart";

interface InventoryMovement {
  _id: string;
  type: "stock_in" | "stock_out" | "adjustment";
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  createdAt?: string;
  actorUserId?: { name?: string; email?: string } | null;
}

interface MovementResponse {
  product: Product;
  movement: InventoryMovement;
}

export default function InventoryPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [movementType, setMovementType] = useState<"stock_in" | "stock_out">("stock_in");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [allProducts, lowStock] = await Promise.all([
        apiRequest<Product[]>("/products"),
        apiRequest<Product[]>("/products/inventory/low-stock"),
      ]);
      setProducts(Array.isArray(allProducts) ? allProducts : []);
      setLowStockProducts(Array.isArray(lowStock) ? lowStock : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load inventory.");
    } finally {
      setLoading(false);
    }
  }, []);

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
    const initialLoad = window.setTimeout(() => { void loadData(); }, 0);
    return () => window.clearTimeout(initialLoad);
  }, [loadData, router]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) =>
      !term || `${product.name} ${product.sku || ""}`.toLowerCase().includes(term),
    );
  }, [products, search]);

  async function saveMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProduct) return;
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<MovementResponse>(
        `/products/${encodeURIComponent(selectedProduct._id)}/inventory-movements`,
        {
          method: "POST",
          body: JSON.stringify({
            type: movementType,
            quantity: Number(quantity),
            reason: reason.trim(),
          }),
        },
      );
      setNotice(`${result.product.name} stock updated to ${result.product.stock}.`);
      setSelectedProduct(null);
      setQuantity("1");
      setReason("");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save stock movement.");
    } finally {
      setSaving(false);
    }
  }

  async function showHistory(product: Product) {
    setHistoryProduct(product);
    setMovements([]);
    setError("");
    try {
      const result = await apiRequest<InventoryMovement[]>(
        `/products/${encodeURIComponent(product._id)}/inventory-movements`,
      );
      setMovements(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load stock history.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Admin dashboard
        </Link>
        <header className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
            <h1 className="mt-1 text-3xl font-black">Inventory</h1>
            <p className="mt-1 text-slate-500">Record stock changes and review low-stock items.</p>
          </div>
          <Link href="/admin/products" className="rounded-xl border bg-white px-4 py-3 font-semibold hover:bg-slate-100">
            Manage products
          </Link>
        </header>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
        {notice && <div role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">{notice}</div>}

        <section className="mb-6 grid gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">Active products</p>
              <Package className="text-indigo-600" size={20} />
            </div>
            <p className="mt-3 text-2xl font-black">{loading ? "—" : products.length}</p>
          </article>
          <article className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-amber-900">Low-stock alerts</p>
              <AlertTriangle className="text-amber-700" size={20} />
            </div>
            <p className="mt-3 text-2xl font-black text-amber-950">{loading ? "—" : lowStockProducts.length}</p>
          </article>
        </section>

        {lowStockProducts.length > 0 && (
          <section aria-label="Low-stock alerts" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-bold text-amber-950">Products at or below their alert threshold</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lowStockProducts.map((product) => (
                <li key={product._id} className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 text-sm">
                  <span className="font-semibold">{product.name} <span className="font-normal text-slate-500">({product.sku || "No SKU"})</span></span>
                  <span className="font-bold text-amber-800">{product.stock} left</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <label className="relative mb-4 block max-w-xl">
          <Search size={18} className="absolute left-3 top-3.5 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products or SKU" className="w-full rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-indigo-500" />
        </label>

        {selectedProduct && (
          <form onSubmit={saveMovement} className="mb-6 grid gap-4 rounded-2xl border bg-white p-5 shadow-sm md:grid-cols-[1fr_180px_140px_1.5fr_auto] md:items-end">
            <div>
              <h2 className="font-bold">Update stock: {selectedProduct.name}</h2>
              <p className="text-sm text-slate-500">Current balance: {selectedProduct.stock}</p>
            </div>
            <label className="space-y-1 text-sm font-semibold">Movement
              <select value={movementType} onChange={(event) => setMovementType(event.target.value as "stock_in" | "stock_out")} className="w-full rounded-lg border px-3 py-2.5">
                <option value="stock_in">Stock In</option>
                <option value="stock_out">Stock Out</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-semibold">Quantity
              <input required type="number" min="1" max="1000000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="w-full rounded-lg border px-3 py-2.5" />
            </label>
            <label className="space-y-1 text-sm font-semibold">Reason
              <input required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Supplier delivery" className="w-full rounded-lg border px-3 py-2.5" />
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="rounded-lg bg-indigo-700 px-4 py-2.5 font-bold text-white disabled:opacity-60">{saving ? "Saving..." : "Save"}</button>
              <button type="button" onClick={() => setSelectedProduct(null)} className="rounded-lg border px-4 py-2.5 font-semibold">Cancel</button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Alert at</th><th className="px-4 py-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">Loading inventory...</td></tr>
              ) : filteredProducts.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">No matching products.</td></tr>
              ) : filteredProducts.map((product) => {
                const threshold = product.lowStockThreshold ?? 5;
                const lowStock = product.stock <= threshold;
                return (
                  <tr key={product._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold">{product.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{product.sku || "—"}</td>
                    <td className={`px-4 py-3 font-bold ${lowStock ? "text-amber-700" : "text-slate-800"}`}>{product.stock}</td>
                    <td className="px-4 py-3">{threshold}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setSelectedProduct(product); setMovementType("stock_in"); }} aria-label={`Add stock for ${product.name}`} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-2 font-semibold text-emerald-700 hover:bg-emerald-50"><TrendingUp size={15} /> In</button>
                        <button type="button" onClick={() => { setSelectedProduct(product); setMovementType("stock_out"); }} aria-label={`Remove stock for ${product.name}`} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-2 font-semibold text-rose-700 hover:bg-rose-50"><TrendingDown size={15} /> Out</button>
                        <button type="button" onClick={() => void showHistory(product)} aria-label={`Show stock history for ${product.name}`} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 font-semibold text-slate-600 hover:bg-slate-100"><History size={15} /> History</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {historyProduct && (
          <section className="mt-6 rounded-2xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold">Stock history: {historyProduct.name}</h2>
              <button type="button" onClick={() => setHistoryProduct(null)} className="rounded-lg border px-3 py-2 text-sm font-semibold">Close</button>
            </div>
            {movements.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No recorded stock movements.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date</th><th className="py-2">Movement</th><th className="py-2">Change</th><th className="py-2">Balance</th><th className="py-2">Reason</th><th className="py-2">By</th></tr></thead>
                  <tbody className="divide-y">
                    {movements.map((movement) => (
                      <tr key={movement._id}>
                        <td className="py-2">{movement.createdAt ? new Date(movement.createdAt).toLocaleString("en-IN") : "—"}</td>
                        <td className="py-2 capitalize">{movement.type.replace("_", " ")}</td>
                        <td className="py-2">{movement.quantity}</td>
                        <td className="py-2">{movement.previousStock} → {movement.newStock}</td>
                        <td className="py-2">{movement.reason}</td>
                        <td className="py-2">{movement.actorUserId?.name || movement.actorUserId?.email || "Admin"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
