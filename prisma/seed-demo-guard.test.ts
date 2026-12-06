import { describe, expect, it } from "vitest";
import { assertDemoSeedAllowed } from "./seed-demo-guard";

describe("demo seed environment guard", () => {
  it("rejects production", () => {
    expect(() => assertDemoSeedAllowed("production")).toThrow(
      "Demo seeding is disabled in production.",
    );
  });

  it("allows development", () => {
    expect(() => assertDemoSeedAllowed("development")).not.toThrow();
  });
});
