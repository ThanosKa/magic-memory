import Link from "next/link";
import { Icon, Mail, X, type IconNode } from "lucide-react";

const githubIconNode: IconNode = [
  [
    "path",
    {
      d: "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4",
    },
  ],
  ["path", { d: "M9 18c-4.51 2-5-2-7-2" }],
];

export function FooterMinimal() {
  return (
    <footer className="border-t border-paper/10 bg-ink py-6">
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4 px-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-14">
        <div className="flex items-center justify-center sm:justify-start">
          <span className="font-serif text-[20px] leading-none text-paper">
            Magic Memory
          </span>
        </div>

        <div className="flex items-center justify-center gap-4">
          <Link
            href="https://github.com/ThanosKa/magic-memory"
            className="focus-ring inline-flex size-11 items-center justify-center rounded-full text-paper/70 transition-colors hover:text-paper"
            aria-label="GitHub"
            target="_blank"
            rel="noreferrer"
          >
            <Icon iconNode={githubIconNode} className="size-5" />
          </Link>
          <Link
            href="https://x.com/KazakisThanos"
            className="focus-ring inline-flex size-11 items-center justify-center rounded-full text-paper/70 transition-colors hover:text-paper"
            aria-label="X (Twitter)"
            target="_blank"
            rel="noreferrer"
          >
            <X className="size-5" />
          </Link>
          <Link
            href="mailto:kazakis.th@gmail.com"
            className="focus-ring inline-flex size-11 items-center justify-center rounded-full text-paper/70 transition-colors hover:text-paper"
            aria-label="Email"
          >
            <Mail className="size-5" />
          </Link>
        </div>

        <div className="flex items-center justify-center sm:justify-end">
          <p className="font-mono text-center text-[11px] uppercase tracking-[0.18em] text-paper/60 sm:text-right">
            © 2025 Thaka. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
