// Lo que se propone en el onboarding antes de buscar nada. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, artist, song } from '@/db/schema';
import { artistPicture, toArtistPictureUrl } from '@/lib/catalog/artistPicture';
import { toCoverUrl } from '@/lib/catalog/coverUrl';
import type { MusicPick } from '@/types/music';

/** Ids de MusicBrainz (están en scripts/seed-artists.json) */
const SUGGESTED_ARTISTS = [
    '25f3abd9-63b5-471a-bd25-feb9672dfa11', // Rosalía
    '89aa5ecb-59ad-46f5-b3eb-2d424e941f19', // Bad Bunny
    'a24f2bd3-0d1b-4c03-8d91-6297ab5a2811', // Aitana
    'ef9bb29f-f466-4e28-8064-32558f4bb2df', // Quevedo
    '20244d07-534f-4eff-b4d4-930878889970', // Taylor Swift
    'c8b03190-306c-4120-bb0b-6f2ebfc06ea9', // The Weeknd
];

export async function getSuggestions(): Promise<{ artists: MusicPick[]; songs: MusicPick[] }> {
    const [artists, songs] = await Promise.all([
        db
            .select({ id: artist.id, mbid: artist.mbid, title: artist.name, imageUrl: artistPicture })
            .from(artist)
            .where(inArray(artist.mbid, SUGGESTED_ARTISTS)),
        // Para quien no elige top 4: lo último de artistas distintos. Con foto, que son los conocidos
        db
            .selectDistinctOn([song.artistId], { id: song.id, title: song.name, subtitle: artist.name, imageUrl: album.coverUrl })
            .from(song)
            .innerJoin(artist, eq(artist.id, song.artistId))
            .innerJoin(album, eq(album.id, song.albumId))
            .where(and(isNotNull(artist.pictureUrl), isNotNull(album.coverUrl)))
            .orderBy(song.artistId, sql`${song.releaseDate} desc nulls last`, song.id)
            .limit(4),
    ]);
    return {
        artists: artists
            .sort((a, b) => SUGGESTED_ARTISTS.indexOf(a.mbid ?? '') - SUGGESTED_ARTISTS.indexOf(b.mbid ?? ''))
            .map(({ id, title, imageUrl }) => ({ id, title, subtitle: 'Artista', imageUrl: toArtistPictureUrl(imageUrl) })),
        songs: songs.map((s) => ({ ...s, imageUrl: toCoverUrl(s.imageUrl) })),
    };
}
