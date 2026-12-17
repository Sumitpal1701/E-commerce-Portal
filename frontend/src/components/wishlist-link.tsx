"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { getWishlist, loadWishlist } from "@/lib/wishlist";

export default function WishlistLink() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const updateCount = () => setCount(getWishlist().length);
    updateCount();
    window.addEventListener("wishlist-updated", updateCount);
    window.addEventListener("storage", updateCount);
    void loadWishlist().catch((cause: unknown) => console.error("Unable to load wishlist.", cause));
    return () => {
      window.removeEventListener("wishlist-updated", updateCount);
      window.removeEventListener("storage", updateCount);
    };
  }, []);

  return (
    <Link href="/wishlist" aria-label={`Wishlist${count ? `, ${count} ${count === 1 ? "item" : "items"}` : ""}`} className="relative inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2.5 font-semibold hover:bg-slate-100">
      <Heart size={18} />
      Wishlist
      {count > 0 && <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-xs font-bold text-white">{count}</span>}
    </Link>
  );
}
