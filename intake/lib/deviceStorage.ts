// Small wrapper around localStorage for values remembered on this device.
// Reads and writes never throw: storage can be blocked (for example in private mode).

type Listener = () => void;

const listeners = new Set<Listener>();

export function readDeviceValue(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeDeviceValue(key: string, value: string | null): void {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Storage is unavailable; the value lasts only until the page reloads.
  }
  listeners.forEach((listener) => listener());
}

/** Subscribe to changes made in this tab or in another tab. */
export function subscribeToDeviceValues(listener: Listener): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
