// Pestañas y periodos de Estadísticas (Admin). Van en la URL: /admin/stats?tab=moderation&period=90d
export type StatsTab = 'community' | 'content' | 'music' | 'moderation' | 'inbox';

export const STATS_TABS: { value: StatsTab; label: string }[] = [
    { value: 'community', label: 'Comunidad' },
    { value: 'content', label: 'Contenido' },
    { value: 'music', label: 'Música' },
    { value: 'moderation', label: 'Moderación' },
    { value: 'inbox', label: 'Bandeja' },
];

export type Period = '7d' | '30d' | '90d' | '12m';

export const PERIODS: { value: Period; label: string; previous: string }[] = [
    { value: '7d', label: '7 días', previous: 'la semana anterior' },
    { value: '30d', label: '30 días', previous: 'los 30 días anteriores' },
    { value: '90d', label: '90 días', previous: 'los 90 días anteriores' },
    { value: '12m', label: '12 meses', previous: 'los 12 meses anteriores' },
];

export const DEFAULT_TAB: StatsTab = 'community';
export const DEFAULT_PERIOD: Period = '30d';

type Param = string | string[] | undefined;
export const parseTab = (value: Param): StatsTab => STATS_TABS.find((t) => t.value === value)?.value ?? DEFAULT_TAB;
export const parsePeriod = (value: Param): Period => PERIODS.find((p) => p.value === value)?.value ?? DEFAULT_PERIOD;

export function statsHref(tab: StatsTab, period: Period): string {
    const params = new URLSearchParams();
    if (tab !== DEFAULT_TAB) params.set('tab', tab);
    if (period !== DEFAULT_PERIOD) params.set('period', period);
    const query = params.toString();
    return query ? `/admin/stats?${query}` : '/admin/stats';
}

/** 7 y 30 días: un punto por día; 90 días: 13 semanas; 12 meses: un punto por mes. El último punto es hoy (o el mes de hoy) */
const SHAPE: Record<Exclude<Period, '12m'>, { points: number; step: number }> = {
    '7d': { points: 7, step: 1 },
    '30d': { points: 30, step: 1 },
    '90d': { points: 13, step: 7 },
};
const MONTH_POINTS = 12;

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PeriodPlan {
    /** Primer día, AAAA-MM-DD */
    start: string;
    /** Días de cada punto; null: meses */
    step: number | null;
    /** Lo que separa este periodo del anterior, para Postgres */
    length: string;
    labels: string[];
    /** Cuántos días lleva cada punto (el mes de hoy no está entero) */
    days: number[];
}

/** today: AAAA-MM-DD. Las cuentas van en UTC para que no las muevan los cambios de hora */
export function planPeriod(period: Period, today: string): PeriodPlan {
    const now = new Date(`${today}T00:00:00Z`);
    if (period === '12m') {
        const months = Array.from({ length: MONTH_POINTS }, (_, i) =>
            new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTH_POINTS - 1 - i), 1)));
        const daysIn = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        return {
            start: months[0].toISOString().slice(0, 10),
            step: null,
            length: '12 months',
            labels: months.map((d) => MONTHS[d.getUTCMonth()]),
            days: months.map((d, i) => (i === MONTH_POINTS - 1 ? now.getUTCDate() : daysIn(d))),
        };
    }
    const { points, step } = SHAPE[period];
    const starts = Array.from({ length: points }, (_, i) => new Date(now.getTime() - (points * step - 1 - i * step) * DAY_MS));
    return {
        start: starts[0].toISOString().slice(0, 10),
        step,
        length: `${points * step} days`,
        labels: starts.map((d) => (period === '7d' ? WEEKDAYS[d.getUTCDay()] : `${d.getUTCDate()}/${d.getUTCMonth() + 1}`)),
        days: starts.map(() => step),
    };
}
