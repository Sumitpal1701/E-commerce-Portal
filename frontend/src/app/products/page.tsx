"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, RefreshCw, ShoppingBag, ShoppingCart, Heart } from "lucide-react";
import { addToCart, type Product } from "@/lib/cart";
import { API_URL } from "@/lib/api";
import CartLink from "@/components/cart-link";
import WishlistLink from "@/components/wishlist-link";
import { getWishlist, loadWishlist, toggleWishlist } from "@/lib/wishlist";

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"success" | "error">("success");
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    const token = sessionStorage.getItem("accessToken");
    try {
      const response = await fetch(`${API_URL}/products`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const data = await response.json().catch(() => []);
      if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(", ") : data.message || `Could not load products (${response.status})`);
      const rows = Array.isArray(data) ? data : Array.isArray(data.products) ? data.products : [];
      setProducts(rows.filter((p: Product) => p && p.isActive !== false));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load products. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void loadProducts(); }, 0);
    const updateWishlist = () => setSavedIds(getWishlist().map((product) => product._id));
    updateWishlist();
    window.addEventListener("wishlist-updated", updateWishlist);
    void loadWishlist().catch(() => undefined);
    return () => {
      window.clearTimeout(initialLoad);
      window.removeEventListener("wishlist-updated", updateWishlist);
    };
  }, [loadProducts]);

  const categories = useMemo(() => ["All", ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))], [products]);
  const filtered = useMemo(() => products.filter((p) => {
    const matchesCategory = category === "All" || p.category === category;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(term);
    return matchesCategory && matchesSearch;
  }), [products, category, search]);

  async function handleAdd(product: Product) {
    const result = await addToCart(product);
    setNotice(result.message);
    setNoticeType(result.ok ? "success" : "error");
    window.setTimeout(() => setNotice(""), 2600);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">NovaCart Store</p>
            <h1 className="mt-1 text-3xl font-black">All Products</h1>
            <p className="mt-1 text-slate-500">Find something you will love.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/dashboard" className="rounded-xl border bg-white px-4 py-2.5 font-semibold hover:bg-slate-100">Dashboard</Link>
            <WishlistLink />
            <CartLink />
          </div>
        </header>

        <div className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-3.5 text-slate-400" size={18}/>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..." className="w-full rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-indigo-500"/>
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border bg-white px-4 py-3">
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>

        {notice && (
          <div
            role="status"
            className={`mb-5 rounded-xl border px-4 py-3 font-medium ${noticeType === "success" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}
          >
            {notice}
            {noticeType === "success" && <Link href="/cart" className="ml-2 underline">View cart</Link>}
          </div>
        )}
        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error} <button onClick={() => void loadProducts()} className="ml-2 inline-flex items-center gap-1 font-bold underline"><RefreshCw size={14}/> Retry</button></div>}

        {loading ? <div className="py-20 text-center text-slate-500">Loading products...</div> :
          filtered.length === 0 ? (
            <div className="rounded-2xl border bg-white px-6 py-16 text-center">
              <ShoppingBag className="mx-auto text-slate-300" size={42}/>
              <h2 className="mt-4 text-xl font-bold">{products.length ? "No matching products" : "No products found"}</h2>
              <p className="mt-2 text-slate-500">{products.length ? "Try another search or category." : "There are no active products in the database yet. Ask an admin to add products."}</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((product) => (
                <article key={product._id} className="overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <Link href={`/products/${product._id}`} className="block">
                    <div className="flex h-56 items-center justify-center bg-slate-100">
                      {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full w-full object-contain p-3"/> : <span className="text-6xl">ðŸ“¦</span>}
                    </div>
                    <div className="p-4 pb-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{product.category}</p>
                      <h2 className="mt-1 line-clamp-1 text-lg font-bold">{product.name}</h2>
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{product.description}</p>
                      <p className="mt-3 text-xl font-black">₹{Number(product.price).toLocaleString("en-IN")}</p>
                    </div>
                  </Link>
                  <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-2">
                    <span className={`text-xs font-semibold ${product.stock > 0 ? "text-green-700" : "text-red-600"}`}>{product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={async () => {
                          const result = await toggleWishlist(product);
                          setNotice(result.message);
                          setNoticeType(result.ok ? "success" : "error");
                        }}
                        aria-label={savedIds.includes(product._id) ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
                        className={`grid h-9 w-9 place-items-center rounded-lg border ${savedIds.includes(product._id) ? "border-rose-200 bg-rose-50 text-rose-600" : "bg-white text-slate-500 hover:text-rose-600"}`}
                      >
                        <Heart size={17} fill={savedIds.includes(product._id) ? "currentColor" : "none"} />
                      </button>
                      <button onClick={() => void handleAdd(product)} disabled={product.stock < 1} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-300"><ShoppingCart size={16}/> Add to Cart</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </div>
    </main>
  );
}
