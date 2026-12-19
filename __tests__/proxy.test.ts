// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type NextFetchEvent, NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { logger } from "@/lib/logger";
import { config, proxy } from "@/proxy";

async function runProxy(path: string) {
  const request = new NextRequest(new URL(path, "https://magic-memory.dev"));
  const response = await proxy(request, {
    waitUntil: vi.fn(),
  } as unknown as NextFetchEvent);
  if (!response) throw new Error("proxy returned no response");
  return response;
}

function setClerkKeys({ secret }: { secret: string }) {
  vi.stubEnv("CLERK_SECRET_KEY", secret);
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k",
  );
}

describe("proxy when Clerk is unavailable", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each(["/restore", "/profile", "/profile/security"])(
    "sends %s to the home page and logs an error when the Clerk secret is missing",
    async (path) => {
      setClerkKeys({ secret: "" });

      const response = await runProxy(path);

      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
        "/",
      );
      expect(vi.mocked(logger.error)).toHaveBeenCalled();
    },
  );

  it("sends a protected page to the home page when Clerk fails to load", async () => {
    setClerkKeys({ secret: "sk_test_Y2xlcmsuZXhhbXBsZS5jb20k" });

    const response = await runProxy("/restore");

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/");
    expect(vi.mocked(logger.error)).toHaveBeenCalled();
  });

  it.each(["/", "/pricing", "/api/credits"])(
    "lets %s through",
    async (path) => {
      setClerkKeys({ secret: "" });

      const response = await runProxy(path);

      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    },
  );
});

describe("proxy matcher", () => {
  function runsOn(url: string) {
    return unstable_doesMiddlewareMatch({ config, url });
  }

  it.each([
    "/restore",
    "/restore/anything",
    "/profile",
    "/profile/security",
    "/api/credits",
    "/api/restore",
    "/api/stripe/create-checkout",
    "/api/stripe/webhook",
    "/api/clerk/webhook",
    "/api/vitals",
    "/trpc/anything",
  ])("runs on %s", (url) => {
    expect(runsOn(url)).toBe(true);
  });

  it.each([
    "/",
    "/pricing",
    "/blog",
    "/blog/how-to-restore-old-photos",
    "/restore-old-photos",
    "/restore-wedding-photos",
    "/restoration",
    "/profiles",
    "/vs/remini",
    "/glossary/gfpgan",
    "/privacy",
    "/does-not-exist",
    "/sitemap.xml",
    "/robots.txt",
    "/_next/static/chunk.js",
  ])("does not run on %s", (url) => {
    expect(runsOn(url)).toBe(false);
  });
});
