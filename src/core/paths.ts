import type { EarnedCert, Pack } from "./types";

/**
 * Cert paths: what to study after each cert. Ids are pack ids; an id not in the catalog
 * (not shipped yet) is suggested as "coming later".
 */
/** Cisco's current CCNP Security concentration exams (Cisco's CCNP Security page, 2026-12-12). SDSI isn't shipped yet. */
const CCNP_SECURITY_CONCENTRATIONS = ["sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745"];

/** CompTIA A+ is two exams, Core 1 and Core 2, taken in any order (CompTIA's A+ page, V15, 2026-12-12). */
const APLUS_CORES = ["aplus-220-1201", "aplus-220-1202"];

/**
 * Palo Alto Networks tiers (certification portfolio page and FAQ, 2026-12-12): Apprentice -> Practitioner -> a track's
 * Professional -> its Specialist exams -> its Architect. Identity Security has no Professional exam.
 */
const PANW_NETSEC_SPECIALISTS = ["panw-netsec-analyst", "panw-ngfw-engineer", "panw-sd-wan-engineer", "panw-sse-engineer"];
const PANW_SECOPS_SPECIALISTS = ["panw-xsiam-analyst", "panw-xdr-analyst", "panw-xsiam-engineer", "panw-xdr-engineer", "panw-xsoar-engineer"];
const PANW_IDENTITY_SPECIALISTS = ["panw-iam-engineer", "panw-epm-engineer", "panw-pam-saas-engineer", "panw-pam-sh-analyst", "panw-pam-sh-engineer"];

export const PATHS: Record<string, string[]> = {
  // CompTIA: A+ (both cores) -> Network+ -> Security+ -> CySA+ / PenTest+ -> SecurityX. Each core suggests the other.
  // Network+ also leads to the infrastructure certs (Linux+, Cloud+, Server+); Data+ needs nothing first.
  "aplus-220-1201": ["aplus-220-1202", "netplus-n10-009"],
  "aplus-220-1202": ["aplus-220-1201", "netplus-n10-009"],
  "netplus-n10-009": ["secplus-sy0-801", "cloudplus-cv0-004", "linuxplus-xk0-006", "serverplus-sk0-005"],
  "secplus-sy0-801": ["cysa-cs0-004", "pentest-pt0-003", "securityx-cas-005", "scor-350-701", "aws-clf-c02"],
  "cysa-cs0-004": ["securityx-cas-005"],
  "pentest-pt0-003": ["securityx-cas-005"],
  "serverplus-sk0-005": ["linuxplus-xk0-006", "cloudplus-cv0-004"],
  "linuxplus-xk0-006": ["cloudplus-cv0-004"],
  "cloudplus-cv0-004": ["aws-saa-c03"],
  "ccna-200-301": ["encor-350-401", "scor-350-701", "ccnaauto-200-901"],
  // SCOR + any concentration = CCNP Security: SCOR suggests the concentrations, each suggests SCOR.
  "scor-350-701": CCNP_SECURITY_CONCENTRATIONS,
  "sncf-300-710": ["scor-350-701"],
  "sise-300-715": ["scor-350-701"],
  "ssca-300-740": ["scor-350-701"],
  "encor-350-401": ["ccnp-enterprise-concentration"],
  "aws-clf-c02": ["aws-saa-c03"],
  // Palo Alto Networks: each tier suggests the next in its track; every Specialist leads to its track's Architect.
  "panw-cyber-apprentice": ["panw-cyber-practitioner"],
  "panw-cyber-practitioner": ["panw-netsec-professional", "panw-secops-professional", "panw-cloudsec-professional", ...PANW_IDENTITY_SPECIALISTS],
  "panw-netsec-professional": PANW_NETSEC_SPECIALISTS,
  ...Object.fromEntries(PANW_NETSEC_SPECIALISTS.map((id) => [id, ["panw-netsec-architect"]])),
  "panw-secops-professional": PANW_SECOPS_SPECIALISTS,
  ...Object.fromEntries(PANW_SECOPS_SPECIALISTS.map((id) => [id, ["panw-secops-architect"]])),
  "panw-cloudsec-professional": ["panw-cloudsec-engineer"],
  // The PAM Self-Hosted Analyst covers day-to-day operation; the Engineer covers deployment.
  "panw-pam-sh-analyst": ["panw-pam-sh-engineer"],
  // HPE Aruba Networking (HPE certification site, 2026-12-12): each track's Associate leads to its Professional.
  "aruba-campus-assoc-hpe6-a85": ["aruba-campus-pro-hpe7-a01"],
  "aruba-security-assoc-hpe6-a78": ["aruba-security-pro-hpe7-a02"],
  "aruba-switching-assoc-hpe6-a86": ["aruba-switching-pro-hpe7-a08"],
  // Hack The Box (HTB Academy certification pages, 2026-12-12): CJCA -> CPTS -> CAPE / CWEE and CWES -> CWEE. The pages
  // also advise CWES before COAE and CDSA before CDEP; CWPE asks for beginner pentest knowledge, so it follows CJCA.
  "htb-cjca": ["htb-cpts", "htb-cwpe"],
  "htb-cpts": ["htb-cape", "htb-cwee"],
  "htb-cwes": ["htb-cwee", "htb-coae"],
  "htb-cdsa": ["htb-cdep"],
};

