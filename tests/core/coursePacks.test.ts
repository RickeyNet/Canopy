import { describe, expect, it } from "vitest";
import { coursePaths, pathOrder } from "../../src/core/courses";
import { isBundledPack, listPacks, loadPack, validatePack } from "../../src/core/packs";
import { isCoursePack, type CoursePack } from "../../src/core/types";

/**
 * [pack id, chapters, first chapter, last chapter] as the platform's own page or repository listed them on 2026-12-12
 * (2026-12-13 for the courses in READ_LATER, the Mimo courses and the CBT Nuggets courses).
 */
const SOURCE: [string, number, string, string][] = [
  // boot.dev Backend (Go), in path order.
  ["bootdev-learn-python-beginners", 15, "Introduction", "Quiz"],
  ["bootdev-learn-linux", 7, "The Command Line", "Editors and Packages"],
  ["bootdev-build-bookbot-python", 3, "Setup", "Report"],
  ["bootdev-learn-git", 11, "Setup", "Gitignore"],
  ["bootdev-learn-object-oriented-programming-python", 6, "Clean Code", "Polymorphism"],
  ["bootdev-build-asteroids-python", 4, "Pygame", "Asteroids"],
  ["bootdev-learn-functional-programming-python", 9, "Functional Programming", "Sum Types"],
  ["bootdev-build-ai-agent-python", 4, "LLMs", "Agents"],
  ["bootdev-learn-data-structures-and-algorithms-python", 16, "Algorithms Intro", "P vs NP"],
  ["bootdev-build-static-site-generator-python", 5, "Static Sites", "Website"],
  ["bootdev-build-personal-project-1", 1, "Placeholder", "Placeholder"],
  ["bootdev-learn-golang", 17, "Variables", "Quiz"],
  ["bootdev-learn-http-clients-golang", 10, "Why HTTP?", "cURL"],
  ["bootdev-build-pokedex-cli-golang", 3, "REPL", "Pokedex"],
  ["bootdev-learn-sql", 11, "Introduction", "Performance"],
  ["bootdev-build-blog-aggregator-golang", 5, "Config", "Aggregate"],
  ["bootdev-learn-http-servers-golang", 9, "Servers", "Documentation"],
  ["bootdev-learn-file-servers-s3-cloudfront-golang", 8, "File Storage", "Resiliency"],
  ["bootdev-learn-docker", 9, "Install", "Publish"],
  ["bootdev-learn-web-security-golang", 12, "OWASP", "Incident Response"],
  ["bootdev-learn-pub-sub-rabbitmq-golang", 7, "Pub/Sub Architecture", "Scalability"],
  ["bootdev-learn-ai-coding", 13, "Agent Harness", "Best Practices"],
  ["bootdev-build-capstone-project", 1, "Placeholder", "Placeholder"],
  ["bootdev-learn-job-search", 9, "Strategy", "Relocation"],
  // boot.dev Backend (TypeScript): the courses the Go path lacks, in path order.
  ["bootdev-learn-javascript", 15, "Variables", "Modules"],
  ["bootdev-learn-typescript", 15, "Types", "Local Development"],
  ["bootdev-learn-http-clients-typescript", 10, "Why HTTP?", "Runtime Validation"],
  ["bootdev-build-pokedex-cli-typescript", 3, "REPL", "Pokedex"],
  ["bootdev-build-blog-aggregator-typescript", 5, "Config", "Aggregate"],
  ["bootdev-learn-http-servers-typescript", 10, "Servers", "Documentation"],
  ["bootdev-learn-file-servers-s3-cloudfront-typescript", 8, "File Storage", "Resiliency"],
  ["bootdev-learn-web-security-typescript", 12, "OWASP", "Incident Response"],
  ["bootdev-learn-pub-sub-rabbitmq-typescript", 7, "Pub/Sub Architecture", "Scalability"],
  // boot.dev DevOps: its new courses.
  ["bootdev-learn-logging-observability-golang", 12, "Observability", "Tracing"],
  ["bootdev-learn-aws", 11, "Cloud Computing", "Serverless Functions – Lambda"],
  ["bootdev-learn-ci-cd-github-docker-golang", 8, "Continuous Integration", "Database"],
  ["bootdev-learn-kubernetes", 12, "Pods", "Storage"],
  // boot.dev Data Analyst: its new courses.
  ["bootdev-learn-http-clients-python", 9, "Why HTTP?", "HTTPS"],
  ["bootdev-build-web-scraper-python", 4, "Setup", "Reporting"],
  ["bootdev-learn-pandas", 9, "Data Manipulation", "Polars"],
  ["bootdev-learn-power-bi", 9, "Data Sources", "Collaboration"],
  ["bootdev-learn-retrieval-augmented-generation", 12, "Preprocessing", "Multimodal"],
  // boot.dev single courses: in no path.
  ["bootdev-learn-c", 14, "Variables and Types", "Local Development"],
  ["bootdev-learn-memory-management-c", 5, "Ownership", "Mark and Sweep"],
  ["bootdev-learn-http-protocol-golang", 9, "HTTP Streams", "Binary Data"],
  ["bootdev-learn-cryptography-golang", 14, "Symmetric Encryption", "KDFs"],
  ["bootdev-learn-git-2", 11, "Fork", "Tags"],
  ["bootdev-learn-data-structures-and-algorithms-python-2", 8, "Dijkstra's", "Linear Programming"],
  ["bootdev-build-maze-solver-python", 4, "Tkinter", "Solve"],
  ["bootdev-build-web-scraper-golang", 4, "Setup", "Reporting"],
  ["bootdev-build-web-scraper-typescript", 4, "Setup", "Reporting"],
  ["bootdev-learn-ci-cd-github-docker-typescript", 8, "Continuous Integration", "Database"],
  ["bootdev-build-personal-project-2", 1, "Placeholder", "Placeholder"],
  // freeCodeCamp: modules of the current certifications.
  ["fcc-responsive-web-design-v9", 29, "Basic HTML", "Responsive Web Design Certification Exam"],
  ["fcc-javascript-v9", 32, "Variables and Strings", "JavaScript Certification Exam"],
  ["fcc-front-end-libraries-v9", 13, "React Fundamentals", "Front-End Development Libraries Certification Exam"],
  ["fcc-python-v9", 19, "Python Basics", "Python Certification Exam"],
  // Mimo: the released sections of each track in the logged-in web app (docs/sources/mimo-web-outline.json).
  ["mimo-learn-python", 11, "Intro to Python", "Working With Private APIs"],
  ["mimo-ai-agents", 2, "Building AI Agents", "ChatGPT Work & Building with Codex"],
  ["mimo-how-ai-works", 2, "How do LLMs Write?", "Training AI Models"],
  ["mimo-learn-html", 5, "HTML Basics", "HTML Forms"],
  ["mimo-learn-css", 4, "Intro to CSS", "Grid"],
  ["mimo-learn-javascript", 16, "JavaScript Basics", "Modules, Libraries, and Node"],
  ["mimo-learn-typescript", 4, "TypeScript Basics", "Generics"],
  ["mimo-learn-react", 3, "Intro to React", "React Deep Dive"],
  ["mimo-learn-sql", 6, "SQL Basics", "Subqueries"],
  ["mimo-learn-swift-programming", 7, "Swift Basics", "Classes"],
  ["mimo-machine-learning-with-python", 11, "Python Basics", "How AI Learns"],
  ["mimo-back-end-development", 9, "Intro to JavaScript", "Express Deep Dive"],
  ["mimo-front-end-development", 15, "Intro to Web Development", "React Deep Dive"],
  ["mimo-full-stack-development", 20, "Intro to Web Development", "Full-Stack"],
  // CBT Nuggets: one per course whose exam has a bundled cert pack, read 2026-12-13.
  ["cbtn-aruba-switching-assoc-hpe6-a86", 28, "Understand the OSI Model", "Understand AAA & Checkpoints"],
  ["cbtn-aruba-switching-pro-hpe7-a08", 30, "Understand Aruba Switching", "Implement Network Troubleshooting"],
  ["cbtn-aws-clf-c02", 15, "Getting Started with Amazon Web Services", "Cost Management on AWS"],
  ["cbtn-aws-saa-c03", 36, "Understand AWS Accounts, Regions, and Tooling", "Plan for Account Monitoring in AWS"],
  ["cbtn-ccna-200-301", 58, "Meet Your Network – Devices and Roles", "CCNA L3 Troubleshooting"],
  ["cbtn-ccnaauto-200-901", 34, "Get Going with Git", "Describe Network Services"],
  ["cbtn-encor-350-401", 74, "Explain The Hierarchical Network Model Components", "Understand Agentless Network Automation"],
  ["cbtn-scor-350-701", 35, "Attack Threats & The CIA Triad", "Zero-trust Security Architecture"],
  ["cbtn-sncf-300-710", 19, "Build a Cisco Firepower Lab in ESXi", "Firepower Audit Logging and Reporting"],
  ["cbtn-sise-300-715", 94, "Explain Network Access Control (NAC)", "Configuring Wireless & VPN Posture Assessment"],
  ["cbtn-aplus-220-1201", 38, "Laptop Device Hardware and Replacement", "Troubleshooting Printers and Mobile Devices"],
  ["cbtn-aplus-220-1202", 49, "Mobile Operating Systems", "Communication and Professionalism"],
  ["cbtn-netplus-n10-009", 33, "Using Reference Models", "Understand DR Concepts"],
  ["cbtn-cloudplus-cv0-004", 21, "Getting Started with Cloud+", "Security in the Cloud"],
  ["cbtn-cysa-cs0-004", 23, "Logging Concepts and Architecture", "Vulnerability Management Reporting"],
  ["cbtn-dataplus-da0-002", 28, "Explain the CompTIA Data+ Exam Roadmap", "Identify Core Data Privacy Concepts"],
  ["cbtn-linuxplus-xk0-006", 48, "Basic Linux Concepts", "Troubleshoot Disk and Network Performance"],
  ["cbtn-pentest-pt0-003", 31, "Pre-Engagement Activities", "Data Exfiltration and Pentest Cleanup"],
  ["cbtn-securityx-cas-005", 32, "Intro to SecurityX", "Incident Response"],
  ["cbtn-serverplus-sk0-005", 24, "Understand the Point of Servers", "Troubleshooting Server Networking Issues"],
];

