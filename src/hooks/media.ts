// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Media hooks (Remediation Wave E)
//
// The stable interface over `lib/media-api.ts`. A screen chooses a file and gets
// back a `mediaId`; it never sees a form, a session, a chunk or a poll.
//
// ── Why `processing` is a phase and not a spinner ────────────────────────────
//
// A direct upload answers as soon as the bytes land, and the asset comes back
// `pending` or `processing` at least as often as `ready` — variants are derived
// afterwards. So the honest sequence a member experiences is:
//
//   uploading   bytes are moving; the fraction is real
//   processing  they have arrived and the platform is deriving renditions
//   ready       there is a thumbnail
//
// Collapsing the middle one gives a progress bar that reaches 100% and keeps
// spinning, which reads as a stuck upload. Keeping it lets the screen say
// "processing your photo" — which is both true and shorter than the wait feels
// without it.
//
// **The identifier is stable from the first response.** A caller that only needs
// to store `mediaId` can act at `processing` and does not have to wait; the poll
// exists so a *preview* can appear, not so the value can be used.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  attachMediaInOrder,
  createSignedUrl,
  fetchMediaAsset,
  fetchMediaCapabilities,
  guessMimeType,
  uploadDirect,
  uploadForAppeal,
  type MediaOwner,
  type UploadProgressOptions,
} from '@/lib/api/media-api';
import { readOutcome } from '@/lib/transport/read-outcome';
import type {
  LocalFile,
  MediaAsset,
  MediaCapabilities,
  MediaKind,
  MediaUploadState,
} from '@/types/media';

/**
 * What this deployment allows.
 *
 * Cached for an hour: the ceiling and the accepted types change with a
 * deployment, not with a member's session, and asking on every picker open would
 * be a request per photograph for an answer that has not moved.
 */
export function useMediaCapabilities(): {
  capabilities: MediaCapabilities | null;
  isLoading: boolean;
} {
  const query = useQuery({
    queryKey: ['media', 'capabilities'],
    queryFn: fetchMediaCapabilities,
    staleTime: 60 * 60 * 1000,
    // One retry. A missing capability answer must not block a picker — the
    // upload is attempted and the server refuses it if it is too large, which is
    // a worse message but not a broken feature.
    retry: 1,
  });

  return { capabilities: query.data ?? null, isLoading: query.isLoading };
}

const IDLE: MediaUploadState = { phase: 'idle', progress: 0, asset: null, error: null };

/** How long to keep asking whether renditions are ready before giving up on the preview. */
const PROCESSING_POLL_MS = 1500;
const PROCESSING_POLL_LIMIT = 8;

export interface UseMediaUploadOptions {
  kind?: MediaKind;
  /**
   * The owning record, when it already exists.
   *
   * Supply it wherever possible: an asset attached at upload never enters the
   * orphan population, and the sweeper never has to reclaim it. A create screen
   * cannot — the listing does not exist yet — which is what `attachAll` below is
   * for.
   */
  owner?: MediaOwner | null;
  /** The photo is for an appeal and for nothing else: `uploadForAppeal`, which sends neither of the two above. */
  isForAppeal?: boolean;
}

/**
 * Uploads one file and reports where it is.
 *
 * Returns the asset rather than only the id, because a caller almost always
 * wants the thumbnail as well — and because handing back a bare string would
 * invite the same mistake this wave is fixing, where the *string* a screen holds
 * turns out not to be the one the platform understands.
 */
