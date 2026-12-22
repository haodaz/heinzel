// One shared download of the 3D engine chunk (three.js and lib/world3d/engine): started as early as possible (the gate
// page after signing in, the inbox page as soon as its code runs) and reused by the world when it mounts. A failed
// download is forgotten, so "重试 3D" downloads it again.

type EngineModule = typeof import("./engine");

let pending: Promise<EngineModule> | null = null;

export function loadEngine(): Promise<EngineModule> {
  pending ??= import("./engine").catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

/** Starts the download without waiting for it; errors are left to the world, which reports them. */
export function prefetchEngine(): void {
  if (typeof window === "undefined") return;
  loadEngine().catch(() => undefined);
}