/**
 * freeCodeCamp lessons (a module's blocks), read by `tools/fcc-lessons.mjs` at commit 0916ba0e: [pack id, lessons,
 * steps in all (each block's challengeOrder), [first chapter's lessons, first lesson, last lesson]].
 */
const FCC_LESSONS: [string, number, number, [number, string, string]][] = [
  ["fcc-responsive-web-design-v9", 158, 1553, [23, "Build a Curriculum Outline", "Responsive Web Design Certification Exam"]],
  ["fcc-javascript-v9", 240, 1421, [20, "Introduction to JavaScript", "JavaScript Certification Exam"]],
  ["fcc-front-end-libraries-v9", 59, 529, [8, "Introduction to JavaScript Libraries and Frameworks", "Front-End Development Libraries Certification Exam"]],
  ["fcc-python-v9", 90, 589, [18, "Introduction to Python", "Python Certification Exam"]],
];

/**
 * Mimo lessons per pack, counted in the app's outline: [pack id, lessons in all, of which optional projects,
 * sections still to come].
 */
const MIMO_LESSONS: [string, number, number, number][] = [
  ["mimo-learn-python", 143, 7, 0],
  ["mimo-ai-agents", 15, 0, 2],
  ["mimo-how-ai-works", 16, 0, 3],
  ["mimo-learn-html", 22, 0, 0],
  ["mimo-learn-css", 53, 0, 0],
  ["mimo-learn-javascript", 92, 0, 0],
  ["mimo-learn-typescript", 19, 0, 0],
  ["mimo-learn-react", 34, 0, 0],
  ["mimo-learn-sql", 37, 0, 0],
  ["mimo-learn-swift-programming", 43, 0, 0],
  ["mimo-machine-learning-with-python", 128, 5, 5],
  ["mimo-back-end-development", 158, 3, 0],
  ["mimo-front-end-development", 241, 12, 0],
  ["mimo-full-stack-development", 324, 15, 0],
];

