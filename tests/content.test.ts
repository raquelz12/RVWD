// RVWs, comentarios y denuncias: cada persona cambia solo lo suyo, y lo privado solo lo ven sus seguidores
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { addComment, deleteComment, updateComment } from '@/app/actions/comments';
import { setFav } from '@/app/actions/favs';
import { answerFollowRequest, followUser } from '@/app/actions/follows';
import { sendReport } from '@/app/actions/reports';
import { REPORT_REASONS } from '@/app/lib/reports';
import { deleteReview, publishReview, updateReview } from '@/app/reviews/actions';
import { db } from '@/db';
import { comment, favReview, review, user } from '@/db/schema';
import { getReview } from '@/lib/reviews';
import { as, createAlbum, createUser, type TestUser } from './helpers';

const INPUT = { score: '7.5', title: 'Título', text: 'Texto' };
const CHANGED = { score: '1', title: 'Cambiado', text: 'Cambiado' };

async function publish(who: TestUser): Promise<string> {
    as(who);
    const { id, error } = await publishReview('album', await createAlbum(), INPUT);
    if (!id) throw new Error(error);
    return id;
}

async function commentOn(who: TestUser, reviewId: string): Promise<string> {
    as(who);
    expect(await addComment(reviewId, 'Comentario', null)).toEqual({});
    const [row] = await db.select({ id: comment.id }).from(comment).where(eq(comment.reviewId, reviewId));
    return row.id;
}

const reviewRow = async (id: string) => (await db.select().from(review).where(eq(review.id, id)))[0];
const commentRow = async (id: string) => (await db.select().from(comment).where(eq(comment.id, id)))[0];

describe('contenido de otra persona', () => {
    let author: TestUser;
    let other: TestUser;
    beforeAll(async () => { [author, other] = await Promise.all([createUser(), createUser()]); });

    it('no se puede editar ni eliminar su RVW', async () => {
        const id = await publish(author);
        as(other);
        expect((await updateReview(id, CHANGED)).error).toBeTruthy();
        expect((await deleteReview(id)).error).toBeTruthy();
        expect(await reviewRow(id)).toMatchObject({ title: 'Título', score: 7.5, status: 'publicada' });
    });

    it('no se puede editar ni eliminar su comentario', async () => {
        const id = await commentOn(author, await publish(author));
        as(other);
        expect((await updateComment(id, 'Cambiado')).error).toBeTruthy();
        expect((await deleteComment(id)).error).toBeTruthy();
        expect(await commentRow(id)).toMatchObject({ text: 'Comentario', status: 'publicada' });
    });

    it('lo propio sí se edita y se elimina', async () => {
        const reviewId = await publish(author);
        const commentId = await commentOn(author, reviewId);
        expect(await updateReview(reviewId, CHANGED)).toEqual({});
        expect(await updateComment(commentId, 'Cambiado')).toEqual({});
        expect(await commentRow(commentId)).toMatchObject({ text: 'Cambiado' });
        expect(await deleteComment(commentId)).toEqual({});
        expect(await deleteReview(reviewId)).toEqual({});
        expect(await reviewRow(reviewId)).toMatchObject({ title: 'Cambiado', status: 'eliminada' });
        expect(await commentRow(commentId)).toMatchObject({ status: 'eliminada' });
    });
});

describe('cuenta privada', () => {
    it('sus RVWs solo las ven ella y los seguidores que acepta', async () => {
        const [owner, stranger, follower] = await Promise.all([createUser({ privacy: 'privada' }), createUser(), createUser()]);
        const id = await publish(owner);
        const sees = async (who: TestUser | null) => (await getReview(id, who?.id ?? null)) !== null;

        expect(await sees(owner)).toBe(true);
        expect(await sees(null)).toBe(false);
        expect(await sees(stranger)).toBe(false);

        // Pedirlo no basta
        as(follower);
        expect(await followUser(owner.id)).toEqual({});
        expect(await sees(follower)).toBe(false);
        as(owner);
        expect(await answerFollowRequest(follower.id, true)).toEqual({});
        expect(await sees(follower)).toBe(true);
        expect(await sees(stranger)).toBe(false);

        // Quien no la ve tampoco puede hacer nada con ella, aunque sepa su dirección
        as(stranger);
        expect((await addComment(id, 'Hola', null)).error).toBeTruthy();
        expect((await sendReport('rvw', id, REPORT_REASONS[0].value, '')).error).toBeTruthy();
        expect((await setFav('rvw', id, true)).error).toBeTruthy();
        expect(await db.$count(comment, eq(comment.reviewId, id))).toBe(0);
        expect(await db.$count(favReview, eq(favReview.reviewId, id))).toBe(0);
    });
});

describe('cuenta suspendida', () => {
    it('no publica ni edita, y puede volver cuando acaba', async () => {
        const who = await createUser();
        const reviewId = await publish(who);
        const commentId = await commentOn(who, reviewId);
        const albumId = await createAlbum();
        await db.update(user).set({ suspendedUntil: new Date(Date.now() + 60_000) }).where(eq(user.id, who.id));

        expect((await publishReview('album', albumId, INPUT)).error).toBeTruthy();
        expect((await updateReview(reviewId, CHANGED)).error).toBeTruthy();
        expect((await addComment(reviewId, 'Otro', null)).error).toBeTruthy();
        expect((await updateComment(commentId, 'Cambiado')).error).toBeTruthy();
        expect(await db.$count(review, eq(review.authorId, who.id))).toBe(1);
        expect(await reviewRow(reviewId)).toMatchObject({ title: 'Título' });

        await db.update(user).set({ suspendedUntil: new Date(Date.now() - 1000) }).where(eq(user.id, who.id));
        expect((await publishReview('album', albumId, INPUT)).id).toBeTruthy();
    });
});
