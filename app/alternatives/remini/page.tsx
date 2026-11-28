import { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { FinalCta } from "@/components/layout/final-cta";
import { PageContainer } from "@/components/layout/page-container";
import { faqPageJsonLd, breadcrumbJsonLd } from "@/lib/seo/metadata-helpers";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { ComparisonTable } from "@/components/competitor/comparison-table";
import { competitors } from "@/lib/competitors/data";
import type { FAQItem } from "@/lib/seo/faq-data";

const Header = dynamic(
  () => import("@/components/header").then((m) => m.Header),
  { ssr: true },
);
const Footer = dynamic(
  () => import("@/components/footer").then((m) => m.Footer),
  { ssr: true },
);

export const metadata: Metadata = pageMetadata({
  path: "/alternatives/remini",
  title: "Remini Alternative for Photo Restoration (No Subscription)",
  description:
    "Looking for a Remini alternative? Compare Magic Memory vs Remini: pricing, platform, privacy, and restoration quality. Magic Memory is web-based with one-time credits.",
  social: {
    title: "Remini Alternative — Magic Memory vs Remini",
    description:
      "Magic Memory vs Remini comparison. One-time credits vs a recurring subscription.",
    imageAlt: "Remini Alternative",
  },
});

const remini = competitors.remini;

const faqs: FAQItem[] = [
  {
    question: "Is Magic Memory better than Remini?",
    answer:
      "It depends on your needs. Magic Memory is better if you want web access (no app download required), prefer one-time payment over a subscription, and want your photos not kept after processing. Remini is better if you want a phone app with additional editing features.",
  },
  {
    question: "Does Magic Memory work on mobile without an app?",
    answer:
      "Yes. Magic Memory is a web app that works in any mobile browser — no app download required. Open your browser on your phone, go to the site, and upload directly from your camera roll. It works on iOS and Android without any installation.",
  },
  {
    question: "What does Remini cost compared to Magic Memory?",
    answer:
      "Remini is a recurring in-app subscription with weekly, monthly and yearly options. Magic Memory charges €9.99–€29.99 for one-time credit packages that never expire. For occasional users who restore a few photos per month, Magic Memory is significantly cheaper. For daily heavy use, compare the per-photo cost.",
  },
  {
    question: "Does Magic Memory store my photos?",
    answer:
      "No. Magic Memory does not store your photos after processing. Your original and restored photos are available in your account history but are not retained indefinitely. This is different from Remini, which stores photos in cloud accounts.",
  },
  {
    question: "Can I try Magic Memory before paying?",
    answer:
      "No. Magic Memory has no free tier: sign in with Google, buy a one-time credit pack (from €9.99 for 20 restorations) and each restoration uses one credit. A failed restoration costs no credit. There is no subscription, no commitment, and no auto-renewal.",
  },
];

export default function ReminiAlternativePage() {
  const faqJsonLd = faqPageJsonLd(faqs);
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "Alternatives", url: "/alternatives" },
    { name: "Remini Alternative", url: "/alternatives/remini" },
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <JsonLd data={[faqJsonLd, breadcrumb]} />
      <Header />
      <main className="flex-1">
        <section className="pb-24 pt-10 md:pb-32 md:pt-14">
          <PageContainer>
            <div className="max-w-4xl">
              <nav className="mb-10 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-paper/60">
                <Link href="/" className="mm-underline hover:text-paper">
                  Home
                </Link>
                <span>/</span>
                <Link
                  href="/alternatives"
                  className="mm-underline hover:text-paper"
                >
                  Alternatives
                </Link>
                <span>/</span>
                <span className="text-paper">Remini Alternative</span>
              </nav>

              <h1 className="font-serif text-balance mb-8 text-[clamp(2.5rem,5vw,4.5rem)] leading-[1] tracking-[-0.02em] text-paper">
                Looking for a Remini Alternative? Here&apos;s How Magic Memory
                Compares
              </h1>

              <p className="text-lg leading-[1.6] text-paper/70 mb-12">
                Remini is a popular AI photo enhancer, but it has real
                limitations: a recurring subscription, which is poor value for a
                few photos. Here is what Magic Memory offers as an alternative.
              </p>

              <div className="rounded-2xl border border-border bg-card p-6 mb-12">
                <h2 className="font-serif text-2xl text-paper mb-2">TL;DR</h2>
                <ul className="space-y-2 text-paper/70">
                  <li>
                    <strong className="text-paper">Magic Memory:</strong> Web
                    app, one-time credits (€9.99–€29.99), no photo storage,
                    credits never expire
                  </li>
                  <li>
                    <strong className="text-paper">Remini:</strong> Phone app
                    and web version, recurring subscription, more editing
                    features
                  </li>
                </ul>
              </div>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Why People Look for Remini Alternatives
              </h2>
              <div className="space-y-4 text-paper/70 mb-12">
                <p>
                  <strong className="text-paper">Subscription pricing:</strong>{" "}
                  Remini is a weekly, monthly or yearly subscription. For
                  someone who restores photos occasionally, this is expensive
                  relative to usage.
                </p>
              </div>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Feature Comparison
              </h2>
              <div className="mb-12">
                <ComparisonTable
                  competitorName="Remini"
                  features={remini.features}
                />
              </div>

              <div className="grid gap-6 sm:grid-cols-2 mb-12">
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-serif text-xl text-paper mb-3">
                    Who should switch to Magic Memory
                  </h3>
                  <ul className="space-y-2 text-sm text-paper/70">
                    <li>→ Users who want web access on any device</li>
                    <li>→ Occasional users who restore photos infrequently</li>
                    <li>→ People who dislike subscriptions</li>
                    <li>→ Privacy-conscious users</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-serif text-xl text-paper mb-3">
                    Who should stay with Remini
                  </h3>
                  <ul className="space-y-2 text-sm text-paper/70">
                    <li>→ Users who want a full mobile editing experience</li>
                    <li>→ People who use video enhancement features</li>
                    <li>
                      → Daily heavy users where subscription is cost-effective
                    </li>
                  </ul>
                </div>
              </div>

              <h2 className="font-serif mb-8 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Frequently Asked Questions
              </h2>
              <div className="space-y-4 mb-12">
                {faqs.map((faq, i) => (
                  <div
                    key={i}
                    className="border-b border-border pb-4 last:border-0"
                  >
                    <h3 className="font-semibold mb-2">{faq.question}</h3>
                    <p className="text-paper/70 text-sm">{faq.answer}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 text-sm text-paper/70">
                <Link
                  href="/alternatives"
                  className="mm-underline hover:text-paper"
                >
                  All Alternatives →
                </Link>
                <Link
                  href="/alternatives/myheritage"
                  className="mm-underline hover:text-paper"
                >
                  MyHeritage Alternative →
                </Link>
                <Link
                  href="/vs/remini"
                  className="mm-underline hover:text-paper"
                >
                  Full Magic Memory vs Remini →
                </Link>
              </div>
            </div>
          </PageContainer>
        </section>

        <FinalCta
          title={
            <>
              Ready to restore{" "}
              <span className="italic text-paper/55">your memories?</span>
            </>
          }
          note="One-time credit packs. Credits never expire. No subscription."
        />
      </main>
      <Footer />
    </div>
  );
}
