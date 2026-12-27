// Los números de Estadísticas y del dashboard, contados sobre las demás tablas. Quien llama comprueba que es admin. Solo para el servidor.
import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { REASON_LABEL } from '@/app/lib/adminModeration';
import { STATUSES, categoryLabel, type InboxStatus } from '@/app/lib/inbox';
import type { ReportReason } from '@/app/lib/reports';
import { planPeriod, type Period, type PeriodPlan } from '@/app/lib/stats';
import { visibleComment } from '../commentVisibility';
import { toDay } from '../dates';
import { COUNTED } from '../reviews';

const TOP = 5;
/** RVWs que necesita un disco para salir en mejor y peor valorados */
export const MIN_RATED = 5;

const counted = sql.raw(COUNTED);
const plan = (period: Period) => planPeriod(period, toDay(new Date()));

/** Hora de España, sin zona */
const local = (column: SQL) => sql`(${column} at time zone 'Europe/Madrid')`;
/** Solo lo de este periodo */
const since = (column: SQL, { start }: PeriodPlan) => sql`${local(column)} >= ${start}::timestamp`;

// ---------- Series ----------

export interface Metric {
    values: number[];
    previous: number[];
    total: number;
    previousTotal: number;
}

/** Medias: null donde no hay nada con lo que hacerla */
export interface Average {
    values: (number | null)[];
    total: number | null;
    previousTotal: number | null;
}

type Cell = { count: number; distinct: number; average: number | null };
type Side = { total: Cell; points: Cell[] };
type Series = Record<'now' | 'before', Side>;

const NOTHING: Cell = { count: 0, distinct: 0, average: null };

/**
 * Cuenta varias cosas a la vez, punto por punto, en este periodo y en el anterior. Cada consulta devuelve `at` (cuándo),
 * `who` (para contar distintos) y `amount` (para medias).
 * El periodo anterior se corta a esta misma hora: así no se compara un día a medias con uno entero
 */
async function readSeries<K extends string>(plan: PeriodPlan, sources: Record<K, SQL>): Promise<Record<K, Series>> {
    const keys = Object.keys(sources) as K[];
    const events = sql.join(keys.map((key) => sql`select ${key}::text as key, e.at, e.who::text as who, e.amount::float8 as amount from (${sources[key]}) e`), sql` union all `);
    const point = plan.step === null
        ? sql`((extract(year from t.at) - extract(year from ${plan.start}::date)) * 12 + extract(month from t.at) - extract(month from ${plan.start}::date))::int`
        : sql`(t.at::date - ${plan.start}::date) / ${plan.step}::int`;
    const { rows } = await db.execute<Cell & { key: K; side: 'now' | 'before'; point: number | null }>(sql`
        with placed as (
            select events.key, t.side, ${point} as point, events.who, events.amount
            from (${events}) events
            cross join lateral (values
                ('now', ${local(sql`events.at`)}),
                ('before', ${local(sql`events.at`)} + ${plan.length}::interval)
            ) t(side, at)
            where t.at >= ${plan.start}::timestamp and t.at <= ${local(sql`now()`)}
        )
        select key, side, point, count(*)::int as count, count(distinct who)::int as distinct, avg(amount)::float8 as average
        from placed group by grouping sets ((key, side, point), (key, side))`);

    const read = (key: K, side: 'now' | 'before'): Side => {
        const mine = rows.filter((row) => row.key === key && row.side === side);
        const at = (point: number | null) => mine.find((row) => row.point === point) ?? NOTHING;
        return { total: at(null), points: plan.labels.map((_, i) => at(i)) };
    };
    return Object.fromEntries(keys.map((key) => [key, { now: read(key, 'now'), before: read(key, 'before') }])) as Record<K, Series>;
}

const toMetric = ({ now, before }: Series, cell: 'count' | 'distinct' = 'count'): Metric => ({
    values: now.points.map((p) => p[cell]),
    previous: before.points.map((p) => p[cell]),
    total: now.total[cell],
    previousTotal: before.total[cell],
});

const toAverage = ({ now, before }: Series): Average => ({
    values: now.points.map((p) => p.average),
    total: now.total.average,
    previousTotal: before.total.average,
});

