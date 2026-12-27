import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import type { AdminSearchParams } from '@/app/lib/adminLists';
import { PERIODS, STATS_TABS, parsePeriod, parseTab, statsHref, type Period, type StatsTab } from '@/app/lib/stats';
import { MIN_RATED, getCommunityStats, getContentStats, getInboxStats, getModerationStats, getMusicStats } from '@/lib/admin/stats';
import { requireAdmin } from '@/lib/session';
import { BarChart, LineChart, RankList, SplitBar, StatCard } from './charts';
import '../admin-shared.css';
import './stats.css';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Estadísticas');

interface SectionProps {
    period: Period;
    comparedTo: string;
    /** false: no se enseña la diferencia con el periodo anterior */
    canCompare: boolean;
}

const SECTIONS: Record<StatsTab, (props: SectionProps) => Promise<ReactNode>> = {
    community: CommunitySection,
    content: ContentSection,
    music: MusicSection,
    moderation: ModerationSection,
    inbox: InboxSection,
};

// Con muchos puntos (30 días) se muestra solo una de cada 5 etiquetas del eje
const labelEveryFor = (period: Period) => (period === '30d' ? 5 : period === '90d' ? 2 : 1);

export default function AdminStatsPage({ searchParams }: { searchParams: AdminSearchParams }) {
    return (
        <Suspense fallback={null}>
            <AdminStats searchParams={searchParams} />
        </Suspense>
    );
}

/** Solo se piden los números de la pestaña abierta */
async function AdminStats({ searchParams }: { searchParams: AdminSearchParams }) {
    await requireAdmin();
    const params = await searchParams;
    const tab = parseTab(params.tab);
    const period = parsePeriod(params.period);
    const { previous } = PERIODS.find((p) => p.value === period)!;
    // Los mensajes de la Bandeja se borran al año: no queda con qué comparar 12 meses
    const canCompare = !(tab === 'inbox' && period === '12m');
    const section = await SECTIONS[tab]({ period, comparedTo: previous, canCompare });

    return (
        <div className="admin-list-container stats-container">
            <header className="stats-header">
                <div className="admin-list-header">
                    <h1 className="page-title">Estadísticas</h1>
                    <p>{canCompare ? `Comparado con ${previous}` : 'Sin comparación: los mensajes se borran a los 12 meses'}</p>
                </div>
                <nav className="stats-period" aria-label="Periodo">
                    {PERIODS.map((p) => (
                        <Link
                            key={p.value}
                            href={statsHref(tab, p.value)}
                            replace
                            scroll={false}
                            className={`stats-period-btn ${period === p.value ? 'active' : ''}`}
                            aria-current={period === p.value ? 'true' : undefined}
                        >
                            {p.label}
                        </Link>
                    ))}
                </nav>
            </header>

            <nav className="admin-tabs" aria-label="Secciones de estadísticas">
                {STATS_TABS.map((t) => (
                    <Link
                        key={t.value}
                        href={statsHref(t.value, period)}
                        replace
                        scroll={false}
                        className={`admin-tab ${tab === t.value ? 'active' : ''}`}
                        aria-current={tab === t.value ? 'page' : undefined}
                    >
                        {t.label}
                    </Link>
                ))}
            </nav>

            {section}
        </div>
    );
}

