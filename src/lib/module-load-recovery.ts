const RELOAD_STORAGE_KEY = "worshipper-edu:module-reload-at";
export const MODULE_RELOAD_COOLDOWN_MS = 60_000;

/** Browsers use different messages when a deployment removes an old lazy-loaded file. */
export function isModuleLoadError(error: unknown): boolean {
  const message =
    typeof error === "string"
      ? error
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "";

  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(
    message,
  );
}

export function shouldReloadForModuleError(
  lastAttempt: number | null,
  now: number,
): boolean {
  return (
    lastAttempt === null ||
    !Number.isFinite(lastAttempt) ||
    now < lastAttempt ||
    now - lastAttempt >= MODULE_RELOAD_COOLDOWN_MS
  );
}

/**
 * Refreshes an outdated tab once so it receives the current HTML and script names.
 * The persisted cooldown prevents a missing current file from causing a reload loop.
 */
export function installModuleLoadRecovery(): () => void {
  const recover = (error: unknown) => {
    if (!isModuleLoadError(error)) return;

    const now = Date.now();
    try {
      const stored = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
      const lastAttempt = stored === null ? null : Number(stored);
      if (!shouldReloadForModuleError(lastAttempt, now)) return;
      window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
    } catch {
      // Without storage we cannot distinguish a retry from a reload loop.
      return;
    }

    window.location.reload();
  };

  const onPreloadError = (event: Event) => {
    recover((event as Event & { payload?: unknown }).payload);
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    recover(event.reason);
  };

  window.addEventListener("vite:preloadError", onPreloadError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);

  return () => {
    window.removeEventListener("vite:preloadError", onPreloadError);
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}
