"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { formatXOF } from "@/lib/format";
import { apiFetch } from "../lib/api-client";

type Withdrawal = {
  id: string;
  amountXOF: number;
  operator: string;
  phoneNumber: string;
  status: string;
  providerRef: string | null;
  adminNote: string | null;
  requestedAt: string;
  partner: { name: string; email: string };
};

export function PartnerWithdrawalsTab({ readOnly = false }: { readOnly?: boolean }) {
  const { toast } = useToast();
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ withdrawals: Withdrawal[] }>("/api/admin/partner-withdrawals");
      setWithdrawals(data.withdrawals);
    } catch (error) {
      toast({ variant: "destructive", title: "Retraits partenaires indisponibles", description: error instanceof Error ? error.message : "Réessayez." });
    }
  }, [toast]);
  useEffect(() => { void load(); }, [load]);

  const decide = async (id: string, action: "approve" | "reject" | "paid") => {
    setBusy(id);
    try {
      await apiFetch(`/api/admin/partner-withdrawals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, providerRef: references[id], adminNote: notes[id] }),
      });
      toast({ title: "Retrait partenaire mis à jour" });
      await load();
    } catch (error) {
      toast({ variant: "destructive", title: "Action impossible", description: error instanceof Error ? error.message : "Réessayez." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Retraits Partners</CardTitle><CardDescription>Validation, rejet et paiement vérifié des commissions partenaires.</CardDescription></CardHeader>
      <CardContent>
        {withdrawals.length ? (
          <ul className="divide-y">
            {withdrawals.map((item) => (
              <li key={item.id} className="space-y-3 py-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div><p className="font-semibold">{item.partner.name} · {formatXOF(item.amountXOF)}</p><p className="text-sm text-muted-foreground">{item.partner.email} · {item.operator} · {item.phoneNumber}</p><p className="text-xs text-muted-foreground">{item.status} · {new Date(item.requestedAt).toLocaleString("fr-FR")}</p></div>
                </div>
                {!readOnly && (
                  <>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input value={references[item.id] ?? ""} onChange={(event) => setReferences((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Référence du transfert vérifié" />
                      <Input value={notes[item.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Note ou motif de refus" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {item.status === "PENDING" ? <><Button size="sm" disabled={busy === item.id} onClick={() => void decide(item.id, "approve")}>Approuver</Button><Button size="sm" variant="destructive" disabled={busy === item.id} onClick={() => void decide(item.id, "reject")}>Refuser</Button></> : null}
                      {item.status === "APPROVED" ? <Button size="sm" disabled={busy === item.id || !(references[item.id] ?? "").trim()} onClick={() => void decide(item.id, "paid")}>Marquer payé</Button> : null}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="py-8 text-center text-sm text-muted-foreground">Aucune demande de retrait partenaire.</p>}
      </CardContent>
    </Card>
  );
}
