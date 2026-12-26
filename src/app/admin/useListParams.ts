'use client';

import { useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Los filtros de un listado de admin viven en la URL. Un valor vacío quita ese parámetro */
export function useListParams() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [pending, startTransition] = useTransition();

    const hrefWith = (changes: Record<string, string>) => {
        const params = new URLSearchParams(searchParams);
        // Al filtrar u ordenar se vuelve a la primera página
        params.delete('page');
        for (const [name, value] of Object.entries(changes)) {
            if (value) params.set(name, value);
            else params.delete(name);
        }
        const query = params.toString();
        return query ? `${pathname}?${query}` : pathname;
    };

    const setParams = (changes: Record<string, string>) =>
        startTransition(() => router.replace(hrefWith(changes), { scroll: false }));

    return { hrefWith, setParams, pending };
}
