// Reglas de los comentarios que comparten los formularios y el servidor
export const COMMENT_MAX = 500;

/** Lo deja listo para guardar. Si no vale, null */
export function parseComment(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const text = value.replace(/\r\n/g, '\n').trim();
    return text && text.length <= COMMENT_MAX ? text : null;
}

/** Enlace a un comentario. En la consulta, para que se cargue aunque sea antiguo; en el ancla, para bajar hasta él */
export const commentHref = (reviewId: string, commentId: string) => `/reviews/${reviewId}?comentario=${commentId}#comentario-${commentId}`;
