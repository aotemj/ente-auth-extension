/**
 * Limits unattended auto-fill so a rejected code is never retried automatically.
 * Repeated wrong codes make sites lock the account.
 */
import { browser } from "@shared/browser";

/** After a code is filled, it is not auto-filled again for this long. */
const COOLDOWN_MS = 10 * 60 * 1000;

const STORAGE_KEY = "autoFillClaims";

let queue: Promise<unknown> = Promise.resolve();

/**
 * Returns whether the code may be auto-filled now, and restarts its cooldown.
 * Kept in the background and keyed by code, so reloads, redirects, new tabs and
 * different URLs for the same account all share one limit.
 */
export const claimAutoFill = (codeId: string): Promise<boolean> => {
    const claim = async (): Promise<boolean> => {
        const now = Date.now();
        const stored = await browser.storage.local.get(STORAGE_KEY);
        const claims = (stored[STORAGE_KEY] ?? {}) as Record<string, number>;
        const active = Object.fromEntries(
            Object.entries(claims).filter(([, at]) => Math.abs(now - at) < COOLDOWN_MS)
        );
        const allowed = !(codeId in active);
        await browser.storage.local.set({ [STORAGE_KEY]: { ...active, [codeId]: now } });
        return allowed;
    };
    // Run one at a time so two tabs can't both be allowed.
    const result = queue.then(claim);
    queue = result.catch(() => undefined);
    return result;
};
