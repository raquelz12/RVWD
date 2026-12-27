import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Aquí y no en la página, que es 'use client'
export const metadata: Metadata = {
    title: 'Contacto',
    description: 'Escríbenos si tienes una duda, un problema con tu cuenta o una propuesta para RVWD.',
};

export default function ContactLayout({ children }: { children: ReactNode }) {
    return children;
}
