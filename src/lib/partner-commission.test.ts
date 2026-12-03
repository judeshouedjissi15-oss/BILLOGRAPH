import { describe, expect, it } from "bun:test";
import { calculatePartnerCommission } from "./partner-commission";

describe("calculatePartnerCommission", () => {
  it("splits a 10,000 XOF sale for a referred store", () => {
    expect(calculatePartnerCommission(10_000, 10, true)).toEqual({
      platformAmountXOF: 1_000,
      referrerAmountXOF: 200,
      sellerAmountXOF: 8_800,
    });
  });

  it("pays no referrer commission for an unattributed store", () => {
    expect(calculatePartnerCommission(10_000, 10, false)).toEqual({
      platformAmountXOF: 1_000,
      referrerAmountXOF: 0,
      sellerAmountXOF: 9_000,
    });
  });

  it("uses integer rounding and never returns negative amounts", () => {
    expect(calculatePartnerCommission(1_001, 10, true)).toEqual({
      platformAmountXOF: 100,
      referrerAmountXOF: 20,
      sellerAmountXOF: 881,
    });
  });
});
