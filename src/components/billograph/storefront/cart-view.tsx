"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Minus, Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "../lib/api-client";
import {
  clearCart,
  getCart,
  removeFromCart,
  updateCartQuantity,
  type CartItem,
} from "../lib/cart-store";
import { navigateTo } from "../lib/use-hash-route";
import { formatXOF } from "@/lib/format";
import { getActiveProductPrice } from "@/lib/product-pricing";
import type { CheckoutResponse, PaymentStatusInfo, PublicProductDetail } from "@/types/api";

type CartProduct = PublicProductDetail & {
  store: { name: string; slug: string; color: string };
};

export function CartView() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<CartProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentsStatus, setPaymentsStatus] = useState<PaymentStatusInfo | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const cart = getCart();
      setItems(cart);
      if (cart.length === 0) {
        setProducts([]);
        setLoading(false);
        return;
      }
      try {
        const unique = await Promise.all(
          [...new Set(cart.map((item) => item.slug))].map((slug) =>
            apiFetch<{ product: PublicProductDetail; store: CartProduct["store"] }>(
              `/api/products/slug/${slug}`,
            ),
          ),
        );
        setProducts(unique.map((entry) => ({ ...entry.product, store: entry.store })));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Impossible de charger le panier.");
      } finally {
        setLoading(false);
      }
    };
    void load();
    return () => undefined;
  }, []);

  useEffect(() => {
    void apiFetch<PaymentStatusInfo>("/api/payments/status")
      .then(setPaymentsStatus)
      .catch(() => setPaymentsStatus(null));
  }, []);

  const rows = useMemo(
    () => items.flatMap((item) => {
      const product = products.find((candidate) => candidate.slug === item.slug);
      return product ? [{ item, product }] : [];
    }),
    [items, products],
  );

  const subtotal = rows.reduce(
    (sum, row) => sum + getActiveProductPrice(row.product) * row.item.quantity,
    0,
  );
  const stores = new Set(rows.map((row) => row.product.store.slug));
  const mixedStores = stores.size > 1;

  const changeQuantity = (slug: string, quantity: number) => {
    updateCartQuantity(slug, quantity);
    setItems(getCart());
  };

  const remove = (slug: string) => {
    removeFromCart(slug);
    setItems(getCart());
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (rows.length === 0 || mixedStores) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<CheckoutResponse>("/api/cart/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({ slug: item.slug, quantity: item.quantity })),
          customer: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim() || undefined,
          },
          paymentMethod: "FEDAPAY",
        }),
      });
      clearCart();
      if (data.checkout.flow === "redirect" && data.checkout.redirectUrl) {
        window.location.assign(data.checkout.redirectUrl);
      } else {
        navigateTo(`#/commande/${data.order.reference}`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "La commande a échoué.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <ShoppingCart className="size-12 text-muted-foreground" />
        <h1 className="mt-5 text-2xl font-bold">Votre panier est vide</h1>
        <p className="mt-2 text-muted-foreground">Explorez le marché pour ajouter des produits.</p>
        <Button className="mt-6" onClick={() => navigateTo("#/market")}>Voir le marché</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
        <ShoppingCart className="size-7 text-primary" /> Mon panier
      </h1>
      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
      {mixedStores ? (
        <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Le panier ne peut contenir que les produits d’une même boutique pour cette commande.
        </p>
      ) : null}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {rows.map(({ item, product }) => (
            <Card key={item.slug}>
              <CardContent className="flex gap-4 p-4">
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt="" className="size-20 rounded-lg object-cover" />
                ) : (
                  <div className="flex size-20 items-center justify-center rounded-lg bg-muted">
                    <Package className="size-7" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <button className="font-semibold hover:underline" onClick={() => navigateTo(`#/produit/${product.slug}`)}>
                    {product.title}
                  </button>
                  <p className="mt-1 text-xs text-muted-foreground">{product.store.name}</p>
                  <p className="mt-2 font-bold">{formatXOF(getActiveProductPrice(product) * item.quantity)}</p>
                  {product.type === "PHYSICAL" ? (
                    <div className="mt-3 flex items-center gap-2">
                      <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => changeQuantity(item.slug, item.quantity - 1)} disabled={item.quantity <= 1}>
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                      <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => changeQuantity(item.slug, item.quantity + 1)} disabled={product.stock !== null && item.quantity >= product.stock}>
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
                <Button type="button" size="icon" variant="ghost" className="size-9 text-destructive" onClick={() => remove(item.slug)} aria-label={`Retirer ${product.title}`}>
                  <Trash2 className="size-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardContent className="p-5">
            <form onSubmit={(event) => void handleSubmit(event)}>
              <h2 className="font-semibold">Finaliser la commande</h2>
              <div className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cart-name">Nom complet</Label>
                  <Input id="cart-name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cart-email">Email</Label>
                  <Input id="cart-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cart-phone">Téléphone</Label>
                  <Input id="cart-phone" value={phone} onChange={(event) => setPhone(event.target.value)} />
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between border-t pt-4">
                <span className="text-sm text-muted-foreground">Sous-total</span>
                <span className="text-lg font-bold">{formatXOF(subtotal)}</span>
              </div>
              <Button type="submit" className="mt-5 h-11 w-full" disabled={submitting || mixedStores || rows.length !== items.length}>
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
                {submitting ? "Création…" : "Payer la commande"}
              </Button>
              {paymentsStatus && !paymentsStatus.configured && subtotal > 0 ? (
                <p className="mt-3 text-xs text-destructive">Les paiements ne sont pas encore configurés.</p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
