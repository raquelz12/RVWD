import { Suspense } from 'react';
import Link from 'next/link';
import { after } from 'next/server';
import { getArtistDetails, warmArtistSongs } from '@/lib/api';
import { copyCovers } from '@/lib/catalog/coverCopies';
import '@/styles/media-detail.css';
import ArtistView from './ArtistView';
import { mediaMetadata } from '@/lib/seo';

export const generateMetadata = async ({ params }: { params: Promise<{ id: string }> }) => mediaMetadata('artista', (await params).id);

export default function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense
            fallback={
                <div className="helper-wrapper">
                    <span className="helper-text">Cargando artista...</span>
                </div>
            }
        >
            <ArtistRoute params={params} />
        </Suspense>
    );
}

async function ArtistRoute({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const artist = await getArtistDetails(id);
    if (!artist) {
        return (
            <div className="helper-wrapper">
                <span className="helper-text">Artista no encontrado</span>
                <Link href="/feed" className="custom-button primary helper-link">Volver al feed</Link>
            </div>
        );
    }
    // Ya con la página enviada: las portadas que se ven y, si no hay canciones suyas, las de su último disco
    after(async () => {
        await copyCovers([...artist.albums, ...artist.singles].map((a) => a.id));
        if (artist.songs.length === 0) await warmArtistSongs(id);
    });
    // key: al pasar de una ficha a otra el estado empieza de cero
    return <ArtistView key={id} artist={artist} />;
}
