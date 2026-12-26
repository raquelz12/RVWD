import { sql } from 'drizzle-orm';

/**
 * Los comentarios que se ven y se cuentan, para la tabla comment con ese alias. No cuentan los eliminados u ocultos
 * ni los de quien ha cerrado su cuenta pidiendo borrar también su contenido
 */
export const visibleComment = (alias: 'c' | 'comment') => sql.raw(`(${alias}.status = 'publicada' and not exists (
    select 1 from "user" u where u.id = ${alias}.author_id and u.deactivated_at is not null and u.delete_content
))`);
