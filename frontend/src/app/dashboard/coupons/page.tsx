"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, TicketPercent } from "lucide-react";
import { apiRequest } from "@/lib/api";

interface Coupon {
  _id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  expiresAt: string;
  isActive: boolean;
}

export default function CouponsPage() {
  const router = useRouter();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCoupons = useCallback(async () => {
    setError("");
    try {
      const rows = await apiRequest<Coupon[]>("/coupons");
      setCoupons(Array.isArray(rows) ? rows : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (!sessionStorage.getItem("accessToken") || !savedUser) {
      router.replace("/login");
      return;
    }
    try {
      if ((JSON.parse(savedUser) as { role?: string }).role !== "admin") {
        router.replace("/dashboard");
        return;
      }
    } catch {
      sessionStorage.clear();
      router.replace("/login");
      return;
    }
    const timer = window.setTimeout(() => {
      const now = new Date();
      setToday(now.toISOString().slice(0, 10));
      setCurrentTime(now.getTime());
      void loadCoupons();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCoupons, router]);

  async function createCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<Coupon>("/coupons", {
        method: "POST",
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discountType,
          discountValue: Number(discountValue),
          expiresAt: new Date(`${expiresAt}T23:59:59.999`).toISOString(),
          isActive: true,
        }),
      });
      setNotice("Coupon created.");
      setCode("");
      setDiscountValue("");
      setExpiresAt("");
      await loadCoupons();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create coupon.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(coupon: Coupon) {
    setError("");
    try {
      const updated = await apiRequest<Coupon>(`/coupons/${encodeURIComponent(coupon._id)}/active`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      setCoupons((current) => current.map((item) => item._id === updated._id ? updated : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update coupon.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700"><ArrowLeft size={18} /> Dashboard</Link>
        <header className="mb-7 mt-5">
          <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
          <h1 className="mt-1 text-3xl font-black">Coupons &amp; Discounts</h1>
          <p className="mt-1 text-slate-500">Create expiring percentage or fixed-amount discounts.</p>
        </header>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>}
        {notice && <div role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">{notice}</div>}

        <form onSubmit={createCoupon} className="mb-7 grid gap-4 rounded-2xl border bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-sm font-semibold">Coupon code
            <input required minLength={3} maxLength={40} pattern="[A-Za-z0-9_-]{3,40}" value={code} onChange={(event) => setCode(event.target.value)} placeholder="e.g. WELCOME10" className="w-full rounded-lg border px-3 py-2.5 uppercase" />
          </label>
          <label className="space-y-1 text-sm font-semibold">Discount type
            <select value={discountType} onChange={(event) => setDiscountType(event.target.value as typeof discountType)} className="w-full rounded-lg border px-3 py-2.5">
              <option value="percentage">Percentage</option>
              <option value="fixed">Fixed amount (₹)</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold">Value {discountType === "percentage" ? "(%)" : "(₹)"}
            <input required type="number" min="0.01" max={discountType === "percentage" ? "100" : "1000000000"} step="0.01" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} className="w-full rounded-lg border px-3 py-2.5" />
          </label>
          <label className="space-y-1 text-sm font-semibold">Expires on
            <input required type="date" min={today || undefined} value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="w-full rounded-lg border px-3 py-2.5" />
          </label>
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-indigo-700 px-4 py-2.5 font-bold text-white disabled:opacity-50">
            <TicketPercent size={17} /> {saving ? "Creating..." : "Create coupon"}
          </button>
        </form>

        <section className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Expires</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead>
            <tbody className="divide-y">
              {loading ? <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">Loading coupons...</td></tr>
                : coupons.length === 0 ? <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">No coupons created yet.</td></tr>
                  : coupons.map((coupon) => {
                    const expired = currentTime > 0 && new Date(coupon.expiresAt).getTime() <= currentTime;
                    return (
                      <tr key={coupon._id}>
                        <td className="px-4 py-3 font-mono font-bold">{coupon.code}</td>
                        <td className="px-4 py-3">{coupon.discountType === "percentage" ? `${coupon.discountValue}%` : `₹${coupon.discountValue.toLocaleString("en-IN")}`}</td>
                        <td className="px-4 py-3">{new Date(coupon.expiresAt).toLocaleDateString("en-IN")}</td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${!coupon.isActive || expired ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-800"}`}>{expired ? "Expired" : coupon.isActive ? "Active" : "Disabled"}</span></td>
                        <td className="px-4 py-3">{!expired && <button type="button" onClick={() => void toggleActive(coupon)} className="rounded-lg border px-3 py-2 font-semibold hover:bg-slate-50">{coupon.isActive ? "Disable" : "Enable"}</button>}</td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
