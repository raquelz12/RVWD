import { mockAlbums, mockArtists, mockSongs } from '@/app/lib/mockData';
import { Album, Artist, Song } from '@/types/music';

export async function getAlbumDetails(id: string): Promise<Album | null> {
  return mockAlbums.find(a => a.id === id) || null;
}

export async function getArtistDetails(id: string): Promise<Artist | null> {
  return mockArtists.find(a => a.id === id) || null;
}

export async function getSongDetails(id: string): Promise<Song | null> {
  return mockSongs.find(s => s.id === id) || null;
}
