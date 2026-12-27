import { Suspense } from 'react';
import { slugFromParam } from '@/app/lib/users';
import { getInboxMessage } from '@/lib/admin/inbox';
import { getReplySettings } from '@/lib/admin/teamSettings';
import { requireAdmin } from '@/lib/session';
import NotFoundDetail from '../../NotFoundDetail';
import InboxDetail from './InboxDetail';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Mensaje');

type Params = Promise<{ id: string }>;

export default function AdminInboxDetailPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={null}>
            <Message params={params} />
        </Suspense>
    );
}

async function Message({ params }: { params: Params }) {
    const admin = await requireAdmin();
    const { id } = await params;
    const [message, replySettings] = await Promise.all([getInboxMessage(slugFromParam(id), admin.id), getReplySettings()]);
    if (!message) return <NotFoundDetail backHref="/admin/inbox" backLabel="Volver a la bandeja" text="No se ha encontrado este mensaje. Puede que el enlace sea incorrecto o que ya se haya borrado." />;
    // key: al pasar al siguiente, la respuesta y la nota empiezan de cero
    return <InboxDetail key={message.id} message={message} replySettings={replySettings} />;
}