/** Where to start with nothing earned. */
export const STARTING_CERTS = [
  ...APLUS_CORES, "secplus-sy0-801", "dataplus-da0-002", "ccna-200-301", "ccnaauto-200-901", "aws-clf-c02", "panw-cyber-apprentice", "panw-cyber-practitioner",
  "aruba-campus-assoc-hpe6-a85", "aruba-security-assoc-hpe6-a78", "aruba-switching-assoc-hpe6-a86",
  "htb-cjca", "htb-cwes", "htb-cdsa",
];

/** Display names for path targets that may not be in the catalog yet. */
export const KNOWN_CERTS: Record<string, string> = {
  "aplus-220-1201": "CompTIA A+ Core 1 (220-1201)",
  "aplus-220-1202": "CompTIA A+ Core 2 (220-1202)",
  "netplus-n10-009": "CompTIA Network+ (N10-009)",
  "secplus-sy0-801": "CompTIA Security+ (SY0-801)",
  "cysa-cs0-004": "CompTIA CySA+ (CS0-004)",
  "pentest-pt0-003": "CompTIA PenTest+ (PT0-003)",
  "linuxplus-xk0-006": "CompTIA Linux+ (XK0-006)",
  "cloudplus-cv0-004": "CompTIA Cloud+ (CV0-004)",
  "serverplus-sk0-005": "CompTIA Server+ (SK0-005)",
  "dataplus-da0-002": "CompTIA Data+ (DA0-002)",
  "securityx-cas-005": "CompTIA SecurityX (CAS-005)",
  "ccna-200-301": "Cisco CCNA (200-301)",
  "ccnaauto-200-901": "Cisco CCNA Automation (200-901)",
  "encor-350-401": "CCNP Enterprise Core (ENCOR)",
  "scor-350-701": "CCNP Security Core (SCOR)",
  "sncf-300-710": "CCNP Security: Firewall (SNCF)",
  "sise-300-715": "CCNP Security: Identity Services Engine (SISE)",
  "ssca-300-740": "CCNP Security: Secure Cloud Access (SSCA)",
  "sdsi-300-745": "CCNP Security: Security Infrastructure Design (SDSI)",
  "aws-clf-c02": "AWS Certified Cloud Practitioner (CLF-C02)",
  "aws-saa-c03": "AWS Certified Solutions Architect – Associate (SAA-C03)",
  "ccnp-enterprise-concentration": "CCNP Enterprise concentration exams",
  "panw-cyber-apprentice": "Palo Alto Networks Cybersecurity Apprentice",
  "panw-cyber-practitioner": "Palo Alto Networks Cybersecurity Practitioner",
  "panw-netsec-professional": "Palo Alto Networks Network Security Professional",
  "panw-netsec-analyst": "Palo Alto Networks Network Security Analyst",
  "panw-ngfw-engineer": "Palo Alto Networks Next-Generation Firewall Engineer",
  "panw-sd-wan-engineer": "Palo Alto Networks SD-WAN Engineer",
  "panw-sse-engineer": "Palo Alto Networks Security Service Edge Engineer",
  "panw-netsec-architect": "Palo Alto Networks Network Security Architect",
  "panw-secops-professional": "Palo Alto Networks Security Operations Professional",
  "panw-xsiam-analyst": "Palo Alto Networks XSIAM Analyst",
  "panw-xdr-analyst": "Palo Alto Networks XDR Analyst",
  "panw-xsiam-engineer": "Palo Alto Networks XSIAM Engineer",
  "panw-xdr-engineer": "Palo Alto Networks XDR Engineer",
  "panw-xsoar-engineer": "Palo Alto Networks XSOAR Engineer",
  "panw-secops-architect": "Palo Alto Networks Security Operations Architect",
  "panw-cloudsec-professional": "Palo Alto Networks Cloud Security Professional",
  "panw-cloudsec-engineer": "Palo Alto Networks Cloud Security Engineer",
  "panw-iam-engineer": "Palo Alto Networks Identity and Access Management Engineer",
  "panw-epm-engineer": "Palo Alto Networks Endpoint Privilege Manager Engineer",
  "panw-pam-saas-engineer": "Palo Alto Networks Privileged Access Manager SaaS Engineer",
  "panw-pam-sh-engineer": "Palo Alto Networks Privileged Access Manager Self-Hosted Engineer",
  "panw-pam-sh-analyst": "Palo Alto Networks Privileged Access Manager Self-Hosted Analyst",
  "aruba-campus-assoc-hpe6-a85": "HPE Aruba Networking Certified Associate - Campus Access (HPE6-A85)",
  "aruba-campus-pro-hpe7-a01": "HPE Aruba Networking Certified Professional - Campus Access (HPE7-A01)",
  "aruba-security-assoc-hpe6-a78": "HPE Aruba Networking Certified Associate - Network Security (HPE6-A78)",
  "aruba-security-pro-hpe7-a02": "HPE Aruba Networking Certified Professional - Network Security (HPE7-A02)",
  "aruba-switching-assoc-hpe6-a86": "HPE Aruba Networking Certified Associate - Switching (HPE6-A86)",
  "aruba-switching-pro-hpe7-a08": "HPE Aruba Networking Certified Professional - Switching (HPE7-A08)",
  "htb-cjca": "HTB Certified Junior Cybersecurity Associate (CJCA)",
  "htb-cpts": "HTB Certified Penetration Testing Specialist (CPTS)",
  "htb-cwes": "HTB Certified Web Exploitation Specialist (CWES)",
  "htb-cdsa": "HTB Certified Defensive Security Analyst (CDSA)",
  "htb-cwee": "HTB Certified Web Exploitation Expert (CWEE)",
  "htb-cape": "HTB Certified Active Directory Pentesting Expert (CAPE)",
  "htb-cwpe": "HTB Certified Wi-Fi Pentesting Expert (CWPE)",
  "htb-coae": "HTB Certified Offensive AI Expert (COAE)",
  "htb-cdep": "HTB Certified Detection Engineering Principal (CDEP)",
};

