'use server';

// Lo que se guarda desde Admin > Ajustes. Cada acción pone al día las páginas que lo enseñan (updateTag) y el panel (refresh)
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { refresh, updateTag } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { newsItem, user } from '@/db/schema';
import { ADMIN_NOTICE_KINDS, REPORT_THRESHOLDS, type AdminPrefs } from '@/app/lib/adminPrefs';
import { SIGNATURE_MAX, TEMPLATES_MAX, TEMPLATE_LABEL_MAX, TEMPLATE_TEXT_MAX, isInboxType, type ReplyTemplate } from '@/app/lib/inbox';
import {
    LEGAL_BODY_MAX, LEGAL_DOCS, LEGAL_INTRO_MAX, LEGAL_SECTIONS_MAX, LEGAL_TITLE_MAX, type LegalDoc,
} from '@/app/lib/legalDocs';
import { SUSPEND_DAYS_MAX, SUSPEND_OPTIONS_MAX, WORDS_MAX, WORD_MAX, type ModerationRules } from '@/app/lib/moderationRules';
import { NEWS_BODY_MAX, NEWS_TITLE_MAX } from '@/app/lib/news';
import { MAINTENANCE_MESSAGE_MAX, NOTICE_MAX, type Maintenance, type SiteNotice } from '@/app/lib/siteSettings';
import { getReplySettings, saveModerationRules, saveReplySettings } from '@/lib/admin/teamSettings';
import { legalTag, saveLegalDoc } from '@/lib/legal';
import { NEWS_TAG } from '@/lib/news';
import { notifyEveryone } from '@/lib/notifications';
import { requireAdmin } from '@/lib/session';
import { deleteOtherSessions } from '@/lib/sessions';
import { SITE_SETTINGS_TAG, saveSiteSetting } from '@/lib/siteSettings';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
const tooLong = (max: number) => `Escribe un texto de hasta ${max} caracteres.`;

const siteChanged = () => {
    updateTag(SITE_SETTINGS_TAG);
    refresh();
};

export async function saveMaintenance(value: Maintenance): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!isText(value?.message, MAINTENANCE_MESSAGE_MAX)) return { error: tooLong(MAINTENANCE_MESSAGE_MAX) };
    if (typeof value.active !== 'boolean' || !/^(([01]\d|2[0-3]):[0-5]\d)?$/.test(String(value.returnTime))) return { error: ACTION_FAILED };
    await saveSiteSetting('maintenance', { active: value.active, message: value.message.trim(), returnTime: value.returnTime }, admin.id);
    siteChanged();
    return {};
}

export async function saveRegistration(open: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (typeof open !== 'boolean') return { error: ACTION_FAILED };
    await saveSiteSetting('registrationOpen', open, admin.id);
    siteChanged();
    return {};
}

/** null quita el aviso */
export async function saveNotice(notice: SiteNotice | null): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (notice !== null) {
        if (!isText(notice?.text, NOTICE_MAX)) return { error: tooLong(NOTICE_MAX) };
        if (notice.tone !== 'info' && notice.tone !== 'warning') return { error: ACTION_FAILED };
        notice = { text: notice.text.trim(), tone: notice.tone };
    }
    await saveSiteSetting('notice', notice, admin.id);
    siteChanged();
    return {};
}

export async function publishLegalDoc(doc: LegalDoc, notifyUsers: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (typeof doc?.id !== 'string' || !Object.hasOwn(LEGAL_DOCS, doc.id) || !Array.isArray(doc.sections)) return { error: ACTION_FAILED };
    const { title, href, groups } = LEGAL_DOCS[doc.id];
    if (!isText(doc.intro, LEGAL_INTRO_MAX)) return { error: `La introducción tiene que tener entre 1 y ${LEGAL_INTRO_MAX} caracteres.` };
    if (doc.sections.length === 0) return { error: 'Añade al menos un apartado.' };
    if (doc.sections.length > LEGAL_SECTIONS_MAX) return { error: `Como mucho puede haber ${LEGAL_SECTIONS_MAX} apartados.` };
    // En el orden en el que salen en la página
    const sections = groups.flatMap(({ id }) => doc.sections.filter((s) => s?.group === id));
    if (sections.length !== doc.sections.length) return { error: ACTION_FAILED };
    const wrong = sections.find((s) => !isText(s.title, LEGAL_TITLE_MAX) || !isText(s.body, LEGAL_BODY_MAX));
    if (wrong) return { error: `Cada apartado necesita un título (hasta ${LEGAL_TITLE_MAX} caracteres) y un texto (hasta ${LEGAL_BODY_MAX}).` };

    const saved = await saveLegalDoc({
        id: doc.id,
        intro: doc.intro.trim(),
        updatedAt: doc.updatedAt,
        sections: sections.map((s) => ({ ...s, title: s.title.trim(), body: s.body.trim() })),
    }, admin.id);
    if (!saved) return { error: 'Otro admin ha publicado cambios mientras editabas. Copia los tuyos, vuelve a cargar la página y repítelos.' };

    if (notifyUsers === true) {
        after(() => notifyEveryone({
            message: `Hemos actualizado un documento de RVWD: ${title}. Échale un vistazo.`,
            link: href,
            eventKey: `${doc.id} ${new Date().toISOString()}`,
        }).catch((error) => console.error('No se ha podido avisar del cambio de un texto legal', error)));
    }
    updateTag(legalTag(doc.id));
    refresh();
    return {};
}

interface NewsInput {
    title: string;
    body: string;
    fromSuggestion: boolean;
}

