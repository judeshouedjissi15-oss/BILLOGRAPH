import { db } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api";
import { requireRole } from "@/lib/auth";

export async function GET() {
  try {
    await requireRole("ADMIN");
    const [withdrawals, totals, commissions] = await Promise.all([
      db.partnerWithdrawal.findMany({
        include: { user: { select: { name: true, email: true } }, processor: { select: { name: true } } },
        orderBy: { requestedAt: "desc" },
        take: 200,
      }),
      db.partnerWithdrawal.groupBy({ by: ["status"], _count: { _all: true }, _sum: { amountXOF: true } }),
      db.partnerCommission.groupBy({ by: ["status"], _count: { _all: true }, _sum: { referrerAmountXOF: true, paidAmountXOF: true, refundedAmountXOF: true } }),
    ]);
    return jsonOk({
      withdrawals: withdrawals.map((withdrawal) => ({ ...withdrawal, partner: withdrawal.user })),
      withdrawalTotals: totals,
      commissionTotals: commissions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
