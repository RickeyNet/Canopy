import { describe, expect, it } from "vitest";
import { coursePaths } from "../../src/core/courses";
import { isBundledPack, listPacks, loadPack, validatePack } from "../../src/core/packs";
import { isCoursePack } from "../../src/core/types";

/** [pack id, chapters, first chapter, last chapter] as the platform's own page or repository listed them on 2026-12-12. */
const SOURCE: [string, number, string, string][] = [
  // boot.dev Back-end Developer (Python and Go), in path order.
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
  // boot.dev, outside that path.
  ["bootdev-learn-typescript", 15, "Types", "Local Development"],
  // freeCodeCamp: modules of the current certifications.
  ["fcc-responsive-web-design-v9", 29, "Basic HTML", "Responsive Web Design Certification Exam"],
  ["fcc-javascript-v9", 32, "Variables and Strings", "JavaScript Certification Exam"],
  ["fcc-front-end-libraries-v9", 13, "React Fundamentals", "Front-End Development Libraries Certification Exam"],
  ["fcc-python-v9", 19, "Python Basics", "Python Certification Exam"],
  // Mimo: the steps listed on the course page.
  ["mimo-learn-python", 14, "Python Basics", "Errors & Exceptions"],
];

const courses = listPacks().filter(isCoursePack);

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

  it("record where and when they were read, and suggest the course page", () => {
    for (const p of courses) {
      expect(p.retrieved, p.id).toBe("2026-12-12");
      expect(p.officialUrl, p.id).toMatch(/^https:\/\/(www\.boot\.dev\/courses|www\.freecodecamp\.org\/learn|mimo\.org\/courses)\//);
      expect(p.suggestedSources, p.id).toEqual([expect.objectContaining({ kind: "course", url: p.officialUrl })]);
    }
  });

  it("make one boot.dev path of 24 courses numbered in order", () => {
    const [path, ...more] = coursePaths(listPacks());
    expect(more).toEqual([]);
    expect(path.name).toBe("boot.dev Back-end Developer");
    expect(path.courses.map((c) => c.path!.order)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(path.courses.map((c) => c.id)).toEqual(SOURCE.slice(0, 24).map(([id]) => id));
  });

  it("tags the skills they teach", () => {
    const tagged = (skill: string) => courses.filter((c) => c.skills.includes(skill)).map((c) => c.platform);
    expect(new Set(tagged("python"))).toEqual(new Set(["boot.dev", "freeCodeCamp", "Mimo"]));
    for (const skill of ["go", "typescript", "javascript", "react", "html", "css"]) expect(tagged(skill), skill).not.toEqual([]);
  });
});
