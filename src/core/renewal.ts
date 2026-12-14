import { daysBetween } from "./dates";
import { listPacks } from "./packs";
import { CERT_LEVELS, isCertPack, type AppData, type CertPack, type Day, type EarnedCert, type Pack } from "./types";

/**
 * Cert expiry and renewal, derived on every render from the earned certs and each pack's `renewal` block
 * (the vendor's own policy). Nothing here is stored, and renewals and CE credits pay no XP.
 */

/** Under this many days left an expiry shows amber (`--warn`). */
export const WARN_DAYS = 180;
/** Today shows a banner for a cert that expires within this many days. */
export const BANNER_DAYS = 90;

export type ExpiryState =
  /** The vendor's certs never expire (Hack The Box). */
  | "never"
  /** No earned date: the expiry can't be worked out. */
  | "undated"
  /** The pack has no renewal block (a custom pack may leave it out). */
  | "no-policy"
  | "active"
  | "expired";

export interface CertExpiry {
  packId: string;
  state: ExpiryState;
  /** Last day it is active (active and expired only). */
  expires?: Day;
  /** Days from today to `expires`; negative once expired. */
  daysLeft?: number;
  /** Start of the current cycle: the earned day or the last renewal. */
  since?: Day;
  /** What started the current cycle when it wasn't the pass itself: "renewal", "ce" or the pack id that renewed it. */
  renewedVia?: string;
  /** CE credits the pack asks for in one cycle, and those counted in the current one (active certs with credits). */
  ceRequired?: number;
  ceHave?: number;
}

/** `d` plus whole years; Feb 29 becomes Feb 28 in a year without one. */
export function addYears(d: Day, years: number): Day {
  const [y, m, dd] = d.split("-").map(Number);
  const last = new Date(y + years, m, 0).getDate();
  return `${y + years}-${String(m).padStart(2, "0")}-${String(Math.min(dd, last)).padStart(2, "0")}`;
}

interface RenewalEvent {
  on: Day;
  /** A full renewal: a new cycle starts on `on`. */
  full: boolean;
  credits: number;
  via: string;
  /** The user's own Mark renewed (a retaken exam): it counts even after the cert lapsed. */
  manual?: boolean;
}

const levelOf = (p: CertPack) => CERT_LEVELS.indexOf(p.level);

/** Days a cert was passed or recertified: its earned day and its renewals. */
const passDays = (e: EarnedCert): Day[] => [...(e.on ? [e.on] : []), ...(e.renewals ?? [])];

/**
 * The expiry of one earned cert. A cycle is `validityYears` from the earned day or the latest renewal. Within a
 * cycle (from its start to its expiry) these renew it: a Mark renewed, a later pass of a pack in `renewedBy` (or of
 * a higher-level cert of the vendor with `renewedByHigher`; a specialty is not a higher level), or CE credits reaching `ceCredits` (logged credits
 * plus `ceFrom` passes). A renewal by another cert counts its earned day and its own Mark renewed days.
 * Once a cert has lapsed only a Mark renewed (a retaken exam) brings it back.
 */
export function certExpiry(cert: EarnedCert, earned: EarnedCert[], catalog: Pack[], today: Day): CertExpiry {
  const packId = cert.packId;
  const pack = catalog.find((p) => p.id === packId);
  const r = pack && isCertPack(pack) ? pack.renewal : undefined;
  if (!pack || !isCertPack(pack) || !r) return { packId, state: "no-policy" };
  if (r.validityYears === null) return { packId, state: "never" };
  if (!cert.on) return { packId, state: "undated" };
  const years = r.validityYears;

  const events: RenewalEvent[] = [];
  for (const on of cert.renewals ?? []) events.push({ on, full: true, credits: 0, via: "renewal", manual: true });
  for (const c of cert.ce ?? []) events.push({ on: c.on, full: false, credits: c.credits, via: "ce" });
  for (const other of earned) {
    if (other.packId === packId) continue;
    const op = catalog.find((p) => p.id === other.packId);
    const full = !!r.renewedBy?.includes(other.packId) ||
      (!!r.renewedByHigher && !!op && isCertPack(op) && op.vendor === pack.vendor && op.level !== "specialty" && levelOf(op) > levelOf(pack));
    const credits = r.ceFrom?.[other.packId] ?? 0;
    if (!full && !credits) continue;
    for (const on of passDays(other)) events.push({ on, full, credits, via: other.packId });
  }
  // Same day: full renewals first, so credits that day count toward the new cycle.
  events.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : Number(b.full) - Number(a.full)));

  let since = cert.on;
  let expires = addYears(since, years);
  let renewedVia: string | undefined;
  let ce = 0;
  const renew = (on: Day, via: string) => {
    since = on;
    expires = addYears(on, years);
    renewedVia = via;
    ce = 0;
  };
  for (const e of events) {
    if (e.on > today || e.on < since) continue;
    if (e.on > expires && !e.manual) continue;
    if (e.full) renew(e.on, e.via);
    else {
      ce += e.credits;
      if (r.ceCredits !== undefined && ce >= r.ceCredits) renew(e.on, "ce");
    }
  }
  const daysLeft = daysBetween(today, expires);
  const state: ExpiryState = daysLeft < 0 ? "expired" : "active";
  return {
    packId, state, expires, daysLeft, since,
    ...(renewedVia ? { renewedVia } : {}),
    ...(r.ceCredits !== undefined && state === "active" ? { ceRequired: r.ceCredits, ceHave: ce } : {}),
  };
}

/** Every earned cert's expiry, in the order they are stored. */
export function expiries(data: AppData, today: Day): CertExpiry[] {
  const catalog = listPacks(data.customPacks);
  return data.profile.earned.map((e) => certExpiry(e, data.profile.earned, catalog, today));
}

/** Active certs that expire within `within` days, soonest first (Today's banner). */
export function expiringSoon(data: AppData, today: Day, within = BANNER_DAYS): CertExpiry[] {
  return expiries(data, today)
    .filter((x) => x.state === "active" && x.daysLeft !== undefined && x.daysLeft <= within)
    .sort((a, b) => a.daysLeft! - b.daysLeft!);
}

/** "bad" once expired, "warn" under WARN_DAYS left, otherwise none. */
export function expiryTone(x: CertExpiry): "bad" | "warn" | undefined {
  if (x.state === "expired") return "bad";
  if (x.state === "active" && x.daysLeft !== undefined && x.daysLeft < WARN_DAYS) return "warn";
  return undefined;
}

/** Short status text: "Expired 2026-01-02", "Expires 2027-03-01 (80 days left)", "Never expires". */
export function expiryLabel(x: CertExpiry): string {
  switch (x.state) {
    case "never": return "Never expires";
    case "undated": return "Add the day you earned it to see when it expires";
    case "no-policy": return "No renewal rules for this pack";
    case "expired": return `Expired ${x.expires}`;
    case "active": {
      const n = x.daysLeft!;
      return `Expires ${x.expires} (${n === 0 ? "today" : `${n} day${n === 1 ? "" : "s"} left`})`;
    }
  }
}

/** Short status for a skill-tree node: "Expired", "80d left", "Never expires", or nothing. */
export function expiryShort(x: CertExpiry): string | undefined {
  if (x.state === "expired") return "Expired";
  if (x.state === "never") return "Never expires";
  if (x.state === "active") return x.daysLeft! < WARN_DAYS ? `${x.daysLeft}d left` : `Until ${x.expires}`;
  return undefined;
}

