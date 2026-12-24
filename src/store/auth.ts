// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Session store (Remediation Wave A)
//
// The one place that decides whether there is a session, what it grants, and
// when it ends.
//
// ── What this replaces ───────────────────────────────────────────────────────
//
// `login(user, token)` — a pure local setter with no network call behind it.
// `app/(auth)/enable-location.tsx` called it with `userId: 'user-123'` and the
// literal string `mock_access_token`, which meant registration produced a
// client that believed it was signed in and an `Authorization` header the
// server would reject on every subsequent request.
//
// That function is gone. The only way into an authenticated state is
// {@link adoptSession}, which takes an `AuthenticationResult` — a value only
// the server can mint.
//
// ── Why `status` is a union and not a boolean ────────────────────────────────
//
// Restoring a session is asynchronous: it reads the keystore, and it may have
// to refresh. For the duration of that read, `isAuthenticated === false` was
// indistinguishable from "signed out", so the root layout redirected a
// signed-in member to the login screen on cold start. `status` distinguishes
// *not yet known* from *known to be absent*, and the layout waits for the
// former to resolve.
//
// `isAuthenticated` is kept as a derived field because forty-odd call sites
// read it, and none of them needs to care about the machine.
//
// ── Refresh is single-flight ─────────────────────────────────────────────────
//
// A screen that fires six queries on mount with an expired token would
// otherwise start six refreshes, five of which present an already-rotated
// refresh token. With rotation on (ADR-003) those five fail, and the first
// failure ends a session that was perfectly healthy. `refreshPromise` is what
// makes the six requests share one rotation.
// ─────────────────────────────────────────────────────────────────────────────

import { create } from 'zustand';
import { toAccountState } from '@/lib/domain/access-state';
import { clearActivity, hasExpired, persistActivity, readStoredActivity, recordActivity } from '@/lib/platform/inactivity';
import type { AccountState } from '@/types/trust';
import type {
  AccessDecision,
  AuthStatus,
  AuthenticationResult,
  StoredSession,
  UserProfile,
} from '@/types/auth';
import { clearIdempotencyKeys } from '@/lib/domain/idempotency';
import { clearCommunityPersistence } from '@/lib/community/persistence';
import { useCommunityContextStore } from '@/store/community-context';
import { useKeptInvitation } from '@/store/kept-invitation';
import { deactivatePushToken } from '@/lib/integrations/push-lifecycle';
import { clearPendingFlows } from '@/lib/integrations/deep-links';
import { areSimulatedFeaturesEnabled } from '@/config/gap-preview';
import { registerAuthBridge } from '@/lib/transport/apiClient';
import { isIntegrationError } from '@/lib/integrations/errors';
import {
  clearProfileCache,
  clearSession,
  sessionPersistence as readSessionPersistence,
  loadProfileCache,
  loadSession,
  saveProfileCache,
  saveSession,
  type SessionPersistence,
} from '@/lib/platform/auth-storage';
import { fetchCurrentUser, logout as logoutRequest, refreshSession } from '@/lib/api/auth-api';

/**
 * Refresh this far ahead of expiry.
 *
 * Sixty seconds covers a slow round trip plus reasonable clock skew between the
 * device and the server. Cutting it finer produces a request that was valid
 * when it was built and expired when it arrived, which reads as an intermittent
 * 401 nobody can reproduce.
 */
const EXPIRY_MARGIN_MS = 60_000;

/** The member, in the shape the application's forty-odd consumers already read. */
export interface User {
  userId: string;
  fullName: string;
  role: string;
  email?: string;
  phone?: string;
  nationality?: string;
  residenceCountry?: string;
  profilePhoto?: string;
  /** The profile photo's address, from `/auth/me`. */
  avatarUrl?: string;
  accountState: AccountState;
  /**
   * Whether the member has actually verified their phone (`UserProfileResponse.isPhoneVerified`).
   *
   * Carried because `AccessState.PhoneVerificationPending` **allows authentication** — a member can
   * be signed in and reading the account-security screen with no verified phone — and that screen
   * used to assert "✓ Configured" as a hardcoded string (FSEC-002).
   */
  isPhoneVerified: boolean;
}

