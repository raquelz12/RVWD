// Envío de correos. TODO (paso 7): mandarlos con Resend cuando haya dominio propio.
// Mientras tanto, en desarrollo el correo se escribe en la terminal de `npm run dev`
// para poder abrir el enlace y probar los flujos.
import 'server-only';

interface Email {
    to: string;
    subject: string;
    text: string;
    /** El enlace principal del correo (confirmar, cambiar contraseña...) */
    url?: string;
}

export async function sendEmail({ to, subject, text, url }: Email): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
        // En producción no se escriben enlaces en los logs: tienen tokens de acceso
        throw new Error('El envío de correos todavía no está configurado (Resend, paso 7)');
    }
    console.info(
        [
            '',
            '──────── Correo (solo desarrollo) ────────',
            `Para:   ${to}`,
            `Asunto: ${subject}`,
            '',
            text,
            ...(url ? ['', `Enlace: ${url}`] : []),
            '──────────────────────────────────────────',
            '',
        ].join('\n'),
    );
}
