'use server';

import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { requireUser } from '@/lib/session';
import type { ActionResult } from '@/lib/tryAction';

/** Al llegar al final (también si se omite): ya no vuelve a salir al entrar en el feed */
export async function finishOnboarding(): Promise<ActionResult> {
    const me = await requireUser('/onboarding');
    await db.update(user).set({ onboardedAt: new Date() }).where(eq(user.id, me.id));
    return {};
}
