import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import './page.css';
import ReviewMediaCard from '../../components/ReviewMediaCard/ReviewMediaCard';
import GlobalSearch from '../../components/GlobalSearch/GlobalSearch';
import HomeActions from '../../components/HomeActions/HomeActions';
import Carousel from '../../components/Carousel/Carousel';
import Rvw from '../../components/Rvw/Rvw';
import LoginFromUrl from '../../components/LoginFromUrl/LoginFromUrl';
import { getPublicReviews } from '@/lib/feed';

// También se llega con ?login=1&next=...: para los buscadores es la misma página
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  return (
    <main className="body-landing-page">
      <LoginFromUrl />
      <div className="head">
        <h1 className="head-text head-title">Tu opinión sobre música, en una <Rvw>RVW</Rvw></h1>
        <p className="head-text">Puntúa canciones, álbumes y artistas, y comparte tus <Rvw>RVWS</Rvw> con la comunidad</p>
        <p className="head-text">Descubre música nueva a través de lo que escuchan los demás</p>
        <HomeActions />
      </div>
      <Suspense fallback={null}>
        <LatestReviews />
      </Suspense>
      <div className="search">
        <p className="search-title">Busca canciones, artistas, álbumes...</p>
        <GlobalSearch placeholder="Buscar..." label="Buscar en la portada" />
      </div>
      <div className="info-wrapper">
        <h2 className="info-title section-title">¿Qué puedes hacer en <Rvw>RVWD</Rvw>?</h2>
        <div className="info">
          <div className="info-card">
            <p className="info-card-text">
              Escribe <Rvw>RVWS</Rvw> de artistas, álbumes y canciones 
              y compártelas con tus amigos.
            </p>
          </div>
          <div className="info-card">
            <p className="info-card-text">
              Sigue a tus artistas favoritos y mira sus <Rvw>RVWS</Rvw>.
            </p>
          </div>
          <div className="info-card">
            <p className="info-card-text">
              Escribe comentarios sobre otras <Rvw>RVWS</Rvw> e inicia conversaciones. 
            </p>
          </div>
          <div className="info-card">
            <p className="info-card-text">
              Sigue a tus amigos y entérate de sus últimas <Rvw>RVWS</Rvw>.
            </p>
          </div>
          <div className="info-card">
            <p className="info-card-text">
              Visualiza las mejores <Rvw>RVWS</Rvw> de tus artistas o álbumes favoritos.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Las últimas RVWs públicas. Si no hay ninguna, no sale el bloque */
async function LatestReviews() {
  // En cada visita: si alguien elimina la suya o hace privada su cuenta, deja de verse
  await connection();
  const reviews = await getPublicReviews();
  if (reviews.length === 0) return null;

  // Las mismas tarjetas para ordenador (en fila) y móvil (en carrusel)
  const novedades = reviews.map((review) => <ReviewMediaCard key={review.id} review={review} />);
  return (
    <div className="new">
      <h2 className="new-title section-title">Novedades</h2>
      {/* Ordenador */}
      <div className="desktop-view-novedades">
          {novedades}
      </div>
      {/* Movil*/}
      <div className="mobile-view-novedades">
          <Carousel>
            {novedades}
          </Carousel>
      </div>
    </div>
  );
}
