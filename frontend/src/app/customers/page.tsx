'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';

interface Customer {
  _id: string;
  name: string;
  email: string;
  createdAt: string;
}

export default function CustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCustomers(await apiRequest<Customer[]>('/users/customers'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = sessionStorage.getItem('accessToken');
    const user = sessionStorage.getItem('user');
    if (!token || !user) {
      router.replace('/login');
      return;
    }
    try {
      if ((JSON.parse(user) as { role?: string }).role !== 'admin') {
        router.replace('/dashboard');
        return;
      }
    } catch {
      sessionStorage.clear();
      router.replace('/login');
      return;
    }
    let active = true;
    void apiRequest<Customer[]>('/users/customers')
      .then((rows) => {
        if (active) setCustomers(rows);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to load customers.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold text-indigo-700">
          <ArrowLeft size={18} /> Dashboard
        </Link>
        <header className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Store management</p>
            <h1 className="mt-1 text-3xl font-black">Customers</h1>
            <p className="mt-1 text-slate-500">Registered customer accounts.</p>
          </div>
          <button
            onClick={() => void loadCustomers()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2.5 font-semibold disabled:opacity-50"
          >
            <RefreshCw size={17} /> Refresh
          </button>
        </header>
        {error && <div role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-red-700">{error}</div>}
        <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="flex items-center gap-3 border-b p-5">
            <Users className="text-indigo-600" size={22} />
            <h2 className="font-bold">
              {loading ? 'Loading customers...' : `${customers.length} customer${customers.length === 1 ? '' : 's'}`}
            </h2>
          </div>
          {loading ? (
            <p className="p-8 text-center text-slate-500">Loading customer accounts...</p>
          ) : customers.length === 0 ? (
            <p className="p-8 text-center text-slate-500">No registered customers yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Name</th>
                    <th className="px-5 py-3 font-medium">Email</th>
                    <th className="px-5 py-3 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer._id} className="border-t border-slate-100">
                      <td className="px-5 py-4 font-semibold">{customer.name}</td>
                      <td className="px-5 py-4">{customer.email}</td>
                      <td className="px-5 py-4 text-slate-500">
                        {new Date(customer.createdAt).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
