'use server';

import { reopenAccount } from '@/lib/accountDeletion';
import { requireSession } from '@/lib/session';
import type { ActionResult } from '@/lib/tryAction';

export async function recoverAccount(): Promise<ActionResult> {
    const me = await requireSession('/recover-account');
    await reopenAccount(me.id);
    return {};
}
