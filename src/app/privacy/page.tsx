import type { Metadata } from 'next';
import '@/styles/text-page.css';
import './privacy.css';
import LegalText, { LegalInline } from '../../../components/LegalText/LegalText';
import { LEGAL_DOCS } from '@/app/lib/legalDocs';
import { getLegalPage } from '@/lib/legal';

export const metadata: Metadata = {
    title: 'Política de privacidad y cookies',
    description: 'Qué datos guarda RVWD, para qué los usa, cuánto tiempo y cómo ejercer tus derechos.',
};

// El texto se edita desde Admin > Ajustes
export default async function PrivacyPage() {
    const { title, intro, groups } = await getLegalPage('privacy');
    return (
        <div className="text-page">
            <div className="text-page-header">
                <h1 className="page-title">{title}</h1>
                <p className="text-page-intro"><LegalInline text={intro} /></p>
            </div>
            <div className="privacy-content">
                {LEGAL_DOCS.privacy.groups.map((group) => groups[group.id].length > 0 && (
                    <section key={group.id} className="privacy-section">
                        <h2 className="section-title">{group.label}</h2>
                        {groups[group.id].map((section) => (
                            <div key={section.id} className="text-block">
                                <h3 className="block-title">{section.title}</h3>
                                <LegalText body={section.body} />
                            </div>
                        ))}
                    </section>
                ))}
            </div>
        </div>
    );
}
