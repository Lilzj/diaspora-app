// Expo Router's hook for links arriving from the system (App Links, deep links).
// Maps the API host's https links onto real screens; see `lib/app-links.ts`.
//
// It must never throw: a crash here happens before any screen exists to show an
// error, so a link the rewrite cannot read goes through unchanged.

import { invitationCodeIn, rewriteAppLink } from '@/lib/platform/app-links';
import { useKeptInvitation } from '@/store/kept-invitation';

/** Null leaves a running app where it is. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    // Kept, not navigated to. Whoever tapped it may have to sign in or register first, and
    // `KeptInvitationOpener` opens it once they are in.
    const code = invitationCodeIn(path);
    if (code) {
      useKeptInvitation.getState().keep(code);
      return initial ? '/' : null;
    }

    return rewriteAppLink(path);
  } catch {
    return path;
  }
}
