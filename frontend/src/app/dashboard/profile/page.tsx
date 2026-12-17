"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  LifeBuoy,
  Package,
  ShoppingCart,
  UserRound,
  Users,
} from "lucide-react";

interface ProfileUser {
  id?: string;
  name: string;
  email?: string;
  role: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [personalInfoOpen, setPersonalInfoOpen] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken");
    const rawUser = sessionStorage.getItem("user");
    if (!token || !rawUser) {
      router.replace("/login");
      return;
    }

    try {
      const savedUser = JSON.parse(rawUser) as ProfileUser;
      if (!savedUser.name || !savedUser.role) throw new Error("Invalid profile");
      // Session data is available after hydration in the browser.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUser(savedUser);
    } catch {
      sessionStorage.clear();
      router.replace("/login");
    }
  }, [router]);

  if (!user) {
    return <main className="grid min-h-screen place-items-center text-slate-500">Loading profile...</main>;
  }

  const admin = user.role === "admin";
  const orderHref = admin ? "/dashboard/orders" : "/dashboard/my-orders";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 font-semibold text-indigo-700"
        >
          <ArrowLeft size={18} /> Dashboard
        </Link>

        <section className="mt-5 rounded-2xl bg-slate-900 p-6 text-white shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-300">Welcome back</p>
              <h1 className="mt-1 text-2xl font-bold">{user.name}</h1>
              <p className="mt-1 text-sm text-slate-300">{user.email || "Email unavailable"}</p>
            </div>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-lg font-bold text-slate-900">
              {user.name.trim().charAt(0).toUpperCase() || "U"}
            </span>
          </div>
        </section>

        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            Account
          </h2>
          <div className="overflow-hidden rounded-2xl border bg-white">
            <button
              type="button"
              onClick={() => setPersonalInfoOpen((open) => !open)}
              aria-expanded={personalInfoOpen}
              aria-controls="profile-personal-information"
              className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600"
            >
              <span className="rounded-full bg-slate-100 p-2 text-slate-600">
                <UserRound size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Personal information</p>
                <p className="truncate text-sm text-slate-500">
                  {user.name} · {user.email || "Email unavailable"} · {user.role}
                </p>
              </div>
              <ChevronRight
                size={18}
                className={`text-slate-400 transition-transform ${personalInfoOpen ? "rotate-90" : ""}`}
              />
            </button>
            {personalInfoOpen && (
              <div id="profile-personal-information" className="space-y-3 border-t bg-slate-50/70 px-4 py-4 pl-14 text-sm">
                <p><span className="font-semibold text-slate-600">Full name:</span> {user.name}</p>
                <p><span className="font-semibold text-slate-600">Email:</span> {user.email || "Not available"}</p>
                <p><span className="font-semibold text-slate-600">Account type:</span> <span className="capitalize">{user.role}</span></p>
                {user.id && <p><span className="font-semibold text-slate-600">Account ID:</span> {user.id}</p>}
              </div>
            )}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            Shopping
          </h2>
          <div className="overflow-hidden rounded-2xl border bg-white">
            <Link
              href={orderHref}
              className="flex items-center gap-3 p-4 transition hover:bg-slate-50"
            >
              <span className="rounded-full bg-slate-100 p-2 text-slate-600">
                <ShoppingCart size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{admin ? "Orders" : "My orders"}</span>
                <span className="block text-sm text-slate-500">
                  {admin ? "View and manage store orders" : "Track and view your order history"}
                </span>
              </span>
              <ChevronRight size={18} className="text-slate-400" />
            </Link>
            {admin && (
              <>
                <Link
                  href="/admin/products"
                  className="flex items-center gap-3 border-t p-4 transition hover:bg-slate-50"
                >
                  <span className="rounded-full bg-slate-100 p-2 text-slate-600">
                    <Package size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Products</span>
                    <span className="block text-sm text-slate-500">Manage store products</span>
                  </span>
                  <ChevronRight size={18} className="text-slate-400" />
                </Link>
                <Link
                  href="/dashboard/customers"
                  className="flex items-center gap-3 border-t p-4 transition hover:bg-slate-50"
                >
                  <span className="rounded-full bg-slate-100 p-2 text-slate-600">
                    <Users size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Customers</span>
                    <span className="block text-sm text-slate-500">View customer accounts</span>
                  </span>
                  <ChevronRight size={18} className="text-slate-400" />
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            Support
          </h2>
          <Link
            href="/dashboard/help"
            className="flex items-center gap-3 rounded-2xl border bg-white p-4 transition hover:bg-slate-50"
          >
            <span className="rounded-full bg-slate-100 p-2 text-slate-600">
              <LifeBuoy size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Customer Support</span>
              <span className="block text-sm text-slate-500">
                Orders, delivery and payment questions
              </span>
            </span>
            <ChevronRight size={18} className="text-slate-400" />
          </Link>
        </section>
      </div>
    </main>
  );
}
