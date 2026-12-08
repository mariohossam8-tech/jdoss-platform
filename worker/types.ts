export class PermanentError extends Error {}
export type Ctx = { progress: (pct: number, message?: string) => Promise<void> };
