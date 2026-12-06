import useSWR from "swr";
import {
  readCreditsReply,
  type CreditsReading,
} from "@/lib/validations/replies";

const BALANCE_KEY = "/api/credits";

export type BalanceState = { status: "loading" } | CreditsReading;

async function fetchBalance(url: string): Promise<CreditsReading> {
  const res = await fetch(url);
  const body: unknown = await res.json();
  return readCreditsReply({ ok: res.ok, body });
}

export function useBalance({ enabled = true }: { enabled?: boolean } = {}) {
  const { data, error, mutate } = useSWR<CreditsReading, unknown>(
    enabled ? BALANCE_KEY : null,
    fetchBalance,
  );
  const balance: BalanceState =
    data ??
    (error === undefined
      ? { status: "loading" }
      : { status: "failed", message: null });
  return { balance, reload: () => void mutate() };
}
