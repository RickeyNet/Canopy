import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { listPacks, loadPack, renewalErrors, readPackFile, validatePack } from "../../src/core/packs";
import { addYears, certExpiry, expiringSoon, expiries, expiryLabel, expiryTone } from "../../src/core/renewal";
import { totalXp } from "../../src/core/xp";
import { isCertPack, type AppData, type CertPack, type EarnedCert } from "../../src/core/types";

const TODAY = "2026-12-12";
const catalog = listPacks();
const expiry = (packId: string, earned: EarnedCert[], today = TODAY) =>
  certExpiry(earned.find((e) => e.packId === packId)!, earned, catalog, today);
const withEarned = (earned: EarnedCert[]): AppData => ({ ...defaultData(), profile: { earned, activeTrackIds: [] } });

describe("renewal blocks on bundled packs", () => {
  it("every bundled cert pack has a valid renewal block read from the vendor's policy", () => {
    const certs = catalog.filter(isCertPack);
    expect(certs.length).toBe(92);
    const known = new Set(catalog.map((p) => p.id));
    for (const p of certs) {
      expect(p.renewal, p.id).toBeDefined();
      expect(validatePack(p), p.id).toEqual([]);
      for (const id of [...(p.renewal!.renewedBy ?? []), ...Object.keys(p.renewal!.ceFrom ?? {})]) expect(known.has(id), `${p.id} -> ${id}`).toBe(true);
    }
  });

  it("validity per vendor: Cisco, CompTIA, AWS and HPE Aruba 3 years, Palo Alto Networks 2, Microsoft 1 (Fundamentals never), Hack The Box never", () => {
    const years: Record<string, Set<number | null>> = {};
    for (const p of catalog.filter(isCertPack)) (years[p.vendor] ??= new Set()).add(p.renewal!.validityYears);
    expect(years).toEqual({
      Cisco: new Set([3]), CompTIA: new Set([3]), AWS: new Set([3]), "HPE Aruba Networking": new Set([3]),
      "Palo Alto Networks": new Set([2]), "Hack The Box": new Set([null]), Microsoft: new Set([1, null]),
    });
  });

  it("CE credits per cert as the vendors publish them", () => {
    const ce = (id: string) => (loadPack(id) as CertPack).renewal!.ceCredits;
    expect([ce("ccna-200-301"), ce("scor-350-701"), ce("sise-300-715")]).toEqual([30, 80, 40]);
    expect([ce("aplus-220-1201"), ce("netplus-n10-009"), ce("secplus-sy0-801"), ce("cysa-cs0-004"), ce("securityx-cas-005")])
      .toEqual([20, 30, 50, 60, 75]);
    expect(ce("aws-clf-c02")).toBeUndefined();
  });

  it("validatePack reports a bad renewal block; a custom pack may leave it out", () => {
    const p = loadPack("ccna-200-301") as CertPack;
    expect(renewalErrors({ ...p.renewal, validityYears: 0, renewedBy: ["ccna-200-301"], policyUrl: "http://x" }, p.id)).toEqual([
      "renewal.validityYears must be a whole number of years from 1 to 10, or null when the cert never expires",
      "renewal.renewedBy lists the pack itself",
      "renewal.policyUrl must be an https URL",
    ]);
    expect(renewalErrors({ validityYears: null, ceCredits: 5, policyUrl: "https://x", retrieved: TODAY }, "x"))
      .toEqual(["a cert that never expires has no renewal rules"]);
    const { renewal: _r, ...bare } = p;
    expect(validatePack({ ...bare, id: "mine" })).toEqual([]);
  });

  it("an imported pack keeps a valid renewal block and is refused with a bad one", () => {
    const p = loadPack("ccna-200-301") as CertPack;
    const ok = readPackFile(JSON.stringify({ ...p, id: "my-ccna" }), []);
    expect(ok.pack && (ok.pack as CertPack).renewal).toEqual(p.renewal);
    const bad = readPackFile(JSON.stringify({ ...p, id: "my-ccna", renewal: { ...p.renewal, ceCredits: -1 } }), []);
    expect(bad.errors).toContain("renewal.ceCredits must be a number above 0");
  });
});

