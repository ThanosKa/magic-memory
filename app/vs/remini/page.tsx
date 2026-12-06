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
  path: "/vs/remini",
  title: "Remini vs Magic Memory vs MyHeritage 2026: Pricing & Quality",
  description:
    "Remini and MyHeritage sell subscriptions; Magic Memory sells one-time packs from €9.99. A 2026 side-by-side on pricing, free tiers, platform and privacy.",
  social: {
    title: "Remini vs Magic Memory vs MyHeritage 2026 — Pricing & Quality",
    description:
      "Pricing, free tiers, and platform comparison for the three most-searched AI photo restoration tools in 2026.",
    imageAlt: "Magic Memory vs Remini vs MyHeritage",
  },
});

const remini = competitors.remini;

const faqs: FAQItem[] = [
  {
    question: "Remini vs MyHeritage Photo Enhancer in 2026: which is better?",
    answer:
      "Remini is the better pick if you want a mobile app with strong daily-use enhancement features and don't mind a recurring subscription. MyHeritage Photo Enhancer is better if you already use MyHeritage for genealogy or want its Photo subscription for all its AI photo tools. Neither is the cheapest option for users who only want photo restoration — that's typically Magic Memory at €9.99 one-time for 20 credits.",
  },
  {
    question:
      "Remini vs Magic Memory: which has better photo restoration quality?",
    answer:
      "Both deliver strong face restoration results. Magic Memory uses GFPGAN, a model published in peer-reviewed research (CVPR 2021) specifically designed for face restoration. Remini uses a proprietary model. For portrait and face restoration specifically, both produce high-quality results. The meaningful differences are pricing, platform, and privacy — not raw restoration quality.",
  },
  {
    question:
      "Which is cheaper for 10–20 photos: Remini, MyHeritage, or Magic Memory?",
    answer:
      "For a handful of photos, Magic Memory usually costs least. Remini and MyHeritage both charge a recurring subscription for as long as you keep it. A user restoring 10–20 photos pays €9.99 once on Magic Memory (the 20-credit Starter pack, credits never expire); 50 photos fit in the €19.99 Growth pack.",
  },
  {
    question: "Can you use Magic Memory or Remini on iPhone?",
    answer:
      "Magic Memory works in Safari on iPhone with no app download: sign in and upload photos from your camera roll. Remini is best known as an iPhone and Android app and also has a web version at app.remini.ai. MyHeritage has a mobile app but the photo enhancer also works in the browser if you have a paid plan.",
  },
  {
    question: "Do Remini or Magic Memory have a free tier?",
    answer:
      "Magic Memory has no free tier: each restoration uses one credit from a one-time pack (from €9.99 for 20), and a failed restoration costs no credit. Remini is a free download whose US App Store listing says it contains advertising; its paid plans run from $4.99 to $9.99 a week (as of 2026-12-06), and since late November 2026 some App Store reviewers report a subscription screen when they open the app.",
  },
  {
    question: "Is Magic Memory a Remini alternative?",
    answer:
      "Yes — Magic Memory is a non-subscription, web-based alternative to Remini for AI face restoration. The differences: Magic Memory is built for the browser, Remini is best known as a phone app; Magic Memory is one-time credits that never expire, Remini is a recurring in-app subscription; Magic Memory does not keep your photos after processing.",
  },
];

