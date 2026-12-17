"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ClipboardList,
  Download,
  Filter,
  IndianRupee,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { Product } from "@/lib/cart";

interface AdminProduct extends Product {
  createdAt?: string;
}

interface StoreSummary {
  products: number;
  customers: number;
  orders: number;
  revenue: number;
}

type AvailabilityFilter = "all" | "in-stock" | "out-of-stock";

const money = (amount: number) => `₹${Number(amount || 0).toLocaleString("en-IN")}`;

export default function AdminProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [summary, setSummary] = useState<StoreSummary | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await apiRequest<AdminProduct[]>("/products/admin");
      setProducts(rows.filter((product) => product.isActive !== false));
      try {
        setSummary(await apiRequest<StoreSummary>("/admin/overview"));
      } catch (cause) {
        setError(cause instanceof Error
          ? `Products loaded, but store metrics could not be loaded: ${cause.message}`
          : "Products loaded, but store metrics could not be loaded.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load products.");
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

    // Session role is only available after hydration in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuthorized(true);
    void loadProducts();
  }, [loadProducts, router]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category).filter(Boolean))).sort(),
    [products],
  );
  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch = !term
        || product.name.toLowerCase().includes(term)
        || product._id.toLowerCase().includes(term);
      const matchesCategory = category === "all" || product.category === category;
      const matchesAvailability = availability === "all"
        || (availability === "in-stock" && product.stock > 0)
        || (availability === "out-of-stock" && product.stock <= 0);
      return matchesSearch && matchesCategory && matchesAvailability;
    });
  }, [availability, category, products, search]);

  const allVisibleSelected = filteredProducts.length > 0
    && filteredProducts.every((product) => selectedIds.includes(product._id));

  function toggleProductSelection(id: string) {
    setSelectedIds((current) => current.includes(id)
      ? current.filter((selectedId) => selectedId !== id)
      : [...current, id]);
  }

  function toggleVisibleSelection() {
    const visibleIds = filteredProducts.map((product) => product._id);
    setSelectedIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : Array.from(new Set([...current, ...visibleIds])));
  }

  function exportProducts() {
    const selected = products.filter((product) => selectedIds.includes(product._id));
    const rows = selected.length ? selected : filteredProducts;
    if (!rows.length) return;

    const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const csv = [
      ["Product ID", "Name", "Category", "Price", "Stock", "Status"].map(escapeCsv).join(","),
      ...rows.map((product) => [
        product._id,
        product.name,
        product.category,
        product.price,
        product.stock,
        product.stock > 0 ? "In stock" : "Out of stock",
      ].map(escapeCsv).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "novacart-products.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function removeSelectedProducts() {
    const selected = products.filter((product) => selectedIds.includes(product._id));
    if (!selected.length) return;
    if (!window.confirm(`Remove ${selected.length} selected product${selected.length === 1 ? "" : "s"} from the store?`)) {
      return;
    }

    setRemovingId("bulk");
    setError("");
    const removedIds: string[] = [];
    const failedNames: string[] = [];
    for (const product of selected) {
      try {
        await apiRequest<{ message: string }>(`/products/${product._id}`, { method: "DELETE" });
        removedIds.push(product._id);
      } catch {
        failedNames.push(product.name);
      }
    }
    setProducts((current) => current.filter((product) => !removedIds.includes(product._id)));
    setSelectedIds((current) => current.filter((id) => !removedIds.includes(id)));
    if (removedIds.length) {
      setSummary((current) => current
        ? { ...current, products: Math.max(0, current.products - removedIds.length) }
        : current);
    }
    if (failedNames.length) {
      setError(`Could not remove: ${failedNames.join(", ")}.`);
    }
    setRemovingId(null);
  }

  async function removeProduct(product: Product) {
    if (!window.confirm(`Remove "${product.name}" from the store? It will no longer be available to customers.`)) {
      return;
    }

    setRemovingId(product._id);
    setError("");
    try {
      await apiRequest<{ message: string }>(`/products/${product._id}`, {
        method: "DELETE",
      });
      setProducts((current) => current.filter((item) => item._id !== product._id));
      setSelectedIds((current) => current.filter((id) => id !== product._id));
      setSummary((current) => current
        ? { ...current, products: Math.max(0, current.products - 1) }
        : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove product.");
    } finally {
      setRemovingId(null);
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
      <div className="mx-auto max-w-7xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Admin dashboard
        </Link>

        <header className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
            <h1 className="mt-1 text-3xl font-black">Products</h1>
            <p className="mt-1 text-slate-500">
              Showing {filteredProducts.length} of {products.length} active {products.length === 1 ? "product" : "products"}.
            </p>
          </div>
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-2 rounded-xl border bg-white px-5 py-3 font-bold text-indigo-700 hover:bg-indigo-50"
          >
            <Package size={18} /> Inventory
          </Link>
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white hover:bg-indigo-800"
          >
            <Plus size={18} /> Add product
          </Link>
        </header>

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total products", value: summary?.products ?? products.length, Icon: Package, style: "bg-blue-50 text-blue-700" },
            { label: "Total revenue", value: summary ? money(summary.revenue) : "—", Icon: IndianRupee, style: "bg-amber-50 text-amber-700" },
            { label: "Total orders", value: summary?.orders ?? "—", Icon: ClipboardList, style: "bg-violet-50 text-violet-700" },
            { label: "Customers", value: summary?.customers ?? "—", Icon: Users, style: "bg-emerald-50 text-emerald-700" },
          ].map(({ label, value, Icon, style }) => (
            <article key={label} className="rounded-2xl border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <span className={`rounded-xl p-2 ${style}`}><Icon size={18} /></span>
              </div>
              <p className="mt-3 text-2xl font-black">{value}</p>
            </article>
          ))}
        </section>

        {error && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => void loadProducts()} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(240px,1fr)_220px_auto]">
          <label className="relative block">
            <Search size={18} className="absolute left-3 top-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by product name or ID"
              aria-label="Search products by name or ID"
              className="w-full rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-indigo-500"
            />
          </label>
          <label className="relative flex items-center">
            <Filter size={17} className="absolute left-3 text-slate-400" />
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filter products by category"
              className="w-full appearance-none rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-indigo-500"
            >
              <option value="all">All categories</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportProducts}
              className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-semibold hover:bg-slate-50"
            >
              <Download size={17} /> Export
            </button>
            <div className="inline-flex rounded-xl border bg-white p-1" aria-label="Product layout">
              <button
                type="button"
                onClick={() => setLayout("grid")}
                aria-label="Grid view"
                aria-pressed={layout === "grid"}
                className={`rounded-lg p-2 ${layout === "grid" ? "bg-indigo-100 text-indigo-700" : "text-slate-500 hover:bg-slate-50"}`}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                type="button"
                onClick={() => setLayout("list")}
                aria-label="List view"
                aria-pressed={layout === "list"}
                className={`rounded-lg p-2 ${layout === "list" ? "bg-indigo-100 text-indigo-700" : "text-slate-500 hover:bg-slate-50"}`}
              >
                <List size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2 border-b">
          {([
            ["all", "All"],
            ["in-stock", "In stock"],
            ["out-of-stock", "Out of stock"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setAvailability(value)}
              aria-pressed={availability === value}
              className={`border-b-2 px-4 py-2 text-sm font-semibold ${
                availability === value
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="py-16 text-center text-slate-500">Loading products...</p>
        ) : products.length === 0 ? (
          <section className="rounded-2xl border bg-white px-6 py-16 text-center shadow-sm">
            <Package className="mx-auto text-slate-300" size={42} />
            <h2 className="mt-4 text-xl font-bold">No active products</h2>
            <p className="mt-2 text-slate-500">Add a product to make it available in your store.</p>
            <Link
              href="/admin/products/new"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white hover:bg-indigo-800"
            >
              <Plus size={18} /> Add product
            </Link>
          </section>
        ) : filteredProducts.length === 0 ? (
          <section className="rounded-2xl border bg-white px-6 py-16 text-center shadow-sm">
            <Search className="mx-auto text-slate-300" size={40} />
            <h2 className="mt-4 text-xl font-bold">No matching products</h2>
            <p className="mt-2 text-slate-500">Try another search or category/stock filter.</p>
          </section>
        ) : layout === "list" ? (
          <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleVisibleSelection}
                      aria-label="Select all visible products"
                    />
                  </th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">ID &amp; created</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredProducts.map((product) => (
                  <tr key={product._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(product._id)}
                        onChange={() => toggleProductSelection(product._id)}
                        aria-label={`Select ${product.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-56 items-center gap-3">
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-slate-100 object-contain p-1" />
                        ) : (
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400"><Package size={20} /></span>
                        )}
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-slate-900">{product.name}</p>
                          <p className="text-xs text-slate-500">{product.category} · SKU {product.sku || "—"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-40 truncate font-mono text-xs text-slate-600" title={product._id}>{product._id}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {product.createdAt ? new Date(product.createdAt).toLocaleDateString("en-IN") : "—"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold">{money(product.price)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span>{product.stock}</span>
                      {product.stock <= (product.lowStockThreshold ?? 5) && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">Low</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        product.stock > 0 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}>
                        {product.stock > 0 ? "In stock" : "Out of stock"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/products/${encodeURIComponent(product._id)}/edit`}
                          aria-label={`Edit ${product.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2.5 py-2 font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          <Pencil size={15} /> Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => void removeProduct(product)}
                          disabled={removingId === product._id || removingId === "bulk"}
                          aria-label={`Remove ${product.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={15} /> Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => (
              <article key={product._id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                <div className="flex items-start justify-between gap-2 bg-white px-4 pb-2 pt-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{product.category}</p>
                    <h2 className="mt-1 min-h-10 break-words text-base font-bold leading-5">{product.name}</h2>
                    <p className="mt-1 line-clamp-3 min-h-[3.75rem] text-sm leading-5 text-slate-700">{product.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(product._id)}
                    onChange={() => toggleProductSelection(product._id)}
                    aria-label={`Select ${product.name}`}
                    className="mt-1 shrink-0"
                  />
                </div>
                <div className="relative h-48 w-full shrink-0 overflow-hidden bg-slate-100">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="absolute inset-0 h-full w-full object-contain p-3" />
                  ) : (
                    <Package size={42} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-300" />
                  )}
                </div>
                <div className="flex h-full flex-col bg-white p-4">
                  <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                    <div>
                      <p className="text-lg font-black">{money(product.price)}</p>
                      <p className={`mt-1 text-xs font-semibold ${product.stock > 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/products/${encodeURIComponent(product._id)}/edit`}
                        aria-label={`Edit ${product.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        <Pencil size={16} /> Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => void removeProduct(product)}
                        disabled={removingId === product._id || removingId === "bulk"}
                        aria-label={`Remove ${product.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 size={16} />
                        {removingId === product._id ? "Removing..." : "Remove"}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {selectedIds.length > 0 && (
          <div className="fixed bottom-4 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white shadow-xl">
            <span className="px-2 text-sm font-semibold">{selectedIds.length} selected</span>
            <button type="button" onClick={exportProducts} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold hover:bg-slate-600">
              <Download size={15} /> Export
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedIds.length === 1) router.push(`/admin/products/${encodeURIComponent(selectedIds[0])}/edit`);
              }}
              disabled={selectedIds.length !== 1}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-sm font-semibold hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Pencil size={15} /> Edit info
            </button>
            <button type="button" onClick={() => void removeSelectedProducts()} disabled={removingId === "bulk"} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold hover:bg-rose-600 disabled:opacity-50">
              <Trash2 size={15} /> {removingId === "bulk" ? "Removing..." : "Delete"}
            </button>
            <button type="button" onClick={() => setSelectedIds([])} aria-label="Clear selection" className="rounded-lg px-2 py-2 text-slate-300 hover:bg-slate-700 hover:text-white">
              ×
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
