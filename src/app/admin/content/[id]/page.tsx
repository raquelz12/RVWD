import { Suspense } from 'react';
import { slugFromParam } from '@/app/lib/users';
import { getAdminContent } from '@/lib/admin/content';
import { getModerationRules } from '@/lib/admin/teamSettings';
import { requireAdmin } from '@/lib/session';
import NotFoundDetail from '../../NotFoundDetail';
import ContentDetail from './ContentDetail';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Contenido');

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
    const [content, { suspendDays }] = await Promise.all([getAdminContent(slugFromParam(id), admin.id), getModerationRules()]);
    if (!content) return <NotFoundDetail backHref="/admin/content" backLabel="Volver a contenido" text="No se ha encontrado este contenido. Puede que se haya borrado del todo." />;
    // key: al pasar al siguiente, los modales empiezan de cero
    return <ContentDetail suspendDays={suspendDays} key={content.id} content={content} />;
}
