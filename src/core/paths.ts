import type { EarnedCert, Pack } from "./types";

/**
 * Cert paths: what to study after each cert. Ids are pack ids; an id not in the catalog
 * (not shipped yet) is suggested as "coming later".
 */
/** Cisco's current CCNP Security concentration exams (Cisco's CCNP Security page, 2026-12-13). */
const CCNP_SECURITY_CONCENTRATIONS = ["sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745"];

/** Cisco's current CCNP Enterprise concentration exams (Cisco's CCNP Enterprise page, 2026-12-13). */
const CCNP_ENTERPRISE_CONCENTRATIONS = [
  "enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445",
];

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
  "sdsi-300-745": ["scor-350-701"],
  // ENCOR + any concentration = CCNP Enterprise: ENCOR suggests the concentrations, each suggests ENCOR.
  "encor-350-401": CCNP_ENTERPRISE_CONCENTRATIONS,
  ...Object.fromEntries(CCNP_ENTERPRISE_CONCENTRATIONS.map((id) => [id, ["encor-350-401"]])),
  // AWS (AWS's "Certification Paths" chart by job role, 2026-12-13): the foundational certs lead to the role's Associate,
  // the Associates on to Professionals and the specialty. Advanced Networking retires on 2026-12-31 and isn't shipped.
  "aws-clf-c02": ["aws-aif-c01", "aws-saa-c03", "aws-dva-c03", "aws-soa-c03"],
  "aws-aif-c01": ["aws-saa-c03", "aws-dva-c03", "aws-soa-c03", "aws-mla-c02"],
  "aws-saa-c03": ["aws-sap-c03", "aws-dva-c03", "aws-dea-c01", "aws-mla-c02", "aws-scs-c03"],
  "aws-dva-c03": ["aws-dop-c02", "aws-mla-c02"],
  "aws-soa-c03": ["aws-scs-c03", "aws-dop-c02"],
  "aws-dea-c01": ["aws-mla-c02", "aws-scs-c03"],
  "aws-mla-c02": ["aws-aip-c01"],
  "aws-sap-c03": ["aws-scs-c03"],
  "aws-dop-c02": ["aws-sap-c03", "aws-scs-c03", "aws-aip-c01"],
  // Microsoft (Microsoft Learn certification pages, 2026-12-13): Azure Fundamentals -> the Associates -> the Experts. Azure
  // Solutions Architect Expert (AZ-305) and DevOps Engineer Expert (AZ-400) require the Azure Administrator Associate
  // (AZ-104; AZ-400's other option, the Azure Developer Associate, is retired), so the other Associates lead to AZ-104.
  // The specialties have no prerequisite and build on Azure administration. AZ-400 retires on 2027-02-01; the Agentic
  // DevOps Engineer Expert (AZ-401, beta, no prerequisite listed) follows it.
  "ms-az-900": ["ms-az-104", "ms-az-700", "ms-az-802"],
  "ms-az-104": ["ms-az-305", "ms-az-400", "ms-az-401", "ms-az-700", "ms-az-140", "ms-az-120"],
  "ms-az-700": ["ms-az-104"],
  "ms-az-802": ["ms-az-104"],
  "ms-az-400": ["ms-az-401"],
  // Microsoft data and AI: each Fundamentals leads to its Associates. The Multi-Agent AI Solutions Expert (AI-500)
  // requires the Azure AI Apps and Agents Developer Associate (AI-103), so the other AI Associates lead to AI-103.
  "ms-ai-901": ["ms-ai-103", "ms-ai-200", "ms-ai-300"],
  "ms-ai-103": ["ms-ai-500"],
  "ms-ai-200": ["ms-ai-103"],
  "ms-ai-300": ["ms-ai-103"],
  "ms-dp-900": ["ms-dp-300", "ms-dp-420", "ms-dp-750", "ms-dp-800"],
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
  ...APLUS_CORES, "secplus-sy0-801", "dataplus-da0-002", "ccna-200-301", "ccnaauto-200-901", "aws-clf-c02", "aws-aif-c01", "ms-az-900", "ms-ai-901", "ms-dp-900", "panw-cyber-apprentice", "panw-cyber-practitioner",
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
  "enarsi-300-410": "CCNP Enterprise: Advanced Routing and Services (ENARSI)",
  "ensdwi-300-415": "CCNP Enterprise: SD-WAN Solutions (ENSDWI)",
  "ensld-300-420": "CCNP Enterprise: Designing Enterprise Networks (ENSLD)",
  "enauto-300-435": "CCNP Enterprise: Automation and Programmability (ENAUTO)",
  "encc-300-440": "CCNP Enterprise: Secure Cloud Connectivity (ENCC)",
  "enna-300-445": "CCNP Enterprise: Network Assurance (ENNA)",
  "aws-clf-c02": "AWS Certified Cloud Practitioner (CLF-C02)",
  "aws-saa-c03": "AWS Certified Solutions Architect – Associate (SAA-C03)",
  "aws-aif-c01": "AWS Certified AI Practitioner (AIF-C01)",
  "aws-dva-c03": "AWS Certified Developer – Associate (DVA-C03)",
  "aws-soa-c03": "AWS Certified CloudOps Engineer – Associate (SOA-C03)",
  "aws-dea-c01": "AWS Certified Data Engineer – Associate (DEA-C01)",
  "aws-mla-c02": "AWS Certified Machine Learning Engineer – Associate (MLA-C02)",
  "aws-sap-c03": "AWS Certified Solutions Architect – Professional (SAP-C03)",
  "aws-dop-c02": "AWS Certified DevOps Engineer – Professional (DOP-C02)",
  "aws-aip-c01": "AWS Certified Generative AI Developer – Professional (AIP-C01)",
  "aws-scs-c03": "AWS Certified Security – Specialty (SCS-C03)",
  "ms-az-900": "Microsoft Certified: Azure Fundamentals (AZ-900)",
  "ms-az-104": "Microsoft Certified: Azure Administrator Associate (AZ-104)",
  "ms-az-700": "Microsoft Certified: Azure Network Engineer Associate (AZ-700)",
  "ms-az-802": "Microsoft Certified: Windows Server Administrator Associate (AZ-802)",
  "ms-az-305": "Microsoft Certified: Azure Solutions Architect Expert (AZ-305)",
  "ms-az-400": "Microsoft Certified: DevOps Engineer Expert (AZ-400)",
  "ms-az-401": "Microsoft Certified: Agentic DevOps Engineer Expert (AZ-401)",
  "ms-az-140": "Microsoft Certified: Azure Virtual Desktop Specialty (AZ-140)",
  "ms-az-120": "Microsoft Certified: Azure for SAP Workloads Specialty (AZ-120)",
  "ms-ai-901": "Microsoft Certified: Azure AI Fundamentals (AI-901)",
  "ms-ai-103": "Microsoft Certified: Azure AI Apps and Agents Developer Associate (AI-103)",
  "ms-ai-200": "Microsoft Certified: Azure AI Cloud Developer Associate (AI-200)",
  "ms-ai-300": "Microsoft Certified: Machine Learning Operations Engineer Associate (AI-300)",
  "ms-ai-500": "Microsoft Certified: Multi-Agent AI Solutions Expert (AI-500)",
  "ms-dp-900": "Microsoft Certified: Azure Data Fundamentals (DP-900)",
  "ms-dp-300": "Microsoft Certified: Azure Database Administrator Associate (DP-300)",
  "ms-dp-420": "Microsoft Certified: Azure Cosmos DB AI Developer Associate (DP-420)",
  "ms-dp-750": "Microsoft Certified: Azure Databricks Data Engineer Associate (DP-750)",
  "ms-dp-800": "Microsoft Certified: SQL AI Developer Associate (DP-800)",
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
  { id: "ccnp-enterprise", name: "CCNP Enterprise", from: ["encor-350-401"], anyOf: CCNP_ENTERPRISE_CONCENTRATIONS },
  { id: "comptia-a-plus", name: "CompTIA A+", from: APLUS_CORES },
];

/** How to earn each derived trophy, in a few words, for the catalog. */
export const TROPHY_HOW: Record<string, string> = {
  "ccnp-security": "Pass SCOR and one concentration",
  "ccnp-enterprise": "Pass ENCOR and one concentration",
  "comptia-a-plus": "Pass Core 1 and Core 2",
};

export function derivedTrophies(earned: EarnedCert[]): Trophy[] {
  const have = new Set(earned.map((e) => e.packId));
  return DERIVED.filter((t) => t.from.every((id) => have.has(id)) && (!t.anyOf || t.anyOf.some((id) => have.has(id))));
}
