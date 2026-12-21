import { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { FinalCta } from "@/components/layout/final-cta";
import { PageContainer } from "@/components/layout/page-container";
import { faqPageJsonLd, breadcrumbJsonLd } from "@/lib/seo/metadata-helpers";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { CREDIT_PACKS, perPhotoPrice } from "@/lib/constants";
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
  path: "/alternatives/memorypanda",
  title: "MemoryPanda Alternative: Pay-Once Photo Restoration",
  description:
    "MemoryPanda and Magic Memory both sell one-time packs. Compare cost per photo, what each restores and what each page does not say (Dec 2026).",
  social: {
    title: "MemoryPanda Alternative — Magic Memory",
    description:
      "Both pay once, no subscription. Cost per restoration, colorizing and what each page leaves unsaid.",
    imageAlt: "MemoryPanda Alternative",
  },
});

const { starter, growth, premium } = CREDIT_PACKS;

const faqs: FAQItem[] = [
  {
    question: "Does MemoryPanda need a subscription?",
    answer:
      'No. As of 2026-12-21, memorypanda.com/pricing says "No Subscriptions, No Hidden Fees, Pay Once" and sells three packs: 10 restorations for $29.99, 20 for $39.99 and 50 for $49.99, each shown as a discount from $59.99, $79.99 and $99.99 for new users. Magic Memory also has no subscription: €9.99 for 20 restorations, €19.99 for 60 and €29.99 for 120.',
  },
  {
    question: "Which is cheaper per photo, MemoryPanda or Magic Memory?",
    answer: `At the prices listed on 2026-12-21, MemoryPanda works out to $3.00, $2.00 and $1.00 per restoration across its three packs. Magic Memory is ${perPhotoPrice(starter)}, ${perPhotoPrice(growth)} and ${perPhotoPrice(premium)} per restoration. The currencies differ (dollars and euros), and MemoryPanda's prices are shown as a limited discount, so check both pricing pages before you buy.`,
  },
  {
    question: "Does Magic Memory colorize black-and-white photos?",
    answer:
      'No. Magic Memory sharpens faces and upscales the photo 2x with GFPGAN; it does not add color or repair scratches and tears. MemoryPanda says its AI can "restore, colorize, increase quality of your old photos", so choose it if you want color added.',
  },
  {
    question: "What happens to my photo?",
    answer:
      "Magic Memory holds the photo in memory while it is restored and does not store it; only the restoration record and the result link are kept. MemoryPanda's FAQ says it uses uploaded photos solely for restoration and does not share them, but its page does not say how long they are kept.",
  },
  {
    question: "Do the credits expire?",
    answer:
      "Magic Memory credits never expire. MemoryPanda's pricing page does not say whether its restorations expire.",
  },
];

