// Comparar títulos de MusicBrainz y de iTunes, que no los escriben igual
import { fold, toWords } from '@/utils/fold';

const FEAT = /\s*[([](?:feat|ft)\.?\s[^)\]]*[)\]]/gi;
const EDITION = /\s*[([][^)\]]*\b(?:deluxe|edition|edici[oó]n|expanded|extended|bonus|remaster(?:ed|izado)?|anniversary|aniversario|explicit)\b[^)\]]*[)\]]/gi;

/** Sin lo que iTunes añade al título: "CORIYO (feat. NaboriNyah)" → "CORIYO" */
export const cleanTitle = (title: string) => {
    const plain = title.replace(/[\u200b-\u200d\u2060\ufeff]/g, '').trim();
    return plain.replace(FEAT, '').replace(/\s*[([]bonus track[)\]]/gi, '').trim() || plain;
};

/** Dos títulos con la misma clave son el mismo: da igual la edición, los signos, las mayúsculas y las tildes */
export function titleKey(title: string): string {
    const clean = cleanTitle(title);
    return toWords(clean.replace(EDITION, '')).join(' ') || fold(clean);
}

/** Un single y un disco se pueden llamar igual y son cosas distintas. Entre álbum y EP no siempre coinciden las dos fuentes */
export const albumKey = (name: string, type: 'album' | 'ep' | 'single') => `${type === 'single' ? 'single' : 'disco'} ${titleKey(name)}`;
