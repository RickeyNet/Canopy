/**
 * The skill tree: a branch per skill, a bough per course, a leaf per chapter, lit when done; then a branch per cert
 * vendor, a node per cert in path order (earned, studying, suggested or not started), a leaf per exam domain.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Screen } from "../../App";
import { courseProgress, nextChapter } from "../../core/courses";
import { degreeProgress, isDone } from "../../core/degree";
import { findPack } from "../../core/packs";
import { expiries, expiryLabel, expiryTone, type CertExpiry } from "../../core/renewal";
import {
  certBranches, degreeBranch, degreeLeafState, domainLeaves, layoutSkillTree, moveInTree, skillBranches, skillMinutes, TREE,
  type CertState, type TreeCert, type TreeNode,
} from "../../core/skillTree";
import { isCertPack, isCoursePack, SKILL_NAME, type CertPack, type CertTrack, type CoursePack } from "../../core/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CourseChaptersDialog } from "../components/CourseChaptersDialog";
import { Tip } from "../components/Tip";
import { useApp } from "../state";

const time = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A 16px pixel leaf with its top-left corner at the origin. */
const LEAF = "M4 0h8v4h4v8h-4v4H4v-4H0V4h4z";
type LeafState = "done" | "next" | "dim";
const Leaf = ({ state }: { state: LeafState }) => (
  <>
    <path className={`leaf-${state}`} d={LEAF} />
    {state === "next" && <rect className="leaf-core" x={6} y={6} width={4} height={4} />}
  </>
);

/** 16px pixel marks for cert nodes: a trophy (earned, capstones) and a play arrow (studying now). */
const TROPHY = "M2 0h12v2h2v4h-2v2h-2v2h-2v2h2v2h2v2H2v-2h2v-2h2v-2H4V8H2V6H0V2h2z";
const PLAY = "M2 0h4v2h2v2h2v2h2v4h-2v2h-2v2H6v2H2z";
/** Each state draws differently, not only in colour: trophy, solid arrow, outlined leaf, dim leaf. */
const CertMark = ({ state, capstone }: { state: CertState; capstone?: boolean }) => {
  if (state === "earned") return <path className="cert-earned" d={TROPHY} />;
  if (capstone) return <path className="leaf-dim" d={TROPHY} />;
  if (state === "active") return <path className="cert-active" d={PLAY} />;
  return <Leaf state={state === "suggested" ? "next" : "dim"} />;
};
const CERT_STATE: Record<CertState, string> = { earned: "Earned", active: "Studying", suggested: "Suggested next", "not-started": "Not started" };
/** What the tree shows: the cert vendor branches sit under the coding ones, the degree last, so each can be shown alone. */
const SHOW = { all: "All", certs: "Certs", courses: "Courses", degree: "Degree" } as const;
const pct = (p?: { done: number; total: number }) => (p && p.total ? Math.round((p.done / p.total) * 100) : 0);

