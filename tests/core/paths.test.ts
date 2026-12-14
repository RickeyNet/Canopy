import { describe, expect, it } from "vitest";
import { DERIVED, derivedTrophies, KNOWN_CERTS, PATHS, STARTING_CERTS, suggestNext } from "../../src/core/paths";
import { listPacks, loadPack } from "../../src/core/packs";
import { CERT_LEVELS, isCertPack, type CertPack } from "../../src/core/types";
import { trophyXp, EARNED_CERT_XP } from "../../src/core/xp";

const PANW_IDS = [
  "panw-cloudsec-engineer", "panw-cloudsec-professional", "panw-cyber-apprentice", "panw-cyber-practitioner", "panw-epm-engineer",
  "panw-iam-engineer", "panw-netsec-analyst", "panw-netsec-architect", "panw-netsec-professional", "panw-ngfw-engineer",
  "panw-pam-saas-engineer", "panw-pam-sh-analyst", "panw-pam-sh-engineer", "panw-sd-wan-engineer", "panw-secops-architect",
  "panw-secops-professional", "panw-sse-engineer", "panw-xdr-analyst", "panw-xdr-engineer", "panw-xsiam-analyst",
  "panw-xsiam-engineer", "panw-xsoar-engineer",
];
const ARUBA_IDS = [
  "aruba-campus-assoc-hpe6-a85", "aruba-campus-pro-hpe7-a01", "aruba-security-assoc-hpe6-a78", "aruba-security-pro-hpe7-a02",
  "aruba-switching-assoc-hpe6-a86", "aruba-switching-pro-hpe7-a08",
];

const HTB_IDS = ["htb-cape", "htb-cdep", "htb-cdsa", "htb-cjca", "htb-coae", "htb-cpts", "htb-cwee", "htb-cwes", "htb-cwpe"];
const AWS_IDS = [
  "aws-aif-c01", "aws-aip-c01", "aws-clf-c02", "aws-dea-c01", "aws-dop-c02", "aws-dva-c03", "aws-mla-c02", "aws-saa-c03",
  "aws-sap-c03", "aws-scs-c03", "aws-soa-c03",
];
const MS_IDS = [
  "ms-ai-103", "ms-ai-200", "ms-ai-300", "ms-ai-500", "ms-ai-901",
  "ms-az-104", "ms-az-120", "ms-az-140", "ms-az-305", "ms-az-400", "ms-az-401", "ms-az-700", "ms-az-802", "ms-az-900",
  "ms-dp-300", "ms-dp-420", "ms-dp-750", "ms-dp-800", "ms-dp-900",
];

