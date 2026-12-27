import type { Metadata } from 'next';
import '@/styles/status-page.css';
import './maintenance.css';
import { CONTACT_EMAIL } from '@/app/lib/siteSettings';
import { getSiteSettings } from '@/lib/siteSettings';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Estamos haciendo mejoras', robots: NO_INDEX };

export default async function MaintenancePage() {
    const { message, returnTime } = (await getSiteSettings()).maintenance;

    return (
        <div className="status-page">
            <h1 className="maintenance-title">Estamos haciendo mejoras</h1>
            {!returnTime && (
                <p className="status-description">Volvemos enseguida.</p>
            )}
            <p className="status-description">{message}</p>
            {returnTime && (
                <p className="maintenance-time">Volvemos sobre las {returnTime}</p>
            )}
            {/* Correo y no /contact: durante el mantenimiento el formulario tampoco funciona */}
            <p className="status-helper-text">
                ¿Urgente? Escríbenos a <a href={`mailto:${CONTACT_EMAIL}`} className="inline-link">{CONTACT_EMAIL}</a>.
            </p>
        </div>
    );
}
