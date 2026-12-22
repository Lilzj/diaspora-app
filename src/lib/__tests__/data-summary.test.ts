/**
 * A download and a deletion preview, sorted for reading (22 Dec 2026).
 *
 * The server reports every set of data it knows, one line each. The screens drew
 * each by its count, so a set that is held back, and a part that could not be
 * read, both said "0": that the member has nothing there.
 */
import type { ErasureResult, ExportSection, PersonalDataExport } from '@/lib/api/privacy-api';
import { summariseErasure, summariseExport } from '@/lib/privacy/data-summary';

const section = (module: string, dataSet: string, records = 0, withheldReason?: string): ExportSection => ({
  module,
  dataSet,
  records: Array.from({ length: records }, (_, id) => ({ id })),
  ...(withheldReason ? { withheldReason } : {}),
});

const download = (...sections: ExportSection[]): PersonalDataExport => ({
  userId: 'member-1',
  generatedAt: '2026-12-22T10:00:00.000Z',
  sections,
  modulesWithoutExportProvider: [],
});

const result = (
  module: string,
  dataSet: string,
  outcome: string,
  recordsAffected: number,
  reason: string | null = null
) => ({ module, dataSet, outcome, recordsAffected, reason }) as ErasureResult;

describe('a download', () => {
  it('lists what is in it by part, and leaves out the sets with nothing in them', () => {
    const { held, records } = summariseExport(
      download(
        section('Identity', 'account', 1),
        section('Identity', 'devices', 2),
        section('Conversations', 'messages you sent', 40),
        section('Conversations', 'blocked members')
      )
    );

    expect(records).toBe(43);
    expect(held.map((group) => [group.title, group.lines.map((line) => [line.name, line.count])])).toEqual([
      ['Your account', [['Account', 1], ['Devices', 2]]],
      ['Messages', [['Messages you sent', 40]]],
    ]);
  });

  it('gives the reason for a set that is held back, and never a number', () => {
    const { held, withheld } = summariseExport(
      download(section('Conversations', 'who has blocked you', 0, 'It is their private decision.'))
    );

    expect(held).toEqual([]);
    expect(withheld).toHaveLength(1);
    expect(withheld[0].lines).toEqual([
      { key: expect.any(String), name: 'Who has blocked you', reason: 'It is their private decision.' },
    ]);
  });

  it('does not count or list records somebody put in a set that is held back', () => {
    // The server strips them. If one ever came through, its number is what must not be said.
    const { held, records, withheld } = summariseExport(
      download(section('Trust', 'reports about you', 3, 'Reporting stays safe.'))
    );

    expect(records).toBe(0);
    expect(held).toEqual([]);
    expect(withheld[0].lines[0].count).toBeUndefined();
  });

  it('names a part that could not be read, rather than showing it as empty', () => {
    const summary = summariseExport(download(section('Jobs', '(unavailable)'), section('Identity', 'account', 1)));

    expect(summary.unread).toEqual(['Jobs']);
    expect(summary.held.map((group) => group.title)).toEqual(['Your account']);
    expect(summary.withheld).toEqual([]);
  });
});

describe('a deletion preview', () => {
  const summary = summariseErasure([
    result('Identity', 'account', 'Anonymized', 1),
    result('Identity', 'sessions', 'Deleted', 2),
    result('Identity', 'one-time codes', 'Deleted', 0),
    result('Identity', 'security events', 'Retained', 7, 'Kept to answer whether an account was misused.'),
    result('Bookmarks', 'saved items', 'NothingHeld', 0),
    result('Conversations', 'messages', 'Anonymized', 12, 'The people you wrote to keep the conversation.'),
    result('Guides', 'guides under review', 'Deleted', 0, 'Deleted when the review ends.'),
  ]);

  it('puts each set where its outcome says, with the server’s reason on any of them', () => {
    expect(summary.kept.flatMap((group) => group.lines)).toEqual([
      expect.objectContaining({
        name: 'Security events',
        count: 7,
        reason: 'Kept to answer whether an account was misused.',
      }),
    ]);
    expect(summary.unnamed.flatMap((group) => group.lines.map((line) => [line.name, line.count, line.reason]))).toEqual([
      ['Account', 1, undefined],
      ['Messages', 12, 'The people you wrote to keep the conversation.'],
    ]);
    expect(summary.deleted.flatMap((group) => group.lines.map((line) => line.name))).toEqual([
      'Sessions',
      'Guides under review',
    ]);
  });

  it('leaves out what the member has none of, unless the server says something about it', () => {
    const names = [...summary.kept, ...summary.unnamed, ...summary.deleted].flatMap((group) =>
      group.lines.map((line) => line.name)
    );

    expect(names).not.toContain('Saved items');
    expect(names).not.toContain('One-time codes');
    // No number beside it: "0" would say there is nothing to wait for.
    expect(summary.deleted[1].lines[0].count).toBeUndefined();
  });

  it('says what the server says about a set even when there is nothing in it today', () => {
    // A calendar was connected, and no link to an entry is held any more. The entries may still be in it.
    const reason = 'Entries added to your own calendar stay there.';
    const { kept, unnamed, deleted } = summariseErasure([
      result('Integrations', 'calendar entries added for you', 'NothingHeld', 0, reason),
      result('Integrations', 'calendar settings', 'NothingHeld', 0),
    ]);

    expect([...kept, ...unnamed]).toEqual([]);
    expect(deleted.flatMap((group) => group.lines)).toEqual([
      expect.objectContaining({ name: 'Calendar entries added for you', reason }),
    ]);
    expect(deleted[0].lines[0].count).toBeUndefined();
  });

  it('never shows an outcome it does not know as deleted', () => {
    const { kept, deleted } = summariseErasure([result('Media', 'files', 'Quarantined', 3)]);

    expect(deleted).toEqual([]);
    expect(kept[0].lines[0]).toMatchObject({ name: 'Files', count: 3 });
  });

  it('draws one group for two module names that read the same', () => {
    const { deleted } = summariseErasure([
      result('Automation', 'rules', 'Deleted', 1),
      result('AutomationDefinition', 'history', 'Deleted', 4),
    ]);

    expect(deleted.map((group) => [group.title, group.lines.length])).toEqual([['Automations', 2]]);
  });
});
