import { isCoursePack, type Pack } from "../../core/types";

/** A topic as the reader knows it: certs go by blueprint number, course chapters by name. */
export function topicName(pack: Pack, id: string): string {
  if (!isCoursePack(pack)) return id;
  // A custom course's edit can take a chapter away from sessions already logged on it.
  return pack.subtopics.find((s) => s.id === id)?.text ?? "removed chapter";
}

/** `<option>`s for every topic (cert) or chapter (course) of a pack, grouped by domain or course part. */
export function TopicOptions({ pack, note }: { pack: Pack; note?: (id: string) => string }) {
  const course = isCoursePack(pack);
  const option = (s: Pack["subtopics"][number]) => (
    <option key={s.id} value={s.id}>{(course ? s.text : `${s.id} ${s.text.slice(0, 90)}`) + (note?.(s.id) ?? "")}</option>
  );
  // A course with one part has no parts to speak of.
  if (course && pack.domains.length === 1) return <>{pack.subtopics.map(option)}</>;
  return (
    <>
      {pack.domains.map((d) => (
        <optgroup key={d.id} label={course ? d.name : `${d.id} ${d.name}`}>
          {pack.subtopics.filter((s) => s.domainId === d.id).map(option)}
        </optgroup>
      ))}
    </>
  );
}
