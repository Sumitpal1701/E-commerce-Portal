"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearCart, getCartSubtotal, loadCart } from "@/lib/cart";
import { apiRequest } from "@/lib/api";

const PENDING_CHECKOUT_ADDRESS_KEY = "pending_checkout_page_address";
const CHECKOUT_IDEMPOTENCY_KEY = "pending_checkout_idempotency_key";

interface CouponPreview {
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  discountAmount: number;
}

export default function CheckoutPage() {
  const router = useRouter();
  const [address, setAddress] = useState({
    fullName: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponPreview, setCouponPreview] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  async function applyCoupon() {
    setCheckingCoupon(true);
    setCouponError("");
    setCouponPreview(null);
    try {
      await loadCart();
      const subtotal = getCartSubtotal();
      if (subtotal <= 0) throw new Error("Your cart is empty.");
      const preview = await apiRequest<CouponPreview>("/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code: couponCode.trim(), subtotal }),
      });
      setCouponPreview(preview);
    } catch (cause) {
      setCouponError(cause instanceof Error ? cause.message : "Unable to validate coupon.");
    } finally {
      setCheckingCoupon(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const savedAddress = sessionStorage.getItem(PENDING_CHECKOUT_ADDRESS_KEY);
      if (!savedAddress) return;
      try {
        setAddress(JSON.parse(savedAddress));
        sessionStorage.removeItem(PENDING_CHECKOUT_ADDRESS_KEY);
      } catch {
        sessionStorage.removeItem(PENDING_CHECKOUT_ADDRESS_KEY);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (!sessionStorage.getItem("accessToken")) {
        sessionStorage.setItem(PENDING_CHECKOUT_ADDRESS_KEY, JSON.stringify(address));
        router.push("/login?next=%2Fcheckout");
        return;
      }

      const savedIdempotencyKey = sessionStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY);
      const cart = await loadCart();
      if (!cart.length && !savedIdempotencyKey) throw new Error("Cart is empty");

      const idempotencyKey = savedIdempotencyKey ?? crypto.randomUUID();
      sessionStorage.setItem(CHECKOUT_IDEMPOTENCY_KEY, idempotencyKey);
      await apiRequest("/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey,
          items: cart.map(item => ({
            productId: item.product._id,
            quantity: item.quantity,
          })),
          shippingAddress: address,
          ...(couponPreview && couponPreview.code === couponCode.trim().toUpperCase()
            ? { couponCode: couponPreview.code }
            : {}),
        }),
      });

      sessionStorage.removeItem(PENDING_CHECKOUT_ADDRESS_KEY);
      sessionStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
      clearCart();
      router.push("/dashboard/my-orders");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-xl rounded-2xl border bg-white p-6">
        <Link href="/cart" className="text-blue-600">← Cart</Link>
        <h1 className="my-5 text-3xl font-black">Checkout</h1>
        <p className="mb-4 text-sm text-slate-500">
          Cash on Delivery is enabled. Online payment needs payment-provider credentials and server-side verification.
        </p>
        <form onSubmit={submit} className="space-y-3">
          {Object.entries(address).map(([field, value]) => (
            <input
              key={field}
              required
              value={value}
              placeholder={field === "fullName" ? "Full name" : field[0].toUpperCase() + field.slice(1)}
              onChange={event => setAddress({ ...address, [field]: event.target.value })}
              className="w-full rounded-lg border p-3"
            />
          ))}
          <div className="rounded-xl border bg-slate-50 p-4">
            <label htmlFor="coupon-code" className="block text-sm font-semibold">Coupon code</label>
            <div className="mt-2 flex gap-2">
              <input
                id="coupon-code"
                value={couponCode}
                onChange={(event) => {
                  setCouponCode(event.target.value);
                  setCouponPreview(null);
                  setCouponError("");
                }}
                maxLength={40}
                placeholder="Enter coupon code"
                className="min-w-0 flex-1 rounded-lg border bg-white p-3 uppercase"
              />
              <button type="button" onClick={() => void applyCoupon()} disabled={checkingCoupon || !couponCode.trim()} className="rounded-lg border bg-white px-4 font-semibold disabled:opacity-50">
                {checkingCoupon ? "Checking..." : "Apply"}
              </button>
            </div>
            {couponError && <p role="alert" className="mt-2 text-sm text-rose-700">{couponError}</p>}
            {couponPreview && <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">{couponPreview.code} applied — ₹{couponPreview.discountAmount.toLocaleString("en-IN")} off. The discount is verified again at checkout.</p>}
          </div>
          {error && <p role="alert" className="rounded bg-rose-50 p-3 text-rose-700">{error}</p>}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 p-3 font-bold text-white disabled:opacity-50"
          >
            {busy ? "Placing order..." : "Place COD order"}
          </button>
        </form>
      </div>
    </main>
  );
}
