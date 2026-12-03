"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Gift, Users, Store, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { formatXOF } from "@/lib/format";
import { apiFetch } from "./lib/api-client";
import { navigateTo } from "./lib/use-hash-route";
import type { User } from "@/types/api";

type ReferralSummary = {
  code: string;
  shareUrl: string;
  earnedXOF: number;
  redeemedXOF: number;
  balanceXOF: number;
  successfulReferrals: number;
  partnerStoresCount?: number;
  partnerEarnedXOF?: number;
  partnerAvailableXOF?: number;
  partnerCommissions?: Array<{
    id: string;
    orderReference: string;
    saleTotalXOF: number;
    amountXOF: number;
    remainingAmountXOF: number;
    paidAmountXOF: number;
    status: string;
    store: { name: string; slug: string };
  }>;
};

type PartnerWallet = {
  profile: { countryCode: string; operator: string; phoneNumber: string } | null;
  stores: Array<{ id: string; name: string; slug: string; status: string }>;
  summary: { generatedXOF: number; pendingXOF: number; availableXOF: number; paidXOF: number; refundedXOF: number };
  commissions: Array<{ id: string; orderReference: string; saleTotalXOF: number; amountXOF: number; status: string }>;
  withdrawals: Array<{ id: string; amountXOF: number; status: string; requestedAt: string }>;
};

