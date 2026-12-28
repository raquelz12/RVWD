// Lo común a las APIs de música y fotos. Solo para el servidor.
import 'server-only';

/** MusicBrainz y Wikimedia piden que cada petición diga qué web es y cómo contactar */
export const USER_AGENT = 'RVWD/0.1.0 ( https://rvwd-demo.vercel.app )';

const TIMEOUT_MS = 10_000;

export const apiFetch = (url: string, init: RequestInit = {}, timeoutMs = TIMEOUT_MS) =>
    fetch(url, { ...init, headers: { 'User-Agent': USER_AGENT, ...init.headers }, signal: AbortSignal.timeout(timeoutMs) });

/** La fuente no contesta o ya se le ha preguntado demasiado. Se puede volver a intentar más tarde */
export class BusyError extends Error {}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function chunk<T>(items: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
    return chunks;
}

const MBID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Los ids van dentro de las consultas: se comprueba que no traigan otra cosa */
export function assertMbids(mbids: string[]): void {
    const wrong = mbids.find((mbid) => !MBID.test(mbid));
    if (wrong !== undefined) throw new Error(`No es un id de MusicBrainz: ${wrong}`);
}