export function Skills({ go }: { go: (s: Screen) => void }) {
  const { data, today, dispatch, degree } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, SVGGElement>());
  const [width, setWidth] = useState(0);
  const [tabAt, setTabAt] = useState<string>();
  const [shown, setShown] = useState<string>();
  const [open, setOpen] = useState<{ trackId: string; chapterId?: string }>();
  const [offer, setOffer] = useState<CertPack>();
  // Someone with a cert track starts on the certs, so they aren't below every course.
  const [picked, setShow] = useState<keyof typeof SHOW>(() =>
    data.tracks.some((t) => { const p = findPack(t.packId, data.customPacks); return p !== undefined && isCertPack(p); }) ? "certs" : "all");
  // "Degree" only while a degree is pursued.
  const show = picked === "degree" && !degree ? "all" : picked;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const branches = skillBranches(data);
  const minutes = skillMinutes(data);
  const vendors = certBranches(data);
  const expiryOf = new Map<string, CertExpiry>(expiries(data, today).map((x) => [x.packId, x]));
  const degreeTree = degreeBranch(data);
  const shows = (Object.keys(SHOW) as (keyof typeof SHOW)[]).filter((k) => k !== "degree" || degree);
  const layout = layoutSkillTree(
    show === "certs" || show === "degree" ? [] : branches, width,
    show === "courses" || show === "degree" ? [] : vendors,
    show === "all" || show === "degree" ? degreeTree : undefined,
  );
  const degreeText = (n: TreeNode): string => {
    const { pack, track } = degree!;
    if (n.kind === "branch") {
      const p = degreeProgress(pack, track);
      return `${pack.name}: ${p.doneCUs} of ${p.totalCUs} CUs done (${p.percent}%). Open degree plan`;
    }
    const list = pack.courses.filter((c) => (c.area ?? "Courses") === n.area);
    if (n.kind === "bough") return `${n.area}: ${list.filter((c) => isDone(track.courses[c.code]?.status)).length} of ${list.length} courses done. Open degree plan`;
    const c = pack.courses.find((x) => x.code === n.courseCode)!;
    const st = track.courses[c.code];
    const state = degreeLeafState(data, c.code, today);
    const status = st ? `${st.status === "in-progress" ? "In progress" : st.status === "passed" ? "Passed" : "Transferred"}${st.on ? ` ${st.on}` : ""}` : state === "next" ? "Next course" : "Not started";
    return `${c.code} ${c.title}, ${c.cus} CUs. ${status}. Open degree plan`;
  };
  const certs = new Map<string, { cert: TreeCert; pack?: CertPack; track?: CertTrack }>();
  for (const v of vendors) {
    for (const cert of v.certs) {
      const pack = cert.capstone ? undefined : findPack(cert.id, data.customPacks);
      certs.set(cert.id, {
        cert,
        pack: pack && isCertPack(pack) ? pack : undefined,
        track: cert.trackId ? data.tracks.find((t) => t.id === cert.trackId) : undefined,
      });
    }
  }
  const leavesOf = (certId: string) => {
    const { pack, track } = certs.get(certId)!;
    return pack && track ? domainLeaves(data, pack, track, today) : [];
  };

  const courses = new Map<string, { pack: CoursePack; track: CertTrack; done: number; total: number; next?: string }>();
  for (const b of branches) {
    for (const { trackId, packId } of b.boughs) {
      const track = data.tracks.find((t) => t.id === trackId)!;
      const pack = findPack(packId, data.customPacks);
      if (!pack || !isCoursePack(pack)) continue;
      const { done, total } = courseProgress(pack, track);
      courses.set(trackId, { pack, track, done, total, next: nextChapter(pack, track)?.id });
    }
  }
  const skills = branches.map((b) => ({
    skill: b.skill,
    courses: b.boughs.length,
    done: b.boughs.reduce((s, x) => s + courses.get(x.trackId)!.done, 0),
    total: b.boughs.reduce((s, x) => s + x.chapters.length, 0),
    minutes: minutes[b.skill],
  }));

  const chapterOf = (n: TreeNode) => {
    const { pack, track, next, total } = courses.get(n.trackId!)!;
    const i = pack.subtopics.findIndex((s) => s.id === n.chapterId);
    const day = track.chaptersDone?.[n.chapterId!];
    const state: LeafState = day ? "done" : n.chapterId === next ? "next" : "dim";
    const status = day ? `Done ${day}` : state === "next" ? "Next chapter" : "Not done";
    return { state, text: `${pack.name}, chapter ${i + 1} of ${total}: ${pack.subtopics[i].text}. ${status}` };
  };
  const certText = (c: TreeCert): string => {
    if (c.capstone) {
      const parts = `${c.progress!.done} of ${c.progress!.total} parts earned`;
      return c.state === "earned" ? `${c.name}: earned trophy (capstone)` : `${c.name}: capstone trophy, ${parts}`;
    }
    if (c.state === "earned") {
      const x = expiryOf.get(c.id);
      return `${c.name}: earned trophy${x && x.state !== "undated" && x.state !== "no-policy" ? `. ${expiryLabel(x)}` : ""}`;
    }
    if (c.state === "active") return `${c.name}: studying, ${c.progress!.done} of ${c.progress!.total} topics at target (${pct(c.progress)}%). Open blueprint`;
    return `${c.name}: ${CERT_STATE[c.state].toLowerCase()}. Start studying`;
  };
  const describe = (n: TreeNode): string => {
    if (n.degreeTrackId) return degreeText(n);
    if (n.vendor) {
      if (n.kind === "domain") {
        const { cert } = certs.get(n.certId!)!;
        const leaf = leavesOf(n.certId!).find((l) => l.id === n.domainId)!;
        const status = leaf.state === "done" ? "Done" : leaf.state === "next" ? "Study next" : "Not done";
        return `${cert.name}, domain ${leaf.id}: ${leaf.name}. ${leaf.done} of ${leaf.total} topics at target. ${status}`;
      }
      if (n.kind === "cert") return certText(certs.get(n.certId!)!.cert);
      const list = vendors.find((v) => v.vendor === n.vendor)!.certs;
      const has = (s: CertState) => list.filter((c) => c.state === s).length;
      return `${n.vendor} certs: ${list.length ? `${has("earned")} earned, ${has("active")} studying, ${has("suggested")} suggested, of ${list.length}` : "none yet"}`;
    }
    const name = SKILL_NAME[n.skill];
    if (n.kind === "leaf") return chapterOf(n).text;
    if (n.kind === "sapling") return `Start a course for ${name}`;
    if (n.kind === "bough") {
      const { pack, done, total } = courses.get(n.trackId!)!;
      return `${pack.name}: ${done} of ${total} chapters done. Open chapters`;
    }
    const s = skills.find((x) => x.skill === n.skill)!;
    const what = s.courses ? `${count(s.courses, "course")}, ${s.done} of ${s.total} chapters done` : "no courses yet";
    return `${name} branch: ${what}, ${time(s.minutes)} logged`;
  };

  // One tab stop: arrows move inside the tree.
  const stop = layout.nodes.some((n) => n.id === tabAt) ? tabAt : layout.nodes[0]?.id;
  /** Profile, at its "Start a course" card, which sits well below the fold. */
  const startCourse = () => {
    go("profile");
    requestAnimationFrame(() => {
      const card = document.getElementById("course-h")?.closest("section");
      card?.scrollIntoView();
      card?.querySelector<HTMLElement>("select, button")?.focus();
    });
  };
  /** A cert node or domain: opens the Blueprint of a cert being studied, or offers to start one. Earned: no action. */
  const certAction = (n: TreeNode): (() => void) | undefined => {
    const { cert, pack, track } = certs.get(n.certId!)!;
    if (cert.state === "active" && track) return () => { dispatch({ t: "viewTrack", trackId: track.id }); go("blueprint"); };
    if ((cert.state === "suggested" || cert.state === "not-started") && pack) return () => setOffer(pack);
    return undefined;
  };
  const act = (n: TreeNode) => {
    if (n.degreeTrackId) go("degree");
    else if (n.vendor) certAction(n)?.();
    else if (n.kind === "sapling") startCourse();
    else if (n.trackId) setOpen({ trackId: n.trackId, chapterId: n.chapterId });
  };
  const actionable = (n: TreeNode) => !!n.degreeTrackId || (n.kind !== "branch" && (!n.vendor || certAction(n) !== undefined));
  const onKey = (e: KeyboardEvent, n: TreeNode) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === "Enter" || e.key === " ") && actionable(n)) {
      e.preventDefault();
      return act(n);
    }
    const to = moveInTree(layout.nodes, n.id, e.key);
    if (to === undefined) return;
    e.preventDefault();
    refs.current.get(to)?.focus();
  };

  const node = (n: TreeNode, children: ReactNode) => (
    <g
      key={n.id}
      className="tree-node"
      ref={(el) => { if (el) refs.current.set(n.id, el); else refs.current.delete(n.id); }}
      role={actionable(n) ? "button" : "img"}
      aria-label={describe(n)}
      tabIndex={n.id === stop ? 0 : -1}
      onFocus={() => { setTabAt(n.id); setShown(n.id); }}
      onPointerEnter={() => setShown(n.id)}
      onClick={() => act(n)}
      onKeyDown={(e) => onKey(e, n)}
    >
      {children}
    </g>
  );

  /** Roughly how many 13px monospace characters fit in `px`. */
  const clip = (text: string, px: number) => {
    const max = Math.max(8, Math.floor(px / 8));
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  };

  const draw = (n: TreeNode) => {
    const hit = (w = n.width) => <rect className="tree-hit" x={n.x} y={n.y} width={w} height={n.height} />;
    if (n.degreeTrackId) {
      const { pack, track } = degree!;
      if (n.kind === "leaf") {
        return node(n, (
          <>
            {hit()}
            <g transform={`translate(${n.x + 2} ${n.y + 2})`}><Leaf state={degreeLeafState(data, n.courseCode!, today)} /></g>
          </>
        ));
      }
      if (n.kind === "bough") {
        const list = pack.courses.filter((c) => (c.area ?? "Courses") === n.area);
        const tally = `${list.filter((c) => isDone(track.courses[c.code]?.status)).length}/${list.length}`;
        return node(n, (
          <>
            {hit()}
            <text x={n.x + 4} y={n.y + 17}>
              {clip(n.area!, n.width - tally.length * 8 - 24)}
              <tspan className="tree-meta" dx={12}>{tally}</tspan>
            </text>
          </>
        ));
      }
      const p = degreeProgress(pack, track);
      const meta = `${p.doneCUs}/${p.totalCUs} CUs`;
      return node(n, (
        <>
          {hit()}
          <text className="tree-skill" x={n.x + 16} y={n.y + 21}>
            {clip(`${pack.programCode} degree`, n.width - meta.length * 8 - 40)}
            <tspan className="tree-meta" dx={12}>{meta}</tspan>
          </text>
        </>
      ));
    }
    if (n.kind === "domain") {
      const leaf = leavesOf(n.certId!).find((l) => l.id === n.domainId)!;
      return node(n, (
        <>
          {hit()}
          <g transform={`translate(${n.x + 2} ${n.y + 2})`}><Leaf state={leaf.state} /></g>
        </>
      ));
    }
    if (n.kind === "cert") {
      const { cert } = certs.get(n.certId!)!;
      // An earned cert shows its expiry: red once expired (it keeps its trophy), amber under 180 days left.
      const x = cert.state === "earned" && !cert.capstone ? expiryOf.get(cert.id) : undefined;
      const tone = x && expiryTone(x);
      const meta = cert.state === "active" ? `${pct(cert.progress)}%`
        : cert.capstone ? (cert.state === "earned" ? "[EARNED]" : `${cert.progress!.done}/${cert.progress!.total} parts`)
        : x?.state === "expired" ? "[EXPIRED]"
        : tone === "warn" ? `[${x!.daysLeft}D LEFT]`
        : cert.state === "earned" ? "[EARNED]" : cert.state === "suggested" ? "[NEXT]" : "";
      const bar = cert.state === "active" ? 48 : 0;
      return node(n, (
        <>
          {hit()}
          <g transform={`translate(${n.x + 4} ${n.y + 4})`}><CertMark state={cert.state} capstone={cert.capstone} /></g>
          {bar > 0 && (
            <>
              <rect className="cert-bar" x={n.x + 28} y={n.y + 8} width={bar} height={8} />
              <rect className="cert-bar-fill" x={n.x + 28} y={n.y + 8} width={Math.round((bar * pct(cert.progress)) / 100)} height={8} />
            </>
          )}
          <text className={`cert-${cert.state}${cert.capstone ? " cert-capstone" : ""}`} x={n.x + 28 + (bar ? bar + 8 : 0)} y={n.y + 17}>
            {clip(cert.name, n.width - 36 - bar - meta.length * 8 - 24)}
            {meta && <tspan className={`tree-meta${tone ? ` tree-expiry ${tone}` : ""}`} dx={12}>{meta}</tspan>}
          </text>
        </>
      ));
    }
    if (n.kind === "leaf") {
      return node(n, (
        <>
          {hit()}
          <g transform={`translate(${n.x + 2} ${n.y + 2})`}><Leaf state={chapterOf(n).state} /></g>
        </>
      ));
    }
    if (n.kind === "branch" && n.vendor) {
      const list = vendors.find((v) => v.vendor === n.vendor)!.certs;
      const earned = list.filter((c) => c.state === "earned").length;
      return node(n, (
        <>
          {hit()}
          <text className="tree-skill" x={n.x + 16} y={n.y + 21}>
            {n.vendor}
            <tspan className="tree-meta" dx={12}>{list.length ? `${earned}/${list.length} earned` : "no certs yet"}</tspan>
          </text>
        </>
      ));
    }
    if (n.kind === "branch") {
      const s = skills.find((x) => x.skill === n.skill)!;
      return node(n, (
        <>
          {hit()}
          <text className="tree-skill" x={n.x + 16} y={n.y + 21}>
            {SKILL_NAME[n.skill]}
            <tspan className="tree-meta" dx={12}>{time(s.minutes)}{s.courses ? ` · ${s.done}/${s.total} chapters` : ""}</tspan>
          </text>
        </>
      ));
    }
    if (n.kind === "bough") {
      const { pack, done, total } = courses.get(n.trackId!)!;
      const tally = `${done}/${total}`;
      return node(n, (
        <>
          {hit()}
          <text x={n.x + 4} y={n.y + 17}>
            {clip(pack.name, n.width - tally.length * 8 - 24)}
            <tspan className="tree-meta" dx={12}>{tally}</tspan>
          </text>
        </>
      ));
    }
    // A bare sapling: a stem with two twigs, and the action beside it.
    return node(n, (
      <>
        {hit()}
        <g className="tree-wood" transform={`translate(${n.x} ${n.y + 8})`} aria-hidden="true">
          <rect x={12} y={4} width={4} height={28} />
          <rect x={4} y={8} width={4} height={8} /><rect x={8} y={16} width={4} height={4} />
          <rect x={20} y={0} width={4} height={8} /><rect x={16} y={8} width={4} height={4} />
          <rect x={4} y={32} width={20} height={4} />
        </g>
        <rect className="tree-button" x={n.x + 40} y={n.y + 8} width={136} height={32} rx={4} />
        <text className="tree-action" x={n.x + 108} y={n.y + 29} textAnchor="middle">Start a course</text>
      </>
    ));
  };

  /** Trunk, limbs and twigs: decoration under the nodes. */
  const wood = () => {
    const heads = layout.nodes.filter((n) => n.kind === "branch");
    const foot = layout.height - TREE.gap;
    return (
      <g className="tree-wood" aria-hidden="true">
        <rect x={TREE.trunkX} y={0} width={8} height={foot} />
        <rect className="tree-grain" x={TREE.trunkX} y={0} width={4} height={foot} />
        {/* Roots */}
        <rect x={TREE.trunkX - 4} y={foot} width={16} height={4} />
        <rect x={0} y={foot + 4} width={8} height={4} /><rect x={TREE.trunkX + 8} y={foot + 4} width={8} height={4} />
        {heads.map((h) => {
          const boughs = layout.nodes.filter((n) => n.skill === h.skill && (n.kind === "bough" || n.kind === "sapling" || n.kind === "cert"));
          const last = boughs[boughs.length - 1];
          const twigY = (n: TreeNode) => (n.kind === "sapling" ? n.y + 40 : n.y + 12);
          const twigW = (n: TreeNode) => (n.kind === "sapling" ? TREE.leafX - TREE.limbX + 4 : n.x - TREE.limbX - 8);
          return (
            <g key={h.id}>
              <rect x={TREE.trunkX + 8} y={h.y + 12} width={TREE.limbX + 8 - TREE.trunkX - 8} height={4} />
              {last && <rect x={TREE.limbX} y={h.y + 16} width={4} height={twigY(last) - h.y - 12} />}
              {boughs.map((b) => <rect key={b.id} x={TREE.limbX + 4} y={twigY(b)} width={twigW(b)} height={4} />)}
            </g>
          );
        })}
      </g>
    );
  };

  const readout = layout.nodes.find((n) => n.id === shown);
  const opened = open && courses.get(open.trackId);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Certs and coding</h1>
        <Tip id="skills" />
      </header>

      <section className="card" aria-labelledby="tree-h">
        <h2 id="tree-h">Skill tree</h2>
        <div className="row tree-show" role="group" aria-label="Show in the tree">
          <span className="label">Show</span>
          {shows.map((k) => (
            <button key={k} className="btn small" aria-pressed={show === k} onClick={() => setShow(k)}>{SHOW[k]}</button>
          ))}
        </div>
        <div className="row tree-legend muted small">
          {(["done", "next", "dim"] as LeafState[]).map((state) => (
            <span key={state}>
              <svg width={16} height={16} viewBox="-1 -1 18 18" aria-hidden="true"><Leaf state={state} /></svg>
              {state === "done" ? "Done" : state === "next" ? (show === "degree" ? "Next course" : "Next chapter") : "Not done"}
            </span>
          ))}
          <span>Arrow keys move · Page Up/Down changes branch · Enter opens a course or cert</span>
        </div>
        {show !== "courses" && show !== "degree" && (
          <div className="row tree-legend muted small">
            {(["earned", "active", "suggested", "not-started"] as CertState[]).map((state) => (
              <span key={state}>
                <svg width={16} height={16} viewBox="-1 -1 18 18" aria-hidden="true"><CertMark state={state} /></svg>
                {CERT_STATE[state]}
              </span>
            ))}
          </div>
        )}
        <div className="skill-tree" ref={box}>
          {width > 0 && (
            <svg width={width} height={layout.height} role="group" aria-label="Skill tree. Use arrow keys to move between skills, courses, chapters, cert vendors, certs and exam domains.">
              {wood()}
              {layout.nodes.map(draw)}
            </svg>
          )}
        </div>
        <p className="tree-readout small" aria-hidden="true">{readout ? describe(readout) : "Point at or focus a part of the tree to read it."}</p>
        <details className="score-table">
          <summary>Show skills as a table</summary>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Skill</th><th>Courses</th><th>Chapters done</th><th>Time logged</th></tr></thead>
              <tbody>
                {skills.map((s) => (
                  <tr key={s.skill}><td>{SKILL_NAME[s.skill]}</td><td>{s.courses}</td><td>{s.done} of {s.total}</td><td>{time(s.minutes)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <details className="score-table">
          <summary>Show certs as a table</summary>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Vendor</th><th>Cert</th><th>State</th><th>Progress</th></tr></thead>
              <tbody>
                {vendors.flatMap((v) => v.certs.map((c) => (
                  <tr key={`${v.vendor}|${c.id}`}>
                    <td>{v.vendor}</td>
                    <td>{c.name}{c.capstone ? " (capstone)" : ""}</td>
                    <td>{CERT_STATE[c.state]}</td>
                    <td>{c.progress ? `${c.progress.done} of ${c.progress.total} ${c.capstone ? "parts earned" : "topics at target"}` : ""}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      {offer && (
        <ConfirmDialog title={offer.name} onCancel={() => setOffer(undefined)}>
          <p>{offer.domains.length} exam domains, {offer.subtopics.length} topics. Starting adds it to your active tracks on Today; nothing else changes.</p>
          <div className="row">
            <button className="btn primary" onClick={() => { dispatch({ t: "startCert", packId: offer.id }); setOffer(undefined); }}>Start studying</button>
            <button className="btn" onClick={() => setOffer(undefined)}>Cancel</button>
          </div>
        </ConfirmDialog>
      )}
      {opened && <CourseChaptersDialog pack={opened.pack} track={opened.track} chapterId={open.chapterId} onClose={() => setOpen(undefined)} />}
    </div>
  );
}