/** The boot.dev courses in no path. */
const SINGLES = new Set(SOURCE.slice(42, 53).map(([id]) => id));

/** Added with the TypeScript, DevOps and Data Analyst paths or as single courses, read a day later. */
const READ_LATER = new Set([...SOURCE.slice(24, 42).map(([id]) => id).filter((id) => id !== "bootdev-learn-typescript"), ...SINGLES]);

const GO_PATH = SOURCE.slice(0, 24).map(([id]) => id);
const bd = (...slugs: string[]) => slugs.map((s) => `bootdev-${s}`);
/** [path id, name, courses in path order] as each boot.dev path page listed them on 2026-12-13. */
const PATHS: [string, string, string[]][] = [
  ["bootdev-backend-python-golang", "boot.dev Backend (Go)", GO_PATH],
  ["bootdev-backend-python-typescript", "boot.dev Backend (TypeScript)", [
    ...GO_PATH.slice(0, 11),
    ...bd("learn-javascript", "learn-typescript", "learn-http-clients-typescript", "build-pokedex-cli-typescript", "learn-sql",
      "build-blog-aggregator-typescript", "learn-http-servers-typescript", "learn-file-servers-s3-cloudfront-typescript", "learn-docker",
      "learn-web-security-typescript", "learn-pub-sub-rabbitmq-typescript", "learn-ai-coding", "build-capstone-project", "learn-job-search"),
  ]],
  ["bootdev-devops-python-golang", "boot.dev DevOps", bd(
    "learn-python-beginners", "learn-linux", "build-bookbot-python", "learn-git", "learn-object-oriented-programming-python",
    "build-asteroids-python", "build-personal-project-1", "learn-golang", "learn-http-clients-golang", "learn-sql",
    "learn-http-servers-golang", "learn-docker", "learn-logging-observability-golang", "learn-aws", "learn-ci-cd-github-docker-golang",
    "learn-kubernetes", "learn-web-security-golang", "learn-ai-coding", "build-capstone-project", "learn-job-search",
  )],
  ["bootdev-data-analyst-python", "boot.dev Data Analyst", bd(
    "learn-python-beginners", "learn-linux", "build-bookbot-python", "learn-git", "learn-sql", "learn-object-oriented-programming-python",
    "build-asteroids-python", "learn-functional-programming-python", "build-ai-agent-python", "learn-http-clients-python",
    "build-web-scraper-python", "learn-pandas", "learn-power-bi", "learn-retrieval-augmented-generation", "learn-ai-coding",
    "build-capstone-project", "learn-job-search",
  )],
];

