'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Rvw from '../Rvw/Rvw';

const CHECK_EVERY_MS = 2 * 60_000;
/** Con la pestaña abierta y olvidada se deja de preguntar; al volver a ella se empieza otra vez */
const MAX_CHECKS = 15;

/** "RVWS nuevas": solo sale si se ha publicado alguna desde `since`, cuando se cargó el feed (fecha ISO) */
export default function NewReviewsButton({ since }: { since: string }) {
    const router = useRouter();
    const [newSince, setNewSince] = useState<string | null>(null);
    // Al recargar el feed cambia `since` y el botón se va solo
    const hasNew = newSince === since;

    useEffect(() => {
        if (hasNew) return;
        const controller = new AbortController();
        let checks = 0;
        const check = async () => {
            if (document.hidden || checks >= MAX_CHECKS) return;
            checks += 1;
            try {
                const response = await fetch(`/api/feed/new?desde=${encodeURIComponent(since)}`, { signal: controller.signal });
                if (response.ok && (await response.json()).hasNew && !controller.signal.aborted) setNewSince(since);
            } catch {
                // Sin conexión: se vuelve a mirar en la siguiente
            }
        };
        const onVisible = () => {
            if (document.hidden) return;
            checks = 0;
            check();
        };
        const timer = setInterval(check, CHECK_EVERY_MS);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
            controller.abort();
        };
    }, [since, hasNew]);

    const showNew = () => {
        router.refresh();
        window.scrollTo({ top: 0 });
    };

    return (
        <div className="show-new-wrapper" role="status">
            {hasNew && (
                <button type="button" className="show-new" onClick={showNew}>
                    <img src="/arrow-up-long-solid-full.svg" alt="" />
                    <span><Rvw>RVWS</Rvw> nuevas</span>
                </button>
            )}
        </div>
    );
}
