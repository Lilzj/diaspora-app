/** "community-association" → "Community association". A key, read as words. */
export function readableKey(key: string | null | undefined): string {
  const words = (key ?? '').replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/**
 * "MonthToMonth" → "Month to month". A server enum's name, read as words.
 *
 * The server names its housing choices from a map of its own
 * (`GetListingOptionsQuery`), and on 13 Dec 2026 every label in it was this
 * reading of its key. Where the catalogue can be read, its label wins; this is
 * the reading for when it cannot.
 */
export function readableEnumKey(key: string | null | undefined): string {
  return readableKey((key ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase());
}
