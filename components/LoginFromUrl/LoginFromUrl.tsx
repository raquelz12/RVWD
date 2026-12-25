'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useModal } from '@/context/ModalContext';
import { safeNext } from '@/app/lib/protectedPaths';

/** Abre el login al llegar a la portada desde una página con sesión: /?login=1&next=/settings */
function LoginFromUrlContent() {
    const { openLogin } = useModal();
    const searchParams = useSearchParams();
    const wanted = searchParams.has('login');
    const next = searchParams.get('next');

    useEffect(() => {
        if (!wanted) return;
        openLogin(safeNext(next, window.location.origin));
        // La URL se deja limpia: al recargar o compartirla no se vuelve a abrir. Sin router: pedir / otra vez pasaría por el proxy
        window.history.replaceState(null, '', '/');
        // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar la URL
    }, [wanted, next]);

    return null;
}

export default function LoginFromUrl() {
    return (
        <Suspense fallback={null}>
            <LoginFromUrlContent />
        </Suspense>
    );
}
