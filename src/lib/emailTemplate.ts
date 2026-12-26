// El aspecto de los correos. Los estilos van en cada etiqueta y con tablas: muchos programas de correo ignoran lo demás

export interface EmailContent {
    subject: string;
    /** Los párrafos se separan con una línea en blanco */
    text: string;
    /** El botón principal (confirmar, cambiar contraseña...) */
    action?: { label: string; url: string };
}

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const FONT = 'font-family:Arial,Helvetica,sans-serif';

/** Las dos versiones de un correo: con formato y solo texto */
export function renderEmail({ subject, text, action }: EmailContent): { text: string; html: string } {
    const paragraphs = text.trim().split(/\n{2,}/)
        .map((paragraph) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${escapeHtml(paragraph).replaceAll('\n', '<br>')}</p>`)
        .join('');
    const url = action && escapeHtml(action.url);
    const button = action
        ? `<p style="margin:24px 0"><a href="${url}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#94314F;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${escapeHtml(action.label)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#52525b">Si el botón no funciona, copia este enlace en el navegador:<br><a href="${url}" style="color:#94314F;word-break:break-all">${url}</a></p>`
        : '';
    return {
        text: action ? `${text.trim()}\n\n${action.label}: ${action.url}` : text.trim(),
        html: `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;color:#18181b;${FONT}">
<tr><td style="padding:20px 32px;background:#141414;border-radius:12px 12px 0 0;color:#E2F0F0;font-size:24px;font-weight:bold;letter-spacing:1px">RVWD</td></tr>
<tr><td style="padding:32px;${FONT}">${paragraphs}${button}</td></tr>
</table></td></tr></table>
</body></html>`,
    };
}