interface CachedIdentity {
  user: User;
  access: AccessDecision | null;
}

interface AuthState {
  status: AuthStatus;
  /** Derived from `status`. Kept because most consumers only need the boolean. */
  isAuthenticated: boolean;
  user: User | null;
  /**
   * The server's answer to what this member may do.
   *
   * Present so `config/featureRegistry.ts` and `app/access-gateway.tsx` can stop
   * deriving it — §7 makes the backend authoritative, and this is the value that
   * makes that possible rather than aspirational.
   */
  access: AccessDecision | null;
  sessionId: string | null;
  isExploringLimited: boolean;
  /**
   * Where this device can keep the token pair, and so whether it keeps it.
   *
   * Was `isSessionStorageSecure: boolean`, set in two places and read in none
   * (FSEC-006). A boolean also could not tell `web`, which is the design, from
   * a phone whose keystore did not load, which is a refusal the member is told
   * about on the account-security screen.
   */
  sessionPersistence: SessionPersistence;

  restore: () => Promise<void>;
  adoptSession: (result: AuthenticationResult) => Promise<void>;
  signOut: (options?: { revokeAllSessions?: boolean; reason?: SignOutReason }) => Promise<void>;
  /**
   * Why the last session ended, when the member did not end it themselves.
   * The sign-in screen says so; signing in clears it.
   */
  signOutReason: SignOutReason | null;
  updateUser: (user: Partial<User>) => void;
  setAccountState: (state: AccountState) => void;
  setExploringLimited: (val: boolean) => void;
  /**
   * Asks the server for this member's current access, now. For a member waiting
   * on a decision made elsewhere — a reviewer's approval changes the account
   * on the server and nothing tells the app, so before 7 Oct 2026 an approved
   * member stayed on the gateway until their access token happened to expire,
   * or they signed out. A failure leaves everything as it was.
   *
   * `changed` is for when the server has just said that the access changed (24 Dec 2026). An answer that
   * is already on its way may be from before that, so this asks once more after it. And suspending an
   * account ends its sessions, so what comes back then is a refusal: the sign-in screen says why.
   */
  syncAccess: (options?: { changed?: boolean }) => Promise<void>;
}

// ── Module-scoped session material ───────────────────────────────────────────
//
// Tokens are held here rather than in the store's state on purpose: nothing
// renders them, a Zustand subscriber has no business being notified when one
// rotates, and keeping them out of the state tree keeps them out of any
// devtools dump or state snapshot a future debugging tool might take.

let tokens: StoredSession | null = null;
let refreshPromise: Promise<string | null> | null = null;

/**
 * Seeds the discovery context from the member's country of residence.
 *
 * ── Why the auth store is the one that does this ────────────────────────────
 *
 * `store/location.ts` cannot ask who is signed in without importing this
 * module, and this module already imports nothing from it, so the dependency
 * only runs one way if the push happens here. It is also the only place that
 * knows *when*: both routes into `authenticated` end up here, and neither the
 * location store nor any screen has an event to hang it on.
 *
 * Required because the location store no longer ships a default place. It used
 * to open on "Peckham, London" for everybody — see `UNKNOWN_LOCATION`.
 * `adoptCountry` never downgrades a location the member has already improved.
 */
function seedDiscoveryCountry(user: User | null): void {
  if (!user?.residenceCountry) return;

  // Required lazily: a static import would put the location store in this
  // module's initialisation path, and `restore()` runs before the first render.
  // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
  const { useLocationStore } = require('@/store/location') as {
    useLocationStore: { getState: () => { adoptCountry: (code: string) => void } };
  };

  useLocationStore.getState().adoptCountry(user.residenceCountry);
}

