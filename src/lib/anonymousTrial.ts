// A visitor who never creates an account has no server-side identity at all
// (no profile row to hang a trialEndsAt on — see schema.prisma's own
// comment on that field), so "3 days before you must sign up" can only be
// tracked on-device. localStorage, not a cookie: this is read from plain
// client code, same mechanism recentlyPlayed.ts/FavoritesContext already
// use for anonymous-safe local state. Easily reset by clearing site data or
// reinstalling — an acceptable, well-understood tradeoff for a visitor with
// no account, not a security boundary.
const STORAGE_KEY = "mezmur:anon-first-seen";
const TRIAL_DAYS = 3;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;

function firstSeenAt(): number {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return Number(existing);
    const now = Date.now();
    localStorage.setItem(STORAGE_KEY, String(now));
    return now;
  } catch {
    // Storage unavailable (private browsing, blocked, ...) — treat this
    // instant as "just started" rather than throwing; the 3-day window
    // simply never completes for this visitor instead of crashing anything
    // that reads it.
    return Date.now();
  }
}

// Full, unlimited access (see SubscriptionContext's hasFullAccess) for
// anyone without an account, for their first 3 days on this device —
// after that, the app-wide gate in App.tsx requires creating an account to
// continue. Signing in at any point (even well past 3 days) always
// supersedes this entirely in favor of the real server-side trial/
// subscription status.
export function isAnonymousAccessExpired(): boolean {
  return Date.now() - firstSeenAt() >= TRIAL_MS;
}

export function anonymousDaysRemaining(): number {
  return Math.max(0, Math.ceil((TRIAL_MS - (Date.now() - firstSeenAt())) / 86_400_000));
}
