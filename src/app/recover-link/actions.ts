'use server';

import { redeemRecovery } from '@/lib/accountRecovery';
import type { ActionResult } from '@/lib/tryAction';

/** Sin sesión: el enlace se puede abrir en otro dispositivo, y tenerlo ya demuestra que el email es suyo */
export async function confirmRecovery(token: string): Promise<ActionResult> {
    if (typeof token !== 'string' || !(await redeemRecovery(token))) {
        return { error: 'Este enlace ha caducado o ya se ha usado. Inicia sesión para pedir otro.' };
    }
    return {};
}
