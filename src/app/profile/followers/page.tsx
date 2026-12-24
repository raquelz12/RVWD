import FollowsView from './FollowsView';
import { SESSION_USERNAME, followersOf } from '../../lib/publicUsers';
import RequireSession from '../../../../components/RequireSession/RequireSession';

export default function FollowersPage() {
    return (
        <RequireSession path="/profile/followers">
            <FollowsView
                tab="followers"
                title="Tus seguidores"
                followersHref="/profile/followers"
                followingHref="/profile/following"
                users={followersOf(SESSION_USERNAME)}
                canRemove
                listLabel="Tus seguidores"
                empty="Aún no te sigue nadie."
            />
        </RequireSession>
    );
}