// Paths and suggestions are about certs; course packs have their own tests.
const catalog = listPacks().filter(isCertPack);
const earned = (...ids: string[]) => ids.map((packId) => ({ packId }));
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("suggestNext", () => {
  it("nothing earned: the starting certs", () => {
    expect(ids(suggestNext([], catalog)).sort()).toEqual([
      "aplus-220-1201", "aplus-220-1202", "aruba-campus-assoc-hpe6-a85", "aruba-security-assoc-hpe6-a78",
      "aruba-switching-assoc-hpe6-a86", "aws-aif-c01", "aws-clf-c02", "ccna-200-301", "ccnaauto-200-901", "dataplus-da0-002",
      "htb-cdsa", "htb-cjca", "htb-cwes", "ms-ai-901", "ms-az-900", "ms-dp-900", "panw-cyber-apprentice", "panw-cyber-practitioner", "secplus-sy0-801",
    ]);
  });
  it("follows the paths and never suggests an earned cert", () => {
    expect(ids(suggestNext(earned("secplus-sy0-801"), catalog))).toEqual(expect.arrayContaining(["scor-350-701", "aws-clf-c02"]));
    expect(ids(suggestNext(earned("ccna-200-301"), catalog))).toEqual(expect.arrayContaining(["encor-350-401", "scor-350-701", "ccnaauto-200-901"]));
    expect(ids(suggestNext(earned("scor-350-701"), catalog))).toEqual(["sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745"]);
    expect(ids(suggestNext(earned("aws-clf-c02"), catalog))).toEqual(["aws-aif-c01", "aws-saa-c03", "aws-dva-c03", "aws-soa-c03"]);
    expect(ids(suggestNext(earned("secplus-sy0-801", "scor-350-701"), catalog))).not.toContain("scor-350-701");
    expect(ids(suggestNext(earned("netplus-n10-009"), catalog))).toEqual([
      "secplus-sy0-801", "cloudplus-cv0-004", "linuxplus-xk0-006", "serverplus-sk0-005",
    ]);
    expect(ids(suggestNext(earned("secplus-sy0-801"), catalog)).slice(0, 2)).toEqual(["cysa-cs0-004", "pentest-pt0-003"]);
  });
  it("CompTIA: one A+ core suggests the other core and Network+", () => {
    expect(ids(suggestNext(earned("aplus-220-1201"), catalog))).toEqual(["aplus-220-1202", "netplus-n10-009"]);
    expect(ids(suggestNext(earned("aplus-220-1202"), catalog))).toEqual(["aplus-220-1201", "netplus-n10-009"]);
    expect(ids(suggestNext(earned("aplus-220-1201", "aplus-220-1202"), catalog))).toEqual(["netplus-n10-009"]);
  });
  it("CompTIA: Security+, CySA+ and PenTest+ lead to SecurityX; the infrastructure certs lead on", () => {
    expect(ids(suggestNext(earned("secplus-sy0-801"), catalog))).toContain("securityx-cas-005");
    expect(ids(suggestNext(earned("cysa-cs0-004"), catalog))).toEqual(["securityx-cas-005"]);
    expect(ids(suggestNext(earned("pentest-pt0-003"), catalog))).toEqual(["securityx-cas-005"]);
    expect(ids(suggestNext(earned("serverplus-sk0-005"), catalog))).toEqual(["linuxplus-xk0-006", "cloudplus-cv0-004"]);
    expect(ids(suggestNext(earned("linuxplus-xk0-006"), catalog))).toEqual(["cloudplus-cv0-004"]);
    expect(ids(suggestNext(earned("cloudplus-cv0-004"), catalog))).toEqual(["aws-saa-c03"]);
    expect(ids(suggestNext(earned("netplus-n10-009", "linuxplus-xk0-006"), catalog))).not.toContain("linuxplus-xk0-006");
    expect(suggestNext(earned("securityx-cas-005"), catalog)).toEqual([]);
    expect(suggestNext(earned("dataplus-da0-002"), catalog)).toEqual([]);
  });
  it("marks certs not in the catalog as coming later, after shipped ones", () => {
    const s = suggestNext(earned("ccna-200-301"), catalog);
    expect(s.find((x) => x.id === "scor-350-701")).toMatchObject({ shipped: true, after: "ccna-200-301" });
    // Every path target ships today, so leave one out of the catalog to see it as "coming later".
    const later = suggestNext(earned("ccna-200-301"), catalog.filter((p) => p.id !== "encor-350-401"));
    expect(later.at(-1)).toEqual({ id: "encor-350-401", name: "CCNP Enterprise Core (ENCOR)", shipped: false, after: "ccna-200-301" });
    expect(s.findIndex((x) => x.shipped)).toBe(0);
  });
  it("HPE Aruba Networking: each Associate leads to its track's Professional", () => {
    expect(suggestNext(earned("aruba-campus-assoc-hpe6-a85"), catalog)).toEqual([{
      id: "aruba-campus-pro-hpe7-a01", name: "HPE Aruba Networking Certified Professional - Campus Access",
      shipped: true, after: "aruba-campus-assoc-hpe6-a85",
    }]);
    expect(ids(suggestNext(earned("aruba-security-assoc-hpe6-a78"), catalog))).toEqual(["aruba-security-pro-hpe7-a02"]);
    expect(ids(suggestNext(earned("aruba-switching-assoc-hpe6-a86"), catalog))).toEqual(["aruba-switching-pro-hpe7-a08"]);
    expect(suggestNext(earned("aruba-campus-assoc-hpe6-a85", "aruba-campus-pro-hpe7-a01"), catalog)).toEqual([]);
  });
  it("Hack The Box: CJCA leads to CPTS, then CAPE and CWEE; CWES leads to CWEE", () => {
    expect(ids(suggestNext(earned("htb-cjca"), catalog))).toEqual(["htb-cpts", "htb-cwpe"]);
    expect(ids(suggestNext(earned("htb-cjca", "htb-cpts"), catalog))).toEqual(["htb-cwpe", "htb-cape", "htb-cwee"]);
    expect(ids(suggestNext(earned("htb-cwes"), catalog))).toEqual(["htb-cwee", "htb-coae"]);
    expect(suggestNext(earned("htb-cdsa", "htb-cdep"), catalog)).toEqual([]);
  });
  it("AWS: foundational to the role's Associate, then Professional; the specialty follows an Associate", () => {
    expect(ids(suggestNext(earned("aws-saa-c03"), catalog))).toEqual(["aws-sap-c03", "aws-dva-c03", "aws-dea-c01", "aws-mla-c02", "aws-scs-c03"]);
    expect(ids(suggestNext(earned("aws-dva-c03"), catalog))).toEqual(["aws-dop-c02", "aws-mla-c02"]);
    for (const [id, tos] of Object.entries(PATHS)) {
      if (!id.startsWith("aws-")) continue;
      for (const to of tos) expect(CERT_LEVELS.indexOf((loadPack(to) as CertPack).level), `${id} -> ${to}`)
        .toBeGreaterThanOrEqual(Math.min(CERT_LEVELS.indexOf((loadPack(id) as CertPack).level), CERT_LEVELS.indexOf("professional")));
    }
  });
  it("Microsoft: Azure Fundamentals to the Associates; the Experts need the Azure Administrator Associate", () => {
    expect(ids(suggestNext(earned("ms-az-900"), catalog))).toEqual(["ms-az-104", "ms-az-700", "ms-az-802"]);
    expect(ids(suggestNext(earned("ms-az-700"), catalog))).toEqual(["ms-az-104"]);
    expect(ids(suggestNext(earned("ms-az-104"), catalog))).toEqual(["ms-az-305", "ms-az-400", "ms-az-401", "ms-az-700", "ms-az-140", "ms-az-120"]);
    expect(ids(suggestNext(earned("ms-az-104", "ms-az-400"), catalog))).toEqual(["ms-az-305", "ms-az-401", "ms-az-700", "ms-az-140", "ms-az-120"]);
    // AZ-305 and AZ-400 require an Associate: nothing but AZ-104 leads to them.
    for (const expert of ["ms-az-305", "ms-az-400"]) {
      expect(Object.entries(PATHS).filter(([, tos]) => tos.includes(expert)).map(([from]) => from)).toEqual(["ms-az-104"]);
    }
    expect(suggestNext(earned(...MS_IDS), catalog)).toEqual([]);
  });
  it("Microsoft data and AI: each Fundamentals to its Associates; the AI Expert needs the Apps and Agents Developer", () => {
    expect(ids(suggestNext(earned("ms-ai-901"), catalog))).toEqual(["ms-ai-103", "ms-ai-200", "ms-ai-300"]);
    expect(ids(suggestNext(earned("ms-ai-200"), catalog))).toEqual(["ms-ai-103"]);
    expect(ids(suggestNext(earned("ms-ai-103"), catalog))).toEqual(["ms-ai-500"]);
    expect(ids(suggestNext(earned("ms-dp-900"), catalog))).toEqual(["ms-dp-300", "ms-dp-420", "ms-dp-750", "ms-dp-800"]);
    expect(Object.entries(PATHS).filter(([, tos]) => tos.includes("ms-ai-500")).map(([from]) => from)).toEqual(["ms-ai-103"]);
  });
  it("a fully walked path suggests nothing", () => {
    expect(suggestNext(earned(...AWS_IDS), catalog)).toEqual([]);
  });
});

