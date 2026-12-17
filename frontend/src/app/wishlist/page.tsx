"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingCart, Trash2 } from "lucide-react";
import CartLink from "@/components/cart-link";
import { addToCart, type Product } from "@/lib/cart";
import { getWishlist, loadWishlist, removeFromWishlist } from "@/lib/wishlist";

export default function WishlistPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const update = () => setProducts(getWishlist());
    update();
    window.addEventListener("wishlist-updated", update);
    void loadWishlist(true).then(update).finally(() => setLoading(false));
    return () => window.removeEventListener("wishlist-updated", update);
  }, []);

  async function removeProduct(product: Product) {
    const result = await removeFromWishlist(product._id);
    setNotice(result.message);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">NovaCart Store</p>
            <h1 className="mt-1 text-3xl font-black">My Wishlist</h1>
          </div>
          <div className="flex gap-2">
            <Link href="/products" className="rounded-xl border bg-white px-4 py-2.5 font-semibold hover:bg-slate-100">Products</Link>
            <CartLink />
          </div>
        </header>

        {notice && <div role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-800">{notice}</div>}

        {loading ? <div className="py-20 text-center text-slate-500">Loading wishlist...</div> : products.length === 0 ? (
          <div className="rounded-2xl border bg-white px-6 py-16 text-center">
            <Heart className="mx-auto text-slate-300" size={42} />
            <h2 className="mt-4 text-xl font-bold">Your wishlist is empty</h2>
            <Link href="/products" className="mt-5 inline-flex rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Browse products</Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <article key={product._id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                <Link href={`/products/${product._id}`} className="block">
                  <div className="flex h-56 items-center justify-center bg-slate-100">
                    {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full w-full object-contain p-3" /> : <span className="text-6xl">📦</span>}
                  </div>
                  <div className="p-4 pb-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{product.category}</p>
                    <h2 className="mt-1 line-clamp-1 text-lg font-bold">{product.name}</h2>
                    <p className="mt-3 text-xl font-black">₹{Number(product.price).toLocaleString("en-IN")}</p>
                  </div>
                </Link>
                <div className="flex gap-2 px-4 pb-4 pt-2">
                  <button onClick={async () => { const result = await addToCart(product); setNotice(result.message); }} disabled={product.stock < 1} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-bold text-white disabled:bg-slate-300"><ShoppingCart size={16} /> Add to Cart</button>
                  <button onClick={() => void removeProduct(product)} aria-label={`Remove ${product.name} from wishlist`} className="grid w-10 place-items-center rounded-lg border text-slate-600 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
