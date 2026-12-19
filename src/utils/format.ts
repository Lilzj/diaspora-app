// Diaspora Platform - Copy Formatting Utilities

import { relativeWords } from '@/lib/domain/date-words';

/**
 * Formats a raw document type key string to a clean, user-facing readable label.
 * Example: 'StudentPermit' -> 'Student Permit', 'DriverLicense' -> "Driver's License".
 */
export function formatDocumentType(type: string | undefined | null): string {
  if (!type) return '';
  switch (type) {
    case 'Passport':
      return 'Passport';
    case 'DriverLicense':
      return "Driver's License";
    case 'NationalId':
      return 'National ID';
    case 'WorkPermit':
      return 'Work Permit';
    case 'ResidencePermit':
      return 'Residence Permit';
    case 'StudentPermit':
      return 'Student Permit';
    case 'BRP':
      return 'Biometric Residence Permit (BRP)';
    case 'Visa':
      return 'Visa';
    case 'UtilityBill':
      return 'Utility Bill / Bank Statement';
    default:
      // Fallback: split camelCase into words
      return type.replace(/([A-Z])/g, ' $1').trim();
  }
}


/**
 * Turns an ISO-8601 timestamp into the relative string the notification list
 * renders — "10 mins ago", "2 hours ago", "3 days ago" — through
 * `relativeWords` in `lib/domain/date-words.ts`, the house words for every date
 * (18 Dec 2026). The history of the words, a future date included, is there.
 *
 * Added in B13. The mocked notification store held these strings directly, which
 * worked only because nothing ever aged: a server cannot know what "10 mins ago"
 * means by the time it is read, so it sends an instant and the client formats it.
 */
export function formatRelativeTime(value: string | Date | undefined | null): string {
  if (!value) return '';

  // Anything unparseable is passed through unchanged, deliberately. The seeded
  // notification store still holds display strings like "10 mins ago", and this
  // formatter has to be safe to drop into that list before the server is wired
  // up — returning an empty string would blank every row on the way.
  return relativeWords(value) || (typeof value === 'string' ? value : '');
}
