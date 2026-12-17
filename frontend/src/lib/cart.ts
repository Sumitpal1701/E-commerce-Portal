import { apiRequest } from "@/lib/api";

export interface Product {
  _id: string;
  id?: string;
  name: string;
  sku?: string;
  description: string;
  price: number;
  costPrice?: number;
  stock: number;
  lowStockThreshold?: number;
  category: string;
  imageUrl?: string;
  isActive?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

const CART_KEY = "ecommerce_cart";
const CART_EVENT = "cart-updated";
const USER_CART_KEY_PREFIX = `${CART_KEY}:`;

interface CartResponse {
  exists: boolean;
  items: unknown[];
}

let loadedCartKey: string | null = null;
let loadingCartKey: string | null = null;
let loadingCart: Promise<CartItem[]> | null = null;
let queuedMutations: Promise<void> = Promise.resolve();

function queueMutation<T>(mutation: () => Promise<T>) {
  const result = queuedMutations.then(mutation, mutation);
  queuedMutations = result.then(() => undefined, () => undefined);
  return result;
}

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
  return userId ? `${USER_CART_KEY_PREFIX}${userId}` : CART_KEY;
}

function readStoredItems(storageKey: string) {
  try {
    return normalizeItems(JSON.parse(localStorage.getItem(storageKey) || "[]"));
  } catch {
    return [];
  }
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

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(getStorageKey()) || "[]");
    if (!Array.isArray(parsed)) return [];
    const entries = parsed as unknown[];
    return entries
      .map((item: unknown) => {
        const entry =
          item && typeof item === "object"
            ? (item as Record<string, unknown>)
            : null;
        const product = normalizeProduct(entry?.product);
        const quantity = Math.floor(Number(entry?.quantity) || 0);
        if (!product || quantity < 1 || product.stock < 1) return null;
        return { product, quantity: Math.min(quantity, product.stock) } as CartItem;
      })
      .filter((item: CartItem | null): item is CartItem => item !== null);
  } catch {
    return [];
  }
}

function normalizeItems(items: unknown) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item: unknown) => {
      const entry = item && typeof item === "object"
        ? item as Record<string, unknown>
        : null;
      const product = normalizeProduct(entry?.product);
      const quantity = Math.floor(Number(entry?.quantity) || 0);
      if (!product || quantity < 1 || product.stock < 1) return null;
      return { product, quantity: Math.min(quantity, product.stock) } as CartItem;
    })
    .filter((item: CartItem | null): item is CartItem => item !== null);
}

function mergeCartItems(primary: CartItem[], secondary: CartItem[]) {
  const merged = new Map(primary.map((item) => [item.product._id, { ...item }]));
  for (const item of secondary) {
    const existing = merged.get(item.product._id);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + item.quantity, existing.product.stock);
    } else {
      merged.set(item.product._id, item);
    }
  }
  return [...merged.values()];
}

function saveLocalCart(items: CartItem[], storageKey = getStorageKey()) {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey, JSON.stringify(items));
  window.dispatchEvent(new Event(CART_EVENT));
}

async function saveRemoteCart(items: CartItem[]) {
  const response = await apiRequest<CartResponse>("/cart", {
    method: "PUT",
    body: JSON.stringify({
      items: items.map(({ product, quantity }) => ({
        productId: product._id,
        quantity,
      })),
    }),
  });
  return normalizeItems(response.items);
}

export async function loadCart(force = false): Promise<CartItem[]> {
  if (typeof window === "undefined") return [];
  if (!sessionStorage.getItem("accessToken")) return getCart();

  const storageKey = getStorageKey();
  if (!force && loadedCartKey === storageKey) return getCart();
  if (!force && loadingCartKey === storageKey && loadingCart) return loadingCart;

  const pending = (async () => {
    const response = await apiRequest<CartResponse>("/cart");
    const legacyItems = storageKey === CART_KEY ? [] : readStoredItems(CART_KEY);
    if (legacyItems.length) {
      const remoteItems = response.exists ? normalizeItems(response.items) : [];
      const items = await saveRemoteCart(mergeCartItems(remoteItems, legacyItems));
      localStorage.removeItem(CART_KEY);
      saveLocalCart(items, storageKey);
      return items;
    }

    const items = response.exists ? normalizeItems(response.items) : [];
    saveLocalCart(items, storageKey);
    return items;
  })();
  loadingCartKey = storageKey;
  loadingCart = pending;

  try {
    const items = await pending;
    loadedCartKey = storageKey;
    return items;
  } finally {
    if (loadingCart === pending) {
      loadingCart = null;
      loadingCartKey = null;
    }
  }
}

async function persistCart(items: CartItem[]) {
  if (!sessionStorage.getItem("accessToken")) {
    throw new Error("Please log in to save your cart to MongoDB.");
  }

  await loadCart();
  const savedItems = await saveRemoteCart(items);
  saveLocalCart(savedItems);
  loadedCartKey = getStorageKey();
  return savedItems;
}

export function addToCart(input: Product): Promise<{ ok: boolean; message: string }> {
  return queueMutation(async () => {
    if (typeof window === "undefined") return { ok: false, message: "Cart is not available." };
    const product = normalizeProduct(input);
    if (!product) return { ok: false, message: "Invalid product." };
    if (product.stock < 1) return { ok: false, message: "This product is out of stock." };

    try {
      await loadCart();
      const items = getCart();
      const existing = items.find((item) => item.product._id === product._id);

      if (existing) {
        if (existing.quantity >= product.stock) {
          return { ok: false, message: `Only ${product.stock} available in stock.` };
        }
        existing.quantity += 1;
        existing.product = product;
      } else {
        items.push({ product, quantity: 1 });
      }

      await persistCart(items);
      return { ok: true, message: `${product.name} added to cart.` };
    } catch (cause) {
      return {
        ok: false,
        message: cause instanceof Error ? cause.message : "Unable to save cart.",
      };
    }
  });
}

export function updateCartQuantity(id: string, quantity: number) {
  return queueMutation(async () => {
    await loadCart();
    const items = getCart()
      .map((item) => item.product._id === id
        ? { ...item, quantity: Math.min(Math.max(1, Math.floor(quantity)), item.product.stock) }
        : item)
      .filter((item) => item.quantity > 0);
    await persistCart(items);
  });
}

export function removeFromCart(id: string) {
  return queueMutation(async () => {
    await loadCart();
    await persistCart(getCart().filter((item) => item.product._id !== id));
  });
}

export function clearCart() {
  saveLocalCart([]);
}

export function getCartCount() {
  return getCart().reduce((total, item) => total + item.quantity, 0);
}

export function getCartSubtotal() {
  return getCart().reduce((total, item) => total + item.product.price * item.quantity, 0);
}