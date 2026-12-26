// Envío de correos por SMTP. Vale para Gmail y, cuando haya dominio propio, para Resend: solo cambian las variables
// (ver .env.example). Sin ellas, en desarrollo el correo se escribe en la terminal de `npm run dev`. Solo para el servidor.
import 'server-only';
import { createTransport, type Transporter } from 'nodemailer';
import { LOGO_PNG } from './emailLogo';
import { LOGO_CID, renderEmail, type EmailContent } from './emailTemplate';

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = process.env;
const isConfigured = !!(SMTP_USER && SMTP_PASSWORD);
const isProduction = process.env.NODE_ENV === 'production';

/** En producción, sin las variables no se puede mandar nada */
export const canSendEmail = isConfigured || !isProduction;

/** Hay alguien esperando a que se mande: mejor un error que una página colgada */
const TIMEOUT_MS = 10_000;

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
    const port = Number(SMTP_PORT) || 465;
    transporter ??= createTransport({
        host: SMTP_HOST || 'smtp.gmail.com',
        port,
        // 465 va cifrado desde el principio; en los demás se exige antes de mandar la contraseña
        secure: port === 465,
        requireTLS: port !== 465,
        // Google enseña la contraseña de aplicación en grupos de 4 letras, con espacios
        auth: { user: SMTP_USER, pass: SMTP_PASSWORD?.replaceAll(' ', '') },
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
    });
    return transporter;
}

export type Email = EmailContent & { to: string };

/** Lanza un error si no se ha podido mandar */
export async function sendEmail({ to, ...content }: Email): Promise<void> {
    const { text, html } = renderEmail(content, process.env.BETTER_AUTH_URL ?? '');
    if (isConfigured) {
        await getTransporter().sendMail({
            from: { name: 'RVWD', address: EMAIL_FROM || SMTP_USER! },
            // Como objeto: así una dirección con comas no se convierte en varias
            to: { name: '', address: to },
            subject: content.subject,
            text,
            html,
            attachments: [{ filename: 'rvwd.png', content: LOGO_PNG, encoding: 'base64', cid: LOGO_CID, contentDisposition: 'inline' }],
        });
        return;
    }
    // En producción no se escriben enlaces en los logs: tienen tokens de acceso
    if (isProduction) throw new Error('El envío de correos no está configurado (SMTP_USER y SMTP_PASSWORD)');
    const line = '─'.repeat(42);
    console.info(`\n${line}\nCorreo (solo desarrollo)\nPara:   ${to}\nAsunto: ${content.subject}\n\n${text}\n${line}\n`);
}