describe("derivedTrophies", () => {
  it("SCOR + SNCF = CCNP Security", () => {
    expect(derivedTrophies(earned("scor-350-701"))).toEqual([]);
    expect(derivedTrophies(earned("scor-350-701", "sncf-300-710")).map((t) => t.name)).toEqual(["CCNP Security"]);
  });
  it.each(["sise-300-715", "ssca-300-740", "sdsi-300-745"])("SCOR + %s = CCNP Security", (conc) => {
    expect(derivedTrophies(earned(conc))).toEqual([]);
    expect(derivedTrophies(earned("scor-350-701", conc)).map((t) => t.name)).toEqual(["CCNP Security"]);
  });
  it("a derived trophy adds its own XP", () => {
    expect(trophyXp({ earned: earned("scor-350-701", "sncf-300-710") })).toBe(3 * EARNED_CERT_XP);
  });
});

describe("catalog and paths (every shipped pack)", () => {
  const shipped = new Set(catalog.map((p) => p.id));
  const vendorSources: Record<string, string[]> = {
    Cisco: ["Boson ExSim", "CBT Nuggets"],
    CompTIA: ["Professor Messer", "Jason Dion"],
    AWS: ["Tutorials Dojo", "Adrian Cantrill", "AWS Skill Builder"],
    "Palo Alto Networks": ["Palo Alto Networks Learning", "Palo Alto Networks practice test"],
    "HPE Aruba Networking": ["HPE Aruba Networking training", "HPE Press study guide", "HPE Press practice tests"],
    "Hack The Box": ["HTB Academy", "HTB Labs"],
    Microsoft: ["Microsoft Learn", "Microsoft Learn practice assessment", "MeasureUp"],
  };

  it("ships exactly ninety-two cert packs", () => {
    expect([...shipped].sort()).toEqual([
      "aplus-220-1201", "aplus-220-1202", ...ARUBA_IDS, ...AWS_IDS, "ccna-200-301", "ccnaauto-200-901", "cloudplus-cv0-004", "cysa-cs0-004",
      "dataplus-da0-002", "enarsi-300-410", "enauto-300-435", "encc-300-440", "encor-350-401", "enna-300-445", "ensdwi-300-415",
      "ensld-300-420", ...HTB_IDS, "linuxplus-xk0-006", ...MS_IDS, "netplus-n10-009",
      ...PANW_IDS,
      "pentest-pt0-003", "scor-350-701", "sdsi-300-745",
      "secplus-sy0-801", "securityx-cas-005", "serverplus-sk0-005", "sise-300-715", "sncf-300-710", "ssca-300-740",
    ]);
    expect(shipped.size).toBe(92);
  });

  // Boson sells no ExSim for these (Boson's CCNP catalog, 2026-12-13): their practice exam is the one in the CBT Nuggets course.
  const noBoson = new Set(["ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445"]);

  // Adrian Cantrill has no AI Practitioner course (learn.cantrill.io/courses, 2026-12-13).
  const noCantrill = new Set(["aws-aif-c01"]);

  // No practice assessment on Microsoft Learn for these (their certification pages, 2026-12-13): AZ-401 is in beta, AZ-120 and AI-500 list none.
  const noPracticeAssessment = new Set(["ms-az-401", "ms-az-120", "ms-ai-500"]);

  it.each(catalog.map((p) => [p.id, p] as const))("%s lists its vendor's suggested sources, each once", (id, p) => {
    const names = (p.suggestedSources ?? []).map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    const providers = noBoson.has(id) ? ["CBT Nuggets"] : vendorSources[p.vendor]
      .filter((v) => v !== "Adrian Cantrill" || !noCantrill.has(id))
      .filter((v) => v !== "Microsoft Learn practice assessment" || !noPracticeAssessment.has(id));
    for (const provider of providers) expect(names.some((n) => n.startsWith(provider))).toBe(true);
    expect(names).toHaveLength(noBoson.has(id) ? 2 : providers.length);
    expect(p.suggestedSources!.some((s) => s.kind === "practice-exam")).toBe(true);
  });

  it("every path id is a shipped pack or has a known name", () => {
    for (const [from, tos] of Object.entries(PATHS)) {
      expect(shipped.has(from)).toBe(true);
      for (const to of tos) expect(shipped.has(to) || to in KNOWN_CERTS).toBe(true);
    }
    for (const id of STARTING_CERTS) expect(shipped.has(id)).toBe(true);
  });

  it("every shipped pack can be reached from nothing earned", () => {
    const seen = new Set<string>(STARTING_CERTS);
    const queue = [...STARTING_CERTS];
    while (queue.length) for (const to of PATHS[queue.shift()!] ?? []) if (!seen.has(to)) (seen.add(to), queue.push(to));
    for (const id of shipped) expect(seen.has(id)).toBe(true);
  });

  // The Design's path table, one row per shipped pack earned on its own.
  const expected: Record<string, { id: string; shipped: boolean }[]> = {
    "aplus-220-1201": [{ id: "aplus-220-1202", shipped: true }, { id: "netplus-n10-009", shipped: true }],
    "aplus-220-1202": [{ id: "aplus-220-1201", shipped: true }, { id: "netplus-n10-009", shipped: true }],
    "netplus-n10-009": [
      { id: "secplus-sy0-801", shipped: true },
      { id: "cloudplus-cv0-004", shipped: true },
      { id: "linuxplus-xk0-006", shipped: true },
      { id: "serverplus-sk0-005", shipped: true },
    ],
    "secplus-sy0-801": [
      { id: "cysa-cs0-004", shipped: true },
      { id: "pentest-pt0-003", shipped: true },
      { id: "securityx-cas-005", shipped: true },
      { id: "scor-350-701", shipped: true },
      { id: "aws-clf-c02", shipped: true },
    ],
    "cysa-cs0-004": [{ id: "securityx-cas-005", shipped: true }],
    "pentest-pt0-003": [{ id: "securityx-cas-005", shipped: true }],
    "securityx-cas-005": [],
    "serverplus-sk0-005": [{ id: "linuxplus-xk0-006", shipped: true }, { id: "cloudplus-cv0-004", shipped: true }],
    "linuxplus-xk0-006": [{ id: "cloudplus-cv0-004", shipped: true }],
    "cloudplus-cv0-004": [{ id: "aws-saa-c03", shipped: true }],
    "dataplus-da0-002": [],
    "ccna-200-301": [
      { id: "encor-350-401", shipped: true },
      { id: "scor-350-701", shipped: true },
      { id: "ccnaauto-200-901", shipped: true },
    ],
    "ccnaauto-200-901": [],
    "scor-350-701": [
      { id: "sncf-300-710", shipped: true },
      { id: "sise-300-715", shipped: true },
      { id: "ssca-300-740", shipped: true },
      { id: "sdsi-300-745", shipped: true },
    ],
    "sncf-300-710": [{ id: "scor-350-701", shipped: true }],
    "sise-300-715": [{ id: "scor-350-701", shipped: true }],
    "ssca-300-740": [{ id: "scor-350-701", shipped: true }],
    "sdsi-300-745": [{ id: "scor-350-701", shipped: true }],
    "encor-350-401": [
      { id: "enarsi-300-410", shipped: true },
      { id: "ensdwi-300-415", shipped: true },
      { id: "ensld-300-420", shipped: true },
      { id: "enauto-300-435", shipped: true },
      { id: "encc-300-440", shipped: true },
      { id: "enna-300-445", shipped: true },
    ],
    "enarsi-300-410": [{ id: "encor-350-401", shipped: true }],
    "ensdwi-300-415": [{ id: "encor-350-401", shipped: true }],
    "ensld-300-420": [{ id: "encor-350-401", shipped: true }],
    "enauto-300-435": [{ id: "encor-350-401", shipped: true }],
    "encc-300-440": [{ id: "encor-350-401", shipped: true }],
    "enna-300-445": [{ id: "encor-350-401", shipped: true }],
    "aws-clf-c02": [{ id: "aws-aif-c01", shipped: true }, { id: "aws-saa-c03", shipped: true }, { id: "aws-dva-c03", shipped: true }, { id: "aws-soa-c03", shipped: true }],
    "aws-aif-c01": [{ id: "aws-saa-c03", shipped: true }, { id: "aws-dva-c03", shipped: true }, { id: "aws-soa-c03", shipped: true }, { id: "aws-mla-c02", shipped: true }],
    "aws-saa-c03": [{ id: "aws-sap-c03", shipped: true }, { id: "aws-dva-c03", shipped: true }, { id: "aws-dea-c01", shipped: true }, { id: "aws-mla-c02", shipped: true }, { id: "aws-scs-c03", shipped: true }],
    "aws-dva-c03": [{ id: "aws-dop-c02", shipped: true }, { id: "aws-mla-c02", shipped: true }],
    "aws-soa-c03": [{ id: "aws-scs-c03", shipped: true }, { id: "aws-dop-c02", shipped: true }],
    "aws-dea-c01": [{ id: "aws-mla-c02", shipped: true }, { id: "aws-scs-c03", shipped: true }],
    "aws-mla-c02": [{ id: "aws-aip-c01", shipped: true }],
    "aws-sap-c03": [{ id: "aws-scs-c03", shipped: true }],
    "aws-dop-c02": [{ id: "aws-sap-c03", shipped: true }, { id: "aws-scs-c03", shipped: true }, { id: "aws-aip-c01", shipped: true }],
    "aws-aip-c01": [],
    "aws-scs-c03": [],
    "panw-cyber-apprentice": [{ id: "panw-cyber-practitioner", shipped: true }],
    "panw-cyber-practitioner": [{ id: "panw-netsec-professional", shipped: true }, { id: "panw-secops-professional", shipped: true }, { id: "panw-cloudsec-professional", shipped: true }, { id: "panw-iam-engineer", shipped: true }, { id: "panw-epm-engineer", shipped: true }, { id: "panw-pam-saas-engineer", shipped: true }, { id: "panw-pam-sh-analyst", shipped: true }, { id: "panw-pam-sh-engineer", shipped: true }],
    "panw-netsec-professional": [{ id: "panw-netsec-analyst", shipped: true }, { id: "panw-ngfw-engineer", shipped: true }, { id: "panw-sd-wan-engineer", shipped: true }, { id: "panw-sse-engineer", shipped: true }],
    "panw-netsec-analyst": [{ id: "panw-netsec-architect", shipped: true }],
    "panw-ngfw-engineer": [{ id: "panw-netsec-architect", shipped: true }],
    "panw-sd-wan-engineer": [{ id: "panw-netsec-architect", shipped: true }],
    "panw-sse-engineer": [{ id: "panw-netsec-architect", shipped: true }],
    "panw-netsec-architect": [],
    "panw-secops-professional": [{ id: "panw-xsiam-analyst", shipped: true }, { id: "panw-xdr-analyst", shipped: true }, { id: "panw-xsiam-engineer", shipped: true }, { id: "panw-xdr-engineer", shipped: true }, { id: "panw-xsoar-engineer", shipped: true }],
    "panw-xsiam-analyst": [{ id: "panw-secops-architect", shipped: true }],
    "panw-xdr-analyst": [{ id: "panw-secops-architect", shipped: true }],
    "panw-xsiam-engineer": [{ id: "panw-secops-architect", shipped: true }],
    "panw-xdr-engineer": [{ id: "panw-secops-architect", shipped: true }],
    "panw-xsoar-engineer": [{ id: "panw-secops-architect", shipped: true }],
    "panw-secops-architect": [],
    "panw-cloudsec-professional": [{ id: "panw-cloudsec-engineer", shipped: true }],
    "panw-cloudsec-engineer": [],
    "panw-iam-engineer": [],
    "panw-epm-engineer": [],
    "panw-pam-saas-engineer": [],
    "panw-pam-sh-analyst": [{ id: "panw-pam-sh-engineer", shipped: true }],
    "panw-pam-sh-engineer": [],
    "aruba-campus-assoc-hpe6-a85": [{ id: "aruba-campus-pro-hpe7-a01", shipped: true }],
    "aruba-campus-pro-hpe7-a01": [],
    "aruba-security-assoc-hpe6-a78": [{ id: "aruba-security-pro-hpe7-a02", shipped: true }],
    "aruba-security-pro-hpe7-a02": [],
    "aruba-switching-assoc-hpe6-a86": [{ id: "aruba-switching-pro-hpe7-a08", shipped: true }],
    "aruba-switching-pro-hpe7-a08": [],
    "htb-cjca": [{ id: "htb-cpts", shipped: true }, { id: "htb-cwpe", shipped: true }],
    "htb-cpts": [{ id: "htb-cape", shipped: true }, { id: "htb-cwee", shipped: true }],
    "htb-cwes": [{ id: "htb-cwee", shipped: true }, { id: "htb-coae", shipped: true }],
    "htb-cdsa": [{ id: "htb-cdep", shipped: true }],
    "htb-cwee": [],
    "htb-cape": [],
    "htb-cwpe": [],
    "htb-coae": [],
    "htb-cdep": [],
    "ms-az-900": [{ id: "ms-az-104", shipped: true }, { id: "ms-az-700", shipped: true }, { id: "ms-az-802", shipped: true }],
    "ms-az-104": [
      { id: "ms-az-305", shipped: true }, { id: "ms-az-400", shipped: true }, { id: "ms-az-401", shipped: true },
      { id: "ms-az-700", shipped: true }, { id: "ms-az-140", shipped: true }, { id: "ms-az-120", shipped: true },
    ],
    "ms-az-700": [{ id: "ms-az-104", shipped: true }],
    "ms-az-802": [{ id: "ms-az-104", shipped: true }],
    "ms-az-305": [],
    "ms-az-400": [{ id: "ms-az-401", shipped: true }],
    "ms-az-401": [],
    "ms-az-140": [],
    "ms-az-120": [],
    "ms-ai-901": [{ id: "ms-ai-103", shipped: true }, { id: "ms-ai-200", shipped: true }, { id: "ms-ai-300", shipped: true }],
    "ms-ai-103": [{ id: "ms-ai-500", shipped: true }],
    "ms-ai-200": [{ id: "ms-ai-103", shipped: true }],
    "ms-ai-300": [{ id: "ms-ai-103", shipped: true }],
    "ms-ai-500": [],
    "ms-dp-900": [{ id: "ms-dp-300", shipped: true }, { id: "ms-dp-420", shipped: true }, { id: "ms-dp-750", shipped: true }, { id: "ms-dp-800", shipped: true }],
    "ms-dp-300": [],
    "ms-dp-420": [],
    "ms-dp-750": [],
    "ms-dp-800": [],
  };

  it("has an expected row for every shipped pack", () => {
    expect(Object.keys(expected).sort()).toEqual([...shipped].sort());
  });

  it.each(Object.entries(expected))("suggestNext after %s", (from, want) => {
    const got = suggestNext(earned(from), catalog);
    expect(got.map(({ id, shipped }) => ({ id, shipped }))).toEqual(want);
    for (const s of got) {
      expect(s.after).toBe(from);
      expect(s.name).toBe(catalog.find((p) => p.id === s.id)?.name ?? KNOWN_CERTS[s.id]);
    }
  });

  it("merges paths from several earned certs without duplicates", () => {
    expect(ids(suggestNext(earned("secplus-sy0-801", "ccna-200-301"), catalog))).toEqual([
      "cysa-cs0-004", "pentest-pt0-003", "securityx-cas-005", "scor-350-701", "aws-clf-c02", "encor-350-401", "ccnaauto-200-901",
    ]);
    expect(ids(suggestNext(earned("ccna-200-301", "encor-350-401"), catalog))).toEqual([
      "scor-350-701", "ccnaauto-200-901", "enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440",
      "enna-300-445",
    ]);
  });

  it("earned with an earned date behaves the same", () => {
    expect(ids(suggestNext([{ packId: "aws-clf-c02", on: "2026-01-02" }], catalog))).toEqual(["aws-aif-c01", "aws-saa-c03", "aws-dva-c03", "aws-soa-c03"]);
  });
});

