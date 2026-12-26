import { notFound, redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { findProfile } from '@/lib/users';
import { slugFromParam, userHref } from '../../lib/users';

export type UserParams = Promise<{ username: string }>;

/** El perfil de la URL. Si es el tuyo te lleva a ownPath; si no existe, un 404 */
export async function loadProfile(params: UserParams, ownPath: string) {
    const [{ username }, viewer] = await Promise.all([params, getSessionUser()]);
    const viewerId = viewer?.id ?? null;
    const profile = await findProfile(slugFromParam(username), viewerId);
    if (!profile) notFound();
    if (profile.isSelf) redirect(ownPath);
    return { profile, viewerId };
}

/** Para sus listas. Privada sin seguirle o desactivada: lo que se puede ver está en su perfil */
export async function loadVisibleProfile(params: UserParams, ownPath: string) {
    const loaded = await loadProfile(params, ownPath);
    if (!loaded.profile.canSee) redirect(userHref(loaded.profile.username));
    return loaded;
}
