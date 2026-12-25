/** Sin mayúsculas ni tildes, para comparar textos: "Úsame" se encuentra con "usame" */
export const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();

/** Las palabras de un texto, sin mayúsculas, tildes ni signos */
export const toWords = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
