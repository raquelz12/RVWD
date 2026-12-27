import { Suspense } from 'react';
import { DATE_OPTIONS } from '@/app/lib/adminFilters';
import { REPORT_FILTERS, readFilter, readPageNumber, readSort, readText, type AdminSearchParams } from '@/app/lib/adminLists';
import { REPORT_SORTS, countReports, listReports } from '@/lib/admin/reports';
import { requireAdmin } from '@/lib/session';
import ReportsView from './ReportsView';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Denuncias');

/** ?q=@usuario (desde una ficha) busca por el denunciado; ?content=id (desde Contenido), solo las de ese contenido */
export default function AdminReportsPage({ searchParams }: { searchParams: AdminSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Reports searchParams={searchParams} />
        </Suspense>
    );
}

async function Reports({ searchParams }: { searchParams: AdminSearchParams }) {
    await requireAdmin();
    const params = await searchParams;
    const filters = {
        q: readText(params.q),
        estado: readFilter(params.estado, REPORT_FILTERS.estado),
        motivo: readFilter(params.motivo, REPORT_FILTERS.motivo),
        sancion: readFilter(params.sancion, REPORT_FILTERS.sancion),
        tipo: readFilter(params.tipo, REPORT_FILTERS.tipo),
        fecha: readFilter(params.fecha, DATE_OPTIONS),
        content: readText(params.content),
        sort: readSort(params.orden, REPORT_SORTS),
        page: readPageNumber(params.page),
    };
    const [list, counts] = await Promise.all([listReports(filters), countReports()]);
    return <ReportsView {...list} filters={filters} total={counts.total} unseen={counts.unseen} />;
}
