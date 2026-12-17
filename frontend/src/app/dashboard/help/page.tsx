"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, PackageCheck, Truck, Wallet } from "lucide-react";

interface HelpUser {
  role: string;
}

export default function HelpPage() {
  const router = useRouter();
  const [user, setUser] = useState<HelpUser | null>(null);

  useEffect(() => {
    const token = sessionStorage.getItem("accessToken");
    const rawUser = sessionStorage.getItem("user");
    if (!token || !rawUser) {
      router.replace("/login");
      return;
    }

    try {
      const savedUser = JSON.parse(rawUser) as HelpUser;
      if (!savedUser.role) throw new Error("Invalid user");
      // Session data is available after hydration in the browser.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUser(savedUser);
    } catch {
      sessionStorage.clear();
      router.replace("/login");
    }
  }, [router]);

  if (!user) {
    return <main className="grid min-h-screen place-items-center text-slate-500">Loading help centre...</main>;
  }

  const orderHref = user.role === "admin" ? "/dashboard/orders" : "/dashboard/my-orders";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/dashboard/profile"
          className="inline-flex items-center gap-2 font-semibold text-indigo-700"
        >
          <ArrowLeft size={18} /> Profile
        </Link>

        <header className="mb-7 mt-5">
          <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Support</p>
          <h1 className="mt-1 text-3xl font-black">Customer Help Centre</h1>
          <p className="mt-2 text-slate-500">
            Answers about your orders, delivery and payment.
          </p>
        </header>

        <section className="overflow-hidden rounded-2xl border bg-white">
          <Link href={orderHref} className="flex items-center gap-4 border-b p-5 transition hover:bg-slate-50">
            <span className="rounded-full bg-indigo-50 p-3 text-indigo-600"><PackageCheck size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Where can I track my order?</span>
              <span className="mt-1 block text-sm text-slate-500">
                Open your order history to see the latest status and delivery progress.
              </span>
            </span>
            <ChevronRight size={18} className="text-slate-400" />
          </Link>

          <div className="flex items-center gap-4 border-b p-5">
            <span className="rounded-full bg-emerald-50 p-3 text-emerald-600"><Truck size={20} /></span>
            <div>
              <h2 className="font-bold">How do I provide a delivery address?</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter your delivery details at checkout for each order.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 border-b p-5">
            <span className="rounded-full bg-amber-50 p-3 text-amber-600"><Wallet size={20} /></span>
            <div>
              <h2 className="font-bold">How do I pay for my order?</h2>
              <p className="mt-1 text-sm text-slate-500">
                Orders currently use cash on delivery. Pay when your order arrives.
              </p>
            </div>
          </div>

          <div className="p-5">
            <h2 className="font-bold">Can I cancel an order?</h2>
            <p className="mt-1 text-sm text-slate-500">
              Pending or confirmed orders can be cancelled from your order history.
            </p>
            <Link href={orderHref} className="mt-3 inline-flex font-semibold text-indigo-700 hover:underline">
              Go to orders <ChevronRight size={17} />
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
