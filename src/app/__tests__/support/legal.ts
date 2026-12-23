/**
 * The legal texts and a member's agreements, as `LegalController` and `PrivacyController` answer.
 */
import type MockAdapter from 'axios-mock-adapter';
import type { LegalAgreement, LegalDocument, LegalText } from '@/lib/api/legal-api';

export const TERMS: LegalDocument = {
  document: 'terms',
  title: 'Terms of Service',
  version: '2026-12-20',
  appliesFrom: '2026-12-20',
  isDraft: false,
};

export const PRIVACY: LegalDocument = {
  document: 'privacy',
  title: 'Privacy Policy',
  version: '2026-12-21',
  appliesFrom: '2026-12-21',
  isDraft: false,
};

/** Words that name their own version, so a test can tell which one is on the screen. */
export const wordsOf = ({ title, version }: { title: string; version: string }) => `The words of ${title} ${version}.`;

export const textOf = (document: LegalDocument): LegalText => ({
  ...document,
  introduction: wordsOf(document),
  sections: [
    { heading: 'Who we are', paragraphs: ['A paragraph.', '• A line of a list.'] },
    { heading: 'What you can do', paragraphs: ['Another paragraph.'] },
  ],
});

/** Serves every version of the texts named, and says that these apply today. */
export function serveTexts(mock: MockAdapter, today: LegalDocument[], earlier: LegalDocument[] = []) {
  mock.onGet('/legal/documents').reply(200, { data: today });
  for (const document of [...today, ...earlier]) {
    mock.onGet(`/legal/documents/${document.document}/${document.version}`).reply(200, { data: textOf(document) });
  }
}

/**
 * The server's side of agreeing: what waits, what was agreed to, and a refusal for a version that
 * no longer applies.
 */
export function agreementsServer(mock: MockAdapter, start: { waiting?: LegalDocument[]; agreed?: LegalAgreement[] }) {
  let waiting = start.waiting ?? [];
  let agreed = start.agreed ?? [];
  let broken: string[] = [];
  const state = () => ({ data: { agreed, waiting } });

  const answer = () => void mock.onGet('/privacy/agreements').reply(() => [200, state()]);
  answer();
  mock.onPost('/privacy/agreements').reply((config) => {
    const sent = JSON.parse(config.data) as { document: string; version: string };
    if (broken.includes(sent.document)) return [500, {}];
    const asked = waiting.find((text) => text.document === sent.document);
    if (asked && asked.version !== sent.version) {
      return [409, { status: 409, code: 'Identity.Agreements.TextHasChanged' }];
    }
    if (asked) {
      waiting = waiting.filter((text) => text !== asked);
      agreed = [{ ...asked, agreedAt: '2026-12-23T09:00:00Z' }, ...agreed];
    }
    return [200, state()];
  });

  return {
    /** A new version comes out. */
    publish: (text: LegalDocument) => {
      waiting = [text, ...waiting.filter((other) => other.document !== text.document)];
    },
    /** Nobody can reach it, until it comes back. */
    goAway: () => void mock.onGet('/privacy/agreements').networkError(),
    comeBack: answer,
    /** An answer about these texts cannot be saved. */
    breakFor: (...documents: string[]) => {
      broken = documents;
    },
  };
}

/** What was sent when somebody agreed, in the order it was sent. */
export const agreedTo = (mock: MockAdapter) =>
  mock.history.post.filter(({ url }) => url === '/privacy/agreements').map(({ data }) => JSON.parse(data));
