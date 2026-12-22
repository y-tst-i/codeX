export function fakeWav(text: string, speed?: number): Buffer;
export function aivis(port?: number): Promise<{ log: { id: number; text: string; speed: number }[]; close(): Promise<void> }>;