/** De un total a la media por día */
function perDay({ values, previous, total, previousTotal }: Metric, { days }: PeriodPlan): Metric {
    const all = days.reduce((a, b) => a + b, 0);
    return {
        values: values.map((v, i) => v / days[i]),
        previous: previous.map((v, i) => v / days[i]),
        total: total / all,
        previousTotal: previousTotal / all,
    };
}

/** Lo que devuelve cada consulta de readSeries */
const event = (at: SQL, { who = sql`null`, amount = sql`null` }: { who?: SQL; amount?: SQL } = {}) => sql`select ${at} as at, ${who} as who, ${amount} as amount`;

// ---------- Comunidad ----------

const newUsers = sql`${event(sql`u.created_at`)} from "user" u`;

/** Todo lo que cuenta como participar: publicar, comentar, dar un fav o seguir. Aunque luego se retire o se elimine */
const ACTIONS = sql`(
    select author_id as user_id, created_at from review where author_id is not null
    union all select author_id, created_at from comment where author_id is not null
    union all select user_id, created_at from fav_review
    union all select user_id, created_at from fav_comment
    union all select user_id, created_at from fav_artist
    union all select user_id, created_at from fav_album
    union all select user_id, created_at from fav_song
    union all select follower_id, created_at from follow
    union all select user_id, created_at from artist_follow
)`;

/** Una vez por persona y día. En el periodo anterior, lo de hoy a esta hora también se corta */
const participants = sql`${event(sql`min(a.created_at)`, { who: sql`a.user_id` })} from ${ACTIONS} a group by a.user_id, ${local(sql`a.created_at`)}::date`;

/** De quienes se registraron hace entre 30 y 60 días, cuántos han vuelto pasado su primer mes */
async function getRetention(): Promise<{ users: number; returned: number }> {
    const { rows } = await db.execute<{ users: number; returned: number }>(sql`
        select count(*)::int as users,
            (count(*) filter (where greatest(
                u.last_login_at,
                (select max(s.updated_at) from session s where s.user_id = u.id),
                (select max(a.created_at) from ${ACTIONS} a where a.user_id = u.id)
            ) >= u.created_at + interval '30 days'))::int as returned
        from "user" u
        where u.created_at > now() - interval '60 days' and u.created_at <= now() - interval '30 days'`);
    return rows[0];
}

/** Para el dashboard */
export async function getNewUsers(period: Period) {
    const p = plan(period);
    const series = await readSeries(p, { newUsers });
    return { labels: p.labels, ...toMetric(series.newUsers) };
}

export async function getCommunityStats(period: Period) {
    const p = plan(period);
    const [series, { rows }, retention] = await Promise.all([
        readSeries(p, { newUsers, participants }),
        db.execute<{ total: number }>(sql`select count(*)::int as total from "user"`),
        getRetention(),
    ]);
    const created = toMetric(series.newUsers);
    const { total } = rows[0];
    return {
        labels: p.labels,
        // Las cuentas ya borradas no dejan rastro: lo de fechas pasadas es aproximado
        totalUsers: {
            total,
            previousTotal: total - created.total,
            values: created.values.map((_, i) => total - created.values.slice(i + 1).reduce((a, b) => a + b, 0)),
        },
        newUsers: created,
        participants: perDay(toMetric(series.participants), p),
        retention,
    };
}

// ---------- Contenido ----------

export interface Ranked { label: string; sub?: string; value: number; href?: string }

/** Lo reseñado por una RVW con alias r, y su artista */
const targetJoins = sql`
    left join album on album.id = r.album_id
    left join song on song.id = r.song_id
    join artist on artist.id = coalesce(r.artist_id, album.artist_id, song.artist_id)`;

