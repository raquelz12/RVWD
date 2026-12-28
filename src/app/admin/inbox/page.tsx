import { Suspense } from 'react';
import { DATE_OPTIONS } from '@/app/lib/adminFilters';
import { readFilter, readPageNumber, readSort, readText, type AdminSearchParams } from '@/app/lib/adminLists';
import { categoryFilter, isInboxType, statusFilter } from '@/app/lib/inbox';
import { countUnreadInbox, listInbox } from '@/lib/admin/inbox';
import { requireAdmin } from '@/lib/session';
import InboxView from './InboxView';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Bandeja');

/** ?tab=sugerencia abre esa pestaña; ?q= precarga la búsqueda */
export default function AdminInboxPage({ searchParams }: { searchParams: AdminSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Inbox searchParams={searchParams} />
        </Suspense>
    );
}

async function Inbox({ searchParams }: { searchParams: AdminSearchParams }) {
    await requireAdmin();
    const params = await searchParams;
    const type = isInboxType(params.tab) ? params.tab : null;
    const filters = {
        q: readText(params.q),
        type,
        estado: readFilter(params.estado, statusFilter(type)),
        categoria: type ? readFilter(params.categoria, categoryFilter(type)) : '',
        fecha: readFilter(params.fecha, DATE_OPTIONS),
        sort: readSort(params.orden, ['date']),
        page: readPageNumber(params.page),
    };
    const [list, unread] = await Promise.all([listInbox(filters), countUnreadInbox()]);
    // key: al cambiar de pestaña se quita la selección
    return <InboxView key={type ?? 'todo'} {...list} filters={filters} unread={unread} />;
}
