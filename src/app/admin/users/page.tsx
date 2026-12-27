import { Suspense } from 'react';
import { USER_FILTERS, readFilter, readPageNumber, readSort, readText, type AdminSearchParams } from '@/app/lib/adminLists';
import { USER_SORTS, countUsers, listUsers } from '@/lib/admin/users';
import { requireAdmin } from '@/lib/session';
import UsersView from './UsersView';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Usuarios');

/** ?q=, ?estado=, ?rol=, ?sancion=, ?orden=reports-desc, ?page= */
export default function AdminUsersPage({ searchParams }: { searchParams: AdminSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Users searchParams={searchParams} />
        </Suspense>
    );
}

async function Users({ searchParams }: { searchParams: AdminSearchParams }) {
    await requireAdmin();
    const params = await searchParams;
    const filters = {
        q: readText(params.q),
        estado: readFilter(params.estado, USER_FILTERS.estado),
        rol: readFilter(params.rol, USER_FILTERS.rol),
        sancion: readFilter(params.sancion, USER_FILTERS.sancion),
        sort: readSort(params.orden, USER_SORTS),
        page: readPageNumber(params.page),
    };
    const [list, total] = await Promise.all([listUsers(filters), countUsers()]);
    return <UsersView {...list} filters={filters} total={total} />;
}
