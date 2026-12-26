'use server';

// Lo que se guarda desde Admin > Ajustes. Cada acción pone al día las páginas que lo enseñan (updateTag) y el panel (refresh)
import { eq } from 'drizzle-orm';
import { refresh, updateTag } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { newsItem } from '@/db/schema';
import {
    LEGAL_BODY_MAX, LEGAL_DOCS, LEGAL_INTRO_MAX, LEGAL_SECTIONS_MAX, LEGAL_TITLE_MAX, type LegalDoc,
} from '@/app/lib/legalDocs';
import { NEWS_BODY_MAX, NEWS_TITLE_MAX } from '@/app/lib/news';
import { MAINTENANCE_MESSAGE_MAX, NOTICE_MAX, type Maintenance, type SiteNotice } from '@/app/lib/siteSettings';
import { legalTag, saveLegalDoc } from '@/lib/legal';
import { NEWS_TAG } from '@/lib/news';
import { notifyEveryone } from '@/lib/notifications';
import { requireAdmin } from '@/lib/session';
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
