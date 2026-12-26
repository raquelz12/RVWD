// Cuánto se guarda lo eliminado y lo que llega a la Bandeja. Lo dice la política de privacidad (src/app/privacy). Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

const KEEP_DAYS = 90;
const isOld = (column: ReturnType<typeof sql>) => sql`${column} < now() - ${KEEP_DAYS}::int * interval '1 day'`;

/** Tarea diaria: borra del todo lo eliminado hace 90 días y los mensajes de la Bandeja de hace un año. Lo que tiene una denuncia sin resolver espera a que se resuelva */
export async function deleteOldContent(): Promise<void> {
    const oldComment = sql`status = 'eliminada' and ${isOld(sql`deleted_at`)}
        and not exists (select 1 from report rep where rep.comment_id = comment.id and rep.status = 'en_revision')`;
    await db.batch([
        // Con la RVW se van sus comentarios, que ya no veía nadie
        db.execute(sql`
            delete from review where status = 'eliminada' and ${isOld(sql`deleted_at`)}
                and not exists (
                    select 1 from report rep where rep.status = 'en_revision'
                        and (rep.review_id = review.id or rep.comment_id in (select c.id from comment c where c.review_id = review.id))
                )`),
        db.execute(sql`delete from comment where ${oldComment} and not exists (select 1 from comment c where c.parent_id = comment.id)`),
        // Con respuestas solo se vacía: si se borrara, se iría el hilo entero
        db.execute(sql`update comment set text = '' where ${oldComment} and text <> ''`),
        db.execute(sql`update report set snapshot = null where snapshot is not null and status <> 'en_revision' and ${isOld(sql`resolved_at`)}`),
        db.execute(sql`delete from inbox_message where created_at < now() - interval '12 months'`),
    ]);
}
