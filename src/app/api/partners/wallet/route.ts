import { db } from "@/lib/db";
import { handleApiError, jsonOk, readJson } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await requireUser();
    const [profile, commissions, withdrawals, stores] = await Promise.all([
      db.partnerPayoutProfile.findUnique({ where: { userId: user.id } }),
      db.partnerCommission.findMany({
        where: { referrerUserId: user.id },
        include: {
          order: { select: { reference: true, totalXOF: true, status: true, createdAt: true } },
          store: { select: { name: true, slug: true } },
          allocations: {
            where: { withdrawal: { status: { in: ["PENDING", "APPROVED", "PROCESSING"] } } },
            select: { amountXOF: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      db.partnerWithdrawal.findMany({
        where: { userId: user.id },
        orderBy: { requestedAt: "desc" },
        take: 50,
      }),
      db.store.findMany({
        where: { referredById: user.id },
        select: { id: true, name: true, slug: true, status: true, referredAt: true },
        orderBy: { referredAt: "desc" },
      }),
    ]);
    const availableXOF = commissions.reduce((sum, commission) => {
      if (commission.status !== "AVAILABLE") return sum;
      const reserved = commission.allocations.reduce((total, allocation) => total + allocation.amountXOF, 0);
      return sum + Math.max(0, commission.remainingAmountXOF - commission.paidAmountXOF - reserved);
    }, 0);
    return jsonOk({
      profile: profile ? { countryCode: profile.countryCode, operator: profile.operator, phoneNumber: profile.phoneNumber } : null,
      stores,
      summary: {
        generatedXOF: commissions.filter((c) => c.status !== "CANCELLED").reduce((sum, c) => sum + c.referrerAmountXOF, 0),
        pendingXOF: commissions.filter((c) => c.status === "PENDING").reduce((sum, c) => sum + c.referrerAmountXOF, 0),
        availableXOF,
        paidXOF: commissions.reduce((sum, c) => sum + c.paidAmountXOF, 0),
        refundedXOF: commissions.reduce((sum, c) => sum + c.refundedAmountXOF, 0),
      },
      commissions: commissions.map((c) => ({
        id: c.id,
        orderReference: c.order.reference,
        saleTotalXOF: c.order.totalXOF,
        amountXOF: c.referrerAmountXOF,
        remainingAmountXOF: c.remainingAmountXOF,
        paidAmountXOF: c.paidAmountXOF,
        status: c.status,
        store: c.store,
        createdAt: c.createdAt,
      })),
      withdrawals,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(request);
    if (!body || typeof body !== "object") throw new HttpError(422, "Informations de versement invalides.");
    const input = body as Record<string, unknown>;
    if (input.countryCode !== undefined && input.countryCode !== "BJ") {
      throw new HttpError(422, "Seuls les versements au Bénin sont disponibles.");
    }
    if (typeof input.operator !== "string" || !["mtn_open", "moov", "sbin"].includes(input.operator)) {
      throw new HttpError(422, "Opérateur Mobile Money invalide.");
    }
    if (typeof input.phoneNumber !== "string") throw new HttpError(422, "Numéro requis.");
    const digits = input.phoneNumber.replace(/[^\d]/g, "");
    const national = digits.startsWith("229") && digits.length === 11 ? digits.slice(3) : digits;
    if (!/^\d{8}$/.test(national)) throw new HttpError(422, "Numéro béninois invalide.");
    const profile = await db.partnerPayoutProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, countryCode: "BJ", operator: input.operator, phoneNumber: `+229${national}` },
      update: { operator: input.operator, phoneNumber: `+229${national}` },
    });
    return jsonOk({ profile: { countryCode: profile.countryCode, operator: profile.operator, phoneNumber: profile.phoneNumber } });
  } catch (error) {
    return handleApiError(error);
  }
}
