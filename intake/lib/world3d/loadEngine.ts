// One shared download of the 3D engine chunk (three.js and lib/world3d/engine): started as early as possible (the gate
// page while the visitor types, the inbox page as soon as its code runs) and reused by the world when it mounts. A
// failed download is forgotten, so "重试 3D" downloads it again.

type EngineModule = typeof import("./engine");

/** How long the world may take to light up before the flat page takes over (slow or blocked downloads, slow GPUs). */
export const ENGINE_TIMEOUT_MS = 12_000;

/** The loading line's steps, in order: the download, then what Workshop.start builds, then the request cards. */
export const LOAD_STEPS = ["engine", "room", "furniture", "characters", "cards"] as const;
export type LoadStep = (typeof LOAD_STEPS)[number];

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
