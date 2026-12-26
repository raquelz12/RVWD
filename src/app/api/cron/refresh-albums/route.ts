import { refreshOldestArtists } from '@/lib/catalog/refresh';
import { isCronRequest } from '@/lib/cronAuth';
import { notifyNewAlbums } from '@/lib/notifications';

/** En segundos: MusicBrainz solo deja una petición por segundo y a veces no contesta */
export const maxDuration = 300;

/** Tarea diaria: busca discos nuevos de unos pocos artistas y avisa a quien lo haya pedido */
export async function GET(request: Request) {
    if (!isCronRequest(request)) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const result = await refreshOldestArtists();
    const notified = await notifyNewAlbums();
    return Response.json({ ...result, notified }, { status: result.failed > 0 ? 500 : 200 });
}
