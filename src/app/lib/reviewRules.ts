// Reglas de las RVWs que comparten los formularios y el servidor
import type { MediaType } from '@/types/music';

export const REVIEW_TITLE_MAX = 100;
export const REVIEW_TEXT_MAX = 5000;

/** Lo que se escribe en el formulario. La nota va como texto, tal cual sale del campo */
export interface ReviewInput {
    score: string;
    title: string;
    text: string;
}

/** Una RVW propia con lo que necesita el formulario para editarla */
export interface EditableReview extends ReviewInput {
    reviewId: string;
    /** Cambia cada vez que se guarda */
    version: string;
    target: { type: MediaType; id: string; title: string; subtitle: string; imageUrl: string };
}

/** Comprueba lo que llega del navegador y lo deja listo para guardar. Si no vale, null */
export function parseReview(input: ReviewInput): { score: number; title: string; text: string } | null {
    if (typeof input?.score !== 'string' || typeof input.title !== 'string' || typeof input.text !== 'string') return null;
    const score = Number(input.score);
    // De 0 a 10 con un decimal como mucho ("7", "7.", "7.5")
    if (!/^\d{1,2}(\.\d?)?$/.test(input.score) || score > 10) return null;
    const title = input.title.replace(/\s+/g, ' ').trim();
    const text = input.text.replace(/\r\n/g, '\n').trim();
    if (!title || title.length > REVIEW_TITLE_MAX || !text || text.length > REVIEW_TEXT_MAX) return null;
    return { score, title, text };
}
