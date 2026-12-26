// Los textos legales que se editan desde Admin > Ajustes. Su contenido está en la base de datos (src/lib/legal.ts)
export type LegalDocId = 'legal' | 'privacy' | 'rules';

export interface LegalSection {
    id: string;
    group: string;
    title: string;
    body: string;
}

export interface LegalDoc {
    id: LegalDocId;
    intro: string;
    /** Fecha y hora ISO del último cambio */
    updatedAt: string;
    sections: LegalSection[];
}

interface LegalInfo {
    title: string;
    href: string;
    /** Las partes de la página, en orden */
    groups: { id: string; label: string }[];
    /** Lo que se ve en la página pero no se edita aquí */
    note?: string;
}

export const LEGAL_DOCS: Record<LegalDocId, LegalInfo> = {
    legal: { title: 'Aviso legal y condiciones de uso', href: '/legal', groups: [{ id: 'general', label: 'Apartados' }] },
    privacy: {
        title: 'Política de privacidad y cookies',
        href: '/privacy',
        groups: [{ id: 'privacidad', label: 'Privacidad' }, { id: 'cookies', label: 'Cookies' }],
    },
    rules: {
        title: 'Normas de la comunidad',
        href: '/rules',
        groups: [{ id: 'normas', label: '¿Cuáles son las normas?' }, { id: 'mas', label: 'Más información' }],
        note: 'Las tarjetas de las tres sanciones no se editan aquí: salen de las reglas de moderación.',
    },
};

export const LEGAL_IDS = Object.keys(LEGAL_DOCS) as LegalDocId[];

export const LEGAL_INTRO_MAX = 1000;
export const LEGAL_TITLE_MAX = 120;
export const LEGAL_BODY_MAX = 5000;
export const LEGAL_SECTIONS_MAX = 40;