describe("CCNP Security trophy", () => {
  it("needs SCOR and a concentration, in any order, alongside other certs", () => {
    expect(derivedTrophies([])).toEqual([]);
    expect(derivedTrophies(earned("sncf-300-710"))).toEqual([]);
    expect(derivedTrophies(earned("sncf-300-710", "sise-300-715", "ssca-300-740"))).toEqual([]);
    expect(derivedTrophies(earned("sncf-300-710", "ccna-200-301", "scor-350-701"))).toEqual([
      {
        id: "ccnp-security",
        name: "CCNP Security",
        from: ["scor-350-701"],
        anyOf: ["sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745"],
      },
    ]);
  });
  it("every shipped concentration counts towards the trophy", () => {
    const trophy = DERIVED.find((t) => t.id === "ccnp-security")!;
    for (const id of ["sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745"]) {
      expect(trophy.anyOf).toContain(id);
      expect(catalog.some((p) => p.id === id)).toBe(true);
    }
  });
  it("several concentrations still make one trophy worth one bonus", () => {
    const all = earned("scor-350-701", "sncf-300-710", "sise-300-715", "ssca-300-740");
    expect(derivedTrophies(all)).toHaveLength(1);
    expect(trophyXp({ earned: all })).toBe(5 * EARNED_CERT_XP);
  });
  it("other cert pairs give no trophy", () => {
    expect(derivedTrophies(earned("ccna-200-301", "encor-350-401", "aws-clf-c02", "aws-saa-c03", "secplus-sy0-801"))).toEqual([]);
    expect(derivedTrophies(earned("netplus-n10-009", "cysa-cs0-004", "pentest-pt0-003", "aplus-220-1201"))).toEqual([]);
  });
  it("counts once even if a cert is listed twice", () => {
    expect(derivedTrophies(earned("scor-350-701", "sncf-300-710", "scor-350-701"))).toHaveLength(1);
  });
  it("once earned, the path suggests only the other concentrations", () => {
    expect(ids(suggestNext(earned("scor-350-701", "sncf-300-710"), catalog))).toEqual(["sise-300-715", "ssca-300-740", "sdsi-300-745"]);
    expect(suggestNext(earned("scor-350-701", "sncf-300-710", "sise-300-715", "ssca-300-740"), catalog)).toEqual([
      { id: "sdsi-300-745", name: "CCNP Security: Security Infrastructure Design (SDSI)", shipped: true, after: "scor-350-701" },
    ]);
  });
});

