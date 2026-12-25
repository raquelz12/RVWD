// Qué foto de artista se enseña. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { toCoverUrl } from './coverUrl';

/** Para consultas con la tabla artist: su foto o, si no tiene, la portada de su último disco (un single solo si no hay más) */
export const artistPicture = sql<string | null>`coalesce(artist.picture_url, (
    select b.cover_url from album b
    where b.artist_id = artist.id and b.cover_url is not null
    order by b.type = 'single', b.release_date desc nulls last
    limit 1
))`;

/** Lo que devuelve artistPicture, o la silueta */
export const toArtistPictureUrl = (saved: string | null | undefined): string => (saved ? toCoverUrl(saved) : '/default-avatar.svg');
