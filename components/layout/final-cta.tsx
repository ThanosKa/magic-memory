import type { ReactNode } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { StartButton } from "@/components/layout/start-button";

type FinalCtaProps = {
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
};

const DEFAULT_ACTION = <StartButton />;

export function FinalCta({
  title,
  note,
  action = DEFAULT_ACTION,
}: FinalCtaProps) {
  return (
    <section className="border-t border-paper/10">
      <PageContainer className="flex flex-col items-center py-28 text-center md:py-40">
        <div>
          <h2 className="font-serif max-w-[16ch] text-[clamp(2.75rem,6.4vw,6.25rem)] leading-[0.98] tracking-[-0.02em] text-paper">
            {title}
          </h2>
        </div>
        <div className="mt-10 flex flex-col items-center gap-5">
          {action}
          {note && (
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-paper/60">
              {note}
            </p>
          )}
        </div>
      </PageContainer>
    </section>
  );
}
