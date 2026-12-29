/** A queued build stays pinned even if a later check finds another one. */
export const updateState = (s, now) => s.pending ? "pending" : offerState(s, now);

export function offerState(s, now = Date.now()) {
  if (!s.available) return s.checked ? "current" : "unchecked";
  if (s.skip === s.available.id) return "skipped";
  return s.later * 1000 > now ? "later" : "available";
}

export function progressSteps(stage) {
  if (stage === "set") return [];
  if (stage === "install") return ["active", "waiting"];
  if (stage === "installing") return ["done", "active"];
  return ["active"];
}
