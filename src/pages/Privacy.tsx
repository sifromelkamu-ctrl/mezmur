import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const LAST_UPDATED = "November 28, 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="text-base font-bold text-fg mb-2">{title}</h2>
      <div className="text-sm text-fg-muted leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

// Public, unauthenticated page — reachable from Settings and as a standalone
// URL (https://mezmur-nu.vercel.app/#/privacy) for the App Store Connect
// privacy policy link and for anyone to read without installing the app.
// Describes what this app actually does with data, not generic boilerplate
// — see each section for the real mechanism (localStorage-only listening
// history, Stripe-only payment handling, no analytics/ad SDKs, etc.).
export default function Privacy() {
  const navigate = useNavigate();
  return (
    <div className="px-6 py-6 max-w-2xl mx-auto pb-24">
      <div className="flex items-center gap-3 mb-2">
        <button
          onClick={() => navigate("/settings")}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-hover transition-colors -ml-1.5 shrink-0"
          aria-label="Back"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate">Privacy Policy</h1>
          <p className="text-sm text-fg-muted mt-0.5">Last updated {LAST_UPDATED}</p>
        </div>
      </div>

      <div className="mt-6">
        <p className="text-sm text-fg-muted leading-relaxed mb-6">
          Mezmur ("we," "us," "our") provides an Ethiopian gospel and Christian music streaming app and website. This
          policy explains what information we collect and how we use it.
        </p>

        <Section title="Information you provide">
          <p>
            When you create an account: an email address or phone number, and optionally a username, display name,
            profile photo, short bio, and country — all editable or removable any time in Settings.
          </p>
          <p>Any message you send us through Contact Us, or a song submission you choose to send for review.</p>
        </Section>

        <Section title="Information collected automatically">
          <p>Basic account activity: when your account was created and when you last logged in.</p>
          <p>
            Aggregate play counts for songs, used to power catalog-wide rankings like trending and popular — not tied
            to your personal profile or visible to other users.
          </p>
          <p>
            If you turn on notifications: a push-notification subscription (a device identifier, not readable
            content) used only to deliver the daily verse and "Picked for You" notifications you opted into. You can
            turn this off any time in Settings.
          </p>
        </Section>

        <Section title="Information that stays on your device only">
          <p>
            Your personal listening history — recently played songs, playback position, favorites — is stored locally
            in your browser or app storage and is never sent to or stored on our servers. Reinstalling the app or
            switching devices does not carry this history over, because we never had a copy of it to restore.
          </p>
        </Section>

        <Section title="Payment information">
          <p>
            Subscriptions are processed entirely by Stripe. We store your subscription status and a reference ID so
            the app knows your access level — we never see or store your card number; that's handled by Stripe under{" "}
            <a
              href="https://stripe.com/privacy"
              target="_blank"
              rel="noreferrer"
              className="underline text-fg"
            >
              Stripe's own privacy policy
            </a>
            .
          </p>
        </Section>

        <Section title="What we don't do">
          <p>We don't use third-party advertising networks or analytics/tracking SDKs.</p>
          <p>We don't access your camera, microphone, or precise location.</p>
          <p>We don't sell your personal information to anyone.</p>
        </Section>

        <Section title="Who we share information with">
          <p>Only the service providers that make the app work, none of whom may use your data for their own purposes:</p>
          <p>Supabase (account authentication and database hosting), Render (application hosting), Cloudflare (media storage and delivery), and Stripe (payment processing).</p>
        </Section>

        <Section title="Your choices">
          <p>Update or remove your profile information any time in Settings.</p>
          <p>Turn push notifications off any time in Settings.</p>
          <p>
            Permanently delete your account — including your profile, playlists, and any active subscription — from
            Settings → Delete Account. This takes effect immediately and can't be undone.
          </p>
        </Section>

        <Section title="Children's privacy">
          <p>Mezmur is not directed at children under 13, and we don't knowingly collect information from them.</p>
        </Section>

        <Section title="Changes to this policy">
          <p>If this policy changes, we'll update the date at the top of this page.</p>
        </Section>

        <Section title="Contact us">
          <p>
            Questions about this policy or your data — reach us through the app's{" "}
            <button onClick={() => navigate("/contact")} className="underline text-fg">
              Contact Us
            </button>{" "}
            page.
          </p>
        </Section>
      </div>
    </div>
  );
}
