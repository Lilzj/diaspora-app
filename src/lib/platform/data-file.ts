// ─────────────────────────────────────────────────────────────────────────────
// A member's data, as a file they can keep
//
// ── Why a file and not text ──────────────────────────────────────────────────
//
// Until 22 Dec 2026 the download went through React Native's `Share` as one long
// text. Android carries that text inside the request that opens the share sheet,
// and refuses a request of about a megabyte. That was enough while one part of
// Diaspora answered. Now that nearly every part does, it would have failed for the
// members who have the most to take with them.
//
// ── Why it is not left behind ────────────────────────────────────────────────
//
// The file holds everything the member wrote. It has a folder of its own, so there
// is never more than one: a new download replaces the last, and the end of a session
// deletes it. It is not deleted when the share sheet closes, because the app that was
// chosen may not have read it by then.
// ─────────────────────────────────────────────────────────────────────────────

import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export type DataFileOutcome =
  /** The share sheet opened and closed again. Android does not say whether anything was chosen in it. */
  | { ok: true }
  | { ok: false; reason: 'unavailable' | 'failed' };

const folder = () => new Directory(Paths.cache, 'my-data');

/** Deletes the last download, if there is one. */
export function deleteDataFile(): void {
  const last = folder();
  if (last.exists) last.delete();
}

/** `2026-12-22` on this phone's calendar, so the file is named after the day the screen shows. */
function localDay(iso: string): string {
  const at = new Date(iso);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** Writes the download to a file named after the day it was made, and opens the share sheet with it. */
export async function shareDataFile(contents: string, generatedAt: string): Promise<DataFileOutcome> {
  try {
    if (!(await Sharing.isAvailableAsync())) return { ok: false, reason: 'unavailable' };

    deleteDataFile();

    const file = new File(folder(), `diaspora-my-data-${localDay(generatedAt)}.json`);
    file.create({ intermediates: true, overwrite: true });
    // Awaited: writing became asynchronous in SDK 59, and an unfinished file would be shared empty.
    await file.write(contents);

    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'My Diaspora data',
      UTI: 'public.json',
    });

    return { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
