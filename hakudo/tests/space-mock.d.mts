export function space(songs: Buffer[], mode?: "ok" | "quota" | "old"): Promise<{ url: string; got: { data: unknown[]; auth?: string }[]; close: () => Promise<void> }>;