function mapUser(profile: UserProfile, access: AccessDecision | null): User {
  return {
    userId: profile.id,
    fullName: profile.fullName,
    role: profile.role,
    email: profile.email ?? undefined,
    phone: profile.phoneNumber,
    nationality: profile.nationality,
    residenceCountry: profile.countryOfResidence,
    profilePhoto: profile.avatarStorageKey ?? undefined,
    // The address, not the key: `avatarStorageKey` is a media id no image can
    // load, so every Avatar fell back to initials (UAT, 3 Nov 2026).
    avatarUrl: profile.avatarUrl ?? undefined,
    // The access decision is the authority where the two disagree: it is
    // computed for this sign-in, whereas the profile's copy is a column.
    // Translated, not cast. `as AccountState` used to assert that the backend's
    // vocabulary was this client's; it is not, and the lie meant `Verified`
    // never matched the `DiasporaVerified` the gate looks for. See
    // lib/access-state.ts.
    accountState: toAccountState(access?.accessState ?? profile.accessState),
    // Read from the profile rather than inferred from `accessState`: a member
    // can leave PhoneVerificationPending by other routes, and the account
    // security screen states this as fact to the member.
    isPhoneVerified: profile.isPhoneVerified,
  };
}

function toStoredSession(result: AuthenticationResult): StoredSession {
  return {
    accessToken: result.tokens.accessToken,
    refreshToken: result.tokens.refreshToken,
    accessTokenExpiresAt: Date.parse(result.tokens.accessTokenExpiresAt),
    refreshTokenExpiresAt: Date.parse(result.tokens.refreshTokenExpiresAt),
    sessionId: result.sessionId,
    userId: result.user.id,
  };
}

function isExpired(at: number, marginMs = 0): boolean {
  return !Number.isFinite(at) || at - marginMs <= Date.now();
}

