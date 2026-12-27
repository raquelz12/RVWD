import { Suspense } from 'react';
import Link from 'next/link';
import { after } from 'next/server';
import { getAlbumDetails } from '@/lib/api';
import { copyCovers } from '@/lib/catalog/coverCopies';
import { recheckAlbumSongs } from '@/lib/catalog/store';
import '@/styles/media-detail.css';
import AlbumView from './AlbumView';
import { mediaMetadata } from '@/lib/seo';

export const generateMetadata = async ({ params }: { params: Promise<{ id: string }> }) => mediaMetadata('album', (await params).id);

export default function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense
            fallback={
                <div className="helper-wrapper">
                    <span className="helper-text">Cargando álbum...</span>
                </div>
            }
        >
            <AlbumRoute params={params} />
        </Suspense>
    );
}

async function AlbumRoute({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const album = await getAlbumDetails(id);
    if (!album) {
        return (
            <div className="helper-wrapper">
                <span className="helper-text">Álbum no encontrado</span>
                <Link href="/feed" className="custom-button primary helper-link">Volver al feed</Link>
            </div>
        );
    }
    // Ya con la página enviada
    after(() => Promise.all([copyCovers([id]), recheckAlbumSongs(id)]));
    // key: al pasar de una ficha a otra el estado empieza de cero
    return <AlbumView key={id} album={album} />;
}
