// Remembers the visitor's choice (language, theme) in this browser.
// Some browsers block this storage. Then the choice lasts until the page is closed.

/** Reads a saved choice. If it is missing or wrong, returns the fallback. */
export function readPreference<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return allowed.find((value) => value === saved) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Saves a choice. */
export function writePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The storage is blocked: nothing to do.
  }
}
