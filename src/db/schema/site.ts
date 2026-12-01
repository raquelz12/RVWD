// Ajustes de la web que se editan desde Admin > Ajustes.
import { jsonb, pgEnum, pgTable, smallint, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, id, updatedAt } from './common';

/** Clave → valor en JSON: modo mantenimiento, reglas de moderación, email de contacto... */
export const siteSetting = pgTable('site_setting', {
    key: text().primaryKey(),
    value: jsonb().notNull(),
    updatedAt: updatedAt(),
    updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
});

export const legalDocument = pgEnum('legal_document', ['legal', 'privacy', 'rules']);

/** Las secciones de /legal, /privacy y /rules, en orden */
export const legalSection = pgTable('legal_section', {
    id: id(),
    document: legalDocument().notNull(),
    position: smallint().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
}, (t) => [uniqueIndex('legal_section_order').on(t.document, t.position)]);
