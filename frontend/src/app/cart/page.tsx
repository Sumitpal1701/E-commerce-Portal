"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { clearCart, getCart, loadCart, removeFromCart, updateCartQuantity, type CartItem } from "@/lib/cart";
import { apiRequest } from "@/lib/api";

interface ShippingAddress {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

const PENDING_CHECKOUT_ADDRESS_KEY = "pending_checkout_address";

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [cartError, setCartError] = useState("");
  const [address, setAddress] = useState<ShippingAddress>({
    fullName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  });

  const refresh = useCallback(() => {
    setItems(getCart());
  }, []);
  useEffect(() => {
    let active = true;
    const initialRefresh = window.setTimeout(() => {
      const savedAddress = sessionStorage.getItem(PENDING_CHECKOUT_ADDRESS_KEY);
      if (savedAddress) {
        try {
          setAddress(JSON.parse(savedAddress) as ShippingAddress);
        } catch {
          sessionStorage.removeItem(PENDING_CHECKOUT_ADDRESS_KEY);
        }
      }
      void loadCart()
        .then((savedItems) => {
          if (active) {
            setItems(savedItems);
            setCartError("");
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setItems(getCart());
            setCartError(cause instanceof Error ? cause.message : "Unable to load your saved cart.");
          }
        })
        .finally(() => {
          if (active) setReady(true);
        });
    }, 0);
    window.addEventListener("cart-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      active = false;
      window.clearTimeout(initialRefresh);
      window.removeEventListener("cart-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  async function changeQuantity(productId: string, quantity: number) {
    try {
      await updateCartQuantity(productId, quantity);
      setCartError("");
      refresh();
    } catch (cause) {
      setCartError(cause instanceof Error ? cause.message : "Unable to update your saved cart.");
    }
  }

  async function removeItem(productId: string) {
    try {
      await removeFromCart(productId);
      setCartError("");
      refresh();
    } catch (cause) {
      setCartError(cause instanceof Error ? cause.message : "Unable to update your saved cart.");
    }
  }

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCheckoutError("");
    setPlacingOrder(true);

    try {
      if (!sessionStorage.getItem("accessToken")) {
        sessionStorage.setItem(PENDING_CHECKOUT_ADDRESS_KEY, JSON.stringify(address));
        router.push("/login?next=%2Fcart");
        return;
      }

      await apiRequest("/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: items.map(({ product, quantity }) => ({
            productId: product._id,
            quantity,
          })),
          shippingAddress: { fullName: address.fullName, phone: address.phone, address: [address.addressLine1, address.addressLine2].filter(Boolean).join(", "), city: address.city, state: address.state, pincode: address.postalCode, country: address.country },
        }),
      });
      sessionStorage.removeItem(PENDING_CHECKOUT_ADDRESS_KEY);
      clearCart();
      router.push("/dashboard/my-orders");
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Unable to place your order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  if (!ready) return <main className="grid min-h-screen place-items-center text-slate-500">Loading cart...</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link href="/products" className="inline-flex items-center gap-2 font-semibold text-indigo-700"><ArrowLeft size={18}/> Continue shopping</Link>
        <h1 className="mb-7 mt-5 text-3xl font-black">Your Shopping Cart</h1>
        {cartError && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{cartError}</p>}
        {items.length === 0 ? (
          <div className="rounded-2xl border bg-white px-6 py-16 text-center">
            <ShoppingBag className="mx-auto text-slate-300" size={48}/>
            <h2 className="mt-4 text-xl font-bold">Your cart is empty</h2>
            <p className="mt-2 text-slate-500">Add a product to get started.</p>
            <Link href="/products" className="mt-6 inline-flex rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white">Browse products</Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <section className="space-y-3">
              {items.map(({ product, quantity }) => (
                <article key={product._id} className="flex flex-wrap items-center gap-4 rounded-2xl border bg-white p-4">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
                    {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full w-full object-contain"/> : <span className="text-4xl">ðŸ“¦</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${product._id}`} className="font-bold hover:text-indigo-700">{product.name}</Link>
                    <p className="mt-1 text-sm text-slate-500">₹{product.price.toLocaleString("en-IN")} each  |  {product.stock} in stock</p>
                    <p className="mt-1 font-bold">₹{(product.price * quantity).toLocaleString("en-IN")}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button aria-label="Decrease quantity" onClick={() => void changeQuantity(product._id, quantity - 1)} disabled={quantity <= 1} className="rounded-lg border p-2 disabled:opacity-30"><Minus size={16}/></button>
                    <span className="min-w-6 text-center font-bold">{quantity}</span>
                    <button aria-label="Increase quantity" onClick={() => void changeQuantity(product._id, quantity + 1)} disabled={quantity >= product.stock} className="rounded-lg border p-2 disabled:opacity-30"><Plus size={16}/></button>
                    <button aria-label="Remove product" onClick={() => void removeItem(product._id)} className="ml-2 rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={18}/></button>
                  </div>
                </article>
              ))}
            </section>
            <aside className="h-fit rounded-2xl border bg-white p-5">
              <h2 className="text-lg font-bold">Order Summary</h2>
              <div className="mt-5 flex justify-between text-slate-600"><span>Items ({items.reduce((n, item) => n + item.quantity, 0)})</span><span>₹{subtotal.toLocaleString("en-IN")}</span></div>
              <div className="mt-3 flex justify-between text-slate-600"><span>Shipping</span><span>Free</span></div>
              <div className="my-5 border-t"/>
              <div className="flex justify-between text-lg font-black"><span>Total</span><span>₹{subtotal.toLocaleString("en-IN")}</span></div>
              <form onSubmit={placeOrder} className="mt-6 space-y-3">
                <h3 className="font-bold">Delivery details</h3>
                <input required minLength={2} maxLength={60} value={address.fullName} onChange={(event) => setAddress({ ...address, fullName: event.target.value })} placeholder="Full name" autoComplete="name" className="w-full rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                <input required minLength={7} maxLength={20} value={address.phone} onChange={(event) => setAddress({ ...address, phone: event.target.value })} placeholder="Phone number" autoComplete="tel" className="w-full rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                <input required minLength={3} maxLength={150} value={address.addressLine1} onChange={(event) => setAddress({ ...address, addressLine1: event.target.value })} placeholder="Address" autoComplete="address-line1" className="w-full rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                <input maxLength={150} value={address.addressLine2} onChange={(event) => setAddress({ ...address, addressLine2: event.target.value })} placeholder="Apartment, landmark (optional)" autoComplete="address-line2" className="w-full rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                <div className="grid grid-cols-2 gap-3">
                  <input required minLength={2} maxLength={80} value={address.city} onChange={(event) => setAddress({ ...address, city: event.target.value })} placeholder="City" autoComplete="address-level2" className="min-w-0 rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                  <input required minLength={2} maxLength={80} value={address.state} onChange={(event) => setAddress({ ...address, state: event.target.value })} placeholder="State" autoComplete="address-level1" className="min-w-0 rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input required minLength={3} maxLength={20} value={address.postalCode} onChange={(event) => setAddress({ ...address, postalCode: event.target.value })} placeholder="PIN code" autoComplete="postal-code" className="min-w-0 rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                  <input required minLength={2} maxLength={60} value={address.country} onChange={(event) => setAddress({ ...address, country: event.target.value })} placeholder="Country" autoComplete="country-name" className="min-w-0 rounded-lg border px-3 py-2.5 outline-none focus:border-indigo-500"/>
                </div>
                {checkoutError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{checkoutError}</p>}
                <button disabled={placingOrder || items.length === 0} className="w-full rounded-xl bg-indigo-700 px-4 py-3 font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-300">
                  {placingOrder ? "Placing order..." : "Place order  |  Cash on delivery"}
                </button>
                <p className="text-xs text-slate-500">Pay in cash when your order is delivered.</p>
              </form>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}