describe("certExpiry", () => {
  it("adds whole years; Feb 29 falls back to Feb 28", () => {
    expect(addYears("2024-02-29", 3)).toBe("2027-02-28");
    expect(addYears("2025-06-15", 3)).toBe("2028-06-15");
  });

  it("Cisco: a CCNA earned 3+ years ago is expired", () => {
    const x = expiry("ccna-200-301", [{ packId: "ccna-200-301", on: "2023-06-01" }]);
    expect(x).toMatchObject({ state: "expired", expires: "2026-06-01", since: "2023-06-01" });
    expect(x.daysLeft).toBeLessThan(0);
    expect(expiryTone(x)).toBe("bad");
    expect(expiryLabel(x)).toBe("Expired 2026-06-01");
  });

  it("Cisco: passing a Professional exam while CCNA is active renews it from that day", () => {
    const earned = [{ packId: "ccna-200-301", on: "2023-06-01" }, { packId: "scor-350-701", on: "2025-03-10" }];
    expect(expiry("ccna-200-301", earned)).toMatchObject({ state: "active", expires: "2028-03-10", renewedVia: "scor-350-701" });
  });

  it("Cisco: a Professional exam passed after CCNA lapsed doesn't bring it back", () => {
    const earned = [{ packId: "ccna-200-301", on: "2022-01-01" }, { packId: "scor-350-701", on: "2025-03-10" }];
    expect(expiry("ccna-200-301", earned)).toMatchObject({ state: "expired", expires: "2025-01-01" });
  });

  it("Cisco: two concentration exams (40 CE each) renew SCOR at 80; one leaves 40 to go", () => {
    const one = [{ packId: "scor-350-701", on: "2024-01-01" }, { packId: "sise-300-715", on: "2025-01-01" }];
    expect(expiry("scor-350-701", one)).toMatchObject({ state: "active", expires: "2027-01-01", ceRequired: 80, ceHave: 40 });
    const two = [...one, { packId: "sncf-300-710", on: "2026-02-01" }];
    expect(expiry("scor-350-701", two)).toMatchObject({ expires: "2029-02-01", renewedVia: "ce", ceHave: 0 });
  });

  it("Cisco: SDSI counts as a concentration: 40 CE toward SCOR, and passing it renews the other concentrations", () => {
    const earned = [{ packId: "scor-350-701", on: "2024-01-01" }, { packId: "sise-300-715", on: "2024-06-01" }, { packId: "sdsi-300-745", on: "2026-02-01" }];
    expect(expiry("scor-350-701", earned)).toMatchObject({ expires: "2029-02-01", renewedVia: "ce" });
    expect(expiry("sise-300-715", earned)).toMatchObject({ state: "active", expires: "2029-02-01", renewedVia: "sdsi-300-745" });
    expect(loadPack("sdsi-300-745").renewal).toMatchObject({ validityYears: 3, ceCredits: 40 });
  });

  it("Cisco: CCNP Enterprise concentrations give 40 CE toward ENCOR (and SCOR), renew each other and renew CCNA", () => {
    const earned = [
      { packId: "ccna-200-301", on: "2024-03-01" }, { packId: "encor-350-401", on: "2024-01-01" },
      { packId: "enarsi-300-410", on: "2024-06-01" }, { packId: "ensld-300-420", on: "2026-02-01" },
    ];
    expect(expiry("encor-350-401", earned.slice(0, 3))).toMatchObject({ state: "active", ceRequired: 80, ceHave: 40 });
    expect(expiry("encor-350-401", earned)).toMatchObject({ expires: "2029-02-01", renewedVia: "ce" });
    expect(expiry("enarsi-300-410", earned)).toMatchObject({ state: "active", expires: "2029-02-01", renewedVia: "ensld-300-420" });
    expect(expiry("ccna-200-301", earned)).toMatchObject({ expires: "2029-02-01", renewedVia: "ensld-300-420" });
    for (const id of ["enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445"]) {
      expect(loadPack(id).renewal, id).toMatchObject({ validityYears: 3, ceCredits: 40 });
      expect(loadPack("scor-350-701").renewal!.ceFrom![id], id).toBe(40);
      expect(loadPack("sise-300-715").renewal!.renewedBy, id).toContain(id);
    }
  });

  it("Cisco: logged CE credits renew once they reach the cert's total; credits from before the cycle don't count", () => {
    const ccna = (ce: EarnedCert["ce"]): EarnedCert[] => [{ packId: "ccna-200-301", on: "2024-05-01", ce }];
    expect(expiry("ccna-200-301", ccna([{ on: "2024-04-01", credits: 30 }, { on: "2025-01-01", credits: 12 }])))
      .toMatchObject({ expires: "2027-05-01", ceHave: 12, ceRequired: 30 });
    expect(expiry("ccna-200-301", ccna([{ on: "2025-01-01", credits: 12 }, { on: "2026-01-01", credits: 18 }])))
      .toMatchObject({ expires: "2029-01-01", renewedVia: "ce", ceHave: 0 });
  });

  it("CompTIA: a higher cert renews lower ones it fully renews, not the other way round", () => {
    const earned = [
      { packId: "aplus-220-1201", on: "2023-01-10" }, { packId: "netplus-n10-009", on: "2023-02-10" },
      { packId: "secplus-sy0-801", on: "2025-09-01" },
    ];
    expect(expiry("aplus-220-1201", earned)).toMatchObject({ expires: "2028-09-01", renewedVia: "secplus-sy0-801" });
    expect(expiry("netplus-n10-009", earned)).toMatchObject({ expires: "2028-09-01" });
    expect(expiry("secplus-sy0-801", earned)).toMatchObject({ expires: "2028-09-01" });
    expect(expiry("secplus-sy0-801", earned).renewedVia).toBeUndefined();
  });

  it("CompTIA: renewing the higher cert (Mark renewed) renews the lower ones too; Data+ is renewed by nothing else", () => {
    const earned: EarnedCert[] = [
      { packId: "secplus-sy0-801", on: "2023-03-01" }, { packId: "cysa-cs0-004", on: "2023-04-01", renewals: ["2026-03-15"] },
      { packId: "dataplus-da0-002", on: "2023-03-01" },
    ];
    expect(expiry("secplus-sy0-801", earned)).toMatchObject({ state: "active", expires: "2029-03-15" });
    expect(expiry("dataplus-da0-002", earned)).toMatchObject({ state: "expired", expires: "2026-03-01" });
  });

  it("AWS: Cloud Practitioner is renewed by any Associate or Professional; an Associate by its listed Professional", () => {
    const earned = [{ packId: "aws-clf-c02", on: "2024-01-01" }, { packId: "aws-saa-c03", on: "2026-01-01" }];
    expect(expiry("aws-clf-c02", earned)).toMatchObject({ expires: "2029-01-01", renewedVia: "aws-saa-c03" });
    expect(expiry("aws-saa-c03", earned)).toMatchObject({ expires: "2029-01-01" });
  });

  it("AWS: a Professional renews the certs AWS lists for it; the Security specialty renews nothing else", () => {
    const on = (packId: string, day: string) => ({ packId, on: day });
    const from = (id: string, other: string) => expiry(id, [on(id, "2024-01-01"), on(other, "2026-01-01")]).renewedVia;
    expect(from("aws-saa-c03", "aws-sap-c03")).toBe("aws-sap-c03");
    expect([from("aws-dva-c03", "aws-dop-c02"), from("aws-soa-c03", "aws-dop-c02")]).toEqual(["aws-dop-c02", "aws-dop-c02"]);
    expect([from("aws-dea-c01", "aws-aip-c01"), from("aws-mla-c02", "aws-aip-c01"), from("aws-aif-c01", "aws-aip-c01")])
      .toEqual(["aws-aip-c01", "aws-aip-c01", "aws-aip-c01"]);
    expect(expiry("aws-aif-c01", [on("aws-aif-c01", "2024-01-01"), on("aws-mla-c02", "2026-01-01")]).expires).toBe("2029-01-01");
    expect(from("aws-saa-c03", "aws-dop-c02")).toBeUndefined();
    for (const id of ["aws-clf-c02", "aws-saa-c03", "aws-dva-c03"]) expect(from(id, "aws-scs-c03"), id).toBeUndefined();
  });

  it("Palo Alto Networks: two years; a higher cert in the same track renews the lower ones, another track doesn't", () => {
    const earned = [
      { packId: "panw-cyber-practitioner", on: "2025-01-01" }, { packId: "panw-netsec-professional", on: "2025-02-01" },
      { packId: "panw-secops-professional", on: "2025-03-01" }, { packId: "panw-ngfw-engineer", on: "2026-06-01" },
    ];
    expect(expiry("panw-netsec-professional", earned)).toMatchObject({ expires: "2028-06-01", renewedVia: "panw-ngfw-engineer" });
    expect(expiry("panw-cyber-practitioner", earned)).toMatchObject({ expires: "2028-06-01" });
    expect(expiry("panw-secops-professional", earned)).toMatchObject({ expires: "2027-03-01" });
    expect(expiry("panw-secops-professional", earned).renewedVia).toBeUndefined();
  });

  it("HPE Aruba Networking: the Professional renews the Associate in its track only", () => {
    const earned = [
      { packId: "aruba-campus-assoc-hpe6-a85", on: "2024-01-01" }, { packId: "aruba-switching-assoc-hpe6-a86", on: "2024-01-01" },
      { packId: "aruba-campus-pro-hpe7-a01", on: "2025-05-05" },
    ];
    expect(expiry("aruba-campus-assoc-hpe6-a85", earned)).toMatchObject({ expires: "2028-05-05" });
    expect(expiry("aruba-switching-assoc-hpe6-a86", earned)).toMatchObject({ expires: "2027-01-01" });
  });

  it("Microsoft: role-based and specialty certs last 1 year and renew by the free assessment; Fundamentals never expire", () => {
    for (const p of catalog.filter((p) => isCertPack(p) && p.vendor === "Microsoft") as CertPack[]) {
      expect(p.renewal, p.id).toMatchObject({
        validityYears: p.level === "foundational" ? null : 1,
        policyUrl: "https://learn.microsoft.com/en-us/credentials/certifications/renew-your-microsoft-certification",
      });
      expect(p.renewal!.ceCredits ?? p.renewal!.renewedBy ?? p.renewal!.renewedByHigher, p.id).toBeUndefined();
    }
    expect(expiry("ms-az-900", [{ packId: "ms-az-900", on: "2015-01-01" }])).toEqual({ packId: "ms-az-900", state: "never" });
    expect(expiry("ms-az-104", [{ packId: "ms-az-104", on: "2026-03-01" }])).toMatchObject({ state: "active", expires: "2027-03-01" });
    expect(expiry("ms-az-104", [{ packId: "ms-az-104", on: "2025-03-01" }])).toMatchObject({ state: "expired", expires: "2026-03-01" });
    // A passed renewal assessment is a Mark renewed; an Expert's pass doesn't renew its Associate.
    const earned: EarnedCert[] = [
      { packId: "ms-az-104", on: "2025-03-01", renewals: ["2026-02-01"] }, { packId: "ms-az-305", on: "2026-06-01" },
    ];
    expect(expiry("ms-az-104", earned)).toMatchObject({ state: "active", expires: "2027-02-01", renewedVia: "renewal" });
    expect(expiry("ms-az-104", [{ packId: "ms-az-104", on: "2025-03-01" }, { packId: "ms-az-305", on: "2026-01-01" }]).state).toBe("expired");
  });

  it("Hack The Box: never expires", () => {
    const x = expiry("htb-cpts", [{ packId: "htb-cpts", on: "2015-01-01" }]);
    expect(x).toEqual({ packId: "htb-cpts", state: "never" });
    expect(expiryTone(x)).toBeUndefined();
  });

  it("Mark renewed starts a new cycle, even after the cert lapsed; a renewal dated after today is ignored", () => {
    const earned: EarnedCert[] = [{ packId: "ccna-200-301", on: "2020-01-01", renewals: ["2024-02-02", "2027-01-01"] }];
    expect(expiry("ccna-200-301", earned)).toMatchObject({ state: "active", expires: "2027-02-02", since: "2024-02-02", renewedVia: "renewal" });
  });

  it("no earned day or no renewal block: no expiry", () => {
    expect(expiry("ccna-200-301", [{ packId: "ccna-200-301" }]).state).toBe("undated");
    const { renewal: _r, ...bare } = loadPack("ccna-200-301") as CertPack;
    const mine = { ...bare, id: "mine" };
    expect(certExpiry({ packId: "mine", on: "2020-01-01" }, [], [mine], TODAY).state).toBe("no-policy");
  });

  it("amber under 180 days, a banner within 90; expired certs get no banner", () => {
    const data = withEarned([
      { packId: "ccna-200-301", on: "2024-01-20" }, // expires 2027-01-20: 39 days
      { packId: "secplus-sy0-801", on: "2024-04-01" }, // 2027-04-01: 110 days
      { packId: "aws-clf-c02", on: "2022-01-01" }, // expired
    ]);
    const all = expiries(data, TODAY);
    expect(all.map(expiryTone)).toEqual(["warn", "warn", "bad"]);
    expect(expiringSoon(data, TODAY).map((x) => [x.packId, x.daysLeft])).toEqual([["ccna-200-301", 39]]);
  });
});

