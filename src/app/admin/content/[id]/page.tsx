import { Suspense } from 'react';
import { slugFromParam } from '@/app/lib/users';
import { getAdminContent } from '@/lib/admin/content';
import { requireAdmin } from '@/lib/session';
import NotFoundDetail from '../../NotFoundDetail';
import ContentDetail from './ContentDetail';

type Params = Promise<{ id: string }>;

export default function AdminContentDetailPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={null}>
            <Content params={params} />
        </Suspense>
    );
}

async function Content({ params }: { params: Params }) {
    const admin = await requireAdmin();
    const { id } = await params;
    const content = await getAdminContent(slugFromParam(id), admin.id);
    if (!content) return <NotFoundDetail backHref="/admin/content" backLabel="Volver a contenido" text="No se ha encontrado este contenido. Puede que se haya borrado del todo." />;
    // key: al pasar al siguiente, los modales empiezan de cero
    return <ContentDetail key={content.id} content={content} />;
}