/** A sign-out the member did not ask for. */
export type SignOutReason = 'inactivity' | 'access-changed';

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'unknown',
  isAuthenticated: false,
  user: null,
  access: null,
  sessionId: null,
  isExploringLimited: false,
  sessionPersistence: 'refused',
  signOutReason: null,

  /**
   * Restores a session from storage, refreshing it if the access token has
   * lapsed. Safe to call more than once.
   *
   * The optimistic step matters: the cached profile is applied *before* the
   * network work, so a returning member sees their own app rather than a
   * spinner. It is never trusted — the refresh below replaces the access
   * decision with the server's, and a failed refresh ends the session.
   */
  restore: async () => {
    if (get().status === 'restoring') return;
    let markRead!: () => void;
    keystoreRead = new Promise<void>((resolve) => {
      markRead = resolve;
    });
    set({ status: 'restoring', sessionPersistence: readSessionPersistence() });

    let stored: StoredSession | null;
    try {
      stored = await loadSession();
      tokens = stored && !isExpired(stored.refreshTokenExpiresAt) ? stored : null;
    } finally {
      // Released as soon as `tokens` says what storage holds, not when the whole
      // restore ends: the restore fetches the profile through `apiClient`, and a
      // request waiting on the full restore would wait on itself.
      markRead();
    }

    if (!stored || isExpired(stored.refreshTokenExpiresAt)) {
      // Nothing to restore, or the refresh token itself has expired. The second
      // case is a real ending: there is no credential left that can mint another.
      if (stored) await clearSession();
      await clearProfileCache();
      deleteDownloadedData();
      tokens = null;
      set({ status: 'unauthenticated', isAuthenticated: false, user: null, access: null, sessionId: null });
      return;
    }

    tokens = stored;

    // Thirty minutes without a touch ends the session (13 Oct 2026). Checked here
    // as well as by the running app, because the commonest case is a phone that
    // closed the app hours ago: there is no running app to notice.
    if (hasExpired(await readStoredActivity())) {
      await get().signOut({ reason: 'inactivity' });
      return;
    }

    const cached = await loadProfileCache<CachedIdentity>();
    if (cached?.user) {
      set({
        status: 'authenticated',
        isAuthenticated: true,
        user: cached.user,
        access: cached.access ?? null,
        sessionId: stored.sessionId,
      });
      seedDiscoveryCountry(cached.user);
    }

    if (isExpired(stored.accessTokenExpiresAt, EXPIRY_MARGIN_MS)) {
      const token = await runRefresh();
      if (!token) return; // `runRefresh` has already ended the session.
    }

    // A restored session with no cached profile has tokens and no identity. The
    // profile read is what completes it, and a failure here is deliberately not
    // fatal: the tokens are valid, and a member on a bad connection should not
    // be signed out by a profile fetch.
    if (!get().user) {
      try {
        const profile = await fetchCurrentUser();
        const user = mapUser(profile, get().access);
        set({
          status: 'authenticated',
          isAuthenticated: true,
          user,
          sessionId: stored.sessionId,
        });
        seedDiscoveryCountry(user);
        void saveProfileCache({ user, access: get().access } satisfies CachedIdentity);
      } catch {
        set({ status: 'authenticated', isAuthenticated: true, sessionId: stored.sessionId });
      }
    } else {
      set({ status: 'authenticated', isAuthenticated: true, sessionId: stored.sessionId });
    }
  },

  /**
   * Accepts a server-issued session. The only route into `authenticated`.
   *
   * Persistence is awaited rather than fired and forgotten: a session the app
   * reports as established but has not written is a session the next launch
   * loses, and that failure is invisible until somebody restarts the app.
   */
  adoptSession: async (result) => {
    const stored = toStoredSession(result);
    tokens = stored;

    const user = mapUser(result.user, result.access);

    await saveSession(stored);
    await saveProfileCache({ user, access: result.access } satisfies CachedIdentity);

    set({
      status: 'authenticated',
      isAuthenticated: true,
      user,
      access: result.access,
      sessionId: result.sessionId,
      isExploringLimited: false,
      sessionPersistence: readSessionPersistence(),
    });

    seedDiscoveryCountry(user);

    // Signing in is activity: the 30 minutes start now, not from whenever a
    // previous member last touched this phone.
    recordActivity();
    void persistActivity();
    set({ signOutReason: null });
  },

  /**
   * Ends the session on the server and on the device.
   *
   * **Order is load-bearing, and it is the same reasoning the previous
   * implementation had for its push-token call — now applied to the two
   * network calls that were missing.** `POST /auth/logout` and
   * `DELETE /notifications/devices/{id}` are both authenticated, so they need
   * the token this function is about to discard. Clearing first would send two
   * unauthenticated requests that 401, leaving the server session alive and the
   * device still registered — which means the next member to sign in on this
   * phone receives the previous member's notifications on their lock screen.
   *
   * Neither call may block the sign-out. A member on a shared device needs to
   * be able to leave whatever the network is doing.
   */
  signOut: async (options) => {
    void deactivatePushToken();

    if (tokens) {
      try {
        await logoutRequest({ revokeAllSessions: options?.revokeAllSessions ?? false });
      } catch {
        // The server session may outlive this attempt. The local session must
        // not: an unreachable API is not a reason to keep somebody signed in.
      }
    }

    const userId = get().user?.userId;
    if (userId) void clearPendingFlows(userId);

    // Financial idempotency keys are scoped to the person who created them. A
    // key left in storage would let the next member on this device resume — or
    // be refused as a duplicate of — an operation that was never theirs.
    void clearIdempotencyKeys();

    // Frontend Phase 13, §41/§45. The active community, the recently-visited
    // list and the community display preferences all describe the person who
    // was signed in. Left on a shared device they would show the next member
    // somebody else's community selection — and on this platform a community
    // selection can imply nationality, immigration situation or religion.
    void clearCommunityPersistence();
    useCommunityContextStore.getState().reset();

    // An invitation they tapped and never got to open is not for whoever signs in next. Signed out
    // for being idle, they are the one expected back.
    if (options?.reason !== 'inactivity') useKeptInvitation.getState().forget();

    // Frontend Phase 18, §58/§59. A member's automation rules are personal — a
    // saved housing search states a budget and a neighbourhood. The TanStack
    // cache is keyed per member so the wrong entry cannot be *found*, but the
    // development adapter's own store is not.
    //
    // Required, not imported: the adapter's fixture module is development data
    // and exists to be cleared only where the adapter can run. A static import
    // put it in every production bundle (gap inventory, 20 Oct 2026).
    if (areSimulatedFeaturesEnabled()) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/mocks/automation-gap-data') as { resetAutomationState: () => void })
        .resetAutomationState();
    }

    deleteDownloadedData();

    tokens = null;
    refreshPromise = null;
    await clearSession();
    await clearProfileCache();
    await clearActivity();

    set({
      status: 'unauthenticated',
      isAuthenticated: false,
      user: null,
      access: null,
      sessionId: null,
      isExploringLimited: false,
      signOutReason: options?.reason ?? null,
    });
  },

  updateUser: (updatedUser) =>
    set((state) => {
      const user = state.user ? { ...state.user, ...updatedUser } : null;
      if (user) void saveProfileCache({ user, access: state.access } satisfies CachedIdentity);
      return { user };
    }),

  setAccountState: (accountState) =>
    set((state) => {
      const user = state.user ? { ...state.user, accountState } : null;
      if (user) void saveProfileCache({ user, access: state.access } satisfies CachedIdentity);
      return { user };
    }),

  setExploringLimited: (val) => set({ isExploringLimited: val }),

  syncAccess: async ({ changed = false } = {}) => {
    if (!tokens || !get().isAuthenticated) return;
    if (changed && refreshPromise) await refreshPromise;
    // The refresh response carries the access decision computed for this
    // moment, and `runRefresh` applies it. Single-flight, so a burst of callers
    // spends one refresh token.
    if (get().isAuthenticated) await runRefresh();
    if (changed && !get().isAuthenticated) set({ signOutReason: 'access-changed' });
  },
}));