describe("CCNP Enterprise trophy", () => {
  const CONC = ["enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445"];
  it.each(CONC)("ENCOR + %s = CCNP Enterprise, in either order", (conc) => {
    expect(derivedTrophies(earned(conc))).toEqual([]);
    expect(derivedTrophies(earned("encor-350-401"))).toEqual([]);
    expect(derivedTrophies(earned(conc, "ccna-200-301", "encor-350-401"))).toEqual([
      { id: "ccnp-enterprise", name: "CCNP Enterprise", from: ["encor-350-401"], anyOf: CONC },
    ]);
  });
  it("every concentration is a shipped pack; the trophy pays one +500 XP bonus however many are earned", () => {
    const trophy = DERIVED.find((t) => t.id === "ccnp-enterprise")!;
    for (const id of trophy.anyOf!) expect(catalog.some((p) => p.id === id)).toBe(true);
    expect(trophyXp({ earned: earned("encor-350-401", "enarsi-300-410") })).toBe(3 * EARNED_CERT_XP);
    const all = earned("encor-350-401", ...CONC);
    expect(derivedTrophies(all)).toHaveLength(1);
    expect(trophyXp({ earned: all })).toBe((CONC.length + 2) * EARNED_CERT_XP);
  });
  it("Enterprise concentrations don't make CCNP Security, nor Security ones CCNP Enterprise", () => {
    expect(derivedTrophies(earned("scor-350-701", "enarsi-300-410"))).toEqual([]);
    expect(derivedTrophies(earned("encor-350-401", "sise-300-715"))).toEqual([]);
    expect(derivedTrophies(earned("encor-350-401", "ensld-300-420", "scor-350-701", "sise-300-715")).map((t) => t.id)).toEqual([
      "ccnp-security", "ccnp-enterprise",
    ]);
  });
  it("once earned, the path suggests only the other concentrations", () => {
    expect(ids(suggestNext(earned("encor-350-401", "enauto-300-435"), catalog))).toEqual([
      "enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "encc-300-440", "enna-300-445",
    ]);
  });
});

