import { Fragment } from 'react';
import Link from 'next/link';
import { creditParts } from '@/utils/credit';

interface ArtistNamesProps {
    /** Los nombres de todos, como se enseñan */
    names: string;
    /** Los que tienen página */
    artists: { id: string; name: string }[];
    /** De cada enlace */
    linkClassName: string;
    /** De todo el texto, si hay más de un artista */
    className?: string;
}

/* Los artistas de una canción o un disco, cada uno con su enlace */
export default function ArtistNames({ names, artists, linkClassName, className }: ArtistNamesProps) {
    const parts = creditParts(names, artists);
    if (parts.length === 1 && parts[0].artistId) {
        return <Link href={`/artist/${parts[0].artistId}`} className={linkClassName}>{names}</Link>;
    }
    return (
        <span className={className}>
            {parts.map(({ text, artistId }, i) => (artistId
                ? <Link key={i} href={`/artist/${artistId}`} className={linkClassName}>{text}</Link>
                : <Fragment key={i}>{text}</Fragment>))}
        </span>
    );
}
