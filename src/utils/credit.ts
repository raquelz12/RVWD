import { fold } from './fold';

export interface CreditPart {
    text: string;
    /** El artista de ese trozo, si es uno de los que tenemos */
    artistId?: string;
}

// Lo que puede haber entre dos artistas
const ENDS_BEFORE = /(?:^|[,&+/;(]\s*|\b(?:feat|ft|featuring|with|con|and|vs|x|y|e)\.?\s+)$/i;
const STARTS_AFTER = /^(?:\s*$|\s*[,&+/;()]|\s+(?:feat|ft|featuring|with|con|and|vs|x|y|e)\b)/i;

/** Dónde está ese nombre en el texto, entero: "Ana" no está en "Ana Mena" */
function findName(text: string, name: string): number {
    const [where, what] = [fold(text), fold(name)];
    // Si al quitar las tildes cambia el largo, las posiciones no valen: solo se busca tal cual
    const isSafe = where.length === text.length && what.length === name.length;
    const [inside, wanted] = isSafe ? [where, what] : [text, name];
    for (let at = inside.indexOf(wanted); at !== -1; at = inside.indexOf(wanted, at + 1)) {
        if (ENDS_BEFORE.test(text.slice(0, at)) && STARTS_AFTER.test(text.slice(at + name.length))) return at;
    }
    return -1;
}

/** "Jon Z & FANTA ROSARIO" en trozos, para enlazar a los que tenemos. Los demás se quedan como texto */
export function creditParts(credit: string, artists: { id: string; name: string }[]): CreditPart[] {
    let parts: CreditPart[] = [{ text: credit }];
    // Los nombres largos primero: "Ana Mena" antes que "Ana"
    for (const { id, name } of [...artists].sort((a, b) => b.name.length - a.name.length)) {
        if (!name) continue;
        const index = parts.findIndex((part) => !part.artistId && findName(part.text, name) !== -1);
        if (index === -1) continue;
        const { text } = parts[index];
        const at = findName(text, name);
        const pieces: CreditPart[] = [{ text: text.slice(0, at) }, { text: text.slice(at, at + name.length), artistId: id }, { text: text.slice(at + name.length) }];
        parts = [...parts.slice(0, index), ...pieces.filter((piece) => piece.text !== ''), ...parts.slice(index + 1)];
    }
    return parts;
}
