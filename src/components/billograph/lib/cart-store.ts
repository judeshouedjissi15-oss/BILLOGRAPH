export type CartItem = {
  slug: string;
  quantity: number;
};

const CART_KEY = "blg:cart";

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.slug === "string")
      .map((item) => ({
        slug: item.slug,
        quantity: Math.max(1, Math.min(20, Number.isInteger(item.quantity) ? item.quantity : 1)),
      }));
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("blg-cart-change"));
}

export function addToCart(slug: string, quantity = 1) {
  const cart = getCart();
  const existing = cart.find((item) => item.slug === slug);
  if (existing) {
    existing.quantity = Math.min(20, existing.quantity + quantity);
  } else {
    cart.push({ slug, quantity: Math.max(1, Math.min(20, quantity)) });
  }
  saveCart(cart);
}

export function updateCartQuantity(slug: string, quantity: number) {
  const cart = getCart()
    .map((item) => item.slug === slug
      ? { ...item, quantity: Math.max(1, Math.min(20, quantity)) }
      : item)
    .filter((item) => item.quantity > 0);
  saveCart(cart);
}

export function removeFromCart(slug: string) {
  saveCart(getCart().filter((item) => item.slug !== slug));
}

export function clearCart() {
  saveCart([]);
}
