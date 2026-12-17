
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, ShoppingBag, ArrowLeft, RotateCcw, Send, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  productId?: string | { imageUrl?: string } | null;
}

interface Order {
  _id: string;
  orderNumber?: string;
  items: OrderItem[];
  total: number;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  createdAt?: string;
  updatedAt?: string;
  deliveredAt?: string;
  shipmentId?: string;
  statusHistory?: { status: string; note?: string; createdAt: string }[];
  returnRequest?: {
    status: 'requested' | 'approved' | 'rejected';
    reason: string;
    requestedAt: string;
    reviewedAt?: string;
    adminNote?: string;
    refund?: {
      status: 'pending' | 'completed';
      amount: number;
      method?: string;
      processedAt?: string;
    };
  };
}

const steps = ['pending', 'confirmed', 'packed', 'shipped', 'delivered'];

const money = (amount: number) =>
  `₹${Number(amount || 0).toLocaleString('en-IN')}`;
const returnWindowMs = 7 * 24 * 60 * 60 * 1000;

const title = (value: string) =>
  value.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function MyOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [returningOrderId, setReturningOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturnId, setSubmittingReturnId] = useState<string | null>(null);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');

    try {
      const data = await apiRequest<Order[]>('/orders/my');
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  async function cancelOrder(order: Order) {
    if (!window.confirm(`Cancel order ${order.orderNumber || order._id.slice(-8).toUpperCase()}?`)) {
      return;
    }

    setCancellingOrderId(order._id);
    setError('');
    try {
      const updated = await apiRequest<Order>(`/orders/${order._id}/cancel`, {
        method: 'PATCH',
      });
      setOrders(current =>
        current.map(item => item._id === updated._id ? updated : item),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order');
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function submitReturnRequest(order: Order) {
    const reason = returnReason.trim();
    if (reason.length < 5) {
      setError('Please enter a return reason with at least 5 characters.');
      return;
    }

    setSubmittingReturnId(order._id);
    setError('');
    try {
      const updated = await apiRequest<Order>(`/orders/${encodeURIComponent(order._id)}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setOrders(current => current.map(item => item._id === updated._id ? updated : item));
      setReturningOrderId(null);
      setReturnReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit return request');
    } finally {
      setSubmittingReturnId(null);
    }
  }

  useEffect(() => {
    void apiRequest<Order[]>('/orders/my')
      .then(data => {
        setOrders(Array.isArray(data) ? data : []);
        setError('');
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Unable to load orders');
      })
      .finally(() => setLoading(false));

    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadOrders(true);
      }
    };

    const timer = window.setInterval(refreshIfVisible, 5000);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [loadOrders]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Dashboard
        </Link>

        <div className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">
              Your Account
            </p>
            <h1 className="mt-1 text-3xl font-black">My Orders</h1>
            <p className="mt-1 text-slate-500">
              Track your orders. Status updates appear automatically every few seconds.
            </p>
          </div>

          <button
            onClick={() => void loadOrders()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2.5 font-semibold disabled:opacity-50"
          >
            <RefreshCw size={17} /> Refresh
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-slate-500">Loading orders...</div>
        ) : error && orders.length === 0 ? null : orders.length === 0 ? (
          <div className="rounded-2xl border bg-white px-6 py-16 text-center">
            <ShoppingBag className="mx-auto text-slate-300" size={44} />
            <h2 className="mt-4 text-xl font-bold">No orders yet</h2>
            <p className="mt-2 text-slate-500">
              Your placed orders will appear here.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map(order => {
              const status = (order.status || 'pending').toLowerCase();
              const currentStep = steps.indexOf(status);

              return (
                <article key={order._id} className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                    <div>
                      <p className="font-bold">
                        Order #{order.orderNumber || order._id.slice(-8).toUpperCase()}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {order.createdAt
                          ? new Date(order.createdAt).toLocaleString('en-IN')
                          : 'Date unavailable'}
                      </p>
                    </div>

                    <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-bold capitalize text-indigo-800">
                      {title(status)}
                    </span>
                  </div>

                  {status === 'cancelled' ? (
                    <p className="my-5 rounded-xl bg-red-50 p-4 font-semibold text-red-700">
                      This order has been cancelled.
                    </p>
                  ) : (
                    <div className="my-6">
                      <p className="mb-4 font-bold">Delivery progress</p>
                      <div className="grid grid-cols-5 gap-2">
                        {steps.map((step, index) => (
                          <div key={step} className="text-center">
                            <div className={`mb-2 h-2 rounded-full ${
                              currentStep >= index ? 'bg-emerald-500' : 'bg-slate-200'
                            }`} />
                            <span className={`text-xs ${
                              currentStep >= index
                                ? 'font-bold text-emerald-700'
                                : 'text-slate-400'
                            }`}>
                              {title(step)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(status === 'shipped' || status === 'delivered') && (
                    <div className="mb-5 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
                      <p className="font-bold text-indigo-900">Shipment tracking</p>
                      <p className="mt-1 text-sm text-indigo-800">
                        {order.shipmentId ? `Shipment ID: ${order.shipmentId}` : 'Tracking ID will appear here when the store adds it.'}
                      </p>
                    </div>
                  )}
                  {!!order.statusHistory?.length && (
                    <ol className="mb-5 space-y-2 border-l-2 border-slate-200 pl-4">
                      {[...order.statusHistory].reverse().map((event, index) => (
                        <li key={`${event.createdAt}-${index}`}>
                          <p className="text-sm font-semibold">{title(event.status)}{event.note ? ` · ${event.note}` : ''}</p>
                          <time className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleString('en-IN')}</time>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="divide-y">
                    {(order.items || []).map((item, index) => (
                      <div key={`${order._id}-${index}`} className="flex items-center gap-3 py-3 text-sm">
                        {item.imageUrl || (typeof item.productId === 'object' && item.productId?.imageUrl) ? (
                          <img
                            src={item.imageUrl || (typeof item.productId === 'object' ? item.productId?.imageUrl : undefined)}
                            alt={item.name}
                            className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 object-contain p-1"
                          />
                        ) : (
                          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                            <ShoppingBag size={24} />
                          </div>
                        )}
                        <span className="min-w-0 flex-1">{item.name} × {item.quantity}</span>
                        <span className="shrink-0 font-semibold">
                          {money(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.returnRequest ? (
                    <section className="my-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-slate-900">Return request</p>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold capitalize text-indigo-800">
                          {title(order.returnRequest.status)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-700">{order.returnRequest.reason}</p>
                      {order.returnRequest.adminNote && (
                        <p className="mt-2 text-sm text-slate-600">Admin note: {order.returnRequest.adminNote}</p>
                      )}
                      {order.returnRequest.status === 'approved' && (
                        <p className="mt-2 text-sm font-medium text-emerald-800">
                          {order.returnRequest.refund?.status === 'completed'
                            ? `Manual refund of ${money(order.returnRequest.refund.amount)} recorded${order.returnRequest.refund.processedAt ? ` on ${new Date(order.returnRequest.refund.processedAt).toLocaleDateString('en-IN')}` : ''}.`
                            : 'Return approved. Your refund is awaiting manual processing.'}
                        </p>
                      )}
                    </section>
                  ) : status === 'delivered' && (() => {
                    const deliveredAt = order.deliveredAt || order.updatedAt || order.createdAt;
                    const elapsed = deliveredAt ? Date.now() - new Date(deliveredAt).getTime() : Number.NaN;
                    const withinReturnWindow = Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= returnWindowMs;
                    return withinReturnWindow ? (
                      returningOrderId === order._id ? (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void submitReturnRequest(order);
                          }}
                          className="my-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4"
                        >
                          <label className="block text-sm font-semibold text-slate-800">
                            Why are you returning this order?
                            <textarea
                              required
                              minLength={5}
                              maxLength={1000}
                              rows={3}
                              value={returnReason}
                              onChange={(event) => setReturnReason(event.target.value)}
                              className="mt-2 w-full rounded-lg border bg-white p-3 font-normal outline-none focus:border-indigo-500"
                              placeholder="Describe the reason for your return"
                            />
                          </label>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={submittingReturnId === order._id}
                              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                            >
                              <Send size={15} />
                              {submittingReturnId === order._id ? 'Submitting...' : 'Submit return request'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReturningOrderId(null);
                                setReturnReason('');
                              }}
                              className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
                          <div>
                            <p className="font-bold text-slate-900">Need to return this order?</p>
                            <p className="mt-1 text-sm text-slate-600">Submit a request within 7 days of delivery. The admin will review it.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReturningOrderId(order._id);
                              setReturnReason('');
                              setError('');
                            }}
                            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                          >
                            <RotateCcw size={16} /> Request return
                          </button>
                        </div>
                      )
                    ) : (
                      <p className="my-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                        The 7-day return window has ended.
                      </p>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <div className="space-y-1 text-sm text-slate-600">
                      <p>Payment: <strong className="text-slate-900">{title(order.paymentMethod || 'COD')}</strong></p>
                      <p>Payment status: <strong className="text-slate-900">{title(order.paymentStatus || 'pending')}</strong></p>
                    </div>
                    <div className="flex items-center gap-4">
                      {(status === 'pending' || status === 'confirmed') && (
                        <button
                          onClick={() => void cancelOrder(order)}
                          disabled={cancellingOrderId === order._id}
                          className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <X size={16} />
                          {cancellingOrderId === order._id ? 'Cancelling...' : 'Cancel order'}
                        </button>
                      )}
                      <p className="text-lg font-black">{money(order.total)}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
