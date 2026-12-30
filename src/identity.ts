import type { Outcome } from "./domain";
export const now = () => new Date().toISOString();
export function time(s: string | null, live = false) {
  if (!s) return NaN;
  if (!live && /^\d{4}-\d\d-\d\d$/.test(s)) s += "T00:00:00Z";
  if (
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.test(
      s,
    )
  )
    return NaN;
  const d = new Date(s.slice(0, 10) + "T00:00Z");
  return Number.isFinite(+d) && d.toISOString().startsWith(s.slice(0, 10))
    ? Date.parse(s)
    : NaN;
}
export function meta(type: Outcome["type"]) {
  return {
    type,
    id: crypto.randomUUID(),
    schema: 1 as const,
    createdAt: now(),
    updatedAt: now(),
  };
}
export function link(o: Outcome) {
  return { ...meta(o.type), outcomeId: o.id };
}
export function stale(c: Outcome["contexts"][number], clock: number) {
  return (
    !c.reviewedAt ||
    c.freshDays === null ||
    time(c.reviewedAt) > clock ||
    time(c.reviewedAt) + c.freshDays * 86400000 < clock
  );
}