export async function getContentStats(period: Period) {
    const p = plan(period);
    const [series, scores, topReviews, topUsers] = await Promise.all([
        readSeries(p, {
            rvws: sql`${event(sql`r.created_at`, { amount: sql`r.score` })} from review r where ${counted}`,
            comments: sql`${event(sql`c.created_at`)} from comment c where ${visibleComment('c')}`,
            favs: sql`${event(sql`f.created_at`)} from (select created_at from fav_review union all select created_at from fav_comment) f`,
        }),
        db.execute<{ score: number; count: number }>(sql`
            select round(r.score)::int as score, count(*)::int as count from review r
            where ${counted} and ${since(sql`r.created_at`, p)} group by 1`),
        db.execute<{ id: string; title: string; subject: string; username: string | null; favs: number }>(sql`
            select r.id, r.title, coalesce(album.name, song.name, artist.name) as subject, u.username, f.favs
            from (select review_id, count(*)::int as favs from fav_review where ${since(sql`created_at`, p)} group by review_id) f
            join review r on r.id = f.review_id ${targetJoins}
            left join "user" u on u.id = r.author_id
            where ${counted} order by f.favs desc, r.created_at desc, r.id limit ${TOP}`),
        db.execute<{ id: string; username: string; name: string; rvws: number }>(sql`
            select u.id, u.username, concat_ws(' ', u.name, u.last_name) as name, count(*)::int as rvws
            from review r join "user" u on u.id = r.author_id
            where ${counted} and ${since(sql`r.created_at`, p)} group by u.id order by rvws desc, u.username limit ${TOP}`),
    ]);
    return {
        labels: p.labels,
        rvws: toMetric(series.rvws),
        comments: toMetric(series.comments),
        favs: toMetric(series.favs),
        averageScore: toAverage(series.rvws),
        scoreDistribution: Array.from({ length: 11 }, (_, score) => ({
            label: String(score),
            value: scores.rows.find((row) => row.score === score)?.count ?? 0,
        })),
        topReviews: topReviews.rows.map((r): Ranked => ({
            label: `«${r.title}»`, sub: [r.subject, r.username && `@${r.username}`].filter(Boolean).join(' · '), value: r.favs, href: `/admin/content/${r.id}`,
        })),
        topUsers: topUsers.rows.map((u): Ranked => ({ label: `@${u.username}`, sub: u.name, value: u.rvws, href: `/admin/users/${u.id}` })),
    };
}

// ---------- Música ----------

export async function getMusicStats(period: Period) {
    const p = plan(period);
    const inPeriod = sql`${counted} and ${since(sql`r.created_at`, p)}`;
    const reviewsOf = (column: SQL) => sql`${event(sql`r.created_at`)} from review r where ${counted} and ${column} is not null`;
    const [series, artists, albums] = await Promise.all([
        readSeries(p, {
            albums: reviewsOf(sql`r.album_id`),
            songs: reviewsOf(sql`r.song_id`),
            artists: reviewsOf(sql`r.artist_id`),
            reviewed: sql`${event(sql`r.created_at`, { who: sql`artist.id` })} from review r ${targetJoins} where ${counted}`,
        }),
        db.execute<{ id: string; name: string; rvws: number }>(sql`
            select artist.id, artist.name, count(*)::int as rvws from review r ${targetJoins}
            where ${inPeriod} group by artist.id order by rvws desc, artist.name limit ${TOP}`),
        db.execute<{ id: string; name: string; artist: string; rvws: number; average: number }>(sql`
            select album.id, album.name, artist.name as artist, count(*)::int as rvws, avg(r.score)::float8 as average
            from review r join album on album.id = r.album_id join artist on artist.id = album.artist_id
            where ${inPeriod} group by album.id, artist.id order by rvws desc, album.name, album.id`),
    ]);
    const rated = albums.rows.filter((a) => a.rvws >= MIN_RATED);
    const toRated = (a: (typeof rated)[number]): Ranked => ({ label: a.name, sub: `${a.artist} · ${a.rvws} RVWs`, value: a.average, href: `/album/${a.id}` });
    return {
        labels: p.labels,
        albums: toMetric(series.albums),
        songs: toMetric(series.songs),
        artists: toMetric(series.artists),
        reviewedArtists: toMetric(series.reviewed, 'distinct'),
        topArtists: artists.rows.map((a): Ranked => ({ label: a.name, value: a.rvws, href: `/artist/${a.id}` })),
        topAlbums: albums.rows.slice(0, TOP).map((a): Ranked => ({ label: a.name, sub: a.artist, value: a.rvws, href: `/album/${a.id}` })),
        bestRated: rated.toSorted((a, b) => b.average - a.average).slice(0, TOP).map(toRated),
        worstRated: rated.toSorted((a, b) => a.average - b.average).slice(0, TOP).map(toRated),
    };
}

