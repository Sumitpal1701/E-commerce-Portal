"use client";

import { Suspense } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Package } from "lucide-react";
import { apiRequest } from "@/lib/api";

interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  productId?: string | { imageUrl?: string } | null;
}

interface ShippingAddress {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface OrderDetails {
  _id: string;
  orderNumber: string;
  customerId?: { name?: string; email?: string } | null;
  items: OrderItem[];
  shippingAddress?: ShippingAddress;
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod?: string;
  paymentStatus?: string;
  status: string;
  shipmentId?: string;
  statusHistory?: { status: string; note?: string; createdAt: string }[];
  createdAt?: string;
}

const money = (amount: number) => `₹${Number(amount || 0).toLocaleString("en-IN")}`;

function getPaymentStatusLabel(order: Pick<OrderDetails, "status" | "paymentStatus" | "paymentMethod">) {
  const paymentStatus = (order.paymentStatus || "pending").toLowerCase();
  if (paymentStatus !== "pending") return paymentStatus;
  if (order.status === "cancelled") return "not collected";
  if (order.status === "delivered" && (order.paymentMethod || "COD").toLowerCase() === "cod") {
    return "paid on delivery";
  }
  return paymentStatus;
}

export default function AdminOrderDetailsPage() {
  return (
    <Suspense fallback={<p className="py-16 text-center text-slate-500">Loading order details...</p>}>
      <AdminOrderDetailsRoute />
    </Suspense>
  );
}

function AdminOrderDetailsRoute() {
  const { id } = useParams<{ id: string }>();
  return <AdminOrderDetailsContent key={id} id={id} />;
}

function AdminOrderDetailsContent({ id }: { id: string }) {
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shipmentId, setShipmentId] = useState("");
  const [savingShipment, setSavingShipment] = useState(false);
  const [shipmentMessage, setShipmentMessage] = useState("");