const courses = listPacks().filter(isCoursePack);

/**
 * Every course slug in boot.dev's catalog (https://www.boot.dev/courses, `data.coursesOverview`), read 2026-12-13.
 * Read it again to find new courses: each slug here needs a pack.
 */
const BOOTDEV_CATALOG = [
  "build-ai-agent-python", "build-asteroids-python", "build-blog-aggregator-golang", "build-blog-aggregator-typescript",
  "build-bookbot-python", "build-capstone-project", "build-maze-solver-python", "build-personal-project-1",
  "build-personal-project-2", "build-pokedex-cli-golang", "build-pokedex-cli-typescript",
  "build-static-site-generator-python", "build-web-scraper-golang", "build-web-scraper-python",
  "build-web-scraper-typescript", "learn-ai-coding", "learn-aws", "learn-c", "learn-ci-cd-github-docker-golang",
  "learn-ci-cd-github-docker-typescript", "learn-cryptography-golang", "learn-data-structures-and-algorithms-python",
  "learn-data-structures-and-algorithms-python-2", "learn-docker", "learn-file-servers-s3-cloudfront-golang",
  "learn-file-servers-s3-cloudfront-typescript", "learn-functional-programming-python", "learn-git", "learn-git-2",
  "learn-golang", "learn-http-clients-golang", "learn-http-clients-python", "learn-http-clients-typescript",
  "learn-http-protocol-golang", "learn-http-servers-golang", "learn-http-servers-typescript", "learn-javascript",
  "learn-job-search", "learn-kubernetes", "learn-linux", "learn-logging-observability-golang",
  "learn-memory-management-c", "learn-object-oriented-programming-python", "learn-pandas", "learn-power-bi",
  "learn-pub-sub-rabbitmq-golang", "learn-pub-sub-rabbitmq-typescript", "learn-python-beginners",
  "learn-retrieval-augmented-generation", "learn-sql", "learn-typescript", "learn-web-security-golang",
  "learn-web-security-typescript",
];

