/**
 * The one vocabulary for a status's tone — visual audit, Wave 2i.
 *
 * The audit found the same state drawn in different colours from module to module
 * (VI-064: an accepted job application was grey while a claimed reward was green),
 * because five modules each named their tones in their own words:
 *
 *   community   positive · caution · negative · progress · neutral
 *   creator     success · warning · error · info · brand · neutral
 *   financial   positive · pending · negative · warning · neutral
 *   automation  positive · caution · critical · muted · neutral
 *
 * and each had its own map from those words to colour. Every status now speaks
 * these six, and `StatusPill` is the one map from them to colour:
 *
 *   positive  done, approved, accepted, claimed, live: it went well
 *   pending   in progress, in review, processing, scheduled: not decided yet
 *   warning   needs the member's attention, expiring, partly working
 *   negative  failed, refused, rejected, broken
 *   neutral   a fact with no verdict: draft, paused, withdrawn, ended
 *   brand     a brand moment, such as promoted or top creator, and nothing else (OD-2)
 */
export type StatusTone = 'positive' | 'pending' | 'warning' | 'negative' | 'neutral' | 'brand';

export const STATUS_TONES: readonly StatusTone[] = ['positive', 'pending', 'warning', 'negative', 'neutral', 'brand'];
