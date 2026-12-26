import Link from 'next/link';
import './admin-shared.css';

/** Una ficha de admin que no existe */
export default function NotFoundDetail({ backHref, backLabel, text }: { backHref: string; backLabel: string; text: string }) {
    return (
        <div className="admin-detail-container">
            <div className="admin-detail-topbar">
                <Link href={backHref} className="custom-button text back-btn">{backLabel}</Link>
            </div>
            <p className="admin-empty-message">{text}</p>
        </div>
    );
}
