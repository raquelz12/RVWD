import { Suspense, type ReactNode } from 'react';
import { requireAdmin, requireUser } from '@/lib/session';

interface RequireSessionProps {
    children: ReactNode;
    /** Sección a la que se vuelve al iniciar sesión */
    path: string;
    /** Solo para admin */
    admin?: boolean;
}

/**
 * Se pone en el layout.tsx de cada sección con sesión y, además, en sus páginas de servidor (o requireUser / requireAdmin).
 * Con solo el layout no basta: Next prepara la página aparte y su contenido llegaría en el HTML aunque no se viera.
 */
export default function RequireSession(props: RequireSessionProps) {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Gate {...props} />
        </Suspense>
    );
}

async function Gate({ children, path, admin }: RequireSessionProps) {
    if (admin) await requireAdmin();
    else await requireUser(path);
    return children;
}