/**
 * Rotates the token pair. Single-flight.
 *
 * Every caller in a burst awaits the same promise, so one rotation happens and
 * one refresh token is spent. Returns the new access token, or null when the
 * session is genuinely over — in which case it has already been ended locally,
 * so a caller never has to decide that for itself.
 */
/**
 * Whether the server actually refused the refresh, as against never answering.
 *
 * `refreshSession` maps a 401 on the refresh route to `InvalidRequest` (it is
 * an anonymous call, so that is the branch it takes) and a 403 to
 * `PermissionDenied`. Those two mean the credential is finished.
 * `NetworkFailure`, `BackendUnavailable`, `RateLimited` and anything
 * unrecognised mean the question was never answered, and an unanswered
 * question is not a no.
 *
 * Unrecognised failures are treated as *not* refusals on purpose: the wrong
 * guess in that direction costs one failed request, and in the other costs
 * somebody their session.
 *
 * Exported so the decision can be tested on its own, in the same spirit as
 * `__setSessionForTests`. Nothing outside this module needs it.
 */
export function isRefusal(cause: unknown): boolean {
  return (
    isIntegrationError(cause) &&
    (cause.kind === 'InvalidRequest' ||
      cause.kind === 'PermissionDenied' ||
      cause.kind === 'AuthenticationRequired' ||
      cause.kind === 'ExpiredCredential')
  );
}

