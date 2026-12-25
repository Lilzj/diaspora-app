// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — where a member lands after signing in
//
// ── Why this is a module and not two copies ─────────────────────────────────
//
// The one-time code screen worked this out inline. When sign-in moved to an
// email address and a password there were suddenly two screens that had to make
// the same decision, and a second copy of a rule about *what a member is allowed
// to see* is exactly the kind of duplicate that drifts silently: one screen
// starts sending unverified members to a gated tab and nothing fails, because
// both branches are plausible.
//
// ── What was wrong with it until 18 Nov 2026 (FBL-003) ──────────────────────
//
// Avoiding the second copy was the right instinct and it was applied to the
// wrong thing. The decision lived in one module — and that module held a second
// copy of something else: a set of access states, which is the client's
// vocabulary, compared against `access.accessState`, which is the server's.
//
// The server's `AccessState` has nine values; the set held eight, and three of
// them matched only because the two vocabularies happen to spell those three
// the same way. `DiasporaVerificationPending`, `VerificationRejected`,
// `RequiresMoreInformation`, `Restricted` and `AppealPending` are words this
// client invented and no server has ever sent. The five states the server
// *does* send that are not in the set — `RegistrationStarted`,
// `PhoneVerificationPending`, `VerificationPending`, `Locked`, `Disabled` —
// therefore routed to `/(tabs)`.
//
// Nothing failed, for the usual reason: the root layout redirects a member
// whose *translated* state is gated, so `VerificationPending` and `Locked`
// reached the tabs and were pulled back out. The redundancy hid the defect and
// was never declared as load-bearing. `PhoneVerificationPending` is not on the
// layout's list and the backend's `AllowsAuthentication` lets it sign in, so
// that one stayed.
//
// The fix is not a longer set. It is to translate once — `lib/access-state.ts`
// is where the two vocabularies meet, and now it is the only place.
// ─────────────────────────────────────────────────────────────────────────────

import { requiresAccessGateway } from '@/lib/domain/access-state';
import type { AccessDecision } from '@/types/auth';

/**
 * Where a member lands after a successful sign-in: the tabs, or the access gateway.
 *
 * ── The state decides, and not `access.destination` ─────────────────────────
 *
 * The server sends a `destination` as well. It is not an address: it is one
 * fixed name for each access state (`FullApplication`, `SuspensionScreen` and
 * seven more), so it says nothing that the state does not.
 *
 * Until 25 Dec 2026 one that began with a slash was followed all the same, in
 * case a server ever sent an address. Whether the app had a screen there was
 * left to the callers, who counted on `router.replace` to throw if it had none.
 * It never does. The member would have signed in to "This page is not available".
 *
 * Both answers are screens this app has, so a caller has nothing to catch.
 */
export function routeForAccess(
  access: AccessDecision | null | undefined
): '/access-gateway' | '/(tabs)' {
  return requiresAccessGateway(access?.accessState) ? '/access-gateway' : '/(tabs)';
}
