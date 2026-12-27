import { Suspense } from 'react';
import Link from 'next/link';
import { after } from 'next/server';
import { getSongDetails } from '@/lib/api';
import { copyCovers } from '@/lib/catalog/coverCopies';
import '@/styles/media-detail.css';
import SongView from './SongView';
import { mediaMetadata } from '@/lib/seo';

export const generateMetadata = async ({ params }: { params: Promise<{ id: string }> }) => mediaMetadata('cancion', (await params).id);

export default function SongPage({ params }: { params: Promise<{ id: string }> }) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense
            fallback={
                <div className="helper-wrapper">
                    <span className="helper-text">Cargando canción...</span>
                </div>
            }
        >
            <SongRoute params={params} />
        </Suspense>
    );
}

async function SongRoute({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const song = await getSongDetails(id);
    if (!song) {
        return (
            <div className="helper-wrapper">
                <span className="helper-text">Canción no encontrada</span>
                <Link href="/feed" className="custom-button primary helper-link">Volver al feed</Link>
            </div>
        );
    }
    const albumId = song.album?.id;
    // Ya con la página enviada
    if (albumId) after(() => copyCovers([albumId]));
    // key: al pasar de una ficha a otra el estado empieza de cero
    return <SongView key={id} song={song} />;
}
