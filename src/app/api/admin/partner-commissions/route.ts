import { db } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api";
import { requireRole } from "@/lib/auth";

export async function GET() {
  try {
    await requireRole("ADMIN");
    const commissions = await db.partnerCommission.findMany({
      include: {
        referrer: { select: { name: true, email: true } },
        store: { select: { name: true, slug: true } },
        order: { select: { reference: true, totalXOF: true, status: true, createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return jsonOk({
      commissions: commissions.map((commission) => ({
        id: commission.id,
        orderReference: commission.order.reference,
        saleTotalXOF: commission.order.totalXOF,
        orderStatus: commission.order.status,
        platformAmountXOF: commission.platformAmountXOF,
        referrerAmountXOF: commission.referrerAmountXOF,
        sellerAmountXOF: commission.sellerAmountXOF,
        refundedAmountXOF: commission.refundedAmountXOF,
        remainingAmountXOF: commission.remainingAmountXOF,
        paidAmountXOF: commission.paidAmountXOF,
        status: commission.status,
        partner: commission.referrer,
        store: commission.store,
        createdAt: commission.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