/** Sin id crea una nueva */
export async function saveNews(id: string | null, input: NewsInput): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!isText(input?.title, NEWS_TITLE_MAX)) return { error: `Pon un título de hasta ${NEWS_TITLE_MAX} caracteres.` };
    if (!isText(input.body, NEWS_BODY_MAX)) return { error: tooLong(NEWS_BODY_MAX) };
    const values = { title: input.title.trim(), body: input.body.trim(), fromSuggestion: input.fromSuggestion === true };
    if (id === null) await db.insert(newsItem).values({ ...values, createdBy: admin.id });
    else {
        const updated = await db.update(newsItem).set(values).where(eq(newsItem.id, String(id))).returning({ id: newsItem.id });
        if (updated.length === 0) return { error: 'Esta novedad ya no existe. Vuelve a cargar la página.' };
    }
    updateTag(NEWS_TAG);
    refresh();
    return {};
}

export async function deleteNews(id: string): Promise<ActionResult> {
    await requireAdmin();
    await db.delete(newsItem).where(eq(newsItem.id, String(id)));
    updateTag(NEWS_TAG);
    refresh();
    return {};
}

// ---------- Moderación, Bandeja, avisos y sesiones ----------

const isThreshold = (value: unknown) => value === null || REPORT_THRESHOLDS.includes(value as number);

/** Solo lo que cambia. Sin refresh: la página ya enseña lo nuevo */
export async function saveRules(changes: Partial<ModerationRules>): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { suspendDays, autoHideAt, words } = changes ?? {};
    const clean: Partial<ModerationRules> = {};
    if (suspendDays !== undefined) {
        const isDays = (value: unknown) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= SUSPEND_DAYS_MAX;
        if (!Array.isArray(suspendDays) || suspendDays.length === 0 || !suspendDays.every(isDays)) return { error: ACTION_FAILED };
        if (suspendDays.length > SUSPEND_OPTIONS_MAX) return { error: `Como mucho puede haber ${SUSPEND_OPTIONS_MAX} duraciones.` };
        clean.suspendDays = [...new Set(suspendDays)].sort((a, b) => a - b);
    }
    if (autoHideAt !== undefined) {
        if (!isThreshold(autoHideAt)) return { error: ACTION_FAILED };
        clean.autoHideAt = autoHideAt;
    }
    if (words !== undefined) {
        if (!Array.isArray(words) || !words.every((word) => isText(word, WORD_MAX))) return { error: ACTION_FAILED };
        if (words.length > WORDS_MAX) return { error: `Como mucho puede haber ${WORDS_MAX} palabras.` };
        clean.words = [...new Set(words.map((word) => word.trim().toLowerCase()))];
    }
    if (Object.keys(clean).length === 0) return { error: ACTION_FAILED };
    await saveModerationRules(clean, admin.id);
    return {};
}

/** Los avisos de quien los cambia, no los de los demás admin */
export async function saveAdminPrefs(changes: Partial<AdminPrefs>): Promise<ActionResult> {
    const admin = await requireAdmin();
    const clean: Partial<AdminPrefs> = {};
    for (const kind of ADMIN_NOTICE_KINDS) {
        const channels = changes?.[kind];
        if (channels === undefined) continue;
        if (typeof channels?.bell !== 'boolean' || typeof channels.email !== 'boolean') return { error: ACTION_FAILED };
        clean[kind] = { bell: channels.bell, email: channels.email };
    }
    if (changes?.urgentAt !== undefined) {
        if (!isThreshold(changes.urgentAt)) return { error: ACTION_FAILED };
        clean.urgentAt = changes.urgentAt;
    }
    if (changes?.digest !== undefined) {
        if (typeof changes.digest !== 'boolean') return { error: ACTION_FAILED };
        clean.digest = changes.digest;
    }
    await db.update(user).set({ adminPrefs: sql`coalesce(${user.adminPrefs}, '{}'::jsonb) || ${JSON.stringify(clean)}::jsonb` }).where(eq(user.id, admin.id));
    return {};
}

/** Sin id crea una nueva */
export async function saveTemplate(template: ReplyTemplate): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!isInboxType(template?.type) || typeof template.id !== 'string') return { error: ACTION_FAILED };
    if (!isText(template.label, TEMPLATE_LABEL_MAX)) return { error: `Pon un nombre de hasta ${TEMPLATE_LABEL_MAX} caracteres.` };
    if (!isText(template.text, TEMPLATE_TEXT_MAX)) return { error: tooLong(TEMPLATE_TEXT_MAX) };
    const { templates } = await getReplySettings();
    const clean = { id: template.id || randomUUID(), type: template.type, label: template.label.trim(), text: template.text.trim() };
    if (template.id && !templates.some((t) => t.id === template.id)) return { error: 'Esta plantilla ya no existe. Vuelve a cargar la página.' };
    if (!template.id && templates.length >= TEMPLATES_MAX) return { error: `Como mucho puede haber ${TEMPLATES_MAX} plantillas.` };
    await saveReplySettings({ templates: template.id ? templates.map((t) => (t.id === clean.id ? clean : t)) : [...templates, clean] }, admin.id);
    refresh();
    return {};
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { templates } = await getReplySettings();
    await saveReplySettings({ templates: templates.filter((t) => t.id !== id) }, admin.id);
    refresh();
    return {};
}

export async function saveSignature(signature: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!isText(signature, SIGNATURE_MAX)) return { error: tooLong(SIGNATURE_MAX) };
    await saveReplySettings({ signature: signature.trim() }, admin.id);
    refresh();
    return {};
}

export async function closeOtherSessions(): Promise<ActionResult> {
    const admin = await requireAdmin();
    await deleteOtherSessions(admin.id);
    refresh();
    return {};
}
