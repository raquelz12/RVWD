import { Suspense } from 'react';
import { slugFromParam } from '@/app/lib/users';
import { getAdminReport } from '@/lib/admin/reports';
import { getModerationRules } from '@/lib/admin/teamSettings';
import { requireAdmin } from '@/lib/session';
import NotFoundDetail from '../../NotFoundDetail';
import ReportDetail from './ReportDetail';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Denuncia');

type Params = Promise<{ id: string }>;

export default function AdminReportDetailPage({ params }: { params: Params }) {
    return (
        <Suspense fallback={null}>
            <Report params={params} />
        </Suspense>
    );
}

async function Report({ params }: { params: Params }) {
    const admin = await requireAdmin();
    const { id } = await params;
    const [report, { suspendDays }] = await Promise.all([getAdminReport(slugFromParam(id), admin.id), getModerationRules()]);
    if (!report) return <NotFoundDetail backHref="/admin/reports" backLabel="Volver a denuncias" text="No se ha encontrado esta denuncia. Puede que el enlace sea incorrecto." />;
    // key: al pasar a la siguiente, los modales empiezan de cero
    return <ReportDetail suspendDays={suspendDays} key={report.id} report={report} />;
}
