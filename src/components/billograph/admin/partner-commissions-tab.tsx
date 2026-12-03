"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatXOF } from "@/lib/format";
import { apiFetch } from "../lib/api-client";

type Commission = {
  id: string;
  orderReference: string;
  saleTotalXOF: number;
  orderStatus: string;
  platformAmountXOF: number;
  referrerAmountXOF: number;
  sellerAmountXOF: number;
  refundedAmountXOF: number;
  remainingAmountXOF: number;
  paidAmountXOF: number;
  status: string;
  partner: { name: string; email: string };
  store: { name: string; slug: string };
  createdAt: string;
};

export function PartnerCommissionsTab() {
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ commissions: Commission[] }>("/api/admin/partner-commissions");
      setCommissions(data.commissions);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les commissions.");
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Commissions BILLOGRAPH Partners</CardTitle>
        <CardDescription>Répartition plateforme, parrain, vendeur et ajustements de remboursement.</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {commissions.length ? (
          <ul className="divide-y rounded-lg border px-3">
            {commissions.map((commission) => (
              <li key={commission.id} className="py-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-medium">{commission.orderReference} · {commission.store.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{commission.partner.name} · {commission.partner.email} · {commission.orderStatus}</p>
                  </div>
                  <div className="grid gap-1 text-right text-sm">
                    <p>Vente : <strong>{formatXOF(commission.saleTotalXOF)}</strong></p>
                    <p>Plateforme : {formatXOF(commission.platformAmountXOF)} · Parrain : {formatXOF(commission.referrerAmountXOF)}</p>
                    <p>Vendeur : {formatXOF(commission.sellerAmountXOF)} · Statut : {commission.status}</p>
                    {commission.refundedAmountXOF > 0 ? <p className="text-amber-700">Remboursé : {formatXOF(commission.refundedAmountXOF)}</p> : null}
                    <p className="text-xs text-muted-foreground">Payé : {formatXOF(commission.paidAmountXOF)} · restant : {formatXOF(commission.remainingAmountXOF)}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="py-8 text-center text-sm text-muted-foreground">Aucune commission partenaire.</p>}
        <Button type="button" variant="outline" className="mt-4" onClick={() => void load()}>Actualiser</Button>
      </CardContent>
    </Card>
  );
}
