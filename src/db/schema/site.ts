// Ajustes de la web que se editan desde Admin > Ajustes.
import { sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgEnum, pgTable, smallint, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, id, updatedAt } from './common';

/** Clave → valor en JSON: modo mantenimiento, registro, aviso general... Las claves, en src/lib/siteSettings.ts */
export const siteSetting = pgTable('site_setting', {
    key: text().primaryKey(),
    value: jsonb().notNull(),
    updatedAt: updatedAt(),
    updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
});

export const legalDocument = pgEnum('legal_document', ['legal', 'privacy', 'rules']);

/** Los apartados de /legal, /privacy y /rules, en orden. La introducción de cada uno va en site_setting ('texto:rules') */
export const legalSection = pgTable('legal_section', {
    id: id(),
    document: legalDocument().notNull(),
    position: smallint().notNull(),
    /** En qué parte de la página va (ver LEGAL_DOCS en src/app/lib/legalDocs.ts) */
    group: text().notNull().default('general'),
    title: text().notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
}, (t) => [uniqueIndex('legal_section_order').on(t.document, t.position)]);

/** Lo nuevo de la web: sale en Descubrir y, si viene de una sugerencia, también en /suggestions */
export const newsItem = pgTable('news_item', {
    id: id(),
    title: text().notNull(),
    body: text().notNull(),
    fromSuggestion: boolean().notNull().default(false),
    createdBy: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
}, (t) => [
    check('news_item_length', sql`char_length(${t.title}) between 1 and 80 and char_length(${t.body}) between 1 and 300`),
    index().on(t.createdAt),
]);
