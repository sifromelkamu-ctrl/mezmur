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

// Public, unauthenticated page — same reachability as Privacy.tsx. A
// starting draft covering the basics Apple expects to see disclosed for a
// subscription app (Guideline 3.1.2: price, billing period, and that it
// auto-renews); not a substitute for actual legal review before shipping a
// commercial app with paid subscriptions.
export default function Terms() {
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
          <h1 className="text-2xl font-bold truncate">Terms of Service</h1>
          <p className="text-sm text-fg-muted mt-0.5">Last updated {LAST_UPDATED}</p>
        </div>
      </div>

      <div className="mt-6">
        <p className="text-sm text-fg-muted leading-relaxed mb-6">
          These terms govern your use of the Mezmur app and website. By creating an account or using Mezmur, you agree
          to them.
        </p>

        <Section title="The service">
          <p>
            Mezmur is an Ethiopian gospel and Christian music streaming service. We may add, change, or remove content
            or features at any time.
          </p>
        </Section>

        <Section title="Your account">
          <p>You're responsible for the activity on your account and for keeping your login credentials secure.</p>
          <p>You must be able to form a binding agreement to use Mezmur (generally, be of legal age in your region).</p>
        </Section>

        <Section title="Subscriptions and billing">
          <p>
            Mezmur offers a free trial period, after which continued full access requires an active paid subscription
            at the price shown at checkout, billed on a recurring monthly basis until cancelled.
          </p>
          <p>
            Subscriptions automatically renew each billing period unless cancelled before the renewal date.
            Subscriptions are managed and billed through Stripe; you can view invoices, update payment details, or
            cancel at any time from Settings → Manage subscription.
          </p>
          <p>Cancelling stops future renewals; it does not refund amounts already charged for the current period.</p>
        </Section>

        <Section title="Content and copyright">
          <p>
            All music and media made available through Mezmur is provided under permissions or rights we hold for
            that content. If you believe something on Mezmur infringes your copyright, contact us with the details
            and we'll investigate.
          </p>
          <p>
            Content you submit to us (e.g. a song submission) must be something you have the right to share, and you
            grant us the rights needed to review, host, and — if approved — distribute it through the app.
          </p>
        </Section>

        <Section title="Acceptable use">
          <p>
            Don't use Mezmur to violate the law, infringe anyone's rights, upload harmful code, or attempt to access
            accounts or data that aren't yours.
          </p>
        </Section>

        <Section title="Termination">
          <p>
            You can delete your account at any time from Settings → Delete Account. We may suspend or terminate
            access for violations of these terms.
          </p>
        </Section>

        <Section title="Disclaimer and limitation of liability">
          <p>
            Mezmur is provided "as is," without warranties of any kind. To the extent permitted by law, we aren't
            liable for indirect, incidental, or consequential damages arising from your use of the service.
          </p>
        </Section>

        <Section title="Changes to these terms">
          <p>If these terms change, we'll update the date at the top of this page.</p>
        </Section>

        <Section title="Contact us">
          <p>
            Questions about these terms — reach us through the app's{" "}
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
