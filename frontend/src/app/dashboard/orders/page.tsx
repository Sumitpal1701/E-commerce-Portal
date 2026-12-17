"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Package, RotateCcw, X } from "lucide-react";
import { apiRequest } from "@/lib/api";

interface OrderItem {
  name: string;
  quantity: number;
  imageUrl?: string;
  productId?: string | { imageUrl?: string } | null;
}

interface Order {
  _id: string;
  orderNumber: string;
  customerId?: { name?: string; email?: string } | null;
  items: OrderItem[];
  total: number;
  createdAt?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  status: string;
}

interface ReturnOrder extends Order {
  customerId?: { name?: string; email?: string } | null;
  returnRequest?: {
    status: "requested" | "approved" | "rejected";
    reason: string;
    requestedAt: string;
    reviewedAt?: string;
    adminNote?: string;
    refund?: {
      status: "pending" | "completed";
      amount: number;
      method?: "cash" | "bank_transfer" | "upi" | "other";
      reference?: string;
      adminNote?: string;
      processedAt?: string;
    };
  };
}

const statuses = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export default function OrdersPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center text-slate-500">Loading orders...</main>}>
      <OrdersContent />
    </Suspense>
  );
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const requestedStatus = searchParams.get("status");
  const statusFilter = requestedStatus === "delivered" || requestedStatus === "in-progress"
    ? requestedStatus
    : "all";
  const [rows, setRows] = useState<Order[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnOrder[]>([]);
  const [reviewingReturnId, setReviewingReturnId] = useState<string | null>(null);
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundMethod, setRefundMethod] = useState<"cash" | "bank_transfer" | "upi" | "other">("bank_transfer");
  const [refundReference, setRefundReference] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [savingRefundId, setSavingRefundId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const filteredRows = rows.filter((order) => {
    if (statusFilter === "delivered") return order.status === "delivered";
    if (statusFilter === "in-progress") {
      return ["pending", "confirmed", "packed", "shipped"].includes(order.status);
    }
    return true;
  });

  async function load() {
    setRows(await apiRequest<Order[]>("/orders"));
  }

  async function loadReturnRequests() {
    const data = await apiRequest<ReturnOrder[]>("/admin/returns");
    setReturnRequests(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    // Load the current orders after the browser session is available.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
      .then(loadReturnRequests)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load orders"));
  }, []);

  async function updateStatus(id: string, value: string) {
    try {
      await apiRequest(`/orders/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: value }),
      });
      setError("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Update failed");
    }
  }

  async function reviewReturnRequest(order: ReturnOrder, status: "approved" | "rejected") {
    setReviewingReturnId(order._id);
    setError("");
    try {
      const updated = await apiRequest<ReturnOrder>(`/admin/orders/${encodeURIComponent(order._id)}/return`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setReturnRequests((current) => current.map((item) => item._id === updated._id ? updated : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update return request");
    } finally {
      setReviewingReturnId(null);
    }
  }

  async function recordManualRefund(event: FormEvent<HTMLFormElement>, order: ReturnOrder) {
    event.preventDefault();
    setSavingRefundId(order._id);
    setError("");
    try {
      const updated = await apiRequest<ReturnOrder>(`/admin/orders/${encodeURIComponent(order._id)}/refund`, {
        method: "PATCH",
        body: JSON.stringify({
          method: refundMethod,
          reference: refundReference.trim(),
          adminNote: refundNote.trim(),
        }),
      });
      setReturnRequests((current) => current.map((item) => item._id === updated._id ? updated : item));
      setRefundOrderId(null);
      setRefundReference("");
      setRefundNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record manual refund");
    } finally {
      setSavingRefundId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="text-blue-600">&larr; Dashboard</Link>
        <div className="my-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-black">
            {statusFilter === "delivered" ? "Delivered orders" : statusFilter === "in-progress" ? "In-progress orders" : "Orders"}
          </h1>
          {statusFilter !== "all" && (
            <Link href="/dashboard/orders" className="rounded-lg border bg-white px-4 py-2 font-semibold text-indigo-700 hover:bg-indigo-50">
              Show all orders
            </Link>
          )}
        </div>
        {error && <p className="mb-4 rounded bg-rose-50 p-3 text-rose-700">{error}</p>}

        <section className="mb-8 rounded-2xl border bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b p-5">
            <RotateCcw className="text-indigo-600" size={20} />
            <h2 className="text-lg font-bold">Return requests</h2>
          </div>
          {returnRequests.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No return requests yet.</p>
          ) : (
            <div className="divide-y">
              {returnRequests.map((order) => {
                const request = order.returnRequest;
                if (!request) return null;
                return (
                  <article key={order._id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold">{order.orderNumber}</h3>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                          request.status === "requested"
                            ? "bg-amber-100 text-amber-800"
                            : request.status === "approved"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                        }`}>
                          {request.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {order.customerId?.name || "Customer"} · {order.customerId?.email || "Email unavailable"}
                      </p>
                      <p className="mt-3 text-sm text-slate-800"><strong>Reason:</strong> {request.reason}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Requested {new Date(request.requestedAt).toLocaleString("en-IN")}
                      </p>
                      {request.adminNote && <p className="mt-2 text-sm text-slate-600">Admin note: {request.adminNote}</p>}
                      {request.status === "approved" && (
                        <div className="mt-2">
                          <p className="text-sm font-medium text-emerald-800">
                            Refund: {request.refund?.status === "completed" ? "Recorded as refunded" : "Awaiting manual processing"}
                            {request.refund && ` · ₹${Number(request.refund.amount).toLocaleString("en-IN")}`}
                          </p>
                          {request.refund?.status === "completed" && (
                            <p className="mt-1 text-xs text-slate-600">
                              {request.refund.method?.replace("_", " ")} · {request.refund.processedAt ? new Date(request.refund.processedAt).toLocaleString("en-IN") : "Date unavailable"}
                              {request.refund.reference ? ` · Ref: ${request.refund.reference}` : ""}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">₹{Number(order.total).toLocaleString("en-IN")}</span>
                      {request.status === "requested" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void reviewReturnRequest(order, "approved")}
                            disabled={reviewingReturnId === order._id}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <Check size={15} /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void reviewReturnRequest(order, "rejected")}
                            disabled={reviewingReturnId === order._id}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <X size={15} /> Reject
                          </button>
                        </>
                      )}
                    </div>
                    {request.status === "approved" && request.refund?.status !== "completed" && (
                      <div className="basis-full">
                        {refundOrderId === order._id ? (
                          <form onSubmit={(event) => void recordManualRefund(event, order)} className="mt-2 grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:grid-cols-2">
                            <p className="sm:col-span-2 text-sm text-emerald-900">
                              Record this only after you have manually returned the funds. This does not initiate a bank/UPI transfer.
                            </p>
                            <label className="space-y-1 text-sm font-semibold">Refund method
                              <select value={refundMethod} onChange={(event) => setRefundMethod(event.target.value as typeof refundMethod)} className="w-full rounded-lg border bg-white px-3 py-2">
                                <option value="bank_transfer">Bank transfer</option>
                                <option value="upi">UPI</option>
                                <option value="cash">Cash</option>
                                <option value="other">Other</option>
                              </select>
                            </label>
                            <label className="space-y-1 text-sm font-semibold">
                              Reference {refundMethod === "upi" || refundMethod === "bank_transfer" ? "(required)" : "(optional)"}
                              <input required={refundMethod === "upi" || refundMethod === "bank_transfer"} maxLength={120} value={refundReference} onChange={(event) => setRefundReference(event.target.value)} className="w-full rounded-lg border bg-white px-3 py-2" />
                            </label>
                            <label className="space-y-1 text-sm font-semibold sm:col-span-2">Admin note (optional)
                              <input maxLength={1000} value={refundNote} onChange={(event) => setRefundNote(event.target.value)} className="w-full rounded-lg border bg-white px-3 py-2" />
                            </label>
                            <div className="flex gap-2 sm:col-span-2">
                              <button type="submit" disabled={savingRefundId === order._id} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                                {savingRefundId === order._id ? "Saving..." : `Record ₹${Number(order.total).toLocaleString("en-IN")} refund`}
                              </button>
                              <button type="button" onClick={() => setRefundOrderId(null)} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">Cancel</button>
                            </div>
                          </form>
                        ) : (
                          <button type="button" onClick={() => setRefundOrderId(order._id)} className="mt-2 rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
                            Record manual refund
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-3">
          {filteredRows.map((order) => (
            <article key={order._id} className="rounded-2xl border bg-white p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <b>{order.orderNumber}</b>
                  <p className="text-sm text-slate-500">
                    {order.customerId?.name} | {order.customerId?.email}
                  </p>
                </div>
                <b>₹{Number(order.total).toLocaleString("en-IN")}</b>
              </div>

              <div className="my-3 divide-y">
                {order.items?.map((item, index) => {
                  const imageUrl = item.imageUrl
                    || (typeof item.productId === "object" ? item.productId?.imageUrl : undefined);
                  return (
                    <div key={`${order._id}-${index}`} className="flex items-center gap-3 py-2 text-sm">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={item.name}
                          className="h-14 w-14 shrink-0 rounded-lg bg-slate-100 object-contain p-1"
                        />
                      ) : (
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                          <Package size={22} />
                        </span>
                      )}
                      <span>{item.name} × {item.quantity}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span>Placed: {order.createdAt ? new Date(order.createdAt).toLocaleString() : "—"}</span>
                <span>Payment: {order.paymentMethod} / {order.paymentStatus}</span>
                <label className="ml-auto">
                  Status
                  <select
                    className="ml-2 rounded-lg border p-2"
                    value={order.status}
                    onChange={(event) => void updateStatus(order._id, event.target.value)}
                  >
                    {statuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
              </div>
            </article>
          ))}
          {!filteredRows.length && !error && (
            <p className="rounded-xl bg-white p-8 text-center">
              {statusFilter === "delivered"
                ? "No delivered orders found."
                : statusFilter === "in-progress"
                  ? "No in-progress orders found."
                  : "No orders have been placed yet."}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
