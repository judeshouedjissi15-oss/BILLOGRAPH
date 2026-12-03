import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { handleApiError, jsonOk, readJson } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(request);
    if (!body || typeof body !== "object" || typeof (body as { amountXOF?: unknown }).amountXOF !== "number") {
      throw new HttpError(422, "Montant de retrait invalide.");
    }
    const amountXOF = (body as { amountXOF: number }).amountXOF;
    const settings = await db.platformSettings.findUnique({ where: { id: "main" } });
    const minimum = settings?.partnerMinWithdrawalXOF ?? 30000;
    if (!Number.isInteger(amountXOF) || amountXOF < minimum) {
      throw new HttpError(422, `Le retrait minimum est de ${minimum.toLocaleString("fr-FR")} FCFA.`);
    }
    const profile = await db.partnerPayoutProfile.findUnique({ where: { userId: user.id } });
    if (!profile) throw new HttpError(422, "Configurez d'abord votre Mobile Money.");

    const withdrawal = await db.$transaction(async (tx) => {
      const commissions = await tx.partnerCommission.findMany({
        where: { referrerUserId: user.id, status: "AVAILABLE" },
        include: {
          allocations: {
            where: { withdrawal: { status: { in: ["PENDING", "APPROVED", "PROCESSING"] } } },
          },
        },
        orderBy: { availableAt: "asc" },
      });
      const available = commissions.map((commission) => ({
        commission,
        remaining: commission.remainingAmountXOF - commission.paidAmountXOF -
          commission.allocations.reduce((sum, allocation) => sum + allocation.amountXOF, 0),
      })).filter((item) => item.remaining > 0);
      const total = available.reduce((sum, item) => sum + item.remaining, 0);
      if (total < amountXOF) throw new HttpError(409, `Solde disponible insuffisant (${total} FCFA).`);

      const created = await tx.partnerWithdrawal.create({
        data: {
          userId: user.id,
          amountXOF,
          countryCode: profile.countryCode,
          operator: profile.operator,
          phoneNumber: profile.phoneNumber,
        },
      });
      let remainingRequest = amountXOF;
      for (const item of available) {
        if (remainingRequest <= 0) break;
        const allocated = Math.min(remainingRequest, item.remaining);
        await tx.partnerWithdrawalAllocation.create({
          data: { commissionId: item.commission.id, withdrawalId: created.id, amountXOF: allocated },
        });
        remainingRequest -= allocated;
      }
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    await logAudit({
      actorUserId: user.id,
      action: "PARTNER_WITHDRAWAL_REQUESTED",
      entity: "PartnerWithdrawal",
      entityId: withdrawal.id,
      metadata: { amountXOF },
    });
    return jsonOk({ withdrawal }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
