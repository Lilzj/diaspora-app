// Automation hooks: "Use my location while the app is open". ./index.ts is the overview of the whole module.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { presencePorts } from '@/hooks/presence';
import { askAndSwitchPresenceOn } from '@/lib/automation/arrival-presence';
import { offlineError } from '@/lib/automation/errors';
import { isOnlineNow } from '@/lib/platform/connectivity';
import { sendNow } from './shared';

/**
 * The switch by itself, for a button. It throws what went wrong, which a save does not
 * (`useSwitchPresenceOn`): the automation is saved either way, and here there is nothing else.
 */
export function usePresenceSwitch() {
  const queryClient = useQueryClient();

  return useMutation({
    ...sendNow,
    mutationFn: async () => {
      // Before the phone asks its question: with no connection the answer would change nothing.
      if (!isOnlineNow()) throw offlineError('Using your location');
      return askAndSwitchPresenceOn(presencePorts(queryClient));
    },
  });
}