describe("renewal saved data", () => {
  const base = () => withEarned([{ packId: "ccna-200-301", on: "2023-06-01" }]);

  it("markRenewed, removeRenewal, logCe and deleteCe change one earned cert; unknown certs and bad input are ignored", () => {
    let d = reducer(base(), { t: "markRenewed", packId: "ccna-200-301", on: "2026-05-01" });
    d = reducer(d, { t: "markRenewed", packId: "ccna-200-301", on: "2026-05-01" });
    d = reducer(d, { t: "logCe", packId: "ccna-200-301", credit: { on: "2026-06-01", credits: 8, note: "Course" } });
    expect(d.profile.earned[0]).toEqual({ packId: "ccna-200-301", on: "2023-06-01", renewals: ["2026-05-01"], ce: [{ on: "2026-06-01", credits: 8, note: "Course" }] });
    expect(reducer(d, { t: "logCe", packId: "ccna-200-301", credit: { on: "2026-06-01", credits: 0 } })).toBe(d);
    expect(reducer(d, { t: "markRenewed", packId: "scor-350-701", on: "2026-05-01" })).toBe(d);
    d = reducer(d, { t: "removeRenewal", packId: "ccna-200-301", on: "2026-05-01" });
    d = reducer(d, { t: "deleteCe", packId: "ccna-200-301", index: 0 });
    expect(d.profile.earned[0]).toEqual({ packId: "ccna-200-301", on: "2023-06-01" });
  });

  it("renewals and CE credits pay no XP", () => {
    const d = reducer(reducer(base(), { t: "markRenewed", packId: "ccna-200-301", on: "2026-05-01" }),
      { t: "logCe", packId: "ccna-200-301", credit: { on: "2026-06-01", credits: 30 } });
    expect(totalXp(d)).toBe(totalXp(base()));
  });

  it("a new earned day keeps renewals and CE; passing an earned cert again adds a renewal", () => {
    let d = reducer(base(), { t: "markRenewed", packId: "ccna-200-301", on: "2026-05-01" });
    d = reducer(d, { t: "setEarned", packId: "ccna-200-301", earned: true, on: "2023-07-01" });
    expect(d.profile.earned[0]).toEqual({ packId: "ccna-200-301", on: "2023-07-01", renewals: ["2026-05-01"] });
    d = { ...d, tracks: [{ id: "ccna", packId: "ccna-200-301", targetConfidence: 4 }], profile: { ...d.profile, activeTrackIds: ["ccna"], viewTrackId: "ccna" } };
    d = reducer(d, { t: "markGoalPassed", on: "2026-12-01" });
    expect(d.profile.earned[0]).toEqual({ packId: "ccna-200-301", on: "2023-07-01", renewals: ["2026-05-01", "2026-12-01"] });
  });

  it("migrate keeps the earned cert and repairs bad renewals and CE credits", () => {
    const m = migrate({
      schemaVersion: 4,
      profile: { earned: [{ packId: "ccna-200-301", on: "2023-06-01", renewals: ["2026-01-01", "bad", 5, "2025-01-01", "2026-01-01"],
        ce: [{ on: "2025-02-02", credits: 10, note: "Lab" }, { on: "x", credits: 5 }, { on: "2025-02-02", credits: -3 }, { on: "2025-03-03", credits: 4, note: 7 }, "junk"] },
      { packId: "secplus-sy0-801", on: "2024-01-01", renewals: "nope", ce: {} }] },
    });
    expect(m.profile.earned).toEqual([
      { packId: "ccna-200-301", on: "2023-06-01", renewals: ["2025-01-01", "2026-01-01"], ce: [{ on: "2025-02-02", credits: 10, note: "Lab" }, { on: "2025-03-03", credits: 4 }] },
      { packId: "secplus-sy0-801", on: "2024-01-01" },
    ]);
    expect(migrate(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});
