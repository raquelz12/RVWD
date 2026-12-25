/** Date → "24/12/2026", siempre en hora de España (el servidor puede estar en otra) */
export const formatDay = (date: Date) =>
    new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Europe/Madrid',
    }).format(date);
