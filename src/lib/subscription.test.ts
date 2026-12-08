import { describe, expect, it } from "vitest";
import { accessOf, daysLeft, endAfterDays, extendEnd, isReadOnly } from "./subscription";

const end = new Date("2026-12-07T00:00:00Z"); // dernier jour payé ; il finit à 23:00 UTC (minuit sur place)
const phase = (now: string, status = "ACTIVE") => accessOf({ status, subscriptionEndsAt: end }, undefined, new Date(now)).phase;
const day = (d: Date) => d.toISOString().slice(0, 10);

describe("abonnement", () => {
  it("actif, puis messages à 15 jours de l'échéance", () => {
    expect(phase("2026-11-01T12:00:00Z")).toBe("active");
    expect(phase("2026-11-25T12:00:00Z")).toBe("warning");
    expect(phase("2026-12-07T22:59:00Z")).toBe("warning");
  });
  it("échéance passée : 24 h de grâce, puis verrouillé", () => {
    expect(phase("2026-12-07T23:00:00Z")).toBe("grace");
    expect(phase("2026-12-08T22:59:00Z")).toBe("grace");
    expect(phase("2026-12-08T23:00:00Z")).toBe("locked");
  });
  it("verrouillage par l'éditeur, lecture seule, sans échéance", () => {
    expect(phase("2026-11-01T12:00:00Z", "SUSPENDED")).toBe("locked");
    expect(isReadOnly({ status: "READ_ONLY", subscriptionEndsAt: null })).toBe(true);
    expect(accessOf({ status: "ACTIVE", subscriptionEndsAt: null }).phase).toBe("active");
  });
  it("essai : messages les cinq derniers jours seulement", () => {
    const trial = { status: "ACTIVE", subscriptionEndsAt: end, isTrial: true };
    expect(accessOf(trial, undefined, new Date("2026-11-30T12:00:00Z")).phase).toBe("active");
    expect(accessOf(trial, undefined, new Date("2026-12-04T12:00:00Z")).phase).toBe("warning");
  });
  it("jours restants", () => expect(daysLeft(end, new Date("2026-12-05T12:00:00Z"))).toBe(3));
  it("un paiement prolonge la période en cours, ou repart d'aujourd'hui après une coupure", () => {
    expect(day(extendEnd(end, 1, new Date("2026-12-01T12:00:00Z")))).toBe("2027-01-07");
    expect(day(extendEnd(end, 1, new Date("2027-03-10T12:00:00Z")))).toBe("2027-04-09");
    expect(day(extendEnd(new Date("2027-01-31T00:00:00Z"), 1, new Date("2027-01-15T12:00:00Z")))).toBe("2027-02-28");
  });
  it("essai de 14 jours, aujourd'hui compris", () => expect(day(endAfterDays(14, new Date("2026-12-07T12:00:00Z")))).toBe("2026-12-20"));
});
