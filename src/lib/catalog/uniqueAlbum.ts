// MusicBrainz tiene a veces el mismo disco dos veces. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';

/**
 * De los repetidos (mismo artista, nombre, tipo y día) solo sale uno: el que tenga RVWs y, si no, el que tenga portada.
 * Va en el where de las consultas que listan discos, con la tabla `album` sin alias
 */
export const isUniqueAlbum = sql`not exists (
    select 1 from album twin
    where twin.artist_id = album.artist_id and twin.id <> album.id
        and lower(twin.name) = lower(album.name) and twin.type = album.type and twin.release_date = album.release_date
        and (exists (select 1 from review r where r.album_id = twin.id), twin.cover_url is not null, twin.id)
            > (exists (select 1 from review r where r.album_id = album.id), album.cover_url is not null, album.id)
)`;