// ---------- Moderación ----------

const hoursBetween = (from: SQL, to: SQL) => sql`extract(epoch from ${to} - ${from}) / 3600`;

export async function getModerationStats(period: Period) {
    const p = plan(period);
    const [series, results, reasons] = await Promise.all([
        readSeries(p, {
            received: sql`${event(sql`rep.created_at`)} from report rep`,
            resolved: sql`${event(sql`rep.resolved_at`, { amount: hoursBetween(sql`rep.created_at`, sql`rep.resolved_at`) })}
                from report rep where rep.status <> 'en_revision' and rep.resolved_at is not null`,
            sanctions: sql`${event(sql`s.created_at`)} from sanction s`,
        }),
        // Se suspende y se banea con una sanción o a mano (src/app/admin/actions.ts); lo segundo solo queda en el historial
        db.execute<{ applied: number; dismissed: number; suspensions: number; bans: number }>(sql`
            select
                (select count(*)::int from report where status = 'aplicada' and ${since(sql`resolved_at`, p)}) as applied,
                (select count(*)::int from report where status = 'descartada' and ${since(sql`resolved_at`, p)}) as dismissed,
                (select count(*)::int from sanction where type = 'suspension' and ${since(sql`created_at`, p)})
                    + (select count(*)::int from moderation_log where action like 'Cuenta suspendida%' and ${since(sql`created_at`, p)}) as suspensions,
                (select count(*)::int from sanction where type = 'baneo' and ${since(sql`created_at`, p)})
                    + (select count(*)::int from moderation_log where action = 'Cuenta baneada' and ${since(sql`created_at`, p)}) as bans`),
        db.execute<{ reason: ReportReason; count: number }>(sql`
            select reason, count(*)::int as count from report where ${since(sql`created_at`, p)} group by reason order by count desc, reason`),
    ]);
    return {
        labels: p.labels,
        received: toMetric(series.received),
        resolved: toMetric(series.resolved),
        resolutionHours: toAverage(series.resolved),
        sanctions: toMetric(series.sanctions),
        ...results.rows[0],
        reasons: reasons.rows.map((r): Ranked => ({ label: REASON_LABEL[r.reason], value: r.count })),
    };
}

// ---------- Bandeja ----------

export async function getInboxStats(period: Period) {
    const p = plan(period);
    const messages = (type: 'contacto' | 'sugerencia') => sql`${event(sql`m.created_at`)} from inbox_message m where m.type = ${type}`;
    const [series, unanswered, reasons, states] = await Promise.all([
        readSeries(p, {
            contact: messages('contacto'),
            suggestions: messages('sugerencia'),
            firstReply: sql`${event(sql`first.at`, { amount: hoursBetween(sql`m.created_at`, sql`first.at`) })}
                from inbox_message m
                join (select message_id, min(created_at) as at from inbox_activity where kind = 'respuesta' group by message_id) first on first.message_id = m.id`,
        }),
        db.execute<{ count: number }>(sql`
            select count(*)::int as count from inbox_message m
            where m.status not in ('resuelto', 'implementado', 'descartado')
                and not exists (select 1 from inbox_activity a where a.message_id = m.id and a.kind = 'respuesta')`),
        db.execute<{ category: string; count: number }>(sql`
            select category, count(*)::int as count from inbox_message
            where type = 'contacto' and ${since(sql`created_at`, p)} group by category order by count desc, category`),
        db.execute<{ status: InboxStatus; count: number }>(sql`
            select status, count(*)::int as count from inbox_message
            where type = 'sugerencia' and ${since(sql`created_at`, p)} group by status`),
    ]);
    return {
        labels: p.labels,
        contact: toMetric(series.contact),
        suggestions: toMetric(series.suggestions),
        firstReplyHours: toAverage(series.firstReply),
        unanswered: unanswered.rows[0].count,
        contactReasons: reasons.rows.map((r): Ranked => ({ label: categoryLabel('contacto', r.category), value: r.count })),
        suggestionStates: STATUSES.sugerencia.map(({ value, label }): Ranked => ({
            label, value: states.rows.find((row) => row.status === value)?.count ?? 0,
        })),
    };
}
