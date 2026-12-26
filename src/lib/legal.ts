// Los textos de /legal, /privacy y /rules: leerlos y publicarlos. Solo para el servidor.
import 'server-only';
import { asc, eq, like } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { db } from '@/db';
import { legalSection, siteSetting } from '@/db/schema';
import { LEGAL_DOCS, LEGAL_IDS, type LegalDoc, type LegalDocId, type LegalSection } from '@/app/lib/legalDocs';
import { runAll } from './admin/moderate';

export const legalTag = (id: LegalDocId) => `legal-${id}`;
const introKey = (id: LegalDocId) => `texto:${id}`;

/** Los tres, directamente de la base de datos: para el panel */
export async function readLegalDocs(): Promise<LegalDoc[]> {
    const [sections, intros] = await Promise.all([
        db.select().from(legalSection).orderBy(asc(legalSection.document), asc(legalSection.position)),
        db.select().from(siteSetting).where(like(siteSetting.key, 'texto:%')),
    ]);
    return LEGAL_IDS.map((id) => {
        const intro = intros.find(({ key }) => key === introKey(id));
        return {
            id,
            intro: (intro?.value as { intro: string } | undefined)?.intro ?? '',
            updatedAt: (intro?.updatedAt ?? new Date(0)).toISOString(),
            sections: sections.filter((s) => s.document === id).map(({ id, group, title, body }) => ({ id, group, title, body })),
        };
    });
}

/** Para su página: guardado hasta que un admin publique cambios. Los apartados van por partes */
export async function getLegalPage(id: LegalDocId): Promise<{ title: string; intro: string; groups: Record<string, LegalSection[]> }> {
    'use cache';
    cacheTag(legalTag(id));
    cacheLife('days');
    const doc = (await readLegalDocs()).find((d) => d.id === id)!;
    const { title, groups } = LEGAL_DOCS[id];
    return { title, intro: doc.intro, groups: Object.fromEntries(groups.map((g) => [g.id, doc.sections.filter((s) => s.group === g.id)])) };
}

/** Cambia el documento entero. false: otro admin lo ha publicado mientras tanto y no se toca nada */
export async function saveLegalDoc({ id, intro, updatedAt, sections }: LegalDoc, adminId: string): Promise<boolean> {
    const key = introKey(id);
    const [live] = await db.select({ updatedAt: siteSetting.updatedAt }).from(siteSetting).where(eq(siteSetting.key, key));
    if (live?.updatedAt.toISOString() !== updatedAt) return false;
    await runAll([
        db.update(siteSetting).set({ value: { intro }, updatedBy: adminId }).where(eq(siteSetting.key, key)),
        db.delete(legalSection).where(eq(legalSection.document, id)),
        db.insert(legalSection).values(sections.map(({ group, title, body }, position) => ({ document: id, position, group, title, body, updatedBy: adminId }))),
    ]);
    return true;
}