describe("CompTIA A+ trophy", () => {
  it("needs both A+ cores, in either order", () => {
    expect(derivedTrophies(earned("aplus-220-1201"))).toEqual([]);
    expect(derivedTrophies(earned("aplus-220-1202"))).toEqual([]);
    expect(derivedTrophies(earned("aplus-220-1202", "netplus-n10-009", "aplus-220-1201"))).toEqual([
      { id: "comptia-a-plus", name: "CompTIA A+", from: ["aplus-220-1201", "aplus-220-1202"] },
    ]);
  });
  it("both cores are shipped packs and the trophy pays one bonus", () => {
    const trophy = DERIVED.find((t) => t.id === "comptia-a-plus")!;
    for (const id of trophy.from) expect(catalog.some((p) => p.id === id)).toBe(true);
    expect(trophyXp({ earned: earned("aplus-220-1201", "aplus-220-1202") })).toBe(3 * EARNED_CERT_XP);
    expect(trophyXp({ earned: earned("aplus-220-1201", "aplus-220-1202", "aplus-220-1201") })).toBe(3 * EARNED_CERT_XP);
  });
  it("A+ and CCNP Security trophies stack", () => {
    expect(derivedTrophies(earned("aplus-220-1201", "aplus-220-1202", "scor-350-701", "sise-300-715")).map((t) => t.id)).toEqual([
      "ccnp-security", "comptia-a-plus",
    ]);
  });
});
