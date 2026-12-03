import { jsPDF } from "jspdf";
import { z } from "zod";
import { db } from "@/lib/db";
import { handleApiError, readJson } from "@/lib/api";
import { HttpError } from "@/lib/auth";
import { formatXOF } from "@/lib/format";

type RouteContext = { params: Promise<{ reference: string }> };

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export async function POST(req: Request, context: RouteContext) {
  try {
    const { reference } = await context.params;
    const body = schema.parse(await readJson(req));
    const order = await db.order.findUnique({
      where: { reference },
      include: {
        customer: true,
        store: true,
        items: true,
        payment: true,
      },
    });
    if (!order) throw new HttpError(404, "Commande introuvable");
    if (order.customer.email.toLowerCase() !== body.email) {
      throw new HttpError(403, "Cet email ne correspond pas à la commande");
    }
    if (!["PAID", "DELIVERED", "REFUNDED"].includes(order.status)) {
      throw new HttpError(409, "Une facture est disponible uniquement après paiement");
    }

    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    let y = 18;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.text("BILLOGRAPH", 18, y);
    pdf.setFontSize(11);
    pdf.text("FACTURE", pageWidth - 18, y, { align: "right" });

    y += 12;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(`Référence : ${order.reference}`, 18, y);
    y += 5;
    pdf.text(`Date : ${order.paidAt?.toLocaleDateString("fr-FR") ?? order.createdAt.toLocaleDateString("fr-FR")}`, 18, y);
    y += 5;
    pdf.text(`Statut : ${order.status}`, 18, y);

    y += 12;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text("Vendeur", 18, y);
    pdf.text("Client", 110, y);
    y += 6;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(order.store.name, 18, y);
    pdf.text(order.customer.name, 110, y);
    y += 5;
    pdf.text(order.store.phone ?? "", 18, y);
    pdf.text(order.customer.email, 110, y);
    y += 5;
    pdf.text(order.customer.phone ?? "", 110, y);

    y += 12;
    pdf.setFont("helvetica", "bold");
    pdf.text("Article", 18, y);
    pdf.text("Qté", 145, y, { align: "right" });
    pdf.text("Montant", pageWidth - 18, y, { align: "right" });
    y += 3;
    pdf.line(18, y, pageWidth - 18, y);
    y += 7;

    pdf.setFont("helvetica", "normal");
    for (const item of order.items) {
      const title = pdf.splitTextToSize(item.titleSnapshot, 115)[0] as string;
      pdf.text(title, 18, y);
      pdf.text(String(item.quantity), 145, y, { align: "right" });
      pdf.text(formatXOF(item.quantity * item.unitPriceXOF), pageWidth - 18, y, { align: "right" });
      y += 8;
    }

    y += 4;
    pdf.line(18, y, pageWidth - 18, y);
    y += 8;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text("Total TTC", 18, y);
    pdf.text(formatXOF(order.totalXOF), pageWidth - 18, y, { align: "right" });

    y += 12;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("Paiement vérifié après confirmation du prestataire.", 18, y);

    const bytes = pdf.output("arraybuffer");
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="facture-${order.reference}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
