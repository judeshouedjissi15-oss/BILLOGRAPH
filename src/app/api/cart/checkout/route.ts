import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError, readJson } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { getProvider, publicOrigin } from "@/lib/payments";
import { getActiveProductPrice } from "@/lib/product-pricing";
import { newOrderReference } from "@/lib/slug";
import { confirmOrderPayment } from "@/lib/order-confirm";
import { calculatePartnerCommission } from "@/lib/partner-commission";
import { logAudit } from "@/lib/audit";
import { rateLimit, clientIp } from "@/lib/rate-limit";

const schema = z.object({
  items: z.array(z.object({
    slug: z.string().trim().min(1),
    quantity: z.number().int().min(1).max(20),
  })).min(1).max(20),
  customer: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(30).optional(),
  }),
  paymentMethod: z.literal("FEDAPAY").default("FEDAPAY"),
});

export async function POST(req: Request) {
  try {
    rateLimit(`cart-orders:${clientIp(req)}`, 10, 60_000);
    const body = schema.parse(await readJson(req));

    const slugs = [...new Set(body.items.map((item) => item.slug))];
    const products = await db.product.findMany({
      where: { slug: { in: slugs }, status: "PUBLISHED" },
      include: { store: true },
    });
    if (products.length !== slugs.length) {
      throw new HttpError(404, "Un ou plusieurs produits du panier ne sont plus disponibles");
    }

    const storeIds = new Set(products.map((product) => product.storeId));
    if (storeIds.size !== 1) {
      throw new HttpError(422, "Le panier doit contenir les produits d'une seule boutique");
    }
    const store = products[0].store;
    if (store.status !== "ACTIVE") {
      throw new HttpError(409, "Cette boutique est actuellement indisponible");
    }

    const settings = await db.platformSettings.findUnique({ where: { id: "main" } });
    const commissionPercent = settings?.commissionPercent ?? 10;
    const rowMap = new Map(products.map((product) => [product.slug, product]));
    let subtotalXOF = 0;
    for (const item of body.items) {
      const product = rowMap.get(item.slug);
      if (!product) throw new HttpError(404, "Produit introuvable");
      if (product.type === "PHYSICAL" && product.stock !== null && item.quantity > product.stock) {
        throw new HttpError(409, `Stock insuffisant pour « ${product.title} »`);
      }
      subtotalXOF += getActiveProductPrice(product) * item.quantity;
    }

    const isFree = subtotalXOF === 0;
    const commissionXOF = isFree ? 0 : Math.round((subtotalXOF * commissionPercent) / 100);
    const partnerSplit = calculatePartnerCommission(
      subtotalXOF,
      commissionPercent,
      Boolean(store.referredById),
      settings?.partnerCommissionPercent ?? 2,
    );
    const provider = isFree ? null : await getProvider("FEDAPAY");
    if (!isFree && !provider) {
      throw new HttpError(422, "Les paiements ne sont pas encore activés sur la plateforme.");
    }

    const created = await db.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { email: body.customer.email },
        create: { email: body.customer.email, name: body.customer.name, phone: body.customer.phone },
        update: { name: body.customer.name, phone: body.customer.phone ?? undefined },
      });

      for (const item of body.items) {
        const product = rowMap.get(item.slug);
        if (!product) throw new HttpError(404, "Produit introuvable");
        if (product.type === "PHYSICAL") {
          const stock = await tx.product.updateMany({
            where: { id: product.id, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (stock.count !== 1) throw new HttpError(409, `Stock insuffisant pour « ${product.title} »`);
        }
      }

      const order = await tx.order.create({
        data: {
          reference: newOrderReference(),
          storeId: store.id,
          customerId: customer.id,
          status: "PENDING",
          totalXOF: subtotalXOF,
          commissionXOF,
          partnerCommissionXOF: partnerSplit.referrerAmountXOF,
          paymentMethod: isFree ? "FREE" : "FEDAPAY",
        },
      });

      for (const item of body.items) {
        const product = rowMap.get(item.slug);
        if (!product) continue;
        await tx.orderItem.create({
          data: {
            orderId: order.id,
            productId: product.id,
            titleSnapshot: product.title,
            unitPriceXOF: getActiveProductPrice(product),
            quantity: item.quantity,
          },
        });
      }

      if (store.referredById && partnerSplit.referrerAmountXOF > 0) {
        await tx.partnerCommission.create({
          data: {
            orderId: order.id,
            storeId: store.id,
            referrerUserId: store.referredById,
            platformAmountXOF: partnerSplit.platformAmountXOF,
            referrerAmountXOF: partnerSplit.referrerAmountXOF,
            sellerAmountXOF: partnerSplit.sellerAmountXOF,
            originalTotalXOF: subtotalXOF,
            remainingAmountXOF: partnerSplit.referrerAmountXOF,
            ratePercent: settings?.partnerCommissionPercent ?? 2,
          },
        });
      }

      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          provider: isFree ? "FREE" : "FEDAPAY",
          status: "INITIATED",
          amountXOF: subtotalXOF,
        },
      });
      return { order, payment };
    });

    await logAudit({
      action: "CART_ORDER_CREATED",
      entity: "Order",
      entityId: created.order.id,
      metadata: { reference: created.order.reference, itemCount: body.items.length, totalXOF: subtotalXOF },
    });

    if (isFree) {
      const confirmed = await confirmOrderPayment({
        reference: created.order.reference,
        outcome: "SUCCESS",
        provider: "FREE",
      });
      return jsonOk({
        order: { reference: confirmed.order.reference, status: confirmed.order.status, totalXOF: subtotalXOF, paymentMethod: "FREE" },
        checkout: { flow: "free", reference: confirmed.order.reference },
      }, 201);
    }

    const initiated = await provider!.initiate({
      reference: created.order.reference,
      amountXOF: subtotalXOF,
      customer: body.customer,
      description: `Panier ${created.order.reference} — ${body.items.length} article(s)`,
      callbackUrl: `${publicOrigin(req)}/#/commande/${created.order.reference}`,
    });
    await db.payment.update({
      where: { id: created.payment.id },
      data: { providerRef: initiated.providerRef },
    });
    return jsonOk({
      order: { reference: created.order.reference, status: "PENDING", totalXOF: subtotalXOF, paymentMethod: "FEDAPAY" },
      checkout: {
        flow: initiated.flow,
        ...(initiated.redirectUrl ? { redirectUrl: initiated.redirectUrl } : {}),
        reference: created.order.reference,
      },
    }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
