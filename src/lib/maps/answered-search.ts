// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — a map search that says "nothing here" only when it was told
//
// `searchMap` settles each layer on its own and leaves a failed one out of
// `counts`, so one failure does not empty the map (§54). With nothing found and a
// layer unanswered (every layer failing included), it resolved all the same, and
// the map said "Nothing here yet" about places it had not been able to ask about
// (held-reads audit, 7 Dec 2026; fixed 20 Dec). This throws instead, so the
// screen's failure branch runs. `searchMap` itself still resolves empty: the
// offline journey (§43, `maps-journeys.test.ts`) depends on that.
//
// Its own file because `hooks/maps.ts` is at its line ceiling
// (`hook-file-length-ceiling.test.ts`).
// ─────────────────────────────────────────────────────────────────────────────

import { searchMap } from '@/lib/api/maps-api';

export async function searchMapAnswered(
  ...args: Parameters<typeof searchMap>
): Promise<Awaited<ReturnType<typeof searchMap>>> {
  const response = await searchMap(...args);
  const [params] = args;

  if (response.results.length === 0 && params.categories.some((category) => response.counts[category] === undefined)) {
    throw new Error('The map found nothing in the layers that answered, and some did not.');
  }

  return response;
}
