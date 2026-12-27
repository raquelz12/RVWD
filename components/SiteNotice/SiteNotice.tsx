import type { SiteNotice as Notice } from '@/app/lib/siteSettings';
import './SiteNotice.css';

/** El aviso general de Admin > Ajustes, arriba en toda la web */
export default function SiteNotice({ notice }: { notice: Notice }) {
    return (
        <p className={`site-notice ${notice.tone}`}>
            {notice.tone === 'warning' && <strong>Importante: </strong>}
            {notice.text}
        </p>
    );
}
