const DAY_MS = 86_400_000;
// "This week" = today plus the six days before it.
const WEEK_DAYS = 7;

const GROUPS = [
  { key: "today", labelKey: "r6.groupToday" },
  { key: "week", labelKey: "r6.groupWeek" },
  { key: "earlier", labelKey: "r6.groupEarlier" },
];

function groupKeyFor(conversation, startOfToday) {
  const stamp = new Date(conversation.updated_at || conversation.created_at).getTime();
  if (Number.isNaN(stamp)) return "earlier";
  if (stamp >= startOfToday) return "today";
  if (stamp >= startOfToday - (WEEK_DAYS - 1) * DAY_MS) return "week";
  return "earlier";
}

/**
 * Split conversations (already newest-first) into Today / This week / Earlier.
 * Returns only the non-empty groups, each `{ key, labelKey, items }`.
 */
export function groupConversations(conversations, now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const buckets = { today: [], week: [], earlier: [] };
  for (const conversation of conversations) {
    buckets[groupKeyFor(conversation, startOfToday)].push(conversation);
  }
  return GROUPS.map((group) => ({ ...group, items: buckets[group.key] })).filter(
    (group) => group.items.length > 0
  );
}
