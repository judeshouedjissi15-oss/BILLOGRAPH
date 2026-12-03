import QRCode from "qrcode";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { randomBytes } from "node:crypto";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    let referral = await db.buyerReferralCode.findUnique({ where: { userId: user.id } });
    if (!referral) {
      for (let attempt = 0; attempt < 5 && !referral; attempt += 1) {
        try {
          referral = await db.buyerReferralCode.create({
            data: { userId: user.id, code: randomBytes(6).toString("hex").toUpperCase() },
          });
        } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
          referral = await db.buyerReferralCode.findUnique({ where: { userId: user.id } });
        }
      }
    }
    if (!referral) throw new Error("Impossible de créer le code de parrainage");

    const origin = new URL(request.url).origin;
    const url = `${origin}/#/dashboard/creer-boutique?ref=${encodeURIComponent(referral.code)}`;
    const svg = await QRCode.toString(url, { type: "svg", margin: 2, width: 512 });
    return new Response(svg, {
      status: 200,
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=300" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