export default function MemoryPandaAlternativePage() {
  const faqJsonLd = faqPageJsonLd(faqs);
  const breadcrumb = breadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "Alternatives", url: "/alternatives" },
    { name: "MemoryPanda Alternative", url: "/alternatives/memorypanda" },
  ]);

  const rows = [
    {
      plan: "MemoryPanda Basic",
      pack: "10 restorations",
      price: "$29.99",
      each: "$3.00",
    },
    {
      plan: "MemoryPanda Standard",
      pack: "20 restorations",
      price: "$39.99",
      each: "$2.00",
    },
    {
      plan: "MemoryPanda Premium",
      pack: "50 restorations",
      price: "$49.99",
      each: "$1.00",
    },
  ];
  const ours = [starter, growth, premium];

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
                <span className="text-paper">MemoryPanda Alternative</span>
              </nav>

              <h1 className="font-serif text-balance mb-8 text-[clamp(2.5rem,5vw,4.5rem)] leading-[1] tracking-[-0.02em] text-paper">
                MemoryPanda Alternative for Photo Restoration
              </h1>

              <p className="text-lg leading-[1.6] text-paper/70 mb-12">
                Magic Memory is a MemoryPanda alternative that also sells
                one-time packs with no subscription: €9.99 for 20 restorations,
                and the credits never expire. As of 2026-12-21, MemoryPanda
                sells 10 restorations for $29.99, 20 for $39.99 and 50 for
                $49.99. The real differences are what each one does to a photo
                and what each page tells you before you pay.
              </p>

              <div className="rounded-2xl border border-border bg-card p-6 mb-12">
                <h2 className="font-serif text-2xl text-paper mb-2">TL;DR</h2>
                <ul className="space-y-2 text-paper/70">
                  <li>
                    <strong className="text-paper">Magic Memory:</strong> face
                    restoration and 2x upscaling with GFPGAN, no colorizing,
                    credits never expire, a failed restoration costs no credit
                  </li>
                  <li>
                    <strong className="text-paper">MemoryPanda:</strong> says it
                    restores, enhances and colorizes, with a money-back
                    guarantee; its page does not say whether restorations expire
                    or how long photos are kept
                  </li>
                </ul>
              </div>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                Cost Per Restoration
              </h2>
              <div className="mb-4 overflow-x-auto rounded-2xl border border-border bg-card">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th
                        scope="col"
                        className="px-5 py-4 text-left font-mono text-[11px] font-normal uppercase tracking-[0.18em] text-paper/60 sm:px-6"
                      >
                        Pack
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-4 text-left font-semibold text-paper/80 sm:px-6"
                      >
                        Includes
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-4 text-left font-semibold text-paper/80 sm:px-6"
                      >
                        Price, once
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-4 text-left font-semibold text-paper/80 sm:px-6"
                      >
                        Per restoration
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-paper/70">
                    {rows.map((row) => (
                      <tr key={row.plan} className="border-b border-border">
                        <th
                          scope="row"
                          className="px-5 py-4 text-left font-medium text-paper sm:px-6"
                        >
                          {row.plan}
                        </th>
                        <td className="px-5 py-4 sm:px-6">{row.pack}</td>
                        <td className="px-5 py-4 sm:px-6">{row.price}</td>
                        <td className="px-5 py-4 sm:px-6">{row.each}</td>
                      </tr>
                    ))}
                    {ours.map((pack) => (
                      <tr
                        key={pack.name}
                        className="border-b border-border bg-ember/5"
                      >
                        <th
                          scope="row"
                          className="px-5 py-4 text-left font-medium text-ember sm:px-6"
                        >
                          Magic Memory {pack.name}
                        </th>
                        <td className="px-5 py-4 text-paper sm:px-6">
                          {pack.credits} restorations
                        </td>
                        <td className="px-5 py-4 text-paper sm:px-6">
                          {pack.priceDisplay}
                        </td>
                        <td className="px-5 py-4 text-paper sm:px-6">
                          {perPhotoPrice(pack)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mb-12 text-sm text-paper/60">
                MemoryPanda prices from{" "}
                <a
                  href="https://www.memorypanda.com/pricing"
                  rel="noopener noreferrer"
                  target="_blank"
                  className="underline underline-offset-4 hover:text-ember"
                >
                  memorypanda.com/pricing, as of 2026-12-21
                </a>
                , where each pack is shown as a discount from $59.99, $79.99 and
                $99.99 for new users. Magic Memory prices are in euros,
                MemoryPanda prices in US dollars.
              </p>

              <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
                What Each One Does to the Photo
              </h2>
              <p className="text-paper/70 mb-4">
                Magic Memory does one job: it restores faces with GFPGAN and
                upscales the photo 2x. It does not colorize and it does not
                repair scratches or tears. A restoration that fails costs no
                credit.
              </p>
              <p className="text-paper/70 mb-12">
                MemoryPanda says its AI can &quot;restore, colorize, increase
                quality of your old photos&quot; and handles scratches, tears,
                stains and fading, with varying results on severe damage. If you
                want a black-and-white photo colorized, that is a reason to pick
                MemoryPanda.
              </p>

              <div className="grid gap-6 sm:grid-cols-2 mb-12">
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-serif text-xl text-paper mb-3">
                    When Magic Memory makes sense
                  </h3>
                  <ul className="space-y-2 text-sm text-paper/70">
                    <li>
                      → The photo is a portrait and the face is the problem
                    </li>
                    <li>→ You want credits that never expire</li>
                    <li>→ You want a lower cost per restoration</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-border bg-card p-6">
                  <h3 className="font-serif text-xl text-paper mb-3">
                    When MemoryPanda makes sense
                  </h3>
                  <ul className="space-y-2 text-sm text-paper/70">
                    <li>→ You want black-and-white photos colorized</li>
                    <li>→ The damage is scratches, tears or stains</li>
                    <li>→ You want its stated money-back guarantee</li>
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
                  href="/alternatives/vanceai"
                  className="mm-underline hover:text-paper"
                >
                  VanceAI Alternative →
                </Link>
                <Link href="/pricing" className="mm-underline hover:text-paper">
                  Magic Memory pricing →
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
