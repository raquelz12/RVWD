// El aspecto de los correos, con los colores de la web. Los estilos van en cada etiqueta y con tablas:
// muchos programas de correo ignoran lo demás
import { LOGO_HEIGHT, LOGO_WIDTH } from './emailLogo';

export interface EmailContent {
    subject: string;
    title: string;
    /** Los párrafos se separan con una línea en blanco */
    text: string;
    /** El botón principal (confirmar, cambiar contraseña...) */
    action?: { label: string; url: string };
    /** Un recuadro aparte: el mensaje al que se responde */
    quote?: { label: string; text: string };
    /** Por qué le llega. Va al pie */
    reason: string;
    /** En los que se pueden desactivar: enlace a Ajustes en el pie */
    settingsLink?: boolean;
}

/** La imagen adjunta de la cabecera (ver sendEmail) */
export const LOGO_CID = 'logo@rvwd';

// Los de globals.css, sin transparencias
const COLOR = {
    page: '#0a0a0a',
    card: '#182226',
    border: '#2c3b41',
    quote: '#243035',
    red: '#94314F',
    text: '#E2F0F0',
    soft: '#a9b8bb',
    link: '#e98aa6',
};
const FONT = "font-family:Raleway,'Segoe UI',Helvetica,Arial,sans-serif";

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const withBreaks = (text: string) => escapeHtml(text).replaceAll('\n', '<br>');
const table = (attributes: string, content: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attributes}>${content}</table>`;

/**
 * "¡Hola, Ana!". Sin nombre si no parece uno: quien se registra con el email de otra persona podría
 * usarlo para mandarle publicidad desde nuestra dirección
 */
export const hello = (name: string) => (/^[\p{L}\p{M}'’ -]{1,30}$/u.test(name) ? `¡Hola, ${name.trim()}!` : '¡Hola!');

function renderAction({ label, url }: { label: string; url: string }): string {
    const href = escapeHtml(url);
    const button = `<a href="${href}" style="display:inline-block;padding:14px 32px;${FONT};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>`;
    return `${table('style="margin:28px 0"', `<tr><td bgcolor="${COLOR.red}" style="background:${COLOR.red};border-radius:999px">${button}</td></tr>`)}
<p style="margin:0;font-size:13px;line-height:1.6;color:${COLOR.soft}">¿No funciona el botón? Copia este enlace en el navegador:<br><a href="${href}" style="color:${COLOR.link};word-break:break-all">${href}</a></p>`;
}

const renderQuote = ({ label, text }: { label: string; text: string }) =>
    table('width="100%" style="margin-top:12px"', `<tr><td bgcolor="${COLOR.quote}" style="background:${COLOR.quote};border-left:3px solid ${COLOR.red};border-radius:0 10px 10px 0;padding:14px 18px;${FONT}">
<p style="margin:0 0 6px;font-size:13px;color:${COLOR.soft}">${escapeHtml(label)}</p>
<p style="margin:0;font-size:15px;line-height:1.6;color:${COLOR.text};word-break:break-word">${withBreaks(text)}</p></td></tr>`);

/** Las dos versiones de un correo: con formato y solo texto. siteUrl: la dirección de la web, para los enlaces del pie */
export function renderEmail({ subject, title, text, action, quote, reason, settingsLink }: EmailContent, siteUrl: string): { text: string; html: string } {
    const paragraphs = text.trim().split(/\n{2,}/);
    const footerLink = (path: string, label: string) => `<a href="${escapeHtml(siteUrl + path)}" style="color:${COLOR.soft}">${label}</a>`;
    const content = [
        `<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;font-weight:700;color:${COLOR.text}">${escapeHtml(title)}</h1>`,
        ...paragraphs.map((paragraph) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${COLOR.text};word-break:break-word">${withBreaks(paragraph)}</p>`),
        action ? renderAction(action) : '',
        quote ? renderQuote(quote) : '',
    ].join('\n');
    const rows = `<tr><td align="center" style="padding:0 0 20px"><img src="cid:${LOGO_CID}" width="${LOGO_WIDTH}" height="${LOGO_HEIGHT}" alt="RVWD" style="display:block;border:0;color:${COLOR.text};font-size:24px;font-weight:700"></td></tr>
<tr><td bgcolor="${COLOR.card}" style="background:${COLOR.card};border:1px solid ${COLOR.border};border-top:4px solid ${COLOR.red};border-radius:16px;padding:32px;${FONT};color:${COLOR.text}">
${content}
</td></tr>
<tr><td align="center" style="padding:20px 12px 0;${FONT};font-size:12px;line-height:1.7;color:${COLOR.soft}">${withBreaks(reason)}<br>${settingsLink ? `${footerLink('/settings', 'Ajustes')} · ` : ''}${footerLink('/rules', 'Normas')} · ${footerLink('/privacy', 'Privacidad')} · ${footerLink('/contact', 'Contacto')}</td></tr>`;
    return {
        text: [
            text.trim(),
            action && `${action.label}: ${action.url}`,
            quote && `———\n${quote.label}:\n${quote.text}`,
            `———\n${reason}${settingsLink ? `\n${siteUrl}/settings` : ''}`,
        ].filter(Boolean).join('\n\n'),
        // El primer texto, oculto, es el que enseña la lista de correos junto al asunto
        html: `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${COLOR.page}">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(paragraphs.slice(0, 2).join(' ').slice(0, 140))}</div>
${table(`width="100%" bgcolor="${COLOR.page}" style="background:${COLOR.page}"`, `<tr><td align="center" style="padding:32px 16px">${table('width="100%" style="max-width:560px"', rows)}</td></tr>`)}
</body></html>`,
    };
}