async function runRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const current = tokens;
  if (!current || isExpired(current.refreshTokenExpiresAt)) {
    await endSessionLocally();
    return null;
  }

  useAuthStore.setState({ status: 'refreshing' });

  refreshPromise = (async () => {
    try {
      const result = await refreshSession(current.refreshToken);
      const stored = toStoredSession(result);
      tokens = stored;

      const user = mapUser(result.user, result.access);
      await saveSession(stored);
      await saveProfileCache({ user, access: result.access } satisfies CachedIdentity);

      useAuthStore.setState({
        status: 'authenticated',
        isAuthenticated: true,
        user,
        access: result.access,
        sessionId: result.sessionId,
      });

      return stored.accessToken;
    } catch (cause) {
      if (isRefusal(cause)) {
        // A refused refresh is the end of the session. It is not retried: the
        // refresh token has either expired or been rotated away, and neither
        // improves by asking again.
        await endSessionLocally();
        return null;
      }

      // **A request that never arrived is not a revoked session.**
      //
      // This used to be a bare `catch`, so *any* failure signed the member out
      // and deleted their stored session: no signal, aeroplane mode, a tunnel,
      // a 500, a timeout. On a phone on a mobile network — which is most of
      // this application's use — a blip that happened to coincide with a
      // token refresh made somebody type their password again. It was observed
      // twice in one sitting on an emulator whose network dropped for a
      // second.
      //
      // The session is kept. If the token really is dead, the next request
      // gets a 401, comes back through here, and *that* refusal ends it
      // properly — so the cost of being wrong in this direction is one
      // failed request, and the cost of being wrong in the other is a
      // member locked out of an account that was never in question.
      useAuthStore.setState({
        status: 'authenticated',
        isAuthenticated: true,
      });

      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Deletes a download of the member's data from this phone. It holds everything they
 * wrote, and the next person to sign in here may be somebody else.
 *
 * Every way a session ends calls this, not only signing out. The library is loaded
 * inside the `try` because a missing native module throws as it loads, and a session
 * has to end whatever becomes of the file.
 */
function deleteDownloadedData(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/lib/platform/data-file') as { deleteDataFile: () => void }).deleteDataFile();
  } catch {
    // The folder is private to this app, and the next download replaces what is in it.
  }
}

/**
 * Ends the session without calling the server.
 *
 * Used when the server has already told us the session is over. Calling
 * `signOut` here would post a logout with a credential the server has just
 * refused, and would recurse through the same refusal.
 */
async function endSessionLocally(): Promise<void> {
  tokens = null;
  refreshPromise = null;
  await clearSession();
  await clearProfileCache();
  deleteDownloadedData();
  useAuthStore.setState({
    status: 'unauthenticated',
    isAuthenticated: false,
    user: null,
    access: null,
    sessionId: null,
  });
}

// ── The bridge into the HTTP client ──────────────────────────────────────────
//
// Registered at module load. `apiClient` imports nothing from this tree, so the
// direction of the dependency is unambiguous: the session layer knows about the
// transport, and the transport knows about an interface.

/**
 * Resolves once `tokens` reflects what the keystore holds.
 *
 * Added 5 Oct 2026. The root layout starts `restore()` from an effect, and React
 * runs a child's effects before its parent's, so a screen opened cold from a
 * link fired its first request while `tokens` was still null. The request went
 * out without a token, and a private draft answered 404 to its own organiser:
 * "That event does not exist". Nothing retried, because a 404 is not a 401.
 */
let keystoreRead: Promise<void> | null = null;

async function untilKeystoreRead(): Promise<void> {
  if (tokens) return;
  if (!keystoreRead && useAuthStore.getState().status === 'unknown') {
    // Nobody has started the restore yet. Starting it here is harmless: the
    // layout's own call then finds it `restoring` and returns.
    void useAuthStore.getState().restore();
  }
  if (keystoreRead) await keystoreRead;
}

registerAuthBridge({
  getAccessToken: () => tokens?.accessToken ?? null,

  ensureFreshToken: async () => {
    await untilKeystoreRead();
    if (!tokens) return null;
    if (!isExpired(tokens.accessTokenExpiresAt, EXPIRY_MARGIN_MS)) return tokens.accessToken;
    return runRefresh();
  },

  refreshAfterUnauthorized: async () => {
    if (!tokens) return null;
    return runRefresh();
  },
});

/**
 * Refreshes a lapsed access token for a member who is using the app.
 *
 * The server ends a session whose refresh token goes 30 minutes unredeemed, and
 * redeeming happens only when a request finds the 15-minute access token
 * expired. A member reading one long page touches the screen and sends nothing,
 * so without this the server would sign out somebody the app knows is active.
 * Called once a minute while the member has touched the app recently.
 */
export async function keepSessionAlive(): Promise<void> {
  if (!tokens || useAuthStore.getState().status !== 'authenticated') return;
  if (!isExpired(tokens.accessTokenExpiresAt, EXPIRY_MARGIN_MS)) return;
  await runRefresh();
}

/** Test seam. Installs a session without a server, for suites that need one. */
export function __setSessionForTests(session: StoredSession | null): void {
  tokens = session;
  refreshPromise = null;
  keystoreRead = null;
}
