import type { SessionUser } from './session';
import { formatDay } from './dates';

/** El error de quien intenta publicar o comentar con la cuenta suspendida; null si puede */
export const suspensionError = ({ suspendedUntil }: SessionUser): string | null =>
    suspendedUntil ? `Tu cuenta está suspendida: no puedes publicar ni comentar hasta el ${formatDay(suspendedUntil)}.` : null;
