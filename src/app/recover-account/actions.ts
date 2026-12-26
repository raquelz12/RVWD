'use server';

import { reopenAccount } from '@/lib/accountDeletion';
import { sendRecoveryLink } from '@/lib/accountRecovery';
import { canSendEmail } from '@/lib/email';
import { requireSession } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

/** Manda un enlace a su email: así, quien solo sabe la contraseña no la puede recuperar */
export async function requestRecovery(): Promise<ActionResult> {
    const me = await requireSession('/recover-account');
    if (!me.deactivatedAt) return {};
    try {
        await sendRecoveryLink(me);
    } catch (error) {
        console.error('No se ha podido mandar el enlace para recuperar una cuenta', error);
        return { error: 'No hemos podido enviarte el correo. Vuelve a intentarlo en un momento.' };
    }
    return {};
}

/** Solo si la web no puede mandar correos: si no, nadie podría recuperar su cuenta */
export async function recoverAccount(): Promise<ActionResult> {
    const me = await requireSession('/recover-account');
    if (canSendEmail) return { error: ACTION_FAILED };
    await reopenAccount(me.id);
    return {};
}
