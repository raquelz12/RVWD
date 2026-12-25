// RVWs de prueba de los perfiles de otros (/user/[username]). Las tuyas ya son reales (src/lib/reviews.ts).
// TODO: vendrá del backend

export interface UserReview {
    id: string;
    /** Con la @ delante */
    author: string;
    type: 'Álbum' | 'Canción';
    title: string;
    artist: string;
    mediaHref: string;
    score: number;
    pageScore: number;
    titleReview: string;
    reviewText: string;
    /** AAAA-MM-DD */
    reviewDate: string;
    commentsCount: number;
    favoritesCount: number;
}

const MOCK_REVIEWS: UserReview[] = [
    { id: '201', author: '@lucia.music', type: 'Álbum', title: 'Motomami', artist: 'Rosalía', mediaHref: '/album/125', score: 9, pageScore: 8.9, titleReview: 'Valiente y distinto', reviewText: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.', reviewDate: '2026-11-02', commentsCount: 6, favoritesCount: 41 },
    { id: '202', author: '@lucia.music', type: 'Canción', title: 'Jukiar 2', artist: 'Clarent', mediaHref: '/song/2', score: 6.5, pageScore: 7.1, titleReview: 'Correcta', reviewText: 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.', reviewDate: '2026-09-18', commentsCount: 2, favoritesCount: 8 },
    { id: '203', author: '@lucia.music', type: 'Álbum', title: 'El Madrileño', artist: 'C. Tangana', mediaHref: '/album/126', score: 8.5, pageScore: 8.1, titleReview: 'Mezcla perfecta', reviewText: 'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.', reviewDate: '2026-05-30', commentsCount: 11, favoritesCount: 23 },
    { id: '204', author: '@sara.vinilos', type: 'Álbum', title: 'No pasa nada hombre', artist: 'Clarent', mediaHref: '/album/123', score: 7.5, pageScore: 7.8, titleReview: 'Suena genial en vinilo', reviewText: 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.', reviewDate: '2026-10-21', commentsCount: 4, favoritesCount: 12 },
    { id: '205', author: '@juanp', type: 'Canción', title: 'Jukiar 1', artist: 'Clarent', mediaHref: '/song/1', score: 8, pageScore: 7.4, titleReview: 'Me encanta', reviewText: 'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.', reviewDate: '2026-07-07', commentsCount: 0, favoritesCount: 3 },
];

export const reviewsBy = (username: string) => MOCK_REVIEWS.filter((r) => r.author === username);
