import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");

describe("root layout", () => {
  it("imports the Clerk provider directly, so notFound() can set the 404 status", () => {
    expect(layout).toMatch(
      /import \{ ConditionalClerkProvider \} from "@\/components\/providers\/clerk-provider"/,
    );
    expect(layout).not.toMatch(
      /import\(\s*"@\/components\/providers\/clerk-provider"/,
    );
  });
});