export function ReferralView({ user }: { user: User | null }) {
  const { toast } = useToast();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [partnerWallet, setPartnerWallet] = useState<PartnerWallet | null>(null);
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [partnerOperator, setPartnerOperator] = useState("mtn_open");
  const [partnerPhone, setPartnerPhone] = useState("");

  useEffect(() => {
    if (!user) return;
    apiFetch<ReferralSummary>("/api/referrals")
      .then(setSummary)
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : "Le parrainage est indisponible.");
      });
    apiFetch<PartnerWallet>("/api/partners/wallet")
      .then((wallet) => {
        setPartnerWallet(wallet);
        if (wallet.profile) {
          setPartnerOperator(wallet.profile.operator);
          setPartnerPhone(wallet.profile.phoneNumber);
        }
      })
      .catch(() => setPartnerWallet(null));
  }, [user]);

  const copyLink = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.shareUrl);
      toast({ title: "Lien copié", description: "Partagez-le à vos proches." });
    } catch (copyError) {
      console.error("[referral] impossible de copier le lien:", copyError);
      toast({
        variant: "destructive",
        title: "Copie impossible",
        description: "Votre navigateur n'autorise pas l'accès au presse-papiers.",
      });
    }
  };

  const savePartnerProfile = async () => {
    try {
      await apiFetch("/api/partners/wallet", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryCode: "BJ", operator: partnerOperator, phoneNumber: partnerPhone }),
      });
      toast({ title: "Profil de paiement enregistré" });
    } catch (saveError) {
      toast({ variant: "destructive", title: "Enregistrement impossible", description: saveError instanceof Error ? saveError.message : "Réessayez." });
    }
  };

  const requestPartnerWithdrawal = async () => {
    const amountXOF = Number(withdrawalAmount);
    if (!Number.isInteger(amountXOF) || amountXOF <= 0) {
      toast({ variant: "destructive", title: "Montant invalide" });
      return;
    }
    try {
      await apiFetch("/api/partners/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountXOF }),
      });
      toast({ title: "Demande envoyée", description: "Votre retrait partenaire est en attente de validation." });
      setWithdrawalAmount("");
    } catch (requestError) {
      toast({ variant: "destructive", title: "Retrait impossible", description: requestError instanceof Error ? requestError.message : "Réessayez." });
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Gift className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold">BILLOGRAPH REFERRAL</h1>
        <p className="mt-2 text-muted-foreground">Connectez-vous pour obtenir votre lien et suivre vos crédits.</p>
        <Button className="mt-6" onClick={() => navigateTo("#/auth")}>Se connecter</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">BILLOGRAPH REFERRAL</p>
        <h1 className="mt-2 text-3xl font-bold">Partagez, gagnez des crédits</h1>
        <p className="mt-2 text-muted-foreground">
          Vos crédits sont accordés uniquement après confirmation d'un paiement réel, une seule fois par nouvel acheteur.
        </p>
      </header>

      {error && <p role="alert" className="mb-5 text-sm text-destructive">{error}</p>}

      {summary ? (
        <>
          <Card className="mb-6">
            <CardHeader><CardTitle>Votre lien personnel</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row">
              <code className="min-w-0 flex-1 break-all rounded-md bg-muted p-3 text-sm">{summary.shareUrl}</code>
              <Button onClick={() => void copyLink()}><Copy className="mr-2 size-4" aria-hidden="true" />Copier le lien</Button>
            </CardContent>
          </Card>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card><CardContent className="flex items-center gap-3 p-5"><Gift className="size-5 text-primary" aria-hidden="true" /><div><p className="text-sm text-muted-foreground">Crédits disponibles</p><p className="text-xl font-bold">{formatXOF(summary.balanceXOF)}</p></div></CardContent></Card>
            <Card><CardContent className="flex items-center gap-3 p-5"><Check className="size-5 text-primary" aria-hidden="true" /><div><p className="text-sm text-muted-foreground">Crédits gagnés</p><p className="text-xl font-bold">{formatXOF(summary.earnedXOF)}</p></div></CardContent></Card>
            <Card><CardContent className="flex items-center gap-3 p-5"><Users className="size-5 text-primary" aria-hidden="true" /><div><p className="text-sm text-muted-foreground">Achats payés parrainés</p><p className="text-xl font-bold">{summary.successfulReferrals}</p></div></CardContent></Card>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="p-5"><Store className="size-5 text-primary" /><p className="mt-2 text-sm text-muted-foreground">Boutiques attribuées</p><p className="mt-1 text-xl font-bold">{partnerWallet?.stores.length ?? summary.partnerStoresCount ?? 0}</p></CardContent></Card>
            <Card><CardContent className="p-5"><Wallet className="size-5 text-primary" /><p className="mt-2 text-sm text-muted-foreground">Solde partenaire disponible</p><p className="mt-1 text-xl font-bold">{formatXOF(partnerWallet?.summary.availableXOF ?? summary.partnerAvailableXOF ?? 0)}</p></CardContent></Card>
            <Card><CardContent className="p-5"><Gift className="size-5 text-primary" /><p className="mt-2 text-sm text-muted-foreground">Commissions partenaires</p><p className="mt-1 text-xl font-bold">{formatXOF(partnerWallet?.summary.generatedXOF ?? summary.partnerEarnedXOF ?? 0)}</p></CardContent></Card>
            <Card><CardContent className="p-5"><Check className="size-5 text-primary" /><p className="mt-2 text-sm text-muted-foreground">Déjà payé</p><p className="mt-1 text-xl font-bold">{formatXOF(partnerWallet?.summary.paidXOF ?? 0)}</p></CardContent></Card>
          </div>

          <Card className="mt-6">
            <CardHeader><CardTitle>QR code et réseau</CardTitle></CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-[180px_1fr]">
              <img src="/api/referrals/qr" alt="QR code de parrainage" className="h-44 w-44 rounded-lg border bg-white p-2" />
              <div>
                <p className="text-sm text-muted-foreground">Votre code</p>
                <p className="mt-1 font-mono text-xl font-bold">{summary.code}</p>
                <p className="mt-4 text-sm text-muted-foreground">Seule la création effective d’une boutique attribue une commission permanente.</p>
                {partnerWallet?.stores.length ? (
                  <ul className="mt-4 space-y-2 text-sm">
                    {partnerWallet.stores.map((store) => (
                      <li key={store.id} className="flex justify-between rounded-md border p-3"><span>{store.name}</span><span className="text-muted-foreground">{store.status}</span></li>
                    ))}
                  </ul>
                ) : <p className="mt-4 text-sm text-muted-foreground">Aucune boutique attribuée pour le moment.</p>}
              </div>
            </CardContent>
          </Card>
          <Card className="mt-6">
            <CardHeader><CardTitle>Portefeuille partenaire</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="partner-operator">Opérateur</Label>
                  <select id="partner-operator" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={partnerOperator} onChange={(event) => setPartnerOperator(event.target.value)}>
                    <option value="mtn_open">MTN Mobile Money</option>
                    <option value="moov">Moov Money</option>
                    <option value="sbin">Autre Mobile Money</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="partner-phone">Téléphone</Label>
                  <Input id="partner-phone" value={partnerPhone} onChange={(event) => setPartnerPhone(event.target.value)} placeholder="+229..." />
                </div>
                <div className="flex items-end"><Button type="button" variant="outline" onClick={() => void savePartnerProfile()}>Enregistrer</Button></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div className="space-y-1">
                  <Label htmlFor="partner-withdrawal">Montant du retrait</Label>
                  <Input id="partner-withdrawal" type="number" min={30000} step={1000} value={withdrawalAmount} onChange={(event) => setWithdrawalAmount(event.target.value)} placeholder="30 000 FCFA minimum" />
                </div>
                <div className="flex items-end"><Button type="button" onClick={() => void requestPartnerWithdrawal()} disabled={!partnerWallet?.summary.availableXOF}>Demander un retrait</Button></div>
              </div>
            </CardContent>
          </Card>
          <p className="mt-5 text-sm text-muted-foreground">
            Les crédits peuvent être utilisés lors d'une commande en étant connecté. Un achat par personne peut générer un crédit.
          </p>
        </>
      ) : !error ? (
        <p role="status" className="text-muted-foreground">Chargement de votre espace…</p>
      ) : null}
    </div>
  );
}
