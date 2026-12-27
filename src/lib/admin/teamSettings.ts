// Los ajustes que comparten todos los admin: reglas de moderación y respuestas de la Bandeja. Solo para el servidor.
import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { siteSetting } from '@/db/schema';
import { DEFAULT_REPLY_SETTINGS, type ReplySettings } from '@/app/lib/inbox';
import { DEFAULT_MODERATION_RULES, type ModerationRules } from '@/app/lib/moderationRules';

async function read<T extends object>(key: string, defaults: T): Promise<T> {
    const [row] = await db.select({ value: siteSetting.value }).from(siteSetting).where(eq(siteSetting.key, key));
    return { ...defaults, ...(row?.value as Partial<T> | undefined) };
}

/** Cada parte por separado: si dos admins cambian cosas distintas a la vez, no se pisan */
const merge = (key: string, changes: object, adminId: string) =>
    db.insert(siteSetting).values({ key, value: changes, updatedBy: adminId }).onConflictDoUpdate({
        target: siteSetting.key,
        set: { value: sql`${siteSetting.value} || ${JSON.stringify(changes)}::jsonb`, updatedBy: adminId, updatedAt: sql`now()` },
    });

export const getModerationRules = () => read<ModerationRules>('moderacion', DEFAULT_MODERATION_RULES);
export const saveModerationRules = (changes: Partial<ModerationRules>, adminId: string) => merge('moderacion', changes, adminId);

export const getReplySettings = () => read<ReplySettings>('respuestas', DEFAULT_REPLY_SETTINGS);
export const saveReplySettings = (changes: Partial<ReplySettings>, adminId: string) => merge('respuestas', changes, adminId);
