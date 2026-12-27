import type { Metadata } from 'next';
import Rvw from '../../../components/Rvw/Rvw';
import { formatDate } from '../lib/adminFilters';
import { getLatestNews } from '@/lib/news';
import SuggestionForm from './SuggestionForm';
import '@/styles/text-page.css';
import '@/styles/forms.css';
import './suggestions.css';

export const metadata: Metadata = {
    title: 'Sugerencias',
    description: 'Cuéntanos qué mejorarías de RVWD y mira lo último que hemos hecho gracias a vosotros.',
};

export default async function SugerenciasPage() {
    // Las novedades marcadas como «gracias a una sugerencia» en Admin > Ajustes
    const done = await getLatestNews(true);

    return (
        <div className="text-page">
            <div className="text-page-header">
                <h1 className="page-title">Ayúdanos a mejorar</h1>
                <p className="text-page-intro">
                    <Rvw>RVWD</Rvw> se construye contigo. Cuéntanos qué te gustaría mejorar,
                    qué echas en falta o qué idea tienes. Leemos todas las sugerencias.
                </p>
            </div>
            <div className="form-page-columns">
                <div className="form-page-column">
                    <SuggestionForm />
                </div>
                <section className="form-page-column" aria-labelledby="suggestions-done-title">
                    <h2 id="suggestions-done-title" className="section-title">Lo último que hemos hecho gracias a vosotros</h2>
                    {done.length === 0 ? (
                        <p className="suggestions-list-item-description">Todavía no hay nada por aquí. ¡La primera idea puede ser la tuya!</p>
                    ) : (
                        <ul className="suggestions-list">
                            {done.map((item) => (
                                <li key={item.id} className="suggestions-list-item">
                                    <h3 className="block-title">{item.title}</h3>
                                    <p className="suggestions-list-item-description">{item.body}</p>
                                    <time dateTime={item.date} className="suggestions-list-item-date">{formatDate(item.date)}</time>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}
