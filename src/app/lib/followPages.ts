// Las listas de seguidores y seguidos se enseñan por tandas: ?ver=2 son las dos primeras
const PER_BATCH = 50;

export type FollowSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Cuántos se enseñan y a dónde lleva "Ver más" */
export async function readFollowPage(searchParams: FollowSearchParams, path: string) {
    const { ver } = await searchParams;
    const batches = typeof ver === 'string' && /^[1-9]\d{0,2}$/.test(ver) ? Number(ver) : 1;
    const shown = batches * PER_BATCH;
    return {
        /** Uno más, para saber si quedan */
        limit: shown + 1,
        slice: <T>(users: T[]) => ({ users: users.slice(0, shown), moreHref: users.length > shown ? `${path}?ver=${batches + 1}` : undefined }),
    };
}
