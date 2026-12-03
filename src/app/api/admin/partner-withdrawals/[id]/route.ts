import { db } from "@/lib/db";
import { handleApiError, jsonOk, readJson } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole("ADMIN");
    const { id } = await context.params;
    const body = await readJson(request);
    if (!body || typeof body !== "object") throw new HttpError(422, "Décision invalide.");
    const input = body as Record<string, unknown>;
    const action = input.action;
    const note = typeof input.adminNote === "string" ? input.adminNote.trim() : "";
    const providerRef = typeof input.providerRef === "string" ? input.providerRef.trim() : "";
    const current = await db.partnerWithdrawal.findUnique({ where: { id }, include: { allocations: true } });
    if (!current) throw new HttpError(404, "Demande introuvable.");
    if (current.status === "PAID" || current.status === "REJECTED") throw new HttpError(409, "Demande déjà clôturée.");

    if (action === "approve") {
      const changed = await db.partnerWithdrawal.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED", adminNote: note || null, processedBy: admin.id, processedAt: new Date() },
      });
      if (changed.count !== 1) throw new HttpError(409, "Cette demande vient d'être prise en charge.");
    } else if (action === "reject") {
      if (!note) throw new HttpError(422, "Un motif de refus est obligatoire.");
      const changed = await db.partnerWithdrawal.updateMany({
        where: { id, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "REJECTED", adminNote: note, processedBy: admin.id, processedAt: new Date() },
      });
      if (changed.count !== 1) throw new HttpError(409, "Cette demande ne peut plus être refusée.");
    } else if (action === "paid") {
      if (!providerRef) throw new HttpError(422, "La référence du transfert vérifié est obligatoire.");
      await db.$transaction(async (tx) => {
        const withdrawal = await tx.partnerWithdrawal.findUnique({ where: { id } });
        if (!withdrawal || withdrawal.status !== "APPROVED") throw new HttpError(409, "Seule une demande approuvée peut être payée.");
        await tx.partnerWithdrawal.update({
          where: { id },
          data: { status: "PAID", providerRef, adminNote: note || withdrawal.adminNote, processedBy: admin.id, processedAt: new Date() },
        });
        const allocations = await tx.partnerWithdrawalAllocation.findMany({
          where: { withdrawalId: id },
          include: { commission: true },
        });
        for (const allocation of allocations) {
          const paidAmountXOF = allocation.commission.paidAmountXOF + allocation.amountXOF;
          if (paidAmountXOF > allocation.commission.referrerAmountXOF) throw new HttpError(409, "Commission partenaire déjà soldée.");
          await tx.partnerCommission.update({
            where: { id: allocation.commissionId },
            data: {
              paidAmountXOF,
              status: paidAmountXOF >= allocation.commission.remainingAmountXOF ? "PAID" : "AVAILABLE",
            },
          });
        }
      });
    } else {
      throw new HttpError(422, "Action invalide.");
    }

    await logAudit({
      actorUserId: admin.id,
      action: `PARTNER_WITHDRAWAL_${String(action).toUpperCase()}`,
      entity: "PartnerWithdrawal",
      entityId: id,
      metadata: { providerRef: providerRef || null, adminNote: note || null },
    });
    return jsonOk({ withdrawal: await db.partnerWithdrawal.findUniqueOrThrow({ where: { id } }) });
  } catch (error) {
    return handleApiError(error);
  }
}
