import type { Metadata } from 'next';
import '@/styles/text-page.css';
import './legal.css';
import LegalText, { LegalInline } from '../../../components/LegalText/LegalText';
import { getLegalPage } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Aviso legal',
    description: 'Condiciones de uso de RVWD: cuentas, contenido, moderación y responsabilidades.',
};

// El texto se edita desde Admin > Ajustes
export default async function LegalPage() {
    const { title, intro, groups } = await getLegalPage('legal');
    return (
        <div className="text-page">
            <div className="text-page-header">
                <h1 className="page-title">{title}</h1>
                <p className="text-page-intro"><LegalInline text={intro} /></p>
            </div>
            <div className="legal-content">
                {groups.general.map((section) => (
                    <section key={section.id} className="text-block">
                        <h2 className="block-title">{section.title}</h2>
                        <LegalText body={section.body} />
                    </section>
                ))}
            </div>
        </div>
    );
}