export default function VsReminiPage() {
  const faqJsonLd = faqPageJsonLd(faqs);
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "Magic Memory vs Remini", url: "/vs/remini" },
  ]);

  const detailedComparison = [
    {
      category: "Pricing model",
      magicMemory: "One-time credits (€9.99–€29.99), credits never expire",
      remini:
        "In-app subscription: Pro $9.99 a week, Lite $4.99 to $7.99 a week, or $9.99 a month (US App Store, as of 2026-12-06)",
    },
    {
      category: "Platform",
      magicMemory: "Web app — any device, any browser, no download",
      remini: "Phone app, plus a web version at app.remini.ai",
    },
    {
      category: "Privacy",
      magicMemory: "No persistent photo storage after processing",
      remini: "See Remini's privacy policy",
    },
    {
      category: "Free tier",
      magicMemory: "None (a failed restoration costs no credit)",
      remini:
        "Free download with ads; recent App Store reviews report a subscription screen on opening (as of 2026-12-06)",
    },
    {
      category: "Restoration quality",
      magicMemory: "GFPGAN — research-grade face restoration",
      remini: "Proprietary model — strong face enhancement",
    },
    {
      category: "Editing features",
      magicMemory: "Restoration only — upload, restore, download",
      remini: "Restoration plus editing tools and filters",
    },
    {
      category: "Video enhancement",
      magicMemory: "Not available",
      remini: "Available",
    },
  ];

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
                <span className="text-paper">Magic Memory vs Remini</span>
              </nav>

              <h1 className="font-serif text-balance mb-8 text-[clamp(2.5rem,5vw,4.5rem)] leading-[1] tracking-[-0.02em] text-paper">
                Remini vs Magic Memory vs MyHeritage Photo Enhancer (2026)
              </h1>

              <p className="text-lg leading-[1.6] text-paper/70 mb-8">
                The three most-searched AI photo restoration tools in 2026,
                compared on the dimensions that actually matter for occasional
                users: <strong>price for 10–20 photos</strong>,{" "}
                <strong>free-tier limits</strong>, <strong>platform</strong>,
                and <strong>where your photos end up</strong>.{" "}
                <em>
                  Remini pricing verified 2026-12-06, MyHeritage 2026-11-16.
                </em>
              </p>

              <div className="rounded-2xl border border-ember/30 bg-ember/5 p-6 mb-10 overflow-x-auto">
                <h2 className="font-serif text-2xl text-paper mb-4">
                  Quick three-way table
                </h2>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-2 text-left font-semibold"></th>
                      <th className="py-2 text-left font-semibold text-ember">
                        Magic Memory
                      </th>
                      <th className="py-2 text-left font-semibold">Remini</th>
                      <th className="py-2 text-left font-semibold">
                        MyHeritage
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-paper/70">
                    <tr className="border-b border-border">
                      <td className="py-2 font-medium text-paper">
                        Cheapest paid
                      </td>
                      <td className="py-2">€9.99 one-time</td>
                      <td className="py-2">$4.99 a week (Remini Lite)</td>
                      <td className="py-2">Photo subscription</td>
                    </tr>
                    <tr className="border-b border-border">
                      <td className="py-2 font-medium text-paper">Free tier</td>
                      <td className="py-2">None</td>
                      <td className="py-2">Free download with ads</td>
                      <td className="py-2">Limited; number not stated</td>
                    </tr>
                    <tr className="border-b border-border">
                      <td className="py-2 font-medium text-paper">Platform</td>
                      <td className="py-2">Web (any device)</td>
                      <td className="py-2">Phone app, web</td>
                      <td className="py-2">Web, mobile app</td>
                    </tr>
                    <tr className="border-b border-border">
                      <td className="py-2 font-medium text-paper">
                        Bundled with…
                      </td>
                      <td className="py-2">Nothing</td>
                      <td className="py-2">Editing tools</td>
                      <td className="py-2">Genealogy tools</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-medium text-paper">
                        Photos stored?
                      </td>
                      <td className="py-2">No</td>
                      <td className="py-2">See its privacy policy</td>
                      <td className="py-2">See its privacy policy</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 mb-12">
                <h2 className="font-serif text-2xl text-paper mb-3">TL;DR</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-ember mb-2">
                      Choose Magic Memory if you:
                    </p>
                    <ul className="space-y-1 text-sm text-paper/70">
                      <li>→ Want web access on any device</li>
                      <li>→ Restore photos occasionally</li>
                      <li>→ Prefer one-time payment</li>
                      <li>→ Value photo privacy</li>
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold mb-2">Choose Remini if you:</p>
                    <ul className="space-y-1 text-sm text-paper/70">
                      <li>→ Want a full mobile editing app</li>
                      <li>→ Need video enhancement</li>
                      <li>→ Use it daily (subscription value)</li>
                    </ul>
                  </div>
                </div>
              </div>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Quick Comparison
              </h2>
              <div className="mb-12">
                <ComparisonTable
                  competitorName="Remini"
                  features={remini.features}
                />
              </div>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Detailed Comparison
              </h2>
              <div className="space-y-6 mb-12">
                {detailedComparison.map((row) => (
                  <div
                    key={row.category}
                    className="rounded-2xl border border-border bg-card p-6"
                  >
                    <h3 className="font-semibold mb-3">{row.category}</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold text-ember mb-1 uppercase tracking-wide">
                          Magic Memory
                        </p>
                        <p className="text-sm text-paper/70">
                          {row.magicMemory}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold mb-1 uppercase tracking-wide text-paper/70">
                          Remini
                        </p>
                        <p className="text-sm text-paper/70">{row.remini}</p>
                      </div>
                    </div>
                  </div>
                ))}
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
                  href="/alternatives/remini"
                  className="mm-underline hover:text-paper"
                >
                  Remini Alternative →
                </Link>
                <Link
                  href="/alternatives"
                  className="mm-underline hover:text-paper"
                >
                  All Alternatives →
                </Link>
                <Link href="/pricing" className="mm-underline hover:text-paper">
                  View Magic Memory Pricing →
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
