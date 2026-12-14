import { isCoursePack, type Pack } from "../../core/types";
import type { Choices } from "./Select";

/** A topic as the reader knows it: certs go by blueprint number, course chapters by name. */
export function topicName(pack: Pack, id: string): string {
  if (!isCoursePack(pack)) return id;
  // A custom course's edit can take a chapter away from sessions already logged on it.
  return pack.subtopics.find((s) => s.id === id)?.text ?? "removed chapter";
}

/** Select options for every topic (cert) or chapter (course) of a pack, grouped by domain or course part. */
export function topicOptions(pack: Pack, note?: (id: string) => string): Choices {
  const course = isCoursePack(pack);
  const option = (s: Pack["subtopics"][number]) => ({ value: s.id, label: (course ? s.text : `${s.id} ${s.text.slice(0, 90)}`) + (note?.(s.id) ?? "") });
  // A course with one part has no parts to speak of.
  if (course && pack.domains.length === 1) return pack.subtopics.map(option);
  return pack.domains.map((d) => ({
    label: course ? d.name : `${d.id} ${d.name}`,
    options: pack.subtopics.filter((s) => s.domainId === d.id).map(option),
  }));
}