describe("bundled course packs", () => {
  it("ships exactly these", () => {
    expect(courses.map((p) => p.id)).toEqual(SOURCE.map(([id]) => id));
    for (const [id] of SOURCE) expect(isBundledPack(id), id).toBe(true);
  });

  it.each(SOURCE)("%s matches its source", (id, count, first, last) => {
    const p = loadPack(id);
    expect(validatePack(p)).toEqual([]);
    expect(p.subtopics).toHaveLength(count);
    expect(p.subtopics[0].text).toBe(first);
    expect(p.subtopics[count - 1].text).toBe(last);
  });

  it.each(FCC_LESSONS)("%s lists every module's lessons from the source", (id, count, steps, [firstChapter, first, last]) => {
    const p = loadPack(id) as CoursePack;
    const lessons = p.subtopics.flatMap((s) => s.lessons ?? []);
    for (const s of p.subtopics) expect(s.lessons?.length, `${id} ${s.id}`).toBeGreaterThan(0);
    expect(lessons).toHaveLength(count);
    expect(lessons.reduce((n, l) => n + l.steps, 0)).toBe(steps);
    expect(p.subtopics[0].lessons).toHaveLength(firstChapter);
    expect(lessons[0].title).toBe(first);
    expect(lessons[count - 1]).toMatchObject({ title: last, kind: "exam" });
    for (const l of lessons) expect(["workshop", "lab", "lecture", "review", "quiz", "exam"], l.id).toContain(l.kind);
  });

  it("has a lesson count for every Mimo pack", () => {
    expect(MIMO_LESSONS.map(([id]) => id)).toEqual(courses.filter((c) => c.platform === "Mimo").map((c) => c.id));
  });

  it.each(MIMO_LESSONS)("%s lists every section's lessons from the app", (id, count, optional, soon) => {
    const p = loadPack(id) as CoursePack;
    const lessons = p.subtopics.flatMap((s) => s.lessons ?? []);
    expect(lessons).toHaveLength(count);
    expect(lessons.filter((l) => l.kind === "optional-project")).toHaveLength(optional);
    expect(p.note).toBe(soon ? `${soon} more sections are still to come.` : undefined);
    for (const s of p.subtopics) {
      // Ids are '<section>.<n>', optional projects after the other lessons.
      expect(s.lessons?.map((l) => l.id), `${id} ${s.id}`).toEqual(s.lessons?.map((_, i) => `${s.id}.${i + 1}`));
      const kinds = s.lessons!.map((l) => (l.kind === "optional-project" ? 1 : 0));
      expect(kinds, `${id} ${s.id}`).toEqual([...kinds].sort());
      expect(kinds[0], `${id} ${s.id}`).toBe(0);
    }
    for (const l of lessons) {
      expect(["learn", "practice", "guided-project", "optional-project"], l.id).toContain(l.kind);
      expect(l.steps, l.id).toBe(1);
    }
  });

  it("number a Mimo guided project's parts", () => {
    const first = (loadPack("mimo-full-stack-development") as CoursePack).subtopics[0];
    expect(first.details).toEqual(["Create webpages using HTML and CSS"]);
    expect(first.lessons!.filter((l) => l.kind === "guided-project").map((l) => l.title)).toEqual(["Linktree (part 1)", "Linktree (part 2)"]);
  });

  it("list lessons only for freeCodeCamp and Mimo", () => {
    for (const p of courses) expect(p.subtopics.some((s) => s.lessons), p.id).toBe(p.platform === "freeCodeCamp" || p.platform === "Mimo");
  });

  it("record where and when they were read, and suggest the course page", () => {
    expect(READ_LATER.size).toBe(28);
    for (const p of courses) {
      expect(p.retrieved, p.id).toBe(READ_LATER.has(p.id) || p.platform === "CBT Nuggets" || p.platform === "Mimo" ? "2026-12-13" : "2026-12-12");
      expect(p.officialUrl, p.id).toMatch(/^https:\/\/(www\.boot\.dev\/courses|www\.freecodecamp\.org\/learn|mimo\.org\/courses|www\.cbtnuggets\.com\/it-training)\//);
      // Mimo suggests the track in the app; the others the course page.
      const url = p.platform === "Mimo" ? expect.stringMatching(/^https:\/\/mimo\.org\/web\/\d+\/section\/0$/) : p.officialUrl;
      expect(p.suggestedSources, p.id).toEqual([expect.objectContaining({ kind: "course", url })]);
    }
  });

  it("make the four boot.dev paths, the Go path keeping its id", () => {
    expect(coursePaths(listPacks()).map((p) => [p.id, p.name, p.courses.length])).toEqual(PATHS.map(([id, name, ids]) => [id, name, ids.length]));
    expect(PATHS.map(([, , ids]) => ids.length)).toEqual([24, 25, 20, 17]);
  });

  it.each(PATHS)("%s lists its courses in the path page's order, numbered from 1", (id, _name, ids) => {
    const path = coursePaths(listPacks()).find((p) => p.id === id)!;
    expect(path.courses.map((c) => c.id)).toEqual(ids);
    expect(path.courses.map((c) => pathOrder(c, id))).toEqual(ids.map((_, i) => i + 1));
  });

  it("have a pack for every course in boot.dev's catalog", () => {
    const shipped = courses.filter((c) => c.platform === "boot.dev").map((c) => c.id);
    expect(BOOTDEV_CATALOG).toHaveLength(53);
    expect([...shipped].sort()).toEqual(bd(...BOOTDEV_CATALOG).sort());
  });

  it("put the boot.dev courses in their paths, all but the single courses", () => {
    expect(SINGLES.size).toBe(11);
    for (const p of courses) expect(p.paths !== undefined, p.id).toBe(p.platform === "boot.dev" && !SINGLES.has(p.id));
    // Shared courses carry one place per path: Learn Docker is in three.
    expect(loadPack("bootdev-learn-docker") as CoursePack).toMatchObject({
      paths: [
        { id: "bootdev-backend-python-golang", order: 19 },
        { id: "bootdev-backend-python-typescript", order: 20 },
        { id: "bootdev-devops-python-golang", order: 12 },
      ],
    });
  });

  it("ship a CBT Nuggets course only for an exam with a bundled cert pack, named after the course", () => {
    const cbt = courses.filter((c) => c.platform === "CBT Nuggets");
    expect(cbt).toHaveLength(20);
    for (const c of cbt) {
      const cert = listPacks().find((p) => p.id === c.id.replace(/^cbtn-/, ""));
      expect(cert && !isCoursePack(cert), c.id).toBe(true);
      expect(c.name, c.id).toMatch(/^CBT Nuggets: /);
      expect(c.domains, c.id).toEqual([{ id: "1", name: c.name.replace(/^CBT Nuggets: /, ""), weight: 100 }]);
    }
  });

  it("tags the skills they teach", () => {
    const tagged = (skill: string) => courses.filter((c) => c.skills.includes(skill)).map((c) => c.platform);
    expect(new Set(tagged("python"))).toEqual(new Set(["boot.dev", "freeCodeCamp", "Mimo"]));
    for (const skill of ["go", "typescript", "javascript", "react", "html", "css"]) expect(tagged(skill), skill).not.toEqual([]);
  });
});
