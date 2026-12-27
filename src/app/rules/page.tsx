import type { Metadata } from 'next';
import '@/styles/text-page.css';
import './rules.css';
import LegalText, { LegalInline } from '../../../components/LegalText/LegalText';
import { AUTO_SUSPEND_DAYS, SANCTION_EXPIRY_DAYS } from '@/app/lib/adminModeration';
import { getLegalPage } from '@/lib/legal';
import RulesAccordion from './RulesAccordion';

export const metadata: Metadata = {
    title: 'Normas de la comunidad',
    description: 'Qué se puede y qué no se puede hacer en RVWD, y qué pasa si alguien no cumple las normas.',
};

// Las normas y la información extra se editan desde Admin > Ajustes. Las sanciones no: son las reglas de src/app/lib/adminModeration.ts
export default async function NormasPage() {
    const { title, intro, groups } = await getLegalPage('rules');
    return (
        <div className="text-page">
            <div className="text-page-header">
                <h1 className="page-title">{title}</h1>
                <p className="text-page-intro"><LegalInline text={intro} /></p>
            </div>
            <div className="rules-columns-layout">
                {/* Normas */}
                <section>
                    <h2 className="section-title rules-col-title">¿Cuáles son las normas?</h2>
                    <RulesAccordion rules={groups.normas.map(({ id, title, body }) => ({ id, title, text: <LegalText body={body} /> }))} />
                </section>
                {/* Sanciones */}
                <section>
                    <h2 className="section-title rules-col-title">¿Qué pasa si alguien no cumple las normas?</h2>
                    <p className="sanciones-intro">
                        Revisamos cada denuncia y actuamos de forma proporcional. Usamos un sistema de tres sanciones:
                    </p>
                    <ol className="sanciones-list">
                        <li className="sancion-card sancion-aviso">
                            <span className="sancion-badge">Sanción 1: aviso</span>
                            <p>Te comunicamos qué norma se ha incumplido y qué contenido está afectado.</p>
                        </li>
                        <li className="sancion-card sancion-mute">
                            <span className="sancion-badge">Sanción 2: suspensión temporal</span>
                            <p>No podrás publicar ni comentar durante <strong>{AUTO_SUSPEND_DAYS} días</strong>.</p>
                        </li>
                        <li className="sancion-card sancion-ban">
                            <span className="sancion-badge">Sanción 3: baneo</span>
                            <p>Cerramos tu cuenta de forma permanente.</p>
                        </li>
                    </ol>
                    <p className="sanciones-note">
                        Cada sanción caduca a los <strong>{SANCTION_EXPIRY_DAYS} días</strong> si no hay nuevas infracciones.
                    </p>
                    <div className="extra-info-blocks">
                        {groups.mas.map((section) => (
                            <div key={section.id} className="text-block">
                                <h3 className="block-title">{section.title}</h3>
                                <LegalText body={section.body} />
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
}
