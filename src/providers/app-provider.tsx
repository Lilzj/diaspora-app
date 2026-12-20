import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { NotificationProvider } from './notification-provider';
import { PricingProvider } from './pricing-provider';
import { bindQueryOnlineManager, startConnectivityWatch, startReachabilityProbe } from '@/lib/platform/connectivity';
import { askTheApi } from '@/lib/transport/reachability';
import { queryDefaults } from './query-defaults';

/**
 * The app's query client. Its defaults, and why each is what it is, are in
 * `query-defaults.ts`: reads are sent even while the app believes it is offline
 * (held reads, 7 Dec 2026), and the financial surfaces chose the rest.
 */
import { useAuthStore } from '@/store/auth';
import { useConversationStore } from '@/store/conversation';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { destroyRealtimeClient } from '@/lib/transport/realtime';

/** The Messages store as a fresh install has it. */
const EMPTY_CONVERSATIONS = {
  conversations: [],
  unreadTotal: null,
  messages: {},
  requests: [],
  blockedUserIds: [],
  blockedUsers: [],
  searchQuery: '',
  searchResults: [],
  offlineQueue: [],
  newMessageConversationId: null,
};

const queryClient = new QueryClient({ defaultOptions: queryDefaults });

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [, setReady] = useState(false);

  // Nothing of one member survives into the next (14 Oct 2026). A sign-out
  // cleared the tokens and several stores, but not this cache, the Messages
  // store or the socket, so the next member on the same phone saw the previous
  // member's conversations for a few seconds until their own loaded. Any change
  // of member, including signing out, now starts them from empty.
  useEffect(() => {
    let previous = useAuthStore.getState().user?.userId ?? null;
    return useAuthStore.subscribe((state) => {
      const current = state.isAuthenticated ? state.user?.userId ?? null : null;
      if (current === previous) return;
      const hadMember = previous !== null;
      previous = current;
      if (!hadMember) return;
      queryClient.clear();
      useConversationStore.setState(EMPTY_CONVERSATIONS);
      ConversationHub.teardown();
      destroyRealtimeClient();
    });
  }, []);

  useEffect(() => {
    // Connectivity gates every financial mutation, so it is wired up before any
    // screen that could offer one has mounted.
    const stopWatching = startConnectivityWatch();
    const unbind = bindQueryOnlineManager();
    // Offline, ask the API every 15 s: a false "offline" otherwise lasts until a
    // screen with nothing cached happens to read (see the probe's comment).
    const stopProbing = startReachabilityProbe(askTheApi);
    setReady(true);

    return () => {
      stopWatching();
      unbind();
      stopProbing();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* The window's insets from the first frame. Without them a screen drew
          its first frame with no top inset and then jumped down (VI-062).
          Safe here because this provider mounts once: the docs warn only
          against a provider that remounts. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <NotificationProvider>
              {/* Inside the query client: pricing reads the currency catalogue
                  and the deployment's capabilities, both of which are queries. */}
              <PricingProvider>
                {children}
              </PricingProvider>
            </NotificationProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
