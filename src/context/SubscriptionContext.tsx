import { useCallback, useEffect, useState, type ReactNode } from "react";
import { subscriptionApi, type ApiSubscriptionState } from "../lib/api";
import { isAnonymousAccessExpired } from "../lib/anonymousTrial";
import { useAuth } from "./useAuth";
import { SubscriptionContext } from "./subscription-context-value";

// Wraps the full funnel the player gates playback on: 3 days of full,
// unlimited access with no account at all (see lib/anonymousTrial.ts — on
// -device only, there's no profile row to track this on without one), then
// an account is required (see App.tsx's AccountRequiredGate), then a
// 4-month free trial, then paid. One shared fetch per signed-in session
// (rather than every consumer — the paywall UI, Settings, PlayerContext —
// hitting the endpoint independently), refetched whenever the signed-in
// user changes and after a checkout/portal round-trip.
export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<ApiSubscriptionState | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setStatus(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const state = await subscriptionApi.status();
      setStatus(state);
    } catch {
      // Leave status as-is (or null) — a transient failure here shouldn't
      // suddenly cut off someone mid-playback; the next poll/refresh tries
      // again.
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Signed in: whatever the server says (real trial/subscription state).
  // Signed out: full access until the on-device 3-day window runs out —
  // not the old "30-second preview forever" behavior anonymous visitors
  // used to get.
  const hasFullAccess = user ? (status?.hasFullAccess ?? false) : !isAnonymousAccessExpired();

  return (
    <SubscriptionContext.Provider value={{ status, loading, hasFullAccess, refresh }}>
      {children}
    </SubscriptionContext.Provider>
  );
}
