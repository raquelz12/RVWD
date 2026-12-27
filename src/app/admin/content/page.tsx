import { Suspense } from 'react';
import { DATE_OPTIONS } from '@/app/lib/adminFilters';
import { CONTENT_FILTERS, readFilter, readPageNumber, readSort, readText, type AdminSearchParams } from '@/app/lib/adminLists';
import { CONTENT_SORTS, countContent, listContent } from '@/lib/admin/content';
import { requireAdmin } from '@/lib/session';
import ContentView from './ContentView';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Contenido');

/** ?q= busca por autor, texto o música; ?review=id (desde la ficha de una RVW), solo sus comentarios */
export default function AdminContentPage({ searchParams }: { searchParams: AdminSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Content searchParams={searchParams} />
        </Suspense>
    );
}

async function Content({ searchParams }: { searchParams: AdminSearchParams }) {
    await requireAdmin();
    const params = await searchParams;
    const filters = {
        q: readText(params.q),
        estado: readFilter(params.estado, CONTENT_FILTERS.estado),
        denuncias: readFilter(params.denuncias, CONTENT_FILTERS.denuncias),
        tipo: readFilter(params.tipo, CONTENT_FILTERS.tipo),
        fecha: readFilter(params.fecha, DATE_OPTIONS),
        review: readText(params.review),
        sort: readSort(params.orden, CONTENT_SORTS),
        page: readPageNumber(params.page),
    };
    const [list, counts] = await Promise.all([listContent(filters), countContent()]);
    return <ContentView {...list} filters={filters} total={counts.total} withPending={counts.withPending} />;
}
