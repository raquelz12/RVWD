// Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import type { FollowState } from '@/app/lib/users';

/** Para consultas con la tabla user: la relación de quien mira (null = sin sesión) con ese usuario */
export const followStateOf = (viewerId: string | null) => sql<FollowState>`coalesce((
    select case f.status when 'aceptada' then 'siguiendo' else 'solicitado' end
    from follow f where f.follower_id = ${viewerId}::text and f.following_id = "user"."id"
), 'no')`;
