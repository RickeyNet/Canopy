import { describe, expect, it } from "vitest";
import { loadPack, readPackFile, validatePack } from "../../src/core/packs";
import { daysBetween, localDay } from "../../src/core/dates";
import type { CertPack } from "../../src/core/types";

describe("packs", () => {
  it("bundled SCOR pack is valid", () => {
    const p = loadPack("scor-350-701");
    expect(validatePack(p)).toEqual([]);
    expect(p.blueprintVersion).toBe("2.0");
    expect(p.domains.reduce((s, d) => s + d.weight, 0)).toBe(100);
    expect(p.subtopics.length).toBe(47);
  });

  it("bundled Security+ SY0-801 pack matches CompTIA's V8 objectives", () => {
    const p = loadPack("secplus-sy0-801");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "CompTIA", examCode: "SY0-801", blueprintVersion: "8", scoreScale: 900, passingScore: 750 });
    expect(p.domains.map((d) => d.weight)).toEqual([16, 24, 19, 27, 14]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([3, 6, 4, 8, 6]);
    expect(p.subtopics.length).toBe(27);
    for (const s of p.subtopics) expect(s.details?.length, s.id).toBeGreaterThan(0);
  });

  // CompTIA's own exam-objectives PDFs (CompTIA exam objectives library, read 2026-12-12).
  it.each([
    ["aplus-220-1201", "220-1201", "15", "foundational", 675, [13, 23, 25, 11, 28], [3, 8, 8, 2, 6],
      ["5.6", "Given a scenario, troubleshoot printer issues."]],
    ["aplus-220-1202", "220-1202", "15", "foundational", 700, [28, 28, 23, 21], [11, 11, 4, 10],
      ["4.10", "Explain basic concepts related to artificial intelligence (AI)."]],
    ["netplus-n10-009", "N10-009", "9", "foundational", 720, [23, 20, 19, 14, 24], [8, 4, 5, 3, 5],
      ["1.1", "Explain concepts related to the Open Systems Interconnection (OSI) reference model."]],
    ["cysa-cs0-004", "CS0-004", "4", "associate", 750, [34, 26, 24, 16], [6, 4, 3, 2],
      ["1.6", "Summarize concepts related to the use of AI in security operations."]],
    ["pentest-pt0-003", "PT0-003", "3", "associate", 750, [13, 21, 17, 35, 14], [5, 4, 3, 10, 4],
      ["4.10", "Given a scenario, use scripting to automate attacks."]],
    ["linuxplus-xk0-006", "XK0-006", "8", "associate", 720, [23, 20, 18, 17, 22], [7, 6, 6, 5, 5],
      ["4.4", "Given a scenario, implement version control using Git."]],
    ["cloudplus-cv0-004", "CV0-004", "4", "associate", 750, [23, 19, 17, 19, 10, 12], [11, 5, 4, 6, 4, 3],
      ["1.11", "Identify evolving technologies in the cloud."]],
    ["serverplus-sk0-005", "SK0-005", "5", "associate", 750, [18, 30, 24, 28], [3, 8, 8, 6],
      ["2.8", "Explain licensing concepts."]],
    // Data+ and SecurityX: no passing score. SecurityX is pass/fail; CompTIA's Data+ page gives both 675 and 720.
    ["dataplus-da0-002", "DA0-002", "2", "associate", undefined, [20, 22, 24, 20, 14], [5, 3, 3, 3, 4],
      ["1.5", "Identify artificial intelligence (AI) concepts."]],
    ["securityx-cas-005", "CAS-005", "5", "professional", undefined, [20, 27, 31, 22], [5, 6, 8, 4],
      ["1.5", "Summarize the information security challenges associated with artificial intelligence (AI) adoption."]],
  ] as const)("bundled %s pack matches CompTIA's %s objectives", (id, examCode, version, level, passingScore, weights, perDomain, [topicId, topicText]) => {
    const p = loadPack(id);
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "CompTIA", level, examCode, blueprintVersion: version, scoreScale: 900 });
    expect(p.kind !== "course" && p.passingScore).toBe(passingScore);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect(p.subtopics.length).toBe(perDomain.reduce((a, b) => a + b, 0));
    expect(p.subtopics.find((s) => s.id === topicId)?.text).toBe(topicText);
    for (const s of p.subtopics) expect(s.details?.length, s.id).toBeGreaterThan(0);
  });

  it("CompTIA details keep the PDF's nesting, tables and numbered steps", () => {
    const sub = (id: string, topic: string) => loadPack(id).subtopics.find((s) => s.id === topic)!;
    expect(sub("aplus-220-1201", "1.3").details).toContain(
      "Mobile device management (MDM): Device configurations [Corporate, Bring your own device (BYOD)]; Policy enforcement; Corporate applications",
    );
    expect(sub("netplus-n10-009", "1.4").details?.[0]).toMatch(/^Protocols\/Ports: File Transfer Protocol \(FTP\) – 20\/21; /);
    expect(sub("netplus-n10-009", "3.2").details?.[0]).toContain("SNMP [Traps [Management information base (MIB), Versions [v2c, v3]]");
    const steps = sub("aplus-220-1202", "2.6").details!;
    expect(steps).toHaveLength(10);
    expect(steps[0]).toBe("1. Investigate and verify malware symptoms.");
    expect(steps[9]).toBe("10. Educate the end user.");
    expect(sub("linuxplus-xk0-006", "3.3").details).toContain(
      "File attributes: chattr; lsattr [immutable, append only]",
    );
    expect(sub("cloudplus-cv0-004", "1.3").details?.[1]).toContain(
      "Routing and switching [Virtual local area network (VLAN), Software-defined network (SDN), ",
    );
    expect(sub("dataplus-da0-002", "1.1").details).toContain(
      "Data structures: Structured [Table [Fact table, Dimensional table [Slowly changing dimension], Bridge table], Schema]; Semi-structured [JavaScript Object Notation (JSON) [Nested structures]]; Unstructured",
    );
    expect(sub("serverplus-sk0-005", "4.1").details).toHaveLength(8);
    expect(sub("securityx-cas-005", "3.3").details).toContain("Issues with cryptographic implementations");
  });

  it("bundled CCNA Automation 200-901 v1.1 pack matches Cisco's exam topics", () => {
    const p = loadPack("ccnaauto-200-901");
    if (p.kind === "course") throw new Error("not a cert pack");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "associate", examCode: "200-901", blueprintVersion: "1.1" });
    expect(p.officialUrl).toBe("https://learningcontent.cisco.com/documents/marketing/exam-topics/200-901-CCNAAUTO_v.1.1.pdf");
    expect(p.domains.map((d) => d.weight)).toEqual([15, 20, 15, 15, 20, 15]);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual([8, 9, 9, 12, 14, 9]);
    const sub = (id: string) => p.subtopics.find((s) => s.id === id)!;
    expect(p.subtopics.filter((s) => s.details).map((s) => [s.id, s.details!.length])).toEqual([["1.8", 7], ["3.9", 3], ["4.3", 3]]);
    // The PDF prints 4.9's last word on 4.10's line.
    expect(sub("4.9").text.endsWith("reverse proxy in application deployment")).toBe(true);
    expect(sub("4.10").text.startsWith("Describe top OWASP threats")).toBe(true);
  });

  it("bundled CCNA 200-301 v2.0 pack matches Cisco's v2.0 exam topics", () => {
    const p = loadPack("ccna-200-301");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "associate", examCode: "200-301", blueprintVersion: "2.0", scoreScale: 1000 });
    expect(p.domains.map((d) => d.weight)).toEqual([25, 25, 20, 20, 10]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([7, 5, 4, 7, 6]);
    expect(p.subtopics.length).toBe(29);
    expect(p.subtopics.find((s) => s.id === "1.5")?.details).toHaveLength(4);
    expect(p.subtopics.find((s) => s.id === "4.7")?.details).toHaveLength(5);
  });

  it("bundled ENCOR 350-401 v1.2 pack matches Cisco's v1.2 exam topics", () => {
    const p = loadPack("encor-350-401");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: "350-401", blueprintVersion: "1.2", scoreScale: 1000 });
    expect(p.domains.map((d) => d.weight)).toEqual([15, 10, 30, 10, 20, 15]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([4, 3, 3, 6, 4, 7]);
    expect(p.subtopics.length).toBe(27);
    expect(p.subtopics.find((s) => s.id === "3.2")?.details).toHaveLength(4);
    expect(p.subtopics.find((s) => s.id === "5.4")?.details).toHaveLength(4);
  });

  it("bundled SNCF 300-710 v1.2 pack matches Cisco's v1.2 exam topics", () => {
    const p = loadPack("sncf-300-710");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: "300-710", blueprintVersion: "1.2", scoreScale: 1000 });
    expect(p.domains.map((d) => d.weight)).toEqual([30, 30, 25, 15]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([4, 6, 5, 8]);
    expect(p.subtopics.length).toBe(23);
    expect(p.subtopics.find((s) => s.id === "1.3")?.details).toHaveLength(5);
    expect(p.subtopics.find((s) => s.id === "3.3")?.details).toHaveLength(4);
    expect(p.subtopics.find((s) => s.id === "2.4")?.details).toEqual(["Object management", "Intrusion rules"]);
    for (const s of p.subtopics) for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Cisco Public|Page \d/);
  });

  it("bundled SISE 300-715 v1.2 pack matches Cisco's v1.2 exam topics", () => {
    const p = loadPack("sise-300-715");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: "300-715", blueprintVersion: "1.2", scoreScale: 1000 });
    expect(p.passingScore).toBeUndefined();
    expect(p.officialUrl).toBe("https://learningcontent.cisco.com/documents/marketing/exam-topics/300-715-SISE-v1.2.pdf");
    expect(p.domains.map((d) => d.weight)).toEqual([10, 25, 15, 15, 15, 10, 10]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([4, 7, 3, 4, 4, 3, 2]);
    expect(p.subtopics.length).toBe(27);
    expect(p.subtopics.find((s) => s.id === "2.2")?.details).toEqual(["LDAP", "AD", "PKI", "Multifactor authentication", "Local"]);
    expect(p.subtopics.find((s) => s.id === "2.4")?.details).toEqual(["Monitor mode", "Low impact", "Closed mode", "Host mode"]);
    expect(p.subtopics.find((s) => s.id === "5.1")?.details).toHaveLength(3);
    expect(p.subtopics.find((s) => s.id === "5.2")?.text).toBe(
      "Configure BYOD device on-boarding using internal CA with Cisco switches and Cisco wireless LAN controllers",
    );
    expect(p.subtopics.filter((s) => s.details).map((s) => s.id)).toEqual(["2.2", "2.4", "5.1"]);
    for (const s of p.subtopics) for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Cisco Public|Page \d/);
  });

  // Cisco's certification page calls 300-740 SSCA; the v2.0 topics PDF is filed and titled SCAZT.
  it("bundled SSCA 300-740 v2.0 pack matches Cisco's v2.0 exam topics", () => {
    const p = loadPack("ssca-300-740");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: "300-740", blueprintVersion: "2.0", scoreScale: 1000 });
    expect(p.passingScore).toBeUndefined();
    expect(p.officialUrl).toBe("https://learningcontent.cisco.com/documents/marketing/exam-topics/300-740-SCAZT-v2.0.pdf");
    expect(p.domains.map((d) => d.name)).toEqual(["Concepts", "Identity", "Policies", "Access", "Operations"]);
    expect(p.domains.map((d) => d.weight)).toEqual([10, 20, 30, 30, 10]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([6, 6, 7, 6, 4]);
    expect(p.subtopics.length).toBe(29);
    expect(p.subtopics.find((s) => s.id === "1.1")?.text).toBe(
      "Describe industry cloud security frameworks such as NIST SP 800-207 and CISA Zero Trust Maturity Model v2.0",
    );
    expect(p.subtopics.find((s) => s.id === "1.3")?.details).toHaveLength(4);
    expect(p.subtopics.find((s) => s.id === "1.4")?.details).toHaveLength(3);
    // The PDF numbers these sub-items 2.5.a/b and 3.5.a/b but prints them under 2.6 and 3.6, where they belong.
    expect(p.subtopics.find((s) => s.id === "2.6")?.details).toEqual(["SCIM", "SAML"]);
    expect(p.subtopics.find((s) => s.id === "3.6")?.details).toEqual([
      "Security services edge (SSE)",
      "SDWAN devices such as Cisco Secure Firewall (FTD), Meraki, and Catalyst",
    ]);
    expect(p.subtopics.find((s) => s.id === "3.7")?.details).toHaveLength(5);
    expect(p.subtopics.find((s) => s.id === "4.6")?.details).toHaveLength(3);
    expect(p.subtopics.filter((s) => s.details).map((s) => s.id)).toEqual(["1.3", "1.4", "2.6", "3.6", "3.7", "4.5", "4.6"]);
    for (const s of p.subtopics) for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Cisco Public|Page \d/);
  });

  it("bundled SDSI 300-745 v1.0 pack matches Cisco's v1.0 exam topics", () => {
    const p = loadPack("sdsi-300-745");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: "300-745", blueprintVersion: "1.0", scoreScale: 1000 });
    expect(p.passingScore).toBeUndefined();
    expect(p.officialUrl).toBe("https://learningcontent.cisco.com/documents/marketing/exam-topics/300-745-SDSI-v1.0-Public.pdf");
    expect(p.domains.map((d) => d.name)).toEqual([
      "Secure Infrastructure", "Applications", "Risk, Events, and Requirements", "Artificial Intelligence, Automation, and DevSecOps",
    ]);
    expect(p.domains.map((d) => d.weight)).toEqual([30, 25, 30, 15]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([5, 3, 5, 3]);
    expect(p.subtopics.length).toBe(16);
    expect(p.subtopics.find((s) => s.id === "1.1")?.details).toEqual([
      "Endpoint and client devices (on-network, off-network, and remote)",
      "Identity such as MFA, passwordless, continuous trust, and identity intelligence",
      "Email (phishing, ransomware, business email compromise, malware, and spoofing)",
    ]);
    expect(p.subtopics.find((s) => s.id === "1.2")?.details).toEqual(["Hybrid workers", "IoT", "SaaS", "Applications across data center and multi-cloud"]);
    expect(p.subtopics.find((s) => s.id === "3.4")?.text).toBe(
      "Describe the use of frameworks such as MITRE CAPEC, NIST SP 800-37, and SAFE in the lifecycle of a security design",
    );
    expect(p.subtopics.filter((s) => s.details).map((s) => s.id)).toEqual(["1.1", "1.2"]);
    for (const s of p.subtopics) for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Cisco Public|Cisco Confidential|Page \d/);
  });

  it("bundled AWS CLF-C02 pack matches the official exam guide v1.0", () => {
    const p = loadPack("aws-clf-c02");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "AWS", level: "foundational", examCode: "CLF-C02", blueprintVersion: "1.0", scoreScale: 1000, passingScore: 700 });
    expect(p.domains.map((d) => d.weight)).toEqual([24, 30, 34, 12]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([4, 4, 8, 3]);
    expect(p.subtopics.length).toBe(19);
    expect(p.subtopics.find((s) => s.id === "3.7")?.text).toBe("Identify AWS artificial intelligence and machine learning (AI/ML) services and analytics services.");
    for (const s of p.subtopics) {
      expect(s.details?.some((d) => d.startsWith("Knowledge of: ")), s.id).toBe(true);
      expect(s.details?.some((d) => d.startsWith("Skills in: ")), s.id).toBe(true);
    }
  });

  it("bundled AWS SAA-C03 pack matches the official exam guide v1.1", () => {
    const p = loadPack("aws-saa-c03");
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "AWS", level: "associate", examCode: "SAA-C03", blueprintVersion: "1.1", scoreScale: 1000, passingScore: 720 });
    expect(p.domains.map((d) => d.weight)).toEqual([30, 26, 24, 20]);
    const perDomain = p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length);
    expect(perDomain).toEqual([3, 2, 5, 4]);
    expect(p.subtopics.length).toBe(14);
    for (const s of p.subtopics) {
      expect(s.details?.some((d) => d.startsWith("Knowledge of: ")), s.id).toBe(true);
      expect(s.details?.some((d) => d.startsWith("Skills in: ")), s.id).toBe(true);
      for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/PAGE|Version \d/);
    }
  });

  // AWS exam guides (docs.aws.amazon.com/aws-certification, 2026-12-13).
  // [id, blueprint, level, passing score, domain weights, task statements per domain, total details].
  const AWS: [string, string, string, number, number[], number[], number][] = [
    ["aws-aif-c01", "1.2", "foundational", 700, [20, 24, 28, 14, 14], [3, 3, 4, 2, 2], 69],
    ["aws-dva-c03", "1.0", "associate", 720, [30, 26, 22, 22], [3, 3, 3, 3], 72],
    ["aws-soa-c03", "1.2", "associate", 720, [22, 22, 22, 16, 18], [3, 3, 2, 2, 3], 53],
    ["aws-dea-c01", "1.2", "associate", 720, [34, 26, 22, 18], [4, 4, 4, 5], 120],
    ["aws-mla-c02", "1.0", "associate", 720, [28, 24, 24, 24], [3, 3, 3, 3], 107],
    ["aws-sap-c03", "1.0", "professional", 750, [25, 25, 15, 15, 20], [5, 5, 4, 3, 4], 115],
    ["aws-dop-c02", "1.6", "professional", 750, [22, 17, 15, 15, 14, 17], [4, 3, 3, 3, 3, 3], 140],
    ["aws-aip-c01", "1.0", "professional", 750, [31, 26, 20, 12, 11], [6, 5, 4, 3, 2], 98],
    ["aws-scs-c03", "1.0", "specialty", 750, [16, 14, 18, 20, 18, 14], [3, 2, 3, 2, 3, 3], 70],
  ];
  it.each(AWS)("bundled AWS %s pack matches the official exam guide", (id, version, level, passing, weights, perDomain, details) => {
    const p = loadPack(id) as CertPack;
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "AWS", level, examCode: id.slice(4).toUpperCase(), blueprintVersion: version, scoreScale: 1000, passingScore: passing });
    expect(p.officialUrl).toMatch(/^https:\/\/docs\.aws\.amazon\.com\/aws-certification\/latest\//);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect(p.subtopics.reduce((n, s) => n + (s.details?.length ?? 0), 0)).toBe(details);
    for (const s of p.subtopics) {
      expect(s.details?.length, s.id).toBeGreaterThan(0);
      for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/\]\(|<a |\*\*|\\|Skill \d|\s{2}/);
    }
  });

  // Microsoft Learn study guides (learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/<exam>,
  // 2026-12-13). [id, blueprint ("Skills measured as of" day, 1.0 when undated), level, weights (range midpoints scaled
  // to 100), skills per domain, total bullets].
  const MICROSOFT: [string, string, string, number[], number[], number][] = [
    ["ms-az-900", "2026-07-20", "foundational", [28, 39, 33], [3, 4, 4], 57],
    ["ms-az-104", "2026-04-17", "associate", [24, 19, 24, 19, 14], [3, 3, 4, 3, 2], 82],
    ["ms-az-700", "2026-07-27", "associate", [28, 23, 18, 13, 18], [4, 4, 3, 2, 3], 136],
    ["ms-az-802", "1.0", "associate", [21, 12, 12, 12, 16, 11, 16], [4, 2, 2, 2, 3, 2, 3], 115],
    ["ms-az-305", "2026-04-17", "professional", [28, 23, 17, 32], [3, 3, 2, 4], 49],
    ["ms-az-400", "2026-07-27", "professional", [13, 13, 54, 13, 7], [3, 2, 6, 3, 2], 86],
    ["ms-az-401", "1.0", "professional", [17, 12, 37, 17, 17], [3, 2, 6, 3, 3], 76],
    ["ms-az-140", "2026-07-20", "specialty", [45, 18, 24, 13], [5, 2, 3, 2], 78],
    ["ms-az-120", "2027-01-12", "specialty", [28, 28, 22, 22], [3, 3, 2, 2], 78],
    ["ms-ai-901", "2026-04-15", "foundational", [43, 57], [3, 4], 29],
    ["ms-ai-103", "2026-04-16", "associate", [28, 33, 13, 13, 13], [4, 3, 3, 2, 2], 64],
    ["ms-ai-200", "1.0", "associate", [24, 29, 24, 23], [2, 3, 2, 2], 27],
    ["ms-ai-300", "1.0", "associate", [19, 30, 24, 14, 13], [3, 4, 3, 2, 2], 58],
    ["ms-ai-500", "1.0", "professional", [18, 34, 24, 24], [2, 4, 3, 3], 55],
    ["ms-dp-900", "2026-07-21", "foundational", [29, 24, 18, 29], [4, 2, 2, 3], 30],
    ["ms-dp-300", "2026-10-27", "associate", [17, 22, 22, 17, 22], [3, 3, 3, 3, 3], 94],
    ["ms-dp-420", "2026-10-06", "associate", [44, 33, 23], [5, 4, 3], 56],
    ["ms-dp-750", "2026-03-11", "associate", [18, 18, 32, 32], [2, 2, 4, 4], 77],
    ["ms-dp-800", "2026-03-12", "associate", [37, 36, 27], [4, 4, 3], 73],
  ];
  it.each(MICROSOFT)("bundled Microsoft %s pack matches the official study guide", (id, version, level, weights, perDomain, details) => {
    const p = loadPack(id) as CertPack;
    const exam = id.slice(3);
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Microsoft", level, examCode: exam.toUpperCase(), blueprintVersion: version, scoreScale: 1000, passingScore: 700 });
    expect(p.officialUrl).toBe(`https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/${exam}`);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect(p.subtopics.reduce((n, s) => n + (s.details?.length ?? 0), 0)).toBe(details);
    expect(p.note).toMatch(/each range's midpoint, scaled so they sum to 100/);
    for (const s of p.subtopics) {
      expect(s.details?.length, s.id).toBeGreaterThan(0);
      for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/\]\(|<a |\*\*|\\|\s{2}|\(\d+[–-]\d+%\)/);
    }
  });

  it("Microsoft packs keep the study guides' wording and say how the weights were worked out", () => {
    const az104 = loadPack("ms-az-104") as CertPack;
    expect(az104.domains[0].name).toBe("Manage Azure identities and governance");
    expect(az104.subtopics[0]).toEqual({
      id: "1.1", domainId: "1", text: "Manage Microsoft Entra users and groups",
      details: ["Create users and groups", "Manage user and group properties", "Manage licenses in Microsoft Entra ID", "Manage external users", "Configure self-service password reset (SSPR)"],
    });
    expect(az104.note).toBe("Skills measured as of April 17, 2026. Microsoft gives each domain a percentage range (20–25%, 15–20%, 20–25%, 15–20%, 10–15%); the weights here are each range's midpoint, scaled so they sum to 100.");
    expect((loadPack("ms-az-400") as CertPack).note).toMatch(/retires this certification and exam on February 1, 2027\.$/);
    expect((loadPack("ms-az-401") as CertPack).note).toMatch(/beta/);
    // A pack's note survives import, and must be text.
    expect((readPackFile(JSON.stringify({ ...az104, id: "my-az-104" }), []).pack as CertPack).note).toBe(az104.note);
    expect(validatePack({ ...az104, note: 5 as never })).toContain("note must be text");
  });

  it("AWS packs keep the guides' wording: knowledge and skills where the guide splits them", () => {
    const dop = loadPack("aws-dop-c02").subtopics.find((s) => s.id === "1.1")!;
    expect(dop.text).toBe("Implement CI/CD pipelines.");
    expect(dop.details?.[0]).toBe("Knowledge of: Software development lifecycle (SDLC) concepts, phases, and models");
    expect(dop.details).toContain("Skills in: Configuring code, image, and artifact repositories");
    expect(loadPack("aws-dva-c03").subtopics[0].details?.[0]).toBe(
      "Skills in: Identify tightly coupled and loosely coupled systems, and use AWS services to decouple system components.",
    );
    // The AI Practitioner guide lists plain objectives.
    expect(loadPack("aws-aif-c01").subtopics[0].details?.[0]).toMatch(/^Define basic AI terms /);
  });

  // Palo Alto Networks datasheets (paloaltonetworks.com/services/education/certification, 2026-12-12).
  // [id, blueprint (datasheet month), level, domain weights, topics per domain, topics with numbered sub-items].
  const PANW: [string, string, string, number[], number[], string[]][] = [
    ["panw-cyber-apprentice", "2026.05", "foundational", [16, 16, 14, 10, 13, 13, 18], [6, 7, 6, 3, 6, 7, 4], ["7.1", "7.2", "7.3", "7.4"]],
    ["panw-cyber-practitioner", "2026.10", "foundational", [20, 14, 13, 20, 13, 10, 10], [4, 5, 3, 5, 5, 4, 6], []],
    ["panw-netsec-professional", "2026.06", "associate", [17, 13, 30, 10, 17, 13], [4, 4, 6, 2, 4, 2], ["3.2"]],
    ["panw-netsec-analyst", "2025.08", "associate", [30, 30, 26, 14], [9, 6, 3, 3], ["3.1"]],
    ["panw-ngfw-engineer", "2025.11", "associate", [40, 40, 20], [6, 7, 5], ["1.1", "1.3", "1.4", "1.5", "1.6", "2.2", "2.3", "2.5", "2.6", "3.1", "3.4"]],
    ["panw-sd-wan-engineer", "2025.08", "associate", [24, 24, 18, 14, 20], [9, 5, 6, 5, 6], ["1.9"]],
    ["panw-sse-engineer", "2026.03", "associate", [22, 22, 22, 16, 18], [7, 4, 2, 4, 2], ["1.1", "1.2", "1.4", "1.6", "1.7", "2.1", "2.2", "2.3", "2.4", "3.1", "3.2", "4.1", "4.2", "4.3", "4.4", "5.1", "5.2"]],
    ["panw-netsec-architect", "2025.10", "professional", [8, 11, 13, 11, 7, 11, 7, 11, 11, 10], [5, 3, 6, 3, 4, 2, 3, 5, 6, 8], ["2.1", "2.2", "2.3", "3.1", "3.3", "3.6", "4.2", "6.1", "6.2", "7.1", "7.3", "8.1", "9.2", "9.3", "9.4", "9.5", "9.6", "10.1", "10.2", "10.4", "10.5"]],
    ["panw-secops-professional", "2026.07", "associate", [25, 16, 23, 16, 20], [4, 8, 3, 2, 2], ["1.3", "3.1", "4.1", "5.1", "5.2"]],
    ["panw-xsiam-analyst", "2025.08", "associate", [19, 20, 15, 14, 12, 20], [4, 7, 3, 5, 4, 8], ["1.2", "1.4", "2.2", "3.2", "4.4", "4.5", "5.4"]],
    ["panw-xdr-analyst", "2025.08", "associate", [23, 34, 28, 15], [4, 4, 8, 3], ["1.2", "2.1", "2.3", "3.2", "3.3"]],
    ["panw-xsiam-engineer", "2025.08", "associate", [22, 30, 24, 24], [5, 4, 5, 4], ["1.2", "1.4", "2.4", "3.3"]],
    ["panw-xdr-engineer", "2025.08", "associate", [14, 22, 22, 22, 20], [4, 3, 5, 3, 3], ["1.2", "4.1"]],
    ["panw-xsoar-engineer", "2025.08", "associate", [14, 22, 30, 16, 18], [6, 7, 9, 4, 7], []],
    ["panw-secops-architect", "2026.02", "professional", [22, 49, 29], [3, 3, 4], ["2.2", "3.1"]],
    ["panw-cloudsec-professional", "2025.08", "associate", [10, 15, 29, 26, 20], [4, 3, 2, 2, 2], ["1.1", "2.1", "3.1", "4.1", "5.1"]],
    ["panw-cloudsec-engineer", "2026.07", "associate", [12, 16, 22, 18, 16, 16], [5, 6, 8, 4, 5, 7], ["2.1", "4.2", "4.4", "5.1", "5.2"]],
    ["panw-iam-engineer", "2026.11", "associate", [13, 10, 20, 10, 15, 17, 15], [4, 3, 5, 3, 5, 5, 2], []],
    ["panw-epm-engineer", "2026.11", "associate", [20, 56, 11, 13], [2, 10, 1, 2], []],
    ["panw-pam-saas-engineer", "2026.11", "associate", [20, 56, 11, 13], [12, 10, 14, 3], []],
    ["panw-pam-sh-engineer", "2026.11", "associate", [15, 20, 11, 15, 10, 13, 16], [4, 2, 2, 6, 3, 5, 3], []],
    ["panw-pam-sh-analyst", "2026.11", "associate", [18, 10, 10, 25, 17, 10, 10], [2, 2, 1, 4, 3, 2, 1], []],
  ];
  it.each(PANW)("bundled Palo Alto Networks %s pack matches the vendor's datasheet", (id, version, level, weights, perDomain, withDetails) => {
    const p = loadPack(id) as CertPack;
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Palo Alto Networks", level, blueprintVersion: version, scoreScale: 100 });
    expect(p.passingScore).toBeUndefined();
    expect(p.officialUrl).toMatch(/^https:\/\/www\.paloaltonetworks\.com\/content\/dam\/pan\/en_US\/assets\/pdf\/datasheets\/.+\.pdf$/);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect(p.subtopics.filter((s) => s.details).map((s) => s.id)).toEqual(withDetails);
    for (const s of p.subtopics) {
      for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Datasheet|[\u200b\u202a-\u202e]|\s{2}|\d+\.\d+(\.\d+)? [A-Z]/);
    }
  });

  it("Palo Alto Networks packs keep the datasheets' wording", () => {
    expect(loadPack("panw-netsec-analyst").subtopics.find((s) => s.id === "3.1")).toEqual({
      id: "3.1", domainId: "3", text: "Use centralized management system",
      details: ["Strata Cloud Manager (SCM)", "Folders and snippets", "Automations and variables", "Strata Logging Service"],
    });
    // Image-only PDF (read by OCR): the glyphs OCR got wrong are fixed.
    const cp = loadPack("panw-cyber-practitioner");
    expect(cp.subtopics.find((s) => s.id === "2.4")?.text).toBe("Identify and describe the components of Palo Alto Networks Cloud-Delivered Security Services (CDSS)");
    expect(cp.subtopics.find((s) => s.id === "7.5")?.text).toContain("administration (IGA) in identity security");
    expect(loadPack("panw-iam-engineer").subtopics.find((s) => s.id === "4.3")?.text).toContain("FIDO2 authentication");
    expect(loadPack("panw-epm-engineer").subtopics.find((s) => s.id === "2.10")?.text).toBe("Administer server settings and troubleshoot policies");
    // pdftotext drops this PDF's non-breaking hyphen.
    expect(loadPack("panw-netsec-architect").subtopics.find((s) => s.id === "1.1")?.text).toContain("Device-ID-based least privilege");
  });

  // HPE exam datacards (certification-learning.hpe.com/tr/datacard/exam/<code>, read from HPE's own datacard API, 2026-12-12).
  // [id, exam, blueprint (datacard launch month), level, passing %, domain weights, topics per domain].
  const ARUBA: [string, string, string, string, number, number[], number[]][] = [
    ["aruba-campus-assoc-hpe6-a85", "HPE6-A85", "2026.08", "associate", 67, [13, 32, 22, 25, 8], [4, 4, 4, 5, 4]],
    ["aruba-campus-pro-hpe7-a01", "HPE7-A01", "2026.08", "professional", 68, [21, 26, 15, 24, 14], [5, 4, 4, 5, 4]],
    ["aruba-security-assoc-hpe6-a78", "HPE6-A78", "2024.10", "associate", 63, [70, 24, 6], [16, 6, 3]],
    ["aruba-security-pro-hpe7-a02", "HPE7-A02", "2024.11", "professional", 67, [26, 6, 12, 19, 5, 8, 9, 6, 8, 1], [9, 2, 4, 5, 2, 3, 4, 2, 2, 1]],
    ["aruba-switching-assoc-hpe6-a86", "HPE6-A86", "2024.12", "associate", 73, [24, 21, 22, 17, 16], [11, 4, 4, 2, 1]],
    ["aruba-switching-pro-hpe7-a08", "HPE7-A08", "2024.10", "professional", 65, [18, 33, 27, 22], [2, 9, 3, 3]],
  ];
  it.each(ARUBA)("bundled HPE Aruba Networking %s pack matches HPE's exam datacard", (id, exam, version, level, pass, weights, perDomain) => {
    const p = loadPack(id) as CertPack;
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "HPE Aruba Networking", examCode: exam, level, blueprintVersion: version, scoreScale: 100, passingScore: pass });
    expect(p.officialUrl).toBe(`https://certification-learning.hpe.com/tr/datacard/exam/${exam}`);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    // The datacards have no sub-bullets under a topic.
    expect(p.subtopics.filter((s) => s.details)).toEqual([]);
    for (const s of [...p.domains.map((d) => d.name), ...p.subtopics.map((t) => t.text)]) {
      expect(s).not.toMatch(/[<>& ​-‏]|\s{2}|^\s|\s$|^\d+\.\d*\s|\(\d+%\)/);
    }
  });

  it("HPE Aruba Networking packs keep the datacards' wording", () => {
    expect(loadPack("aruba-campus-assoc-hpe6-a85").subtopics.find((s) => s.id === "1.2")).toEqual({
      id: "1.2", domainId: "1", text: "Interpret an architect's high-level design",
    });
    // Numbered datacards keep HPE's numbers; the per-topic percentage is dropped from the text.
    expect(loadPack("aruba-switching-assoc-hpe6-a86").subtopics.find((s) => s.id === "1.10")?.text).toBe("Describe and apply link aggregation.");
    // HPE7-A08 lists section 4's topics as lines, not a list.
    expect(loadPack("aruba-switching-pro-hpe7-a08").subtopics.find((s) => s.id === "4.3")?.text)
      .toBe("Audit and configure HPE Aruba Networking switches programmatically.");
    // HPE7-A02 repeats "Protect and Defend" etc. over several weighted sections, each with its own subheading.
    expect(loadPack("aruba-security-pro-hpe7-a02").domains.find((d) => d.id === "4")?.name).toBe("Protect and Defend: Secure wired AOS-CX");
    // HPE6-A78's datacard prints this item twice in one bullet.
    expect(loadPack("aruba-security-assoc-hpe6-a78").subtopics.find((s) => s.id === "1.12")?.text).toBe("Deploy basic WLAN security");
  });

  it("SCOR v2.0 is Cisco's newest and its PDF has no lettered sub-items", () => {
    const p = loadPack("scor-350-701");
    expect(p.officialUrl).toContain("350-701-SCOR-v2.0.pdf");
    expect(p.domains.map((d) => d.weight)).toEqual([20, 25, 15, 10, 15, 15]);
    for (const s of p.subtopics) expect(s.details, s.id).toBeUndefined();
  });

  // Cisco's exam-topics PDFs for the CCNP Enterprise concentrations (Cisco's CCNP Enterprise page, read 2026-12-13).
  it.each([
    ["enarsi-300-410", "1.1", "300-410-ENARSI-v1.1.pdf", [35, 20, 20, 25], [11, 3, 4, 7], ["1.9", "1.10", "1.11", "2.3", "3.2", "4.1"],
      ["1.7", "Configure and verify VRF-Lite"]],
    ["ensdwi-300-415", "1.2", "300-415-ENSDWI-v1.2.pdf", [20, 15, 20, 20, 15, 10], [3, 4, 7, 5, 5, 4],
      ["1.1", "1.3", "2.2", "3.1", "3.2", "3.5", "4.3", "5.2", "5.3", "5.4", "5.5"], ["3.4", "Configure TLOCs"]],
    ["ensld-300-420", "1.1", "300-420-ENSLD-v1.1.pdf", [25, 25, 20, 20, 10], [6, 5, 5, 5, 6],
      ["1.5", "1.6", "2.1", "2.2", "2.3", "3.1", "3.2", "3.3", "4.2", "4.3", "5.3"], ["5.4", "Describe GRPC and GNMI"]],
    ["enauto-300-435", "2.0", "300-435-ENAUTO_v2.0.pdf", [10, 25, 30, 20, 15], [5, 7, 6, 6, 4], [],
      ["5.4", "Construct an MCP server to provide network information to an AI agent using Python FastMCP"]],
    ["encc-300-440", "1.0", "300-440-ENCC-v1.0.pdf", [15, 15, 25, 25, 20], [3, 4, 3, 3, 4], ["1.1", "1.2", "1.3", "4.3", "5.4"],
      ["5.4", "Diagnose Cisco SD-WAN policy issues (north/south and east/west)"]],
    ["enna-300-445", "1.0", "300-445-ENNA-v1.0.pdf", [20, 25, 30, 25], [8, 6, 4, 5], ["2.3"], ["3.1", undefined]],
  ] as const)("bundled %s pack matches Cisco's v%s exam topics", (id, version, pdf, weights, perDomain, withDetails, [topicId, topicText]) => {
    const p = loadPack(id) as CertPack;
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Cisco", level: "professional", examCode: id.split("-").slice(1).join("-"), blueprintVersion: version, scoreScale: 1000 });
    expect(p.passingScore).toBeUndefined();
    expect(p.officialUrl).toBe("https://learningcontent.cisco.com/documents/marketing/exam-topics/" + pdf);
    expect(p.domains.map((d) => d.weight)).toEqual(weights);
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect(p.subtopics.filter((s) => s.details).map((s) => s.id)).toEqual(withDetails);
    if (topicText) expect(p.subtopics.find((s) => s.id === topicId)?.text).toBe(topicText);
    else expect(p.subtopics.some((s) => s.id === topicId)).toBe(true);
    for (const s of p.subtopics) for (const d of [s.text, ...(s.details ?? [])]) expect(d, s.id).not.toMatch(/Cisco (Public|Confidential)|Page \d|\d\.\d+\.[a-z]\b/);
  });

  it("ENARSI folds the PDF's third-level items into their lettered parent; misnumbered PDF rows keep Cisco's order", () => {
    expect(loadPack("enarsi-300-410").subtopics.find((s) => s.id === "1.10")?.details?.[2]).toBe(
      "Network types, area types, and router types: Point-to-point, multipoint, broadcast, nonbroadcast; " +
        "Area type: backbone, normal, transit, stub, NSSA, totally stub; Internal router, backbone router, ABR, ASBR; Virtual link",
    );
    // ENSDWI prints 3.5's number apart from its text; ENSLD numbers telemetry's bullets 5.4.a/b under 5.3.
    expect(loadPack("ensdwi-300-415").subtopics.find((s) => s.id === "3.5")).toMatchObject({
      text: "Configure CLI and vManage feature configuration templates", details: ["VRRP", "OSPF", "BGP", "EIGRP"],
    });
    expect(loadPack("ensld-300-420").subtopics.find((s) => s.id === "5.3")).toMatchObject({
      text: "Describe the impact of model-driven telemetry on the network", details: ["Periodic publication", "On-change publication"],
    });
  });

  // Modules from each cert's HTB Academy page, sections from each module's page (read 2026-12-12).
  it.each([
    ["htb-cjca", "CJCA", "foundational", [24, 12, 21, 30, 10, 15, 23, 8, 17, 21, 24, 12, 21, 16, 15, 15, 11, 6, 11, 6], ["Introduction to Information Security", "Introduction to Threat Hunting & Hunting With Elastic"]],
    ["htb-cpts", "CPTS", "associate", [15, 23, 12, 21, 19, 17, 10, 17, 15, 26, 19, 18, 36, 15, 13, 13, 17, 11, 10, 11, 11, 12, 18, 33, 28, 33, 8, 14], ["Penetration Testing Process", "Attacking Enterprise Networks"]],
    ["htb-cwes", "CWES", "associate", [8, 17, 15, 19, 12, 11, 10, 17, 11, 12, 11, 19, 13, 14, 18, 11, 9, 13, 33, 6], ["Web Requests", "Bug Bounty Hunting Process"]],
    ["htb-cdsa", "CDSA", "associate", [11, 11, 6, 6, 6, 16, 15, 18, 11, 9, 11, 11, 8, 23, 5], ["Incident Handling Process", "Security Incident Reporting"]],
    ["htb-cwee", "CWEE", "professional", [15, 12, 20, 17, 15, 20, 18, 16, 18, 18, 15, 15, 12, 13, 21], ["Injection Attacks", "Parameter Logic Bugs"]],
    ["htb-cape", "CAPE", "professional", [36, 12, 9, 14, 14, 27, 23, 7, 9, 10, 19, 21, 19, 14, 19], ["Active Directory Enumeration & Attacks", "MSSQL, Exchange, and SCCM Attacks"]],
    ["htb-cwpe", "CWPE", "professional", [16, 13, 13, 15, 16, 16, 17, 16, 30, 18], ["Wi-Fi Penetration Testing Basics", "Attacking Corporate Wi-Fi Networks"]],
    ["htb-coae", "COAE", "professional", [24, 25, 11, 12, 14, 25, 14, 12, 23, 28, 21, 21], ["Fundamentals of AI", "AI Defense"]],
    ["htb-cdep", "CDEP", "professional", [9, 29, 15, 31, 20, 17, 17, 12, 24, 18, 12, 21, 25], ["Detection & OpSec Cyber Range", "Windows Kernel Telemetry & Detection Techniques"]],
  ] as const)("bundled %s pack lists its job-role path's modules", (id, examCode, level, perDomain, names) => {
    const p = loadPack(id) as CertPack;
    expect(validatePack(p)).toEqual([]);
    expect(p).toMatchObject({ vendor: "Hack The Box", examCode, level, blueprintVersion: "2026", scoreScale: 100 });
    expect(p.passingScore).toBeUndefined();
    expect(p.domains.map((d) => p.subtopics.filter((s) => s.domainId === d.id).length)).toEqual(perDomain);
    expect([p.domains[0].name, p.domains[p.domains.length - 1].name]).toEqual(names);
    // No published weights: equal whole numbers, the remainder on the first modules.
    const base = Math.floor(100 / perDomain.length);
    expect(p.domains.map((d) => d.weight)).toEqual(perDomain.map((_, i) => base + (i < 100 % perDomain.length ? 1 : 0)));
  });

  it("flags bad weights, unknown domains and duplicate ids", () => {
    const p = structuredClone(loadPack("scor-350-701"));
    p.domains[0].weight -= 5;
    p.subtopics[0].domainId = "nope";
    p.subtopics[1].id = p.subtopics[2].id;
    const errs = validatePack(p);
    expect(errs.some((e) => e.includes("sum"))).toBe(true);
    expect(errs.some((e) => e.includes("nope"))).toBe(true);
    expect(errs.some((e) => e.includes("duplicate"))).toBe(true);
  });

  it("SCOR has the multi-cert pack fields", () => {
    expect(loadPack("scor-350-701")).toMatchObject({ vendor: "Cisco", level: "professional", retrieved: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });

  it("flags bad vendor, level, URL, date, passing score and details", () => {
    const p = structuredClone(loadPack("scor-350-701")) as unknown as Record<string, unknown> & ReturnType<typeof loadPack>;
    Object.assign(p, { vendor: "Acme", level: "expert", officialUrl: "http://x", retrieved: "Dec 2026", passingScore: 5000 });
    p.subtopics[0].details = [""];
    const errs = validatePack(p);
    for (const w of ["vendor", "level", "officialUrl", "retrieved", "passingScore", "details"]) expect(errs.some((e) => e.includes(w))).toBe(true);
  });

  it("unknown pack throws", () => {
    expect(() => loadPack("nope")).toThrow();
  });
});

describe("dates", () => {
  it("localDay uses local calendar day", () => {
    expect(localDay("2026-12-11T23:50:00")).toBe("2026-12-11");
    expect(localDay(new Date(2026, 11, 12, 0, 10))).toBe("2026-12-12");
  });
  it("daysBetween", () => {
    expect(daysBetween("2026-12-11", "2026-12-25")).toBe(14);
    expect(daysBetween("2026-12-25", "2026-12-11")).toBe(-14);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2); // across DST
  });
});
