import { z } from "zod";
import { db } from "@/lib/db";
import { jsonOk, handleApiError, readJson } from "@/lib/api";
import { requireRole, HttpError } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

type RouteContext = { params: Promise<{ reference: string }> };

const bodySchema = z.object({
  amountXOF: z.number().int().positive().optional(),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(req: Request, context: RouteContext) {
  try {
    const admin = await requireRole("ADMIN");
    const { reference } = await context.params;
    const body = bodySchema.parse(await readJson(req));

    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { reference },
        include: { payment: true, partnerCommission: true },
      });
      if (!order) throw new HttpError(404, "Commande introuvable");
      if (!order.payment || order.payment.status !== "SUCCESS") {
        throw new HttpError(409, "Seule une commande payée peut être remboursée");
      }
      if (!["PAID", "DELIVERED", "REFUNDED"].includes(order.status)) {
        throw new HttpError(409, "Cette commande ne peut pas être remboursée");
      }

      const amountXOF = body.amountXOF ?? order.totalXOF - order.refundedXOF;
      if (amountXOF <= 0) throw new HttpError(409, "Cette commande est déjà entièrement remboursée");
      const alreadyRefunded = order.refundedXOF;
      const refundTotal = alreadyRefunded + amountXOF;
      if (refundTotal > order.totalXOF) {
        throw new HttpError(422, "Le remboursement dépasse le montant de la commande");
      }
      const isFullRefund = refundTotal === order.totalXOF;

      await tx.order.update({
        where: { id: order.id },
        data: {
          refundedXOF: refundTotal,
          status: isFullRefund ? "REFUNDED" : order.status,
        },
      });

      if (order.partnerCommission) {
        const partnerRefundAmount = Math.round(
          (order.partnerCommission.referrerAmountXOF * amountXOF) / order.totalXOF,
        );
        const nextRefunded = order.partnerCommission.refundedAmountXOF + partnerRefundAmount;
        const nextRemaining = Math.max(
          0,
          order.partnerCommission.referrerAmountXOF - nextRefunded,
        );
        await tx.partnerCommission.update({
          where: { id: order.partnerCommission.id },
          data: {
            refundedAmountXOF: nextRefunded,
            remainingAmountXOF: nextRemaining,
            status: isFullRefund
              ? "REFUNDED"
              : order.partnerCommission.status === "PAID"
                ? "PAID"
                : "ADJUSTED",
          },
        });
      }

      if (isFullRefund) {
        await tx.downloadToken.deleteMany({ where: { orderId: order.id } });
      }
      await tx.paymentEvent.create({
        data: {
          paymentId: order.payment.id,
          type: "REFUND_RECORDED",
          payload: JSON.stringify({
            reference,
            amountXOF,
            reason: body.reason,
            refundedXOF: refundTotal,
          }).slice(0, 2000),
          signatureValid: true,
        },
      });

      return { orderId: order.id, amountXOF, refundTotal, isFullRefund };
    });

    await logAudit({
      actorUserId: admin.id,
      action: "ORDER_REFUND_RECORDED",
      entity: "Order",
      entityId: result.orderId,
      metadata: {
        reference,
        amountXOF: result.amountXOF,
        refundedXOF: result.refundTotal,
        fullRefund: result.isFullRefund,
        reason: body.reason,
      },
    });

    return jsonOk({
      order: {
        reference,
        status: result.isFullRefund ? "REFUNDED" : "PAID",
        refundedXOF: result.refundTotal,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
