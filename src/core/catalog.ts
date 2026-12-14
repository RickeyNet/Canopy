/**
 * The "Start something" catalog: every cert by vendor (with the vendor's derived trophies), every course and path by
 * platform, each with what the user has done with it, narrowed by a search.
 */
import { coursePaths, finishedCourses } from "./courses";
import { DERIVED, TROPHY_HOW, type Trophy } from "./paths";
import {
  COURSE_PLATFORMS, VENDORS, isCertPack, isCoursePack,
  type AppData, type CertPack, type CoursePack, type CoursePlatform, type Pack, type Vendor,
} from "./types";

/** Studying: an active track (opens its Blueprint). Earned: a passed cert. Finished: a course with every chapter ticked. */
export type CatalogState = "studying" | "earned" | "finished" | "available";

export interface CatalogItem<P extends Pack = Pack> { pack: P; state: CatalogState }

export interface TrophyEntry {
  trophy: Trophy;
  /** How to earn it ("Pass SCOR and one concentration"). */
  how: string;
  earned: boolean;
  /** `from` parts first (required), then the `anyOf` choices. Only parts in the catalog. */
  parts: (CatalogItem<CertPack> & { required: boolean })[];
}

export interface CertGroup { vendor: Vendor; trophies: TrophyEntry[]; certs: CatalogItem<CertPack>[] }

export interface PathEntry { id: string; name: string; courses: CoursePack[]; finished: boolean }

export interface CourseGroup { platform: CoursePlatform; paths: PathEntry[]; courses: CatalogItem<CoursePack>[] }

/** Every word of the query appears somewhere in the text (case ignored). An empty query matches everything. */
export function matchesQuery(text: string, query: string): boolean {
  const hay = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** Pack ids with an active track. */
function studying(data: AppData): Set<string> {
  const ids = new Set(data.profile.activeTrackIds ?? []);
  return new Set(data.tracks.filter((t) => ids.has(t.id)).map((t) => t.packId));
}

/**
 * Certs grouped by vendor in `VENDORS` order, each vendor's trophies first. Groups with nothing matching are left out.
 * Studying wins over earned (a renewal), so the row opens its Blueprint.
 */
export function certCatalog(data: AppData, packs: Pack[], query = ""): CertGroup[] {
  const certs = packs.filter(isCertPack);
  const byId = new Map(certs.map((p) => [p.id, p]));
  const earned = new Set(data.profile.earned.map((e) => e.packId));
  const active = studying(data);
  const state = (id: string): CatalogState => (active.has(id) ? "studying" : earned.has(id) ? "earned" : "available");
  const certText = (p: CertPack) => `${p.vendor} ${p.name} ${p.examCode}`;
  return VENDORS.map((vendor) => {
    const own = certs.filter((p) => p.vendor === vendor);
    const trophies = DERIVED.filter((t) => byId.get(t.from[0])?.vendor === vendor).map((trophy): TrophyEntry => {
      const ids = [...trophy.from, ...(trophy.anyOf ?? [])];
      const parts = ids.filter((id) => byId.has(id)).map((id) => ({ pack: byId.get(id)!, state: state(id), required: trophy.from.includes(id) }));
      const done = trophy.from.every((id) => earned.has(id)) && (!trophy.anyOf || trophy.anyOf.some((id) => earned.has(id)));
      return { trophy, how: TROPHY_HOW[trophy.id] ?? "", earned: done, parts };
    }).filter((t) => matchesQuery(`${vendor} ${t.trophy.name} ${t.how}`, query) || t.parts.some((p) => matchesQuery(certText(p.pack), query)));
    return {
      vendor,
      trophies,
      certs: own.filter((p) => matchesQuery(certText(p), query)).map((pack) => ({ pack, state: state(pack.id) })),
    };
  }).filter((g) => g.trophies.length || g.certs.length);
}

/** Courses and paths grouped by platform in `COURSE_PLATFORMS` order. Groups with nothing matching are left out. */
export function courseCatalog(data: AppData, packs: Pack[], query = ""): CourseGroup[] {
  const courses = packs.filter(isCoursePack);
  const done = finishedCourses(data);
  const active = studying(data);
  return COURSE_PLATFORMS.map((platform) => {
    const own = courses.filter((c) => c.platform === platform);
    const paths = coursePaths(own)
      .filter((p) => matchesQuery(`${platform} ${p.name}`, query))
      .map((p) => ({ ...p, finished: p.courses.every((c) => done.has(c.id)) }));
    return {
      platform,
      paths,
      courses: own.filter((c) => matchesQuery(`${platform} ${c.name}`, query)).map((pack) => ({
        pack, state: active.has(pack.id) ? "studying" as const : done.has(pack.id) ? "finished" as const : "available" as const,
      })),
    };
  }).filter((g) => g.paths.length || g.courses.length);
}
