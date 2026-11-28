import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

// Every call site wraps itself so a haptics failure (web build with no
// native bridge, an unsupported Android OEM skin, whatever) never throws
// into the interaction it's attached to — tapping Like must never break
// just because the taptic engine didn't fire. Capacitor's own web
// implementation of this plugin already no-ops safely, but Android in
// particular has real devices where the underlying call can still reject.

// A light tap — toggles (like/favorite, bookmark), selecting a tab.
export function hapticTap() {
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

// A touch firmer than hapticTap — starting/stopping playback, a more
// deliberate action than a simple toggle.
export function hapticImpact() {
  Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
}

// Distinct from both impacts above — confirms something succeeded (a share
// completed, a copy landed) rather than just registering a touch.
export function hapticSuccess() {
  Haptics.notification({ type: NotificationType.Success }).catch(() => {});
}
