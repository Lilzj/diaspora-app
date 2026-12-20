// ─────────────────────────────────────────────────────────────────────────────
// `/settings/language` — kept as a route, sending the member to Settings
//
// The language setting is hidden until the app has translations (20 Dec 2026,
// the owner's decision). It offered nine languages, but no screen had strings
// in any of them and the choice was kept only while the picker was open, so
// picking French changed nothing.
//
// The path stays because it is a real route: it shipped, it can be in a
// member's history, and `lib/notification-routes.ts` allows deep links under
// `/settings`. Deleting the file would turn those into an unmatched route, so
// it replaces itself with Settings. The picker and the list of languages are in
// git history for when translations exist.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect } from 'react';
import { router } from 'expo-router';

export default function LanguageSettingsRoute() {
  useEffect(() => {
    router.replace('/settings');
  }, []);

  return null;
}
