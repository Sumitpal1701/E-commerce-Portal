'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw, ShoppingBag } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { User } from '@/lib/auth';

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
  customerId?: { name?: string; email?: string } | string;
  items: OrderItem[];
  total: number;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  createdAt: string;
}

const steps = ['pending', 'confirmed', 'packed', 'shipped', 'delivered'];

const transitions: Record<string, string[]> = {
  pending: ['confirmed', 'packed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const money = (amount: number) =>
  `₹${Number(amount || 0).toLocaleString('en-IN')}`;

const statusStyle: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-blue-100 text-blue-800',
  packed: 'bg-violet-100 text-violet-800',
  shipped: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-800',
};

const label = (value?: string) =>
  (value || 'Unknown').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

function subscribeToUser(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getUserSnapshot() {
  return window.sessionStorage.getItem('user') || '';
}

function getServerUserSnapshot() {
  return null;
}

export default function OrdersPage() {
  const router = useRouter();
  const userSnapshot = useSyncExternalStore(
    subscribeToUser,
    getUserSnapshot,
    getServerUserSnapshot,
  );
  const user = useMemo(() => {
    if (!userSnapshot) return null;
    try {
      return JSON.parse(userSnapshot) as User;
    } catch {
      return null;
    }
  }, [userSnapshot]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState('');

  useEffect(() => {
    const token = sessionStorage.getItem('accessToken');
    if (!token) {
      router.replace('/login');
      return;
    }

    if (userSnapshot === null) return;
    if (!user) {
      sessionStorage.clear();
      router.replace('/login');
    }
  }, [router, user, userSnapshot]);

  const loadOrders = useCallback(async () => {
    if (!user) return;

    try {
      const endpoint = user.role === 'admin' ? '/orders' : '/orders/my';
      const data = await apiRequest<Order[]>(endpoint);
      setOrders(Array.isArray(data) ? data : []);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const endpoint = user.role === 'admin' ? '/orders' : '/orders/my';
    void apiRequest<Order[]>(endpoint)
      .then(data => {
        setOrders(Array.isArray(data) ? data : []);
        setError('');
      })
      .catch(cause => {
        setError(cause instanceof Error ? cause.message : 'Unable to load orders.');
      })
      .finally(() => setLoading(false));
    const refreshVisibleOrders = () => {
      if (document.visibilityState === 'visible') void loadOrders();
    };
    const interval = window.setInterval(refreshVisibleOrders, 10000);
    window.addEventListener('focus', refreshVisibleOrders);
    document.addEventListener('visibilitychange', refreshVisibleOrders);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshVisibleOrders);
      document.removeEventListener('visibilitychange', refreshVisibleOrders);
    };
  }, [user, loadOrders]);

  async function updateStatus(orderId: string, status: string) {
    setUpdating(orderId);
    setError('');

    try {
      await apiRequest<Order>(`/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });

      await loadOrders();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update order.');
    } finally {
      setUpdating('');
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 font-semibold text-indigo-700"
        >
          <ArrowLeft size={18} /> Dashboard
        </Link>

        <header className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">
              {user?.role === 'admin' ? 'Store management' : 'Your account'}
            </p>
            <h1 className="mt-1 text-3xl font-black">
              {user?.role === 'admin' ? 'All Orders' : 'My Orders'}
            </h1>
            <p className="mt-1 text-slate-500">
              {user?.role === 'admin'
                ? 'Manage customer orders and update delivery status.'
                : 'Track your orders and see their latest delivery status.'}
            </p>
          </div>

          <button
            onClick={() => {
              setLoading(true);
              void loadOrders();
            }}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2.5 font-semibold disabled:opacity-50"
          >
            <RefreshCw size={17} /> Refresh
          </button>
        </header>

        {error && (
          <div role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-slate-500">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border bg-white px-6 py-16 text-center">
            <ShoppingBag className="mx-auto text-slate-300" size={44} />
            <h2 className="mt-4 text-xl font-bold">No orders yet</h2>
            <p className="mt-2 text-slate-500">
              {user?.role === 'admin'
                ? 'Customer orders will appear here after checkout.'
                : 'Browse products and place your first order.'}
            </p>
            {user?.role !== 'admin' && (
              <Link
                href="/products"
                className="mt-6 inline-flex rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white"
              >
                Browse products
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map(order => {
              const currentStatus = (order.status || 'pending').toLowerCase();
              const currentStep = steps.indexOf(currentStatus);
              const customer = typeof order.customerId === 'object'
                ? order.customerId
                : null;

              return (
                <article
                  key={order._id}
                  className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
                    <div>
                      <p className="font-bold">
                        Order #{order.orderNumber || order._id.slice(-8).toUpperCase()}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {order.createdAt
                          ? new Date(order.createdAt).toLocaleString('en-IN')
                          : 'Date unavailable'}
                      </p>

                      {user?.role === 'admin' && (
                        <p className="mt-1 text-sm text-slate-600">
                          {customer?.name || 'Customer'} | {customer?.email || ''}
                        </p>
                      )}
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-sm font-bold capitalize ${
                        statusStyle[currentStatus] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {label(currentStatus)}
                    </span>
                  </div>

                  {currentStatus === 'cancelled' ? (
                    <div className="my-5 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
                      This order has been cancelled.
                    </div>
                  ) : (
                    <div className="my-6">
                      <p className="mb-4 text-sm font-bold text-slate-700">
                        Delivery progress
                      </p>
                      <div className="grid grid-cols-5 gap-1">
                        {steps.map((step, index) => {
                          const complete = currentStep >= index;

                          return (
                            <div key={step} className="text-center">
                              <div
                                className={`mx-auto mb-2 h-2 rounded-full ${
                                  complete ? 'bg-emerald-500' : 'bg-slate-200'
                                }`}
                              />
                              <span
                                className={`text-xs ${
                                  complete
                                    ? 'font-bold text-emerald-700'
                                    : 'text-slate-400'
                                }`}
                              >
                                {label(step)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="divide-y">
                    {(order.items || []).map((item, index) => (
                      <div
                        key={`${order._id}-${index}`}
                        className="flex items-center gap-3 py-3 text-sm"
                      >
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

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                    <div className="space-y-1 text-sm text-slate-600">
                      <p>
                        Payment: <strong className="text-slate-900">
                          {label(order.paymentMethod || 'cash on delivery')}
                        </strong>
                      </p>
                      <p>
                        Payment status: <strong className="capitalize text-slate-900">
                          {label(order.paymentStatus || 'pending')}
                        </strong>
                      </p>
                      <p>
                        Total: <strong className="text-lg text-slate-900">
                          {money(order.total)}
                        </strong>
                      </p>
                    </div>

                    {user?.role === 'admin' &&
                      (transitions[currentStatus]?.length > 0) && (
                        <label className="flex items-center gap-2 text-sm font-semibold">
                          Update status
                          <select
                            value=""
                            disabled={updating === order._id}
                            onChange={event => {
                              if (event.target.value) {
                                void updateStatus(order._id, event.target.value);
                              }
                            }}
                            className="rounded-lg border bg-white px-3 py-2 capitalize"
                          >
                            <option value="">Select status</option>
                            {transitions[currentStatus].map(status => (
                              <option key={status} value={status}>
                                {label(status)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                    {updating === order._id && (
                      <span className="text-sm text-slate-500">Updating...</span>
                    )}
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