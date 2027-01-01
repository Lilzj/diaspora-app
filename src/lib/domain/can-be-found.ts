/**
 * Whether others can find an event, an organisation, a guide or a business now (1 Jan 2027).
 *
 * The platform takes no money to promote something that nobody can find, and looks again when a promotion is ordered.
 * This is its rule as far as a page knows it, so that no button leads to a refusal. An item, a home and a job have
 * theirs with the rest of what their owner can do: `back-on-offer.ts` and the page of a job.
 */
const SHOWN = new Set(['Published', 'Active', 'InProgress']);
const KEPT_BACK = new Set(['Unlisted', 'Private']);

export function canBeFound({ status, visibility }: { status?: string | null; visibility?: string | null }): boolean {
  return SHOWN.has(status ?? '') && !KEPT_BACK.has(visibility ?? '');
}
