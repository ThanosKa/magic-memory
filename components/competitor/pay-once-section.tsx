import Link from "next/link";
import { CREDIT_PACKS } from "@/lib/constants";

export type YearCost = {
  plan: string;
  price: string;
  overAYear: string;
};

type PayOnceSectionProps = {
  competitorName: string;
  costs: [YearCost, ...YearCost[]];
  source: { href: string; label: string };
};

const { starter, growth, premium } = CREDIT_PACKS;

export function PayOnceSection({
  competitorName,
  costs,
  source,
}: PayOnceSectionProps) {
  return (
    <>
      <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
        What It Costs Over a Year
      </h2>
      <div className="mb-4 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th
                scope="col"
                className="px-5 py-4 text-left font-mono text-[11px] font-normal uppercase tracking-[0.18em] text-paper/60 sm:px-6"
              >
                Plan
              </th>
              <th
                scope="col"
                className="px-5 py-4 text-left font-semibold text-paper/80 sm:px-6"
              >
                Price
              </th>
              <th
                scope="col"
                className="px-5 py-4 text-left font-semibold text-paper/80 sm:px-6"
              >
                Kept for a year
              </th>
            </tr>
          </thead>
          <tbody className="text-paper/70">
            {costs.map((row) => (
              <tr key={row.plan} className="border-b border-border">
                <th
                  scope="row"
                  className="px-5 py-4 text-left font-medium text-paper sm:px-6"
                >
                  {competitorName} {row.plan}
                </th>
                <td className="px-5 py-4 sm:px-6">{row.price}</td>
                <td className="px-5 py-4 sm:px-6">{row.overAYear}</td>
              </tr>
            ))}
            <tr className="bg-ember/5">
              <th
                scope="row"
                className="px-5 py-4 text-left font-medium text-ember sm:px-6"
              >
                Magic Memory {starter.name}
              </th>
              <td className="px-5 py-4 font-medium text-paper sm:px-6">
                {starter.priceDisplay} once for {starter.credits} restorations
              </td>
              <td className="px-5 py-4 font-medium text-paper sm:px-6">
                {starter.priceDisplay}, and unused credits never expire
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mb-12 text-sm text-paper/60">
        {competitorName} prices from{" "}
        <a
          href={source.href}
          rel="noopener noreferrer"
          target="_blank"
          className="underline underline-offset-4 hover:text-ember"
        >
          {source.label}
        </a>
        . A year is 52 weeks or 12 months at the listed price. Magic Memory
        prices are in euros, {competitorName} prices in US dollars.
      </p>

      <h2 className="font-serif mb-6 text-3xl leading-[1.05] tracking-[-0.01em] text-paper md:text-4xl">
        No Ads, No Subscription to Cancel
      </h2>
      <ul className="mb-12 space-y-3 text-paper/70">
        <li>
          <strong className="text-paper">You pay once.</strong>{" "}
          {starter.credits} restorations for {starter.priceDisplay},{" "}
          {growth.credits} for {growth.priceDisplay}, or {premium.credits} for{" "}
          {premium.priceDisplay}. Nothing renews, so there is nothing to cancel.
        </li>
        <li>
          <strong className="text-paper">Credits never expire.</strong> Restore
          one photo now and the rest of the album next year.
        </li>
        <li>
          <strong className="text-paper">A failed restoration is free.</strong>{" "}
          A credit is used only when the restored photo comes back.
        </li>
        <li>
          <strong className="text-paper">No ads.</strong> You upload, wait, and
          download. All sales are final, so if you are unsure, start with the
          smallest pack on the{" "}
          <Link href="/pricing" className="mm-underline hover:text-paper">
            pricing page
          </Link>
          .
        </li>
      </ul>
    </>
  );
}