export interface Suggestion {
  id: string;
  name: string;
  /** false: on the path but not in the app yet ("coming later"). */
  shipped: boolean;
  /** The earned cert this follows; undefined for a starting cert. */
  after?: string;
}

/** Suggested next goals from the certs already earned, shipped ones first. Never suggests an earned cert. */
export function suggestNext(earned: EarnedCert[], catalog: Pack[]): Suggestion[] {
  const have = new Set(earned.map((e) => e.packId));
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const out: Suggestion[] = [];
  const add = (id: string, after?: string) => {
    if (have.has(id) || out.some((s) => s.id === id)) return;
    const p = byId.get(id);
    out.push({ id, name: p?.name ?? KNOWN_CERTS[id] ?? id, shipped: !!p, after });
  };
  for (const e of earned) for (const id of PATHS[e.packId] ?? []) add(id, e.packId);
  if (!out.length && !have.size) for (const id of STARTING_CERTS) add(id);
  return [...out.filter((s) => s.shipped), ...out.filter((s) => !s.shipped)];
}

export interface Trophy {
  id: string;
  name: string;
  /** Pack ids that must all be earned. */
  from: string[];
  /** When set, at least one of these must be earned too. */
  anyOf?: string[];
}

/** Trophies that follow from a set of earned certs. */
export const DERIVED: Trophy[] = [
  { id: "ccnp-security", name: "CCNP Security", from: ["scor-350-701"], anyOf: CCNP_SECURITY_CONCENTRATIONS },
  { id: "comptia-a-plus", name: "CompTIA A+", from: APLUS_CORES },
];

export function derivedTrophies(earned: EarnedCert[]): Trophy[] {
  const have = new Set(earned.map((e) => e.packId));
  return DERIVED.filter((t) => t.from.every((id) => have.has(id)) && (!t.anyOf || t.anyOf.some((id) => have.has(id))));
}
