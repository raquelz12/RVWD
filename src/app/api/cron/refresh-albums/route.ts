import { refreshOldestArtists } from '@/lib/catalog/refresh';
import { isCronRequest } from '@/lib/cronAuth';

/** En segundos: MusicBrainz solo deja una petición por segundo y a veces no contesta */
export const maxDuration = 300;

/** Tarea diaria: busca discos nuevos de unos pocos artistas */
export async function GET(request: Request) {
    if (!isCronRequest(request)) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const result = await refreshOldestArtists();
    return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
