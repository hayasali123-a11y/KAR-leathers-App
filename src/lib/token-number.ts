import { supabase } from "@/integrations/supabase/client";
import { cacheGet } from "@/lib/offline/db";
import { localDay } from "@/lib/format";

/** Highest token number already used on a day (0 when none yet). */
export function maxSeq(tokens: { day: string; seq: number }[], day = localDay()) {
  let m = 0;
  for (const t of tokens) if (t.day === day) m = Math.max(m, Number(t.seq) || 0);
  return m;
}

/**
 * Token numbers are 1, 2, 3 ... and start again at 1 every day (the day changes at midnight
 * where the shop is).
 */
export const nextSeq = (tokens: { day: string; seq: number }[], day = localDay()) => maxSeq(tokens, day) + 1;

/**
 * Numbers for the next `count` tokens of `day`, safe across devices:
 * the highest number on this phone AND the highest number the server already has
 * are both considered, so a second counter never reuses today's numbers.
 * When the server is unreachable the local cache alone is used.
 * (If two devices still race for the same number, the sync engine renumbers
 * the loser automatically — see renumberToken in offline/sync.ts.)
 */
export async function nextTokenSeqs(count: number, day = localDay()): Promise<number[]> {
  const localRows = ((await cacheGet("tokens")) ?? []) as { day: string; seq: number }[];
  let start = maxSeq(localRows, day);

  if (typeof navigator !== "undefined" && navigator.onLine) {
    try {
      const { data, error } = await supabase
        .from("tokens")
        .select("seq")
        .eq("day", day)
        .order("seq", { ascending: false })
        .limit(1);
      if (!error) start = Math.max(start, Number((data as any)?.[0]?.seq) || 0);
    } catch { /* offline — local numbering is good enough */ }
  }

  return Array.from({ length: Math.max(0, count) }, (_, i) => start + i + 1);
}
