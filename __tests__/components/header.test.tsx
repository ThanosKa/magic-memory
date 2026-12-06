import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SWRConfig } from "swr";

import { Header } from "@/components/header";

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isSignedIn: true, isLoaded: true }),
  SignInButton: ({ children }: { children: React.ReactNode }) => children,
  SignUpButton: ({ children }: { children: React.ReactNode }) => children,
  UserButton: () => null,
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

let container: HTMLDivElement;
let root: Root;
let creditsHandler: () => Promise<Response>;

function reply(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response);
}

async function mountHeader() {
  await act(async () => {
    root.render(
      <SWRConfig
        value={{
          provider: () => new Map(),
          dedupingInterval: 0,
          shouldRetryOnError: false,
        }}
      >
        <Header />
      </SWRConfig>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function creditsPill() {
  return [...container.querySelectorAll('a[href="/pricing"]')].find((link) =>
    link.textContent?.includes("credits"),
  )?.textContent;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_header");
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url === "/api/credits"
        ? creditsHandler()
        : Promise.reject(new Error(`unexpected fetch ${url}`)),
    ),
  );
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Header credits pill", () => {
  it("shows a known Balance", async () => {
    creditsHandler = () =>
      reply({
        success: true,
        data: { paidCredits: 4, hasFreeDaily: false, totalCredits: 4 },
      });
    await mountHeader();

    expect(creditsPill()).toBe("4 credits");
  });

  it("shows a known Balance of 0 as 0", async () => {
    creditsHandler = () =>
      reply({
        success: true,
        data: { paidCredits: 0, hasFreeDaily: false, totalCredits: 0 },
      });
    await mountHeader();

    expect(creditsPill()).toBe("0 credits");
  });

  it.each([
    ["success false", () => reply({ success: false, error: "db down" }, 500)],
    ["a network failure", () => Promise.reject(new Error("offline"))],
    ["a malformed body", () => reply({ success: true, data: {} })],
    [
      "a non-success HTTP status",
      () =>
        reply(
          {
            success: true,
            data: { paidCredits: 0, hasFreeDaily: false, totalCredits: 0 },
          },
          500,
        ),
    ],
  ])("shows a dash, never 0, on %s", async (_name, handler) => {
    creditsHandler = handler;
    await mountHeader();

    expect(creditsPill()).toBe("—Unknown credits");
    expect(creditsPill()).not.toContain("0");
  });
});
