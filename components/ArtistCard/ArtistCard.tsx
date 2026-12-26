'use client';

import Link from 'next/link';
import Score from '../Score/Score';
import FollowArtistButton from './FollowArtistButton';
import './ArtistCard.css';

export interface ArtistCardProps {
  name: string;
  imageUrl?: string;
  isSelected?: boolean;
  /** Id del artista: enseña el botón "Seguir" (para los que aún no sigues) */
  followId?: string;
  hasScore?: boolean;
  score?: number;
  variant?: 'red' | 'white';
  /** Si se pasa, la tarjeta entera es un enlace a esta ruta */
  href?: string;
}

export default function ArtistCard({ name, imageUrl, isSelected, followId, hasScore, score, variant, href }: ArtistCardProps) {
  const card = (
    <div className={`artist-card ${isSelected ? 'selected' : ''}`}>
      <div className="artist-image">
        {/* Decorativa: el nombre ya va escrito debajo */}
        <img src={imageUrl || '/placeholderCards.png'} alt="" />
      </div>
      <div className="artist-name">{name}</div>
      {hasScore && score !== undefined && score !== null &&
        <Score variant={variant} input={false} className="score" score={score} />
      }
      {/* El enlace cubre la tarjeta y el botón queda encima: así no hay un botón dentro de un enlace */}
      {followId && href && <Link href={href} className="artist-card-cover-link" aria-label={name} />}
      {followId && <FollowArtistButton artistId={followId} name={name} />}
    </div>
  );

  return href && !followId ? <Link href={href} className="artist-card-link">{card}</Link> : card;
}
