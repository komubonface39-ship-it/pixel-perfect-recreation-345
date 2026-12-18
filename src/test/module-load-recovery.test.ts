import { describe, expect, it } from "vitest";
import {
  isModuleLoadError,
  MODULE_RELOAD_COOLDOWN_MS,
  shouldReloadForModuleError,
} from "@/lib/module-load-recovery";

describe("module load recovery", () => {
  it("recognizes browser lazy-module failures without reloading for unrelated errors", () => {
    expect(
      isModuleLoadError(
        new TypeError("Failed to fetch dynamically imported module: /assets/auth-old.js"),
      ),
    ).toBe(true);
    expect(isModuleLoadError("error loading dynamically imported module")).toBe(true);
    expect(isModuleLoadError({ message: "Importing a module script failed." })).toBe(true);
    expect(isModuleLoadError(new Error("Invalid login credentials"))).toBe(false);
    expect(isModuleLoadError(undefined)).toBe(false);
  });

  it("allows one refresh per cooldown and retries after the cooldown", () => {
    const now = 1_800_000_000_000;
    expect(shouldReloadForModuleError(null, now)).toBe(true);
    expect(shouldReloadForModuleError(now, now + 1_000)).toBe(false);
    expect(
      shouldReloadForModuleError(now, now + MODULE_RELOAD_COOLDOWN_MS),
    ).toBe(true);
  });
});
