import Link from 'next/link';
import type { AlbumTrack } from '@/types/music';
import './TrackList.css';

/** 215000 → "3:35" */
function formatDuration(ms: number): string {
    const seconds = Math.round(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface TrackListProps {
    songs: AlbumTrack[];
    /** El del disco: en cada canción solo se dicen los artistas si no es solo él */
    albumArtistId: string;
}

/* Todas las canciones de un disco, numeradas y con su duración */
export default function TrackList({ songs, albumArtistId }: TrackListProps) {
    return (
        <ol className="track-list">
            {songs.map((song, i) => (
                <li key={song.id}>
                    <Link href={`/song/${song.id}`} className="track-row">
                        <span className="track-number">{i + 1}</span>
                        <span className="track-info">
                            <span className="track-name">{song.name}</span>
                            {(song.artist.id !== albumArtistId || song.artistNames !== song.artist.name) && <span className="track-artist">{song.artistNames}</span>}
                        </span>
                        {song.durationMs !== null && <span className="track-duration">{formatDuration(song.durationMs)}</span>}
                    </Link>
                </li>
            ))}
        </ol>
    );
}
