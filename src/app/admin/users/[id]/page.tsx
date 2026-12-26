import { Suspense } from 'react';
import { slugFromParam } from '@/app/lib/users';
import { getAdminUser } from '@/lib/admin/users';
import { requireAdmin } from '@/lib/session';
import NotFoundDetail from '../../NotFoundDetail';
import UserDetail from './UserDetail';

type Params = Promise<{ id: string }>;

export default function AdminUserDetailPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={null}>
            <User params={params} />
        </Suspense>
    );
}

async function User({ params }: { params: Params }) {
    const admin = await requireAdmin();
    const { id } = await params;
    const user = await getAdminUser(slugFromParam(id), admin.id);
    if (!user) return <NotFoundDetail backHref="/admin/users" backLabel="Volver a usuarios" text="No se ha encontrado este usuario. Puede que ya no tenga cuenta." />;
    // key: al pasar a otro usuario, los modales empiezan de cero
    return <UserDetail key={user.id} user={user} isSelf={user.id === admin.id} />;
}
