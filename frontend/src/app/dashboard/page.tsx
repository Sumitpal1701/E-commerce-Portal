"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  CircleHelp,
  ClipboardList,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Package,
  RefreshCw,
  Search,
  Settings,
  Store,
  ShoppingCart,
  AlertTriangle,
  TicketPercent,
  Users,
  UserRound,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { addToCart, type Product } from "@/lib/cart";
import CartLink from "@/components/cart-link";
import { logoutUser } from "@/lib/auth";

interface RecentOrder {
  _id: string;
  orderNumber: string;
  total: number;
  status: string;
  paymentMethod?: string;
  createdAt?: string;
  customerId?: { name?: string; email?: string } | null;
  items?: {
    name: string;
    quantity?: number;
    imageUrl?: string;
    productId?: string | { imageUrl?: string } | null;
  }[];
}

interface Stats {
  products: number;
  customers: number;
  orders: number;
  revenue: number;
  pending: number;
  delivered: number;
  lowStock: number;
  pendingReturns: number;
  averageOrderValue: number;
  grossProfit: number;
  incompleteCostOrders: number;
  topProducts: { _id: string; name: string; units: number; revenue: number }[];
  recentOrders: RecentOrder[];
  salesByDay: { _id: string; revenue: number; orders: number }[];
}

interface User {
  id?: string;
  name: string;
  email?: string;
  role: string;
}