export function useMediaUpload(options: UseMediaUploadOptions = {}) {
  const [state, setState] = useState<MediaUploadState>(IDLE);

  const abort = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // A screen dismissed mid-upload must not leave a request in flight
      // updating state on an unmounted component, and must not leave a poll
      // running for a preview nobody will see.
      abort.current?.abort();
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, []);

  const settle = useCallback((next: MediaUploadState) => {
    if (mounted.current) setState(next);
  }, []);

  /**
   * Waits for renditions, then stops.
   *
   * Bounded rather than open-ended. A `quarantined` or `failed` asset never
   * becomes `ready`, and polling for it forever would be a screen that never
   * settles; giving up leaves the asset at `processing`, which is the truthful
   * last thing known about it. The identifier is already usable either way.
   */
  const pollUntilReady = useCallback(
    (asset: MediaAsset, attempt = 0) => {
      if (asset.status === 'ready' || asset.status === 'failed' || asset.status === 'quarantined') {
        settle({
          phase: asset.status === 'ready' ? 'ready' : 'failed',
          progress: 1,
          asset,
          error:
            asset.status === 'quarantined'
              ? 'This file did not pass our safety check.'
              : asset.status === 'failed'
                ? 'This file could not be processed.'
                : null,
        });
        return;
      }

      if (attempt >= PROCESSING_POLL_LIMIT) {
        // Not an error. The upload succeeded and the identifier is good; only
        // the preview is late.
        settle({ phase: 'processing', progress: 1, asset, error: null });
        return;
      }

      pollTimer.current = setTimeout(() => {
        void fetchMediaAsset(asset.mediaId)
          .then((fresh) => pollUntilReady(fresh, attempt + 1))
          .catch(() => settle({ phase: 'processing', progress: 1, asset, error: null }));
      }, PROCESSING_POLL_MS);
    },
    [settle]
  );

  const upload = useCallback(
    async (file: LocalFile): Promise<MediaAsset | null> => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;

      settle({ phase: 'uploading', progress: 0, asset: null, error: null });

      try {
        const progress: UploadProgressOptions = {
          signal: controller.signal,
          onProgress: (fraction) =>
            settle({ phase: 'uploading', progress: fraction, asset: null, error: null }),
        };
        const asset = options.isForAppeal
          ? await uploadForAppeal(file, progress)
          : await uploadDirect(file, { kind: options.kind ?? 'image', owner: options.owner, ...progress });

        settle({ phase: 'processing', progress: 1, asset, error: null });
        pollUntilReady(asset);

        // Returned at `processing` rather than after the poll: the identifier is
        // stable from here and a caller that only needs to store it should not
        // wait twelve seconds for a thumbnail it is not going to render.
        return asset;
      } catch (cause) {
        if (controller.signal.aborted) {
          settle({ ...IDLE, phase: 'cancelled' });
          return null;
        }

        settle({
          phase: 'failed',
          progress: 0,
          asset: null,
          error: messageFor(cause),
        });
        return null;
      }
    },
    [options.kind, options.owner, options.isForAppeal, pollUntilReady, settle]
  );

  const cancel = useCallback(() => {
    abort.current?.abort();
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  const reset = useCallback(() => settle(IDLE), [settle]);

  return useMemo(
    () => ({
      ...state,
      isUploading: state.phase === 'uploading' || state.phase === 'processing',
      upload,
      cancel,
      reset,
    }),
    [state, upload, cancel, reset]
  );
}

/**
 * Claims a set of uploaded assets once the owning record exists.
 *
 * The create-screen half of the pipeline: photographs are chosen before a
 * listing has an id, so the owner is named afterwards. Order is preserved —
 * `position` is the member's chosen gallery order, and firing the attachments
 * concurrently would let the server receive them in whichever order the network
 * delivered.
 */
export function useMediaAttachment() {
  const [isAttaching, setAttaching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attachAll = useCallback(
    async (
      mediaIds: string[],
      owner: MediaOwner
    ): Promise<boolean> => {
      if (mediaIds.length === 0) return true;

      setAttaching(true);
      setError(null);

      try {
        await attachMediaInOrder(mediaIds, owner);
        return true;
      } catch (cause) {
        setError(messageFor(cause));
        return false;
      } finally {
        setAttaching(false);
      }
    },
    []
  );

  return { attachAll, isAttaching, error };
}

/**
 * One asset, resolved from the `mediaId` a business module stored.
 *
 * Every module on this platform stores media **by reference** (ADR-005) and none
 * of them stores a URL. A picture that anybody may open has an address of its
 * own, and `PagePhoto` draws it from there. This is for one that needs an
 * account, a fundraiser's for instance: its record says whether there is a
 * picture for this reader, and brings a link to it.
 *
 * An hour's `staleTime`: an asset's variants are derived once and do not change
 * under a reader. So a list asks once for each picture, and a row that comes
 * back within minutes has the same address, whose picture the phone still holds.
 * The link in the record is signed for fifteen minutes only. Hand it to
 * `ReaderPhoto`, which asks for another when this one no longer opens.
 */
export function useMediaAsset(mediaId: string | null | undefined): {
  asset: MediaAsset | null;
  /** The best renderable URL, or null. Never a storage key or a provider URL. */
  url: string | null;
  isLoading: boolean;
  /** The server answered that it has no such picture for this reader. A read that failed is not that answer. */
  isGone: boolean;
} {
  const query = useQuery({
    queryKey: ['media', 'asset', mediaId ?? null],
    queryFn: () => fetchMediaAsset(mediaId as string),
    enabled: Boolean(mediaId),
    staleTime: 60 * 60 * 1000,
    // A missing asset is final: the reference is dangling and a retry cannot
    // undangle it.
    retry: (failureCount, cause) => {
      const status = (cause as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 403) return false;
      return failureCount < 1;
    },
  });

  const asset = query.data ?? null;

  return {
    asset,
    url: asset?.url ?? asset?.thumbnailUrl ?? null,
    isLoading: query.isLoading,
    isGone: query.isError && readOutcome(query.error) === 'gone',
  };
}

/**
 * A picker result, as the upload pipeline wants it.
 *
 * One place rather than at each picker, because `expo-image-picker` populates
 * `fileName` and `mimeType` on some platforms and not others, and a screen that
 * handles that itself handles it slightly differently from the next screen.
 */
export function toLocalFile(asset: {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
}): LocalFile {
  // The URI's last segment is a better name than a constant: it usually carries
  // the extension, which is what `guessMimeType` reads.
  const fromUri = asset.uri.split('/').pop()?.split('?')[0] ?? 'upload.jpg';
  const name = asset.fileName?.trim() || fromUri;

  return {
    uri: asset.uri,
    name,
    mimeType: asset.mimeType?.trim() || guessMimeType(name),
    sizeBytes: asset.fileSize ?? null,
  };
}

/**
 * A sentence a member can act on.
 *
 * The platform's problem envelope carries `detail`, and where it does that is
 * the message worth showing — the server knows whether the file was too large,
 * the wrong type or refused by a scanner, and each needs a different next step
 * from the member.
 */
function messageFor(cause: unknown): string {
  const detail = (cause as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim().length > 0) return detail;

  // **The transport already knew, and this used to throw it away.**
  //
  // `uploadOverXhr` reports a timeout, an unreachable host and a status code
  // separately, each as an `Error` carrying `response.status`. None of those
  // carries a platform problem envelope, so every one of them fell through to
  // "Please try again" — which, on the failure that actually happens, invites
  // the member to send the same bytes over the same connection and watch it
  // fail again at the same speed.
  //
  // Status 0 is this client giving up rather than the platform refusing: the
  // request never completed, so there is nothing to retry *differently* unless
  // the member is told what to change.
  const status = (cause as { response?: { status?: number } })?.response?.status;

  if (status === 0) {
    return 'The upload stopped before it finished, usually a slow or dropped connection. A smaller photo, or Wi-Fi, will get through where this did not.';
  }

  // 413 is the platform's own size limit; 408 is Kestrel giving up on a body
  // arriving too slowly to be worth holding a socket for. Both are about size
  // against speed, and neither is helped by repeating the attempt unchanged.
  if (status === 413) {
    return 'That photo is too large to upload. Please choose a smaller one.';
  }

  if (status === 408) {
    return 'The upload was too slow to finish. A smaller photo, or a stronger connection, will get through.';
  }

  return 'That file could not be uploaded. Please try again.';
}

// ── A listing's photographs ──────────────────────────────────────────────────

/** What a listing's gallery can say: it has none, they are coming, here they are, or they did not load. */
export type SignedPhotosState = 'none' | 'loading' | 'shown' | 'failed';

type Minted = { url: string } | { missing: 'gone' | 'unanswered' };

/**
 * A listing's photographs as links a phone can load, and which of four things
 * its gallery can truthfully say about them.
 *
 * A home's page and an item's page each minted one signed link per photograph
 * and dropped any that failed, so a page whose links all failed said "No photos
 * of this property" about a home with three (13 Dec 2026, a release build just
 * after sign-in). Only a 404 or a 410 says a photograph is gone (`readOutcome`).
 * Anything else is unknown: the gallery says the photos did not load and offers
 * to try again. While the links are minted it says so; it used to say "No
 * photos" for that moment too.
 *
 * Minted again when the photographs change, on `retry`, and when `renewal`
 * changes. A screen passes its pull-to-refresh count, because links expire
 * (`signedUrlLifetimeSeconds`); a listing merely re-read keeps its links. While
 * the same photographs are minted again, the ones on screen stay there, and a
 * photograph whose new link goes unanswered keeps the one it had. Held
 * here and nowhere else: a stored signed link is a credential with an expiry
 * nobody watches (`media-api.ts`).
 */
export function useSignedPhotos(
  mediaIds: readonly string[],
  renewal?: unknown
): {
  uris: string[];
  state: SignedPhotosState;
  retry: () => void;
} {
  const key = mediaIds.join('\n');
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    attempt: number;
    renewal: unknown;
    /** One per photograph, in `key`'s order: its link, or null where it has none. */
    links: (string | null)[];
    uris: string[];
    state: Exclude<SignedPhotosState, 'loading'>;
  } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;

    void Promise.all(
      key.split('\n').map(async (mediaId): Promise<Minted> => {
        try {
          const signed = await createSignedUrl(mediaId);
          // Answered, but with no link in it: not an absence the platform stated.
          return typeof signed?.url === 'string' && signed.url ? { url: signed.url } : { missing: 'unanswered' };
        } catch (cause) {
          return { missing: readOutcome(cause) === 'gone' ? 'gone' : 'unanswered' };
        }
      })
    ).then((minted) => {
      if (cancelled) return;
      const unanswered = minted.some((result) => 'missing' in result && result.missing === 'unanswered');
      setSettled((previous) => {
        // A renewal left unanswered keeps the link that was showing: that photograph loaded, and nothing said it
        // is gone. If the link has lapsed since, `ListingPhoto` says so for that photograph alone.
        const showing = previous?.key === key ? previous.links : [];
        const links = minted.map((result, index) =>
          'url' in result ? result.url : result.missing === 'unanswered' ? (showing[index] ?? null) : null
        );
        const uris = links.filter((uri): uri is string => uri !== null);
        return { key, attempt, renewal, links, uris, state: uris.length > 0 ? 'shown' : unanswered ? 'failed' : 'none' };
      });
    });

    return () => {
      cancelled = true;
    };
  }, [key, attempt, renewal]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  if (!key) return { uris: [], state: 'none', retry };
  if (settled?.key === key) {
    if (settled.attempt === attempt && Object.is(settled.renewal, renewal)) {
      return { uris: settled.uris, state: settled.state, retry };
    }
    // The same photographs, minted again: what is on screen stays until the new links arrive.
    if (settled.state === 'shown') return { uris: settled.uris, state: 'shown', retry };
  }
  return { uris: [], state: 'loading', retry };
}
