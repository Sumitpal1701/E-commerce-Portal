"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Heart, ShoppingCart } from "lucide-react";
import { addToCart } from "@/lib/cart";
import type { Product } from "@/lib/cart";
import { API_URL } from "@/lib/api";
import CartLink from "@/components/cart-link";
import WishlistLink from "@/components/wishlist-link";
import { getWishlist, loadWishlist, toggleWishlist } from "@/lib/wishlist";
import { apiRequest } from "@/lib/api";

interface ProductReview {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  customerId?: { name?: string } | null;
}

interface ProductReviewSummary {
  reviews: ProductReview[];
  averageRating: number;
  totalReviews: number;
}

function ProductDetailsContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  const [cartNoticeType, setCartNoticeType] = useState<"success" | "error">("success");
  const [saved, setSaved] = useState(false);
  const [reviewSummary, setReviewSummary] = useState<ProductReviewSummary | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [reviewNotice, setReviewNotice] = useState("");
  const [reviewLoading, setReviewLoading] = useState(true);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewComment, setReviewComment] = useState("");
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken");

    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`${API_URL}/products/${encodeURIComponent(id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || `Unable to load product (${response.status})`);
        if (!cancelled) setProduct(data.product || data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load product.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (id) load();
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const stateTimer = window.setTimeout(() => {
      if (!cancelled) setAuthenticated(Boolean(sessionStorage.getItem("accessToken")));
    }, 0);

    async function loadReviews() {
      setReviewError("");
      try {
        const response = await fetch(`${API_URL}/products/${encodeURIComponent(id)}/reviews`, {
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || `Unable to load reviews (${response.status})`);
        if (!cancelled) setReviewSummary(data);
      } catch (cause) {
        if (!cancelled) setReviewError(cause instanceof Error ? cause.message : "Unable to load reviews.");
      } finally {
        if (!cancelled) setReviewLoading(false);
      }
    }

    if (id) void loadReviews();
    return () => {
      cancelled = true;
      window.clearTimeout(stateTimer);
    };
  }, [id]);

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittingReview(true);
    setReviewError("");
    setReviewNotice("");
    try {
      await apiRequest(`/products/${encodeURIComponent(id)}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating: Number(reviewRating), comment: reviewComment.trim() }),
      });
      setReviewComment("");
      setReviewNotice("Thanks for sharing your verified-purchase review.");
      const response = await fetch(`${API_URL}/products/${encodeURIComponent(id)}/reviews`, { cache: "no-store" });
      if (!response.ok) throw new Error("Review was saved, but the updated list could not be loaded.");
      setReviewSummary(await response.json());
    } catch (cause) {
      setReviewError(cause instanceof Error ? cause.message : "Unable to submit review.");
    } finally {
      setSubmittingReview(false);
    }
  }

  useEffect(() => {
    const updateSaved = () => setSaved(getWishlist().some((item) => item._id === id));
    updateSaved();
    window.addEventListener("wishlist-updated", updateSaved);
    void loadWishlist().then(() => updateSaved()).catch(() => undefined);
    return () => window.removeEventListener("wishlist-updated", updateSaved);
  }, [id]);

  if (loading) return <main className="min-h-screen grid place-items-center text-slate-600">Loading product...</main>;
  if (error || !product) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8 text-center">
          <h1 className="text-2xl font-bold">Product unavailable</h1>
          <p className="mt-2 text-red-600">{error || "This product could not be found."}</p>
          <Link href="/products" className="mt-6 inline-flex rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Back to products</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-5 text-slate-900">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-4">
          <Link href="/products" className="inline-flex items-center gap-2 font-semibold text-indigo-700"><ArrowLeft size={18} /> Back to products</Link>
          <div className="flex gap-2"><WishlistLink /><CartLink /></div>
        </div>
        <section className="mt-6 grid gap-8 rounded-3xl border bg-white p-5 shadow-sm md:grid-cols-2 md:p-8">
          
          <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-2xl bg-slate-100">
            {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full max-h-[480px] w-full object-contain" /> : <span className="text-7xl">📦</span>}
          </div>

          <div className="flex flex-col justify-center">
            <p className="text-sm font-bold uppercase tracking-wider text-indigo-600">{product.category}</p>
            <h1 className="mt-3 text-3xl font-black">{product.name}</h1>
            <p className="mt-4 leading-7 text-slate-600">{product.description}</p>
            <p className="mt-6 text-3xl font-black">₹{Number(product.price).toLocaleString("en-IN")}</p>
            <p className={`mt-2 text-sm font-semibold ${product.stock > 0 ? "text-green-700" : "text-red-600"}`}>{product.stock > 0 ? `${product.stock} available` : "Out of stock"}</p>
            {cartNotice && (
              <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm font-semibold ${cartNoticeType === "success" ? "border border-green-200 bg-green-50 text-green-800" : "border border-red-200 bg-red-50 text-red-700"}`}>
                {cartNotice}
                {cartNoticeType === "success" && (
                  <Link href="/cart" className="ml-2 underline  ">View cart</Link>
                )}
              </p>
            )}
            <div className="mt-7 flex gap-3">
              <button
                disabled={product.stock <= 0}
                onClick={async () => {
                  const result = await addToCart(product);
                  setCartNotice(result.message);
                  setCartNoticeType(result.ok ? "success" : "error");
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-6 py-3 font-bold text-white hover:bg-indigo-800 disabled:bg-slate-300"
              >
                <ShoppingCart size={18} /> Add to cart
              </button>
              <button
                onClick={async () => {
                  const result = await toggleWishlist(product);
                  setCartNotice(result.message);
                  setCartNoticeType(result.ok ? "success" : "error");
                }}
                aria-label={saved ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
                className={`grid w-12 place-items-center rounded-xl border ${saved ? "border-rose-200 bg-rose-50 text-rose-600" : "bg-white text-slate-500 hover:text-rose-600"}`}
              >
                <Heart size={20} fill={saved ? "currentColor" : "none"} />
              </button>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-3xl border bg-white p-5 shadow-sm md:p-8">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
            <div>
              <h2 className="text-2xl font-black">Customer reviews</h2>
              <p className="mt-1 text-sm text-slate-500">Reviews can only be submitted after a delivered purchase.</p>
            </div>
            {reviewSummary && (
              <p className="font-semibold text-amber-700">
                ★ {Number(reviewSummary.averageRating).toFixed(1)} / 5 · {reviewSummary.totalReviews} reviews
              </p>
            )}
          </div>

          {reviewError && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{reviewError}</p>}
          {reviewNotice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{reviewNotice}</p>}

          {authenticated ? (
            <form onSubmit={submitReview} className="mt-5 grid gap-3 md:grid-cols-[150px_1fr_auto]">
              <label className="text-sm font-semibold">
                Rating
                <select
                  value={reviewRating}
                  onChange={(event) => setReviewRating(event.target.value)}
                  className="mt-1 w-full rounded-lg border p-2.5"
                >
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>{rating} star{rating === 1 ? "" : "s"}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Your review
                <textarea
                  value={reviewComment}
                  onChange={(event) => setReviewComment(event.target.value)}
                  maxLength={1500}
                  rows={2}
                  placeholder="Share your experience (optional)"
                  className="mt-1 w-full resize-y rounded-lg border p-2.5 font-normal"
                />
              </label>
              <button
                disabled={submittingReview}
                className="self-end rounded-lg bg-indigo-700 px-4 py-2.5 font-bold text-white disabled:opacity-50"
              >
                {submittingReview ? "Submitting..." : "Submit review"}
              </button>
            </form>
          ) : (
            <p className="mt-5 text-sm text-slate-600">
              <Link href={`/login?next=${encodeURIComponent(`/products/${id}`)}`} className="font-semibold text-indigo-700 underline">Sign in</Link> to leave a review after purchase.
            </p>
          )}

          {reviewLoading ? (
            <p className="mt-6 text-sm text-slate-500">Loading reviews...</p>
          ) : reviewSummary?.reviews.length ? (
            <ul className="mt-6 divide-y">
              {reviewSummary.reviews.map((review) => (
                <li key={review._id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{review.customerId?.name || "Customer"} <span className="ml-2 text-xs font-medium text-emerald-700">Verified purchase</span></p>
                    <p className="text-sm font-bold text-amber-700">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</p>
                  </div>
                  {review.comment && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{review.comment}</p>}
                  <time className="mt-2 block text-xs text-slate-400">{new Date(review.createdAt).toLocaleDateString("en-IN")}</time>
                </li>
              ))}
            </ul>
          ) : (
            !reviewLoading && <p className="mt-6 text-sm text-slate-500">No reviews yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ProductDetailsPage() {
  return <Suspense fallback={<main className="min-h-screen grid place-items-center text-slate-600">Loading product page...</main>}><ProductDetailsContent /></Suspense>;
}