import { Lock } from "lucide-react";
import { useNavigate } from "react-router-dom";

// Full-screen, no dismiss, no X, no click-outside — unlike
// PreviewPaywallModal (which only caps playback and can be closed to keep
// browsing), this replaces the entire app once an anonymous visitor's
// on-device 3-day window runs out (see lib/anonymousTrial.ts). The only way
// forward is the button below, straight to /auth — App.tsx exempts that
// route (and a short allowlist of public pages: Privacy, Terms, Contact)
// from this gate so there's always a way to actually sign up.
export default function AccountRequiredGate() {
  const navigate = useNavigate();
  return (
    <div className="h-dvh w-screen flex flex-col items-center justify-center bg-base px-6 text-center">
      <span
        className="w-16 h-16 rounded-full flex items-center justify-center mb-5"
        style={{ background: "color-mix(in oklab, var(--color-gold) 22%, transparent)" }}
      >
        <Lock size={26} style={{ color: "var(--color-gold)" }} />
      </span>
      <h1 className="text-xl font-bold text-fg mb-2">Create a free account to continue</h1>
      <p className="text-sm text-fg-muted max-w-xs mb-7">
        Your 3 days of full access without an account have ended. Sign up free for a 4-month trial — every song, no
        limits.
      </p>
      <button
        onClick={() => navigate("/auth")}
        className="w-full max-w-xs py-3.5 rounded-full font-bold text-sm text-black transition-transform active:scale-95"
        style={{ background: "var(--color-gold)" }}
      >
        Create free account
      </button>
      <button onClick={() => navigate("/auth")} className="mt-3 text-sm font-semibold text-fg-muted hover:text-fg transition-colors">
        I already have an account
      </button>
    </div>
  );
}