function AdminAnalyticsDashboard({
  user,
  stats,
  error,
  loading,
  onRefresh,
  onLogout,
}: {
  user: User;
  stats: Stats | null;
  error: string;
  loading: boolean;
  onRefresh: () => void;
  onLogout: () => void;
}) {
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const dayCount = period === "weekly" ? 7 : 30;
  const salesDays = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - (dayCount - 1 - index));
    const key = date.toISOString().slice(0, 10);
    const sale = stats?.salesByDay?.find((day) => day._id === key);
    return {
      key,
      label: period === "weekly"
        ? new Intl.DateTimeFormat("en-IN", {
            weekday: "short",
            day: "numeric",
            timeZone: "UTC",
          }).format(date)
        : String(date.getUTCDate()),
      revenue: Number(sale?.revenue || 0),
      orders: Number(sale?.orders || 0),
    };
  });
  const periodRevenue = salesDays.reduce((total, day) => total + day.revenue, 0);
  const periodOrders = salesDays.reduce((total, day) => total + day.orders, 0);
  const maxRevenue = Math.max(...salesDays.map((day) => day.revenue), 1);
  const maxOrders = Math.max(...salesDays.map((day) => day.orders), 1);
  const chartWidth = 640;
  const chartHeight = 210;
  const chartPadding = 24;
  const chartBaseY = chartHeight - chartPadding;
  const chartPlotHeight = chartHeight - chartPadding * 2;
  const barSlotWidth = (chartWidth - chartPadding * 2) / salesDays.length;
  const barWidth = Math.min(20, barSlotWidth * 0.28);
  const barHeight = (value: number, max: number) => (value / max) * chartPlotHeight;
  const activeOrders = (stats?.pending || 0) + (stats?.delivered || 0);
  const deliveredPercent = activeOrders
    ? Math.round(((stats?.delivered || 0) / activeOrders) * 100)
    : 0;
  const metricCards = [
    { title: "Total orders", value: stats?.orders ?? "—", hint: `${periodOrders} this ${period === "weekly" ? "week" : "month"}`, href: "/dashboard/orders", Icon: ClipboardList, color: "text-blue-600 bg-blue-50" },
    { title: "Products", value: stats?.products ?? "—", hint: "Active in store", href: "/admin/products", Icon: Package, color: "text-orange-600 bg-orange-50" },
    { title: "Customers", value: stats?.customers ?? "—", hint: "Registered accounts", href: "/dashboard/customers", Icon: Users, color: "text-emerald-600 bg-emerald-50" },
    { title: "Total sales", value: stats ? `₹${Number(stats.revenue).toLocaleString("en-IN")}` : "—", hint: `₹${periodRevenue.toLocaleString("en-IN")} this ${period === "weekly" ? "week" : "month"}`, href: "/dashboard/orders", Icon: IndianRupee, color: "text-amber-600 bg-amber-50" },
    { title: "Average order value", value: stats ? `₹${Number(stats.averageOrderValue).toLocaleString("en-IN")}` : "—", hint: "Paid/delivered orders, excluding cancelled/refunded", href: "/dashboard/orders", Icon: IndianRupee, color: "text-cyan-600 bg-cyan-50" },
    { title: "Known gross profit", value: stats ? `₹${Number(stats.grossProfit).toLocaleString("en-IN")}` : "—", hint: `${stats?.incompleteCostOrders ?? 0} orders missing cost data`, href: "/admin/products", Icon: IndianRupee, color: "text-emerald-600 bg-emerald-50" },
    { title: "Low-stock products", value: stats?.lowStock ?? "—", hint: "At or below alert threshold", href: "/admin/inventory", Icon: AlertTriangle, color: "text-rose-600 bg-rose-50" },
    { title: "Pending returns", value: stats?.pendingReturns ?? "—", hint: "Awaiting admin review", href: "/dashboard/orders", Icon: RefreshCw, color: "text-violet-600 bg-violet-50" },
  ];

  const statusColor: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    confirmed: "bg-blue-100 text-blue-800",
    packed: "bg-violet-100 text-violet-800",
    shipped: "bg-indigo-100 text-indigo-800",
    delivered: "bg-emerald-100 text-emerald-800",
    cancelled: "bg-rose-100 text-rose-800",
  };

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 md:grid md:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="relative border-b bg-white p-4 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r md:p-5">
        <div className="mb-5 flex items-center justify-between md:mb-10">
          <span className="text-xl font-black tracking-tight">
            Nova<span className="text-blue-600">Cart</span>
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 md:hidden"
          >
            <LogOut size={16} /> Log out
          </button>
        </div>
        <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">Store</p>
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          <a href="#overview" className="inline-flex shrink-0 items-center gap-3 rounded-xl bg-indigo-50 px-3 py-2.5 text-sm font-semibold text-indigo-700">
            <LayoutDashboard size={18} /> Dashboard
          </a>
          <Link href="/admin/products" className="inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <Store size={18} /> Products
          </Link>
          <Link href="/admin/inventory" className="inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <Package size={18} /> Inventory
          </Link>
          <Link href="/dashboard/coupons" className="inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <TicketPercent size={18} /> Coupons
          </Link>
          <Link href="/dashboard/orders" className="inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <ShoppingCart size={18} /> All orders
          </Link>
          <Link href="/dashboard/customers" className="inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <Users size={18} /> Customers
          </Link>
        </nav>

        <p className="mb-2 mt-7 hidden px-3 text-xs font-bold uppercase tracking-wider text-slate-400 md:block">Account</p>
        <nav className="hidden gap-1 md:flex md:flex-col">
          <Link href="/dashboard/help" className="inline-flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <CircleHelp size={18} /> Help &amp; support
          </Link>
          <Link href="/dashboard/profile" className="inline-flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <Settings size={18} /> Profile settings
          </Link>
        </nav>
        <button
          type="button"
          onClick={onLogout}
          className="absolute bottom-5 left-5 hidden items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-50 md:inline-flex"
        >
          <LogOut size={18} /> Log out
        </button>
      </aside>

      <div id="overview" className="min-w-0 p-4 sm:p-6 lg:p-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">Business Analytics</h1>
            <p className="mt-1 text-sm text-slate-500">
              Store overview and performance, {user.name}.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/profile"
              className="hidden flex-col rounded-xl border bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex"
            >
              <span>{user.name} · Admin</span>
              <span className="text-xs font-normal text-slate-500">
                Admin ID: {user.id || "Unavailable"}
              </span>
              <span className="text-xs font-normal text-slate-500">
                Login ID: {user.email || "Unavailable"}
              </span>
            </Link>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut size={16} /> Log out
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricCards.map(({ title, value, hint, href, Icon, color }) => (
            <Link href={href} key={title} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{title}</p>
                <span className={`rounded-xl p-2 ${color}`}><Icon size={19} /></span>
              </div>
              <p className="mt-3 text-2xl font-black tracking-tight">{value}</p>
              <p className="mt-1 text-xs text-slate-500">{hint}</p>
            </Link>
          ))}
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(250px,0.8fr)]">
          <article id="analytics" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold">Revenue growth</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Daily sales and order count for the last {dayCount} days
                </p>
              </div>
              <select
                value={period}
                onChange={(event) => setPeriod(event.target.value as "weekly" | "monthly")}
                aria-label="Revenue chart period"
                className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div className="mt-5 overflow-hidden">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                role="img"
                aria-label={`${period} revenue and order bar chart`}
                className="h-52 w-full"
                preserveAspectRatio="none"
              >
                {[0, 1, 2, 3].map((line) => {
                  const y = chartPadding + (line * (chartHeight - chartPadding * 2)) / 3;
                  return <line key={line} x1={chartPadding} x2={chartWidth - chartPadding} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 5" />;
                })}
                {salesDays.map((day, index) => (
                  <g key={day.key}>
                    <rect
                      x={chartPadding + barSlotWidth * index + barSlotWidth / 2 - barWidth - 1}
                      y={chartBaseY - barHeight(day.revenue, maxRevenue)}
                      width={barWidth}
                      height={barHeight(day.revenue, maxRevenue)}
                      rx="2"
                      fill="#4f46e5"
                    >
                      <title>{`${day.label}: ₹${day.revenue.toLocaleString("en-IN")} revenue`}</title>
                    </rect>
                    <rect
                      x={chartPadding + barSlotWidth * index + barSlotWidth / 2 + 1}
                      y={chartBaseY - barHeight(day.orders, maxOrders)}
                      width={barWidth}
                      height={barHeight(day.orders, maxOrders)}
                      rx="2"
                      fill="#10b981"
                    >
                      <title>{`${day.label}: ${day.orders} orders`}</title>
                    </rect>
                  </g>
                ))}
              </svg>
              <div
                className="grid text-center text-[11px] text-slate-500"
                style={{ gridTemplateColumns: `repeat(${salesDays.length}, minmax(0, 1fr))` }}
              >
                {salesDays.map((day, index) => (
                  <span key={day.key}>
                    {period === "weekly" || index % 5 === 0 || index === salesDays.length - 1
                      ? day.label
                      : ""}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Revenue</span>
              <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Orders</span>
              <span className="ml-auto font-semibold">₹{periodRevenue.toLocaleString("en-IN")} · {periodOrders} orders</span>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="font-bold">Order fulfilment</h2>
            <p className="mt-1 text-xs text-slate-500">Current order status overview</p>
            <div className="my-6 flex items-center justify-center">
              <Link
                href="/dashboard/orders?status=delivered"
                aria-label="View delivered orders"
                className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <div
                  className="grid h-36 w-36 place-items-center rounded-full"
                  style={{ background: `conic-gradient(#4f46e5 ${deliveredPercent}%, #e2e8f0 ${deliveredPercent}% 100%)` }}
                >
                  <div className="grid h-28 w-28 place-items-center rounded-full bg-white text-center">
                    <div>
                      <p className="text-2xl font-black">{deliveredPercent}%</p>
                      <p className="text-xs text-slate-500">Delivered</p>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
            <div className="space-y-3">
              <Link href="/dashboard/orders?status=delivered" className="flex items-center justify-between rounded-md text-sm hover:text-indigo-700">
                <span className="inline-flex items-center gap-2 text-slate-600"><i className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Delivered</span>
                <b>{stats?.delivered ?? "—"}</b>
              </Link>
              <Link href="/dashboard/orders?status=in-progress" className="flex items-center justify-between rounded-md text-sm hover:text-indigo-700">
                <span className="inline-flex items-center gap-2 text-slate-600"><i className="h-2.5 w-2.5 rounded-full bg-slate-300" /> In progress</span>
                <b>{stats?.pending ?? "—"}</b>
              </Link>
            </div>
          </article>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h2 className="font-bold">Top-selling products</h2>
            <p className="mt-1 text-xs text-slate-500">Based on paid/delivered orders; cancelled and refunded orders are excluded.</p>
          </div>
          {stats?.topProducts?.length ? (
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {stats.topProducts.map((product, index) => (
                <li key={product._id} className="rounded-xl border bg-slate-50 p-3">
                  <p className="text-xs font-bold uppercase text-indigo-600">#{index + 1} · {product.units} sold</p>
                  <p className="mt-1 line-clamp-2 font-semibold">{product.name}</p>
                  <p className="mt-2 text-sm text-slate-600">₹{Number(product.revenue).toLocaleString("en-IN")} revenue</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No qualifying sales yet.</p>
          )}
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
            <div>
              <h2 className="font-bold">Recent orders</h2>
              <p className="mt-1 text-xs text-slate-500">Latest customer purchases</p>
            </div>
            <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline">
              View all <ChevronRight size={16} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Order ID</th>
                  <th className="px-5 py-3 font-semibold">Product</th>
                  <th className="px-5 py-3 font-semibold">Customer</th>
                  <th className="px-5 py-3 font-semibold">Price</th>
                  <th className="px-5 py-3 font-semibold">Payment</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats?.recentOrders?.map((order) => {
                  const firstItem = order.items?.[0];
                  const imageUrl = firstItem?.imageUrl
                    || (typeof firstItem?.productId === "object" ? firstItem.productId?.imageUrl : undefined);
                  return (
                    <tr key={order._id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold">{order.orderNumber}</td>
                      <td className="max-w-56 px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          {imageUrl ? (
                            <img src={imageUrl} alt={firstItem?.name || "Product"} className="h-9 w-9 rounded-lg bg-slate-100 object-contain p-0.5" />
                          ) : (
                            <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-400"><Package size={17} /></span>
                          )}
                          <span className="truncate">
                            {firstItem?.name || "—"}
                            {(order.items?.length || 0) > 1 && <span className="text-slate-500"> +{(order.items?.length || 1) - 1} more</span>}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{order.customerId?.name || "Customer"}</p>
                        <p className="text-xs text-slate-500">{order.customerId?.email || ""}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold">₹{Number(order.total).toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5 capitalize">{(order.paymentMethod || "COD").toLowerCase()}</td>
                      <td className="px-5 py-3.5">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColor[order.status] || "bg-slate-100 text-slate-700"}`}>
                          {order.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link href={`/dashboard/orders/${encodeURIComponent(order._id)}`} className="font-semibold text-indigo-700 hover:underline">View</Link>
                      </td>
                    </tr>
                  );
                })}
                {!stats?.recentOrders?.length && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      No orders have been placed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [productCategory, setProductCategory] = useState("All");
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  const [cartNoticeIsError, setCartNoticeIsError] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken");
    const raw = sessionStorage.getItem("user");
    if (!token || !raw) {
      router.replace("/login");
      return;
    }

    try {
      // Session data is only available after hydration in the browser.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUser(JSON.parse(raw) as User);
    } catch {
      sessionStorage.clear();
      router.replace("/login");
    }
  }, [router]);

  const load = useCallback(async () => {
    const token = sessionStorage.getItem("accessToken");
    if (!token) return;

    setLoading(true);
    setError("");
    try {
      const data = await apiRequest<Stats>("/admin/overview");
      setStats(data);
    } catch (cause) {
      if (cause instanceof Error && cause.message === "Your session has expired. Please log in again.") {
        sessionStorage.clear();
        router.replace("/login");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Dashboard error");
    } finally {
      setLoading(false);
    }
  }, [router]);

  async function loadProducts() {
    setProductsLoading(true);
    setProductsError("");
    try {
      const rows = await apiRequest<Product[]>("/products");
      setProducts(Array.isArray(rows) ? rows.filter((product) => product.isActive !== false) : []);
    } catch (cause) {
      setProductsError(cause instanceof Error ? cause.message : "Unable to load products");
    } finally {
      setProductsLoading(false);
    }
  }

  useEffect(() => {
    // Load the admin overview after the browser session has been restored.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user?.role === "admin") void load();
  }, [user, load]);

  useEffect(() => {
    // Load the customer catalog after the browser session has been restored.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user?.role === "customer") void loadProducts();
  }, [user]);

  async function logout() {
    const token = sessionStorage.getItem("accessToken");
    try {
      if (token) await logoutUser(token);
    } catch (cause) {
      console.error("Server logout failed; clearing the local session.", cause);
    } finally {
      sessionStorage.clear();
      router.replace("/login");
    }
  }

  const productCategories = useMemo(
    () => ["All", ...Array.from(new Set(products.map((product) => product.category).filter(Boolean)))],
    [products],
  );
  const filteredProducts = useMemo(() => {
    const term = productSearch.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory = productCategory === "All" || product.category === productCategory;
      const matchesSearch = !term
        || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [products, productCategory, productSearch]);

  if (!user) {
    return <main className="grid min-h-screen place-items-center">Loading dashboard...</main>;
  }

  if (user.role === "admin") {
    return (
      <AdminAnalyticsDashboard
        user={user}
        stats={stats}
        error={error}
        loading={loading}
        onRefresh={() => void load()}
        onLogout={logout}
      />
    );
  }

  const admin = user.role === "admin";
  const salesDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const sale = stats?.salesByDay?.find((day) => day._id === key);
    return {
      key,
      label: new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(date),
      revenue: Number(sale?.revenue || 0),
      orders: Number(sale?.orders || 0),
    };
  });
  const weeklyRevenue = salesDays.reduce((total, day) => total + day.revenue, 0);
  const weeklyOrders = salesDays.reduce((total, day) => total + day.orders, 0);
  const maxDailyRevenue = Math.max(...salesDays.map((day) => day.revenue), 1);
  const cards = [
    { label: "Total products", value: stats?.products ?? "—", href: "/products", Icon: Package, tone: "bg-sky-50 text-sky-600" },
    { label: "Total orders", value: stats?.orders ?? "—", href: "/dashboard/orders", Icon: ShoppingCart, tone: "bg-violet-50 text-violet-600" },
    { label: "Customers", value: stats?.customers ?? "—", href: "/dashboard/customers", Icon: Users, tone: "bg-emerald-50 text-emerald-600" },
    { label: "Sales revenue", value: stats ? `₹${Number(stats.revenue).toLocaleString("en-IN")}` : "—", href: "/dashboard/orders", Icon: IndianRupee, tone: "bg-amber-50 text-amber-600" },
  ];
  async function handleAddToCart(product: Product) {
    const result = await addToCart(product);
    setCartNotice(result.message);
    setCartNoticeIsError(!result.ok);
    window.setTimeout(() => setCartNotice(""), 2600);
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/30 to-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <span className="text-2xl font-black tracking-tight">
            Nova<span className="text-blue-600">Cart</span>
          </span>
          <nav className="flex items-center gap-5 text-sm font-semibold">
            <Link href="/products">Products</Link>
            {!admin && <CartLink />}
            {admin && (
              <>
                <Link href="/dashboard/orders">Orders</Link>
                <Link href="/dashboard/customers">Customers</Link>
              </>
            )}
            <Link
              href="/dashboard/profile"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
              aria-label="Open profile"
            >
              <span className="hidden sm:inline">{user.name} | {user.role}</span>
              <UserRound size={17} className="sm:hidden" />
            </Link>
            <button onClick={logout} className="text-rose-600">Log out</button>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-600">
              <LayoutDashboard size={16} /> {admin ? "Store administration" : "Your account"}
            </p>
            <h1 className="text-3xl font-black">
              {admin ? "Admin dashboard" : `Welcome back, ${user.name}`}
            </h1>
            <p className="mt-2 text-slate-500">
              {admin ? "Live store overview from your database." : "Browse and shop all available products."}
            </p>
          </div>
          {admin && (
            <button
              onClick={() => void load()}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-3 text-sm font-semibold"
            >
              <RefreshCw className={loading ? "animate-spin" : ""} size={16} /> Refresh data
            </button>
          )}
        </div>

        {!admin && (
          <section className="mt-7">
            <div className="mb-5">
              <div>
                <h2 className="text-2xl font-black">All Products</h2>
                <p className="mt-1 text-slate-500">Choose a product to view details or add it to your cart.</p>
              </div>
            </div>

            {cartNotice && (
              <p
                role={cartNoticeIsError ? "alert" : "status"}
                className={`mb-4 rounded-xl border p-3 text-sm font-medium ${
                  cartNoticeIsError
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                {cartNotice}
              </p>
            )}
            {productsError && (
              <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
                {productsError}
                <button onClick={() => void loadProducts()} className="ml-2 font-semibold underline">
                  Try again
                </button>
              </div>
            )}

            <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="relative">
                <Search className="absolute left-3 top-3.5 text-slate-400" size={18} />
                <input
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Search products..."
                  aria-label="Search products"
                  className="w-full rounded-xl border bg-white py-3 pl-10 pr-4 outline-none focus:border-indigo-500"
                />
              </div>
              <select
                value={productCategory}
                onChange={(event) => setProductCategory(event.target.value)}
                aria-label="Filter products by category"
                className="rounded-xl border bg-white px-4 py-3"
              >
                {productCategories.map((category) => (
                  <option key={category} value={category}>
                    {category === "All" ? "All categories" : category}
                  </option>
                ))}
              </select>
            </div>

            {productsLoading ? (
              <p className="rounded-2xl border bg-white p-10 text-center text-slate-500">Loading products...</p>
            ) : filteredProducts.length === 0 ? (
              <p className="rounded-2xl border bg-white p-10 text-center text-slate-500">
                {products.length === 0
                  ? "No products are currently available."
                  : "No products match your search or category."}
              </p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => (
                  <article key={product._id} className="overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                    <Link href={`/products/${product._id}`} className="block">
                      <div className="flex h-48 items-center justify-center bg-slate-100">
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt={product.name} className="h-full w-full object-contain p-3" />
                        ) : (
                          <Package size={42} className="text-slate-300" />
                        )}
                      </div>
                      <div className="p-4 pb-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{product.category}</p>
                        <h3 className="mt-1 line-clamp-1 text-lg font-bold">{product.name}</h3>
                        <p className="mt-2 text-xl font-black">₹{Number(product.price).toLocaleString("en-IN")}</p>
                      </div>
                    </Link>
                    <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-2">
                      <span className={`text-xs font-semibold ${product.stock > 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
                      </span>
                      <button
                        onClick={() => void handleAddToCart(product)}
                        disabled={product.stock < 1}
                        className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        Add to Cart
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {admin && (
          <>
            {error && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
                {error} — confirm that backend is running and your account has Admin role.
              </div>
            )}
            <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map(({ label, value, href, Icon, tone }) => (
                <Link
                  href={href}
                  key={label}
                  className="rounded-2xl border border-white bg-white/90 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-500">{label}</span>
                    <span className={`rounded-xl p-2 ${tone}`}><Icon size={20} /></span>
                  </div>
                  <p className="mt-5 text-3xl font-black">{value}</p>
                </Link>
              ))}
            </div>

            <section className="mt-6 rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-cyan-50/50 p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">Sales overview</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Paid orders and delivered COD orders over the last 7 days.
                  </p>
                </div>
                <Link href="/dashboard/orders" className="text-sm font-semibold text-blue-600">View orders</Link>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-indigo-100/70 p-4">
                  <p className="text-sm text-indigo-700">Sales (7 days)</p>
                  <p className="mt-1 text-2xl font-black">{stats ? `₹${weeklyRevenue.toLocaleString("en-IN")}` : "—"}</p>
                </div>
                <div className="rounded-xl bg-emerald-100/70 p-4">
                  <p className="text-sm text-emerald-700">Successful orders</p>
                  <p className="mt-1 text-2xl font-black">{stats ? weeklyOrders : "—"}</p>
                </div>
                <div className="rounded-xl bg-amber-100/70 p-4">
                  <p className="text-sm text-amber-700">Average sale</p>
                  <p className="mt-1 text-2xl font-black">
                    {stats ? `₹${(weeklyOrders ? weeklyRevenue / weeklyOrders : 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—"}
                  </p>
                </div>
              </div>
              <div className="mt-6 grid h-44 grid-cols-7 items-end gap-2 sm:gap-4">
                {salesDays.map((day) => (
                  <div
                    key={day.key}
                    className="flex h-full flex-col items-center justify-end gap-2"
                    title={`${day.label}: ₹${day.revenue.toLocaleString("en-IN")} (${day.orders} orders)`}
                  >
                    <div className="flex h-32 w-full items-end rounded-lg bg-white/80 p-1">
                      <div
                        className="w-full rounded-md bg-gradient-to-t from-indigo-700 via-blue-600 to-cyan-400 shadow-sm"
                        style={{ height: `${day.revenue ? Math.max(18, day.revenue / maxDailyRevenue * 100) : 0}%` }}
                      />
                    </div>
                    <span className="text-xs text-slate-500">{day.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border bg-white p-5">
                <p className="text-sm text-slate-500">Orders in progress</p>
                <b className="mt-2 block text-2xl text-amber-600">{stats?.pending ?? "—"}</b>
              </div>
              <div className="rounded-2xl border bg-white p-5">
                <p className="text-sm text-slate-500">Delivered orders</p>
                <b className="mt-2 block text-2xl text-emerald-600">{stats?.delivered ?? "—"}</b>
              </div>
              <div className="rounded-2xl border bg-white p-5">
                <p className="text-sm text-slate-500">Revenue definition</p>
                <p className="mt-2 text-sm">Paid orders plus delivered COD orders; cancelled orders excluded.</p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/admin/products" className="rounded-xl border bg-white px-5 py-3 font-bold">Manage products</Link>
              <Link href="/admin/products/new" className="rounded-xl bg-blue-600 px-5 py-3 font-bold text-white">+ Add product</Link>
              <Link href="/dashboard/orders" className="rounded-xl border bg-white px-5 py-3 font-bold">Manage orders</Link>
              <Link href="/dashboard/customers" className="rounded-xl border bg-white px-5 py-3 font-bold">View customers</Link>
            </div>

            <section className="mt-8 overflow-hidden rounded-2xl border bg-white">
              <div className="flex items-center justify-between border-b p-5">
                <h2 className="text-lg font-bold">Recent orders</h2>
                <Link href="/dashboard/orders" className="text-sm font-semibold text-blue-600">View all</Link>
              </div>
              {stats?.recentOrders?.length ? stats.recentOrders.map((order) => (
                <div key={order._id} className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 last:border-0">
                  <div>
                    <p className="font-semibold">{order.orderNumber}</p>
                    <p className="text-sm text-slate-500">
                      {order.customerId?.name || "Customer"} | {order.customerId?.email || ""}
                    </p>
                    <div className="mt-2 flex gap-2">
                      {order.items?.slice(0, 3).map((item, index) => {
                        const imageUrl = item.imageUrl
                          || (typeof item.productId === "object" ? item.productId?.imageUrl : undefined);
                        return imageUrl ? (
                          <img
                            key={`${order._id}-${index}`}
                            src={imageUrl}
                            alt={item.name}
                            title={item.name}
                            className="h-10 w-10 rounded-md bg-slate-100 object-contain p-0.5"
                          />
                        ) : (
                          <span
                            key={`${order._id}-${index}`}
                            title={item.name}
                            className="grid h-10 w-10 place-items-center rounded-md bg-slate-100 text-slate-400"
                          >
                            <Package size={18} />
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">₹{Number(order.total).toLocaleString("en-IN")}</p>
                    <p className="text-xs capitalize text-slate-500">{order.status}</p>
                  </div>
                </div>
              )) : (
                <p className="p-8 text-center text-slate-500">
                  No orders yet. Customer orders will appear here after checkout.
                </p>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
