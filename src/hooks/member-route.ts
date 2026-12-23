import { memberRouteDecision, type MemberRouteDecision } from '@/lib/platform/member-route';
import { useAuthStore } from '@/store/auth';

/** {@link memberRouteDecision} for whoever holds the phone now. */
export function useMemberRouteDecision(): MemberRouteDecision {
  return useAuthStore((state) =>
    memberRouteDecision({
      status: state.status,
      isAuthenticated: state.isAuthenticated,
      isExploringLimited: state.isExploringLimited,
      accountState: state.user?.accountState,
    })
  );
}
