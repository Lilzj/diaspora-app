/**
 * The Terms and the Privacy Policy, and this member's agreement to them.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  agreeToLegalText,
  fetchLegalDocuments,
  fetchLegalText,
  fetchMyAgreements,
  type LegalAgreements,
  type LegalDocument,
  type LegalText,
  type LegalVersion,
} from '@/lib/api/legal-api';
import { keptDraft } from '@/lib/legal/kept-drafts';
import { useAuthStore } from '@/store/auth';
import { useMemberRouteDecision } from './member-route';

const legalKeys = {
  documents: ['legal', 'documents'] as const,
  text: (document: string, version: string | undefined) => ['legal', 'text', document, version] as const,
  agreements: (userId: string | undefined) => ['legal', 'agreements', userId] as const,
};

/**
 * Read once, and again only if that failed. What is on a screen here is what somebody agrees to, so
 * it does not change under them.
 */
const READ_ONCE = { staleTime: Infinity };

/** Which version of each text applies today. `null` from a server that has no texts. */
export function useLegalDocuments(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: legalKeys.documents,
    queryFn: fetchLegalDocuments,
    enabled: options.enabled,
    ...READ_ONCE,
  });
}

export type LegalTextState =
  | { status: 'loading' }
  | { status: 'failed'; retry: () => void }
  | { status: 'ready'; text: LegalText };

/** One text to read: the version named, or the one that applies today. */
export function useLegalText(document: string, version?: string): LegalTextState {
  const documents = useLegalDocuments({ enabled: version === undefined });
  const wanted = version ?? documents.data?.find((entry) => entry.document === document)?.version;

  const text = useQuery({
    queryKey: legalKeys.text(document, wanted),
    queryFn: () => fetchLegalText({ document, version: wanted ?? '' }),
    enabled: wanted !== undefined,
    ...READ_ONCE,
  });

  const kept = version === undefined && documents.data === null ? keptDraft(document) : undefined;
  if (kept) return { status: 'ready', text: kept };
  if (text.data) return { status: 'ready', text: text.data };
  if (text.isError) return { status: 'failed', retry: () => void text.refetch() };
  // Answered, and this text was not in it: as much a failure to whoever wants to read it.
  if (version === undefined && !documents.isPending && wanted === undefined) {
    return { status: 'failed', retry: () => void documents.refetch() };
  }
  return { status: 'loading' };
}

/** What this member agreed to, and what waits for them. `null` from a server that keeps no record. */
export function useMyAgreements() {
  const userId = useAuthStore((state) => state.user?.userId);

  return useQuery({
    queryKey: legalKeys.agreements(userId),
    queryFn: fetchMyAgreements,
    enabled: userId !== undefined,
    ...READ_ONCE,
  });
}

const NOTHING: LegalDocument[] = [];

/**
 * What to ask this member about before they go on.
 *
 * Empty until the server has said otherwise: an answer that did not come is not "no". Empty too
 * while they are held at the access gateway, whatever page they open from there. They have an
 * account to sort out first, and are asked once they are let in.
 */
export function useTextsToAgreeTo(): LegalDocument[] {
  const isIn = useMemberRouteDecision() === 'enter';
  const { data } = useMyAgreements();
  return (isIn && data?.waiting) || NOTHING;
}

/** Agreeing to the texts on the screen, all of them with one press. */
export function useAgreeToTexts() {
  const queryClient = useQueryClient();
  const key = legalKeys.agreements(useAuthStore((state) => state.user?.userId));

  const agree = useMutation({
    // Sent now or failed now. Held until the phone believes it is online, the button would turn for ever.
    networkMode: 'always',
    mutationFn: async (texts: readonly LegalVersion[]): Promise<string | null> => {
      let known: LegalAgreements | null = null;
      try {
        for (const text of texts) {
          const next = await agreeToLegalText(text);
          if (!next) {
            known = await fetchMyAgreements();
            return text.document;
          }
          known = next;
        }
        return null;
      } finally {
        // Also when a later one failed: what was agreed to is not asked again.
        if (known) queryClient.setQueryData(key, known);
      }
    },
  });

  return {
    agree: agree.mutate,
    isSending: agree.isPending,
    hasFailed: agree.isError,
    /** The text a newer version came out of while they were reading. The question now shows that one. */
    changed: agree.data,
    /** Lets them on until the app next starts, or they next sign in. */
    askLater: () =>
      queryClient.setQueryData<LegalAgreements | null>(key, (known) => known && { ...known, waiting: [] }),
  };
}
