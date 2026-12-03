export const PARTNER_REFERRER_PERCENT = 2;

export function calculatePartnerCommission(
  totalXOF: number,
  platformPercent: number,
  hasReferrer: boolean,
  referrerPercent = PARTNER_REFERRER_PERCENT,
) {
  const safeTotal = Math.max(0, Math.floor(totalXOF));
  const safePlatformPercent = Math.max(0, Math.min(50, Math.floor(platformPercent)));
  const platformAmountXOF = Math.round((safeTotal * safePlatformPercent) / 100);
  const safeReferrerPercent = Math.max(0, Math.min(50, Math.floor(referrerPercent)));
  const referrerAmountXOF = hasReferrer
    ? Math.round((safeTotal * safeReferrerPercent) / 100)
    : 0;
  const sellerAmountXOF = safeTotal - platformAmountXOF - referrerAmountXOF;

  return {
    platformAmountXOF,
    referrerAmountXOF,
    sellerAmountXOF,
  };
}
