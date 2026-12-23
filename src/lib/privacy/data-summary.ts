// ─────────────────────────────────────────────────────────────────────────────
// What a download holds, and what a deletion would do, sorted for reading
//
// The server reports every set of data it knows, one line each, and a set with
// nothing in it is a line like the others. While one part of Diaspora answered, a
// screen could draw them all. Nearly every part answers since December 2026, so
// what a member has was lost among everything they do not have.
//
// ── Three different things arrive with no records ────────────────────────────
//
// A set that is empty, a set that is held back, and a part that could not be read
// when it was asked. Drawn by their count, each says "0". Only the first means
// nothing: the second is about the member and is not handed over, and the third
// may hold anything.
// ─────────────────────────────────────────────────────────────────────────────

import type { ErasureResult, ExportSection, PersonalDataExport } from '@/lib/api/privacy-api';
import { moduleLabel } from './module-labels';

/** One set of data: its name, how many there are, and the server's sentence about it. */
export interface DataLine {
  key: string;
  name: string;
  /** Left out where a number would say what must not be said. */
  count?: number;
  reason?: string;
}

/** The sets one part of Diaspora holds, under the member's word for that part. */
export interface DataGroup {
  title: string;
  lines: DataLine[];
}

/** The name the server gives the one section of a part that failed while the file was made. */
const UNREADABLE = '(unavailable)';

/** The server names its sets in lower case: `one-time codes`. A line of a list starts with a capital. */
function lineName(dataSet: string): string {
  return dataSet.charAt(0).toUpperCase() + dataSet.slice(1);
}

function groups<T extends { module: string }>(items: T[], line: (item: T) => Omit<DataLine, 'key'>): DataGroup[] {
  const byTitle = new Map<string, DataGroup>();

  items.forEach((item, index) => {
    const title = moduleLabel(item.module);
    const group = byTitle.get(title) ?? { title, lines: [] };
    group.lines.push({ key: `${item.module}-${index}`, ...line(item) });
    byTitle.set(title, group);
  });

  return [...byTitle.values()];
}

export interface ExportSummary {
  /** How many records the file holds. */
  records: number;
  held: DataGroup[];
  /** Held about the member and not handed over, each with the server's reason. No count: it would say whether there is any. */
  withheld: DataGroup[];
  /** The parts that could not be read when the file was made, in the member's words. */
  unread: string[];
}

export function summariseExport(data: PersonalDataExport): ExportSummary {
  const withheld = data.sections.filter((section) => Boolean(section.withheldReason));
  const unread = data.sections.filter((section) => section.dataSet === UNREADABLE);
  const held = data.sections.filter((section) => section.records.length > 0 && !section.withheldReason);

  return {
    records: held.reduce((sum, section) => sum + section.records.length, 0),
    held: groups(held, (section: ExportSection) => ({
      name: lineName(section.dataSet),
      count: section.records.length,
    })),
    withheld: groups(withheld, (section: ExportSection) => ({
      name: lineName(section.dataSet),
      reason: section.withheldReason,
    })),
    unread: [...new Set(unread.map((section) => moduleLabel(section.module)))],
  };
}

export interface ErasureSummary {
  /** Stays as it is. Always with a reason. */
  kept: DataGroup[];
  /** Stays for other people, without what names the member. */
  unnamed: DataGroup[];
  deleted: DataGroup[];
}

/** Where an outcome is listed. One this app does not know is never said to be deleted. */
function listFor(outcome: string): keyof ErasureSummary {
  switch (outcome) {
    case 'Anonymized':
      return 'unnamed';
    case 'Deleted':
    // There is nothing of it left either way, and it stays in one list whether or not there is any today.
    case 'NothingHeld':
      return 'deleted';
    default:
      return 'kept';
  }
}

export function summariseErasure(results: ErasureResult[]): ErasureSummary {
  // A set with nothing in it is left out, unless the server has something to say about it: that entries added to
  // the member's own calendar stay there is said to whoever had one connected, with or without a number.
  const listed = results.filter((result) => result.recordsAffected > 0 || Boolean(result.reason));
  const line = (result: ErasureResult) => ({
    name: lineName(result.dataSet),
    count: result.recordsAffected > 0 ? result.recordsAffected : undefined,
    reason: result.reason ?? undefined,
  });

  const list = (name: keyof ErasureSummary) =>
    groups(listed.filter((result) => listFor(result.outcome) === name), line);

  return { kept: list('kept'), unnamed: list('unnamed'), deleted: list('deleted') };
}
