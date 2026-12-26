// Buscar sin mayúsculas ni tildes: lo mismo que fold(), pero en Postgres. Solo para el servidor.
import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { fold } from '@/utils/fold';

const ACCENTS = Array.from({ length: 0x180 - 0xdf }, (_, i) => String.fromCharCode(0xdf + i))
    .filter((char) => char === char.toLowerCase() && fold(char).length === 1 && fold(char) !== char);
const FROM = `’${ACCENTS.join('')}`;
const TO = `'${ACCENTS.map(fold).join('')}`;

export const foldedText = (text: AnyPgColumn | SQL) => sql`translate(lower(${text}), ${FROM}, ${TO})`;
