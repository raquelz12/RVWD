import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Aquí y no en la página, que es 'use client'
export const metadata: Metadata = {
    title: 'Sobre nosotros',
    description: 'Por qué existe RVWD, la red social para reseñar música y descubrir discos nuevos, y quién está detrás.',
};

export default function AboutLayout({ children }: { children: ReactNode }) {
    return children;
}
