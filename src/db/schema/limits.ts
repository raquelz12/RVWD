// Contadores para que nadie repita algo demasiado (src/lib/rateLimit.ts)
import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const rateLimit = pgTable('rate_limit', {
    /** Huella de quién (conexión o cuenta) y qué hace: la IP no se guarda aquí */
    key: text().primaryKey(),
    count: integer().notNull(),
    /** Cuándo se vuelve a empezar a contar. Lo borra la tarea diaria */
    resetsAt: timestamp({ withTimezone: true }).notNull(),
}, (t) => [index().on(t.resetsAt)]);