  useEffect(() => {
    let active = true;
    void apiRequest<OrderDetails>(`/admin/orders/${encodeURIComponent(id)}`)
      .then((data) => {
        if (active) {
          setOrder(data);
          setShipmentId(data.shipmentId || "");
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load order details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  async function saveShipmentId() {
    setSavingShipment(true);
    setShipmentMessage("");
    try {
      const updated = await apiRequest<OrderDetails>(`/admin/orders/${encodeURIComponent(id)}/shipment`, {
        method: "PATCH",
        body: JSON.stringify({ shipmentId }),
      });
      setOrder(updated);
      setShipmentId(updated.shipmentId || "");
      setShipmentMessage("Shipment ID saved.");
    } catch (cause) {
      setShipmentMessage(cause instanceof Error ? cause.message : "Unable to save shipment ID.");
    } finally {
      setSavingShipment(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Dashboard
        </Link>

        {loading ? (
          <p className="py-16 text-center text-slate-500">Loading order details...</p>
        ) : error ? (
          <div role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-rose-700">
            {error}
            <Link href="/dashboard" className="ml-2 font-semibold underline">Back to dashboard</Link>
          </div>
        ) : order ? (
          <>
            <header className="mb-6 mt-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Order details</p>
                <h1 className="mt-1 text-3xl font-black">#{order.orderNumber}</h1>
                <p className="mt-1 text-sm text-slate-500">
                  {order.createdAt ? new Date(order.createdAt).toLocaleString("en-IN") : "Date unavailable"}
                </p>
              </div>
              <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-sm font-bold capitalize text-indigo-800">
                Order status: {order.status}
              </span>
            </header>

            <div className="grid gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(250px,1fr)]">
              <section className="rounded-2xl border bg-white p-5 shadow-sm">
                <h2 className="font-bold">Products ordered</h2>
                <div className="mt-3 divide-y">
                  {order.items.map((item, index) => {
                    const imageUrl = item.imageUrl
                      || (typeof item.productId === "object" ? item.productId?.imageUrl : undefined);
                    return (
                      <div key={`${order._id}-${index}`} className="flex items-center gap-3 py-4">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={item.name}
                            className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 object-contain p-1"
                          />
                        ) : (
                          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                            <Package size={24} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{item.name}</p>
                          <p className="text-sm text-slate-500">Qty: {item.quantity} · {money(item.price)} each</p>
                        </div>
                        <p className="shrink-0 font-bold">{money(item.price * item.quantity)}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-2 border-t pt-4 text-sm">
                  <div className="flex justify-between"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
                  <div className="flex justify-between"><span>Shipping</span><span>{order.shipping ? money(order.shipping) : "Free"}</span></div>
                  <div className="flex justify-between pt-2 text-base font-black"><span>Total</span><span>{money(order.total)}</span></div>
                </div>
              </section>

              <div className="space-y-5">
                <section className="rounded-2xl border bg-white p-5 shadow-sm">
                  <h2 className="font-bold">Customer</h2>
                  <p className="mt-3 font-medium">{order.customerId?.name || "Customer"}</p>
                  <p className="text-sm text-slate-500">{order.customerId?.email || "Email unavailable"}</p>
                </section>

                <section className="rounded-2xl border bg-white p-5 shadow-sm">
                  <h2 className="font-bold">Payment</h2>
                  <p className="mt-3 text-sm">
                    Method: <span className="font-semibold">{order.paymentMethod || "COD"}</span>
                  </p>
                  <p className="mt-1 text-sm">
                    Payment status: <span className="font-semibold capitalize">{getPaymentStatusLabel(order)}</span>
                  </p>
                </section>

                {order.status === "shipped" && (
                  <section className="rounded-2xl border bg-white p-5 shadow-sm">
                    <h2 className="font-bold">Shipment tracking</h2>
                    <label className="mt-3 block text-sm font-medium" htmlFor="shipment-id">Shipment ID</label>
                    <input
                      id="shipment-id"
                      value={shipmentId}
                      maxLength={120}
                      onChange={(event) => setShipmentId(event.target.value)}
                      className="mt-1 w-full rounded-lg border px-3 py-2"
                    />
                    {shipmentMessage && <p role="status" className="mt-2 text-sm text-slate-600">{shipmentMessage}</p>}
                    <button
                      type="button"
                      onClick={() => void saveShipmentId()}
                      disabled={savingShipment || shipmentId.trim().length < 2}
                      className="mt-3 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {savingShipment ? "Saving..." : "Save tracking ID"}
                    </button>
                  </section>
                )}

                {!!order.statusHistory?.length && (
                  <section className="rounded-2xl border bg-white p-5 shadow-sm">
                    <h2 className="font-bold">Order timeline</h2>
                    <ol className="mt-3 space-y-3">
                      {[...order.statusHistory].reverse().map((event, index) => (
                        <li key={`${event.createdAt}-${index}`} className="border-l-2 border-indigo-200 pl-3">
                          <p className="text-sm font-semibold capitalize">{event.status}</p>
                          {event.note && <p className="text-sm text-slate-600">{event.note}</p>}
                          <time className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleString("en-IN")}</time>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {order.shippingAddress && (
                  <section className="rounded-2xl border bg-white p-5 shadow-sm">
                    <h2 className="font-bold">Delivery address</h2>
                    <p className="mt-3 text-sm font-medium">{order.shippingAddress.fullName}</p>
                    <p className="text-sm text-slate-600">{order.shippingAddress.address}</p>
                    <p className="text-sm text-slate-600">
                      {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{order.shippingAddress.phone}</p>
                  </section>
                )}
              </div>
            </div>

            <Link href="/dashboard" className="mt-6 inline-flex rounded-xl border bg-white px-4 py-2.5 font-semibold hover:bg-slate-50">
              Back to dashboard
            </Link>
          </>
        ) : null}
      </div>
    </main>
  );
}
