// Community Life hooks: who runs an event. ./index.ts is the overview of the whole module.

import { useAuthStore } from '@/store/auth';
import { useOrganizationCapabilities } from './organizations';

/** What an event, a series and the form that edits one all say of who organises them. */
interface Organised {
  organizerUserId?: string | null;
  organizationId?: string | null;
}

/**
 * Whether the reader runs an event, by the rule the server holds every change to: they organise it
 * themselves, or their role in the organisation behind it covers events.
 *
 * The server sends no such flag with an event, so each screen had its own idea of it. One date of a
 * series offered "Cancel just this date" to every visitor, or to nobody (22 Dec 2026).
 *
 * This decides what is drawn. The server decides again on every change.
 */
export function useEventOrganiser(event: Organised | null | undefined) {
  const readerId = useAuthStore((state) => state.user?.userId ?? null);
  const isOrganiser = readerId !== null && event?.organizerUserId === readerId;

  // Asked only where the answer matters: nobody signed out runs anything, and an organiser needs
  // no role.
  const organizationId = readerId !== null && !isOrganiser ? event?.organizationId : null;
  const role = useOrganizationCapabilities(organizationId ?? undefined);

  return {
    /** They are the person who organises it, so there is nobody else to write to or to pay. */
    isOrganiser,
    /** They may change it, as its organiser or as a colleague whose role covers events. */
    canManage: isOrganiser || role.capabilities.canManageEvents,
    isLoading: role.isLoading,
    /** Their role was not read, so nothing says that they may not change it. */
    isUnanswered: role.isUnanswered,
    checkAgain: role.refetch,
  };
}