function Panel({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
    return (
        <section className={`stats-panel ${className}`}>
            <header className="stats-panel-head">
                <h2 className="block-title">{title}</h2>
                {subtitle && <span className="stats-panel-sub">{subtitle}</span>}
            </header>
            {children}
        </section>
    );
}

const seriesData = (labels: string[], values: number[]) => labels.map((label, i) => ({ label, value: values[i] }));

/* ---------- Comunidad ---------- */

async function CommunitySection({ period, comparedTo }: SectionProps) {
    const c = await getCommunityStats(period);
    const { users, returned } = c.retention;
    const retention = users > 0 ? Math.round((returned / users) * 100) : null;
    return (
        <>
            <div className="stats-cards">
                <StatCard label="Usuarios totales" value={c.totalUsers.total} previous={c.totalUsers.previousTotal} trend={c.totalUsers.values} comparedTo={comparedTo} />
                <StatCard label="Usuarios nuevos" value={c.newUsers.total} previous={c.newUsers.previousTotal} trend={c.newUsers.values} comparedTo={comparedTo} />
                <StatCard label="Participan al día" value={c.participants.total} previous={c.participants.previousTotal} decimals={1} trend={c.participants.values} comparedTo={comparedTo} hint="de media" />
                <StatCard label="Retención" value={retention} suffix=" %" hint="ahora mismo" />
            </div>
            <div className="stats-grid">
                <Panel title="Usuarios nuevos" subtitle={period === '12m' ? 'Por mes' : period === '90d' ? 'Por semana' : 'Por día'} className="wide">
                    <BarChart data={seriesData(c.labels, c.newUsers.values)} labelEvery={labelEveryFor(period)} />
                </Panel>
                <Panel title="Han participado" subtitle="Personas al día que publican, comentan, dan favs o siguen a alguien" className="wide">
                    <LineChart
                        labels={c.labels}
                        labelEvery={labelEveryFor(period)}
                        average
                        series={[
                            { name: 'Este periodo', values: c.participants.values, tone: 'light' },
                            { name: 'Periodo anterior', values: c.participants.previous, tone: 'red' },
                        ]}
                    />
                </Panel>
                <Panel title="¿Qué es la retención?" className="wide stats-note">
                    <p>
                        {retention === null ? (
                            'Es cuánta gente vuelve a la web pasado su primer mes. Todavía no se puede calcular: nadie se registró hace entre 30 y 60 días.'
                        ) : (
                            <>
                                De {users === 1 ? 'la única persona que se registró' : `las ${users} personas que se registraron`} hace entre 30 y 60 días,
                                el <strong>{retention} %</strong> ha vuelto pasado su primer mes. Es la cifra que dice si la gente se queda en la web
                                después de probarla.
                            </>
                        )}
                    </p>
                </Panel>
            </div>
        </>
    );
}

/* ---------- Contenido ---------- */

async function ContentSection({ period, comparedTo }: SectionProps) {
    const c = await getContentStats(period);
    return (
        <>
            <div className="stats-cards">
                <StatCard label="RVWs publicadas" value={c.rvws.total} previous={c.rvws.previousTotal} trend={c.rvws.values} comparedTo={comparedTo} />
                <StatCard label="Comentarios" value={c.comments.total} previous={c.comments.previousTotal} trend={c.comments.values} comparedTo={comparedTo} />
                <StatCard label="Favs" value={c.favs.total} previous={c.favs.previousTotal} trend={c.favs.values} comparedTo={comparedTo} hint="a RVWs y comentarios" />
                <StatCard label="Nota media" value={c.averageScore.total} previous={c.averageScore.previousTotal} decimals={1} trend={c.averageScore.values} comparedTo={comparedTo} />
            </div>
            <div className="stats-grid">
                <Panel title="Actividad" subtitle="RVWs y comentarios" className="wide">
                    <LineChart
                        labels={c.labels}
                        labelEvery={labelEveryFor(period)}
                        series={[
                            { name: 'Comentarios', values: c.comments.values, tone: 'light' },
                            { name: 'RVWs', values: c.rvws.values, tone: 'red' },
                        ]}
                    />
                </Panel>
                <Panel title="Reparto de notas" subtitle="RVWs con cada nota, redondeada" className="wide">
                    <BarChart data={c.scoreDistribution} unit=" RVWs" />
                </Panel>
                <Panel title="RVWs con más favs">
                    <RankList items={c.topReviews} numbered />
                </Panel>
                <Panel title="Usuarios más activos" subtitle="RVWs publicadas">
                    <RankList items={c.topUsers} numbered />
                </Panel>
            </div>
        </>
    );
}

/* ---------- Música ---------- */

async function MusicSection({ period, comparedTo }: SectionProps) {
    const m = await getMusicStats(period);
    const notRated = `Ningún disco llega a ${MIN_RATED} RVWs en este periodo.`;
    return (
        <>
            <div className="stats-cards">
                <StatCard label="RVWs de álbumes" value={m.albums.total} previous={m.albums.previousTotal} trend={m.albums.values} comparedTo={comparedTo} />
                <StatCard label="RVWs de canciones" value={m.songs.total} previous={m.songs.previousTotal} trend={m.songs.values} comparedTo={comparedTo} />
                <StatCard label="RVWs de artistas" value={m.artists.total} previous={m.artists.previousTotal} trend={m.artists.values} comparedTo={comparedTo} />
                <StatCard label="Artistas reseñados" value={m.reviewedArtists.total} previous={m.reviewedArtists.previousTotal} trend={m.reviewedArtists.values} comparedTo={comparedTo} hint="distintos" />
            </div>
            <div className="stats-grid">
                <Panel title="Álbumes, canciones y artistas" subtitle="Qué se reseña más" className="wide">
                    <SplitBar
                        parts={[
                            { label: 'Álbumes', value: m.albums.total, tone: 'light' },
                            { label: 'Canciones', value: m.songs.total, tone: 'red' },
                            { label: 'Artistas', value: m.artists.total, tone: 'muted' },
                        ]}
                    />
                </Panel>
                <Panel title="Artistas más reseñados" subtitle="Con sus discos y canciones">
                    <RankList items={m.topArtists} numbered />
                </Panel>
                <Panel title="Álbumes más reseñados">
                    <RankList items={m.topAlbums} numbered />
                </Panel>
                <Panel title="Mejor valorados" subtitle={`Mínimo ${MIN_RATED} RVWs`}>
                    <RankList items={m.bestRated} decimals={1} max={10} empty={notRated} />
                </Panel>
                <Panel title="Peor valorados" subtitle={`Mínimo ${MIN_RATED} RVWs`}>
                    <RankList items={m.worstRated} decimals={1} max={10} empty={notRated} />
                </Panel>
            </div>
        </>
    );
}

/* ---------- Moderación ---------- */

async function ModerationSection({ period, comparedTo }: SectionProps) {
    const m = await getModerationStats(period);
    return (
        <>
            <div className="stats-cards">
                <StatCard label="Denuncias recibidas" value={m.received.total} previous={m.received.previousTotal} trend={m.received.values} invert comparedTo={comparedTo} />
                <StatCard label="Denuncias resueltas" value={m.resolved.total} previous={m.resolved.previousTotal} trend={m.resolved.values} comparedTo={comparedTo} />
                <StatCard label="Tiempo de resolución" value={m.resolutionHours.total} previous={m.resolutionHours.previousTotal} decimals={1} suffix=" h" trend={m.resolutionHours.values} invert comparedTo={comparedTo} hint="de media" />
                <StatCard label="Sanciones" value={m.sanctions.total} previous={m.sanctions.previousTotal} trend={m.sanctions.values} invert comparedTo={comparedTo} />
            </div>
            <div className="stats-grid">
                <Panel title="Recibidas y resueltas" subtitle="También las automáticas" className="wide">
                    <LineChart
                        labels={m.labels}
                        labelEvery={labelEveryFor(period)}
                        series={[
                            { name: 'Resueltas', values: m.resolved.values, tone: 'light' },
                            { name: 'Recibidas', values: m.received.values, tone: 'red' },
                        ]}
                    />
                </Panel>
                <Panel title="Resultado de las denuncias">
                    <SplitBar
                        parts={[
                            { label: 'Aplicadas', value: m.applied, tone: 'red' },
                            { label: 'Descartadas', value: m.dismissed, tone: 'muted' },
                        ]}
                    />
                    <ul className="stats-mini-list">
                        <li>
                            Suspensiones: <strong>{m.suspensions}</strong>
                        </li>
                        <li>
                            Baneos: <strong>{m.bans}</strong>
                        </li>
                    </ul>
                </Panel>
                <Panel title="Motivos más denunciados">
                    <RankList items={m.reasons} />
                </Panel>
            </div>
        </>
    );
}

/* ---------- Bandeja ---------- */

async function InboxSection({ period, comparedTo, canCompare }: SectionProps) {
    const b = await getInboxStats(period);
    const before = <T,>(value: T) => (canCompare ? value : undefined);
    return (
        <>
            <div className="stats-cards">
                <StatCard label="Mensajes de contacto" value={b.contact.total} previous={before(b.contact.previousTotal)} trend={b.contact.values} comparedTo={comparedTo} />
                <StatCard label="Sugerencias" value={b.suggestions.total} previous={before(b.suggestions.previousTotal)} trend={b.suggestions.values} comparedTo={comparedTo} />
                <StatCard label="Primera respuesta" value={b.firstReplyHours.total} previous={before(b.firstReplyHours.previousTotal)} decimals={1} suffix=" h" trend={b.firstReplyHours.values} invert comparedTo={comparedTo} hint="de media" />
                <StatCard label="Sin responder" value={b.unanswered} hint="ahora mismo" />
            </div>
            <div className="stats-grid">
                <Panel title="Motivos de contacto">
                    <RankList items={b.contactReasons} />
                </Panel>
                <Panel title="Estado de las sugerencias" subtitle="Las recibidas en este periodo">
                    <RankList items={b.suggestions.total > 0 ? b.suggestionStates : []} max={b.suggestions.total} />
                </Panel>
            </div>
        </>
    );
}
