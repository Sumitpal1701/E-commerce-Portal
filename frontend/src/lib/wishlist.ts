import { apiRequest } from "@/lib/api";
import type { Product } from "@/lib/cart";

interface WishlistResponse {
  exists: boolean;
  products: unknown[];
}

const WISHLIST_KEY = "ecommerce_wishlist";
const WISHLIST_EVENT = "wishlist-updated";
let loadedWishlistKey: string | null = null;
let loadingWishlist: Promise<Product[]> | null = null;

function getUserId() {
  if (typeof window === "undefined") return "";
  try {
    const user = JSON.parse(sessionStorage.getItem("user") || "{}") as { id?: string };
    return user.id || "";
  } catch {
    return "";
  }
}

function getStorageKey() {
  const userId = getUserId();
  return userId ? `${WISHLIST_KEY}:${userId}` : WISHLIST_KEY;
}

function normalizeProduct(value: unknown): Product | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  const id = String(candidate._id || candidate.id || "");
  if (!id || typeof candidate.name !== "string") return null;
  return {
    ...candidate,
    _id: id,
    price: Number(candidate.price) || 0,
    stock: Math.max(0, Number(candidate.stock) || 0),
  } as Product;
}

function normalizeProducts(values: unknown) {
  if (!Array.isArray(values)) return [];
  return values
    .map(normalizeProduct)
    .filter((product: Product | null): product is Product => product !== null);
}

export function getWishlist(): Product[] {
  if (typeof window === "undefined") return [];
  try {
    return normalizeProducts(JSON.parse(localStorage.getItem(getStorageKey()) || "[]"));
  } catch {
    return [];
  }
}

function saveLocalWishlist(products: Product[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(), JSON.stringify(products));
  window.dispatchEvent(new Event(WISHLIST_EVENT));
}

async function saveRemoteWishlist(products: Product[]) {
  const response = await apiRequest<WishlistResponse>("/wishlist", {
    method: "PUT",
    body: JSON.stringify({ productIds: products.map((product) => product._id) }),
  });
  return normalizeProducts(response.products);
}

export async function loadWishlist(force = false): Promise<Product[]> {
  if (typeof window === "undefined") return [];
  if (!sessionStorage.getItem("accessToken")) return getWishlist();

  const storageKey = getStorageKey();
  if (!force && loadedWishlistKey === storageKey) return getWishlist();
  if (!force && loadingWishlist) return loadingWishlist;

  loadingWishlist = (async () => {
    const response = await apiRequest<WishlistResponse>("/wishlist");
    const products = response.exists ? normalizeProducts(response.products) : [];
    saveLocalWishlist(products);
    loadedWishlistKey = storageKey;
    return products;
  })();

  try {
    return await loadingWishlist;
  } finally {
    loadingWishlist = null;
  }
}

export async function toggleWishlist(product: Product): Promise<{ ok: boolean; saved: boolean; message: string }> {
  if (typeof window === "undefined") return { ok: false, saved: false, message: "Wishlist is not available." };
  if (!sessionStorage.getItem("accessToken")) return { ok: false, saved: false, message: "Please log in to use your wishlist." };

  try {
    await loadWishlist();
    const products = getWishlist();
    const exists = products.some((item) => item._id === product._id);
    const next = exists
      ? products.filter((item) => item._id !== product._id)
      : [...products, normalizeProduct(product) || product];
    const saved = await saveRemoteWishlist(next);
    saveLocalWishlist(saved);
    loadedWishlistKey = getStorageKey();
    return {
      ok: true,
      saved: !exists,
      message: exists ? `${product.name} removed from wishlist.` : `${product.name} added to wishlist.`,
    };
  } catch (cause) {
    return { ok: false, saved: false, message: cause instanceof Error ? cause.message : "Unable to update wishlist." };
  }
}

export function removeFromWishlist(id: string): Promise<{ ok: boolean; message: string }> {
  return loadWishlist().then(async () => {
    const next = getWishlist().filter((product) => product._id !== id);
    try {
      const saved = await saveRemoteWishlist(next);
      saveLocalWishlist(saved);
      return { ok: true, message: "Product removed from wishlist." };
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : "Unable to update wishlist." };
    }
  });
}
