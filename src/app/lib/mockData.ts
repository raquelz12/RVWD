import type {
  Artist, Album, Song, CurrentUser, Review, ReviewSummary,
  ArtistSummary, AlbumSummary, SongSummary, UserSummary,
} from '@/types/music';

// TODO: todo esto vendrá del backend

// Resúmenes: lo que se guarda cuando un elemento aparece dentro de otro
const artistSummary = (a: Artist): ArtistSummary => ({ id: a.id, name: a.name, pictureUrl: a.pictureUrl });
const albumSummary = (a: Album): AlbumSummary => ({
  id: a.id, type: 'album', name: a.name, coverUrl: a.coverUrl, releaseDate: a.releaseDate, score: a.score, artist: a.artist,
});
const songSummary = (s: Song): SongSummary => ({
  id: s.id, name: s.name, coverUrl: s.coverUrl, score: s.score, artist: s.artist,
});

// 1. El usuario
const user1: CurrentUser = {
  id: '1',
  username: 'raquel_dev',
  name: 'Raquel',
  lastName: 'Arnaiz',
  pictureUrl: '/placeholderCards.png',
  bio: 'Software Engineer & Music Lover',
  privacy: 'publica',
  status: 'activa',
  stats: {
    rvws: 1,
    followers: 120,
    following: 150
  },
  topSongs: [null, null, null, null],
  email: 'raquel@example.com',
  emailVerified: true,
  role: 'usuario',
  showFullName: true,
  notificationPrefs: {
    comments: { bell: true, email: false },
    favs: { bell: true, email: false },
    follows: { bell: true, email: true },
  },
  createdAt: '2022-01-10T10:00:00Z',
};

const user1Summary: UserSummary = { id: user1.id, username: user1.username, pictureUrl: user1.pictureUrl };

// 2. Artista, álbum y canciones
const artist1: Artist = {
  id: '1',
  name: 'Clarent',
  pictureUrl: '/placeholderCards.png',
  score: 9.6,
  stats: {
    followers: 5000000,
    favs: 300000,
    rvws: 15000
  },
  pictureCredit: null,
  albums: [],
  singles: [],
  songs: [],
  topRvws: [],
};

const album1: Album = {
  id: '101',
  name: 'No pasa nada hombre',
  coverUrl: '/placeholderCards.png',
  releaseDate: '2022-03-18',
  score: 9.8,
  stats: {
    minutes: 42,
    favs: 85000,
    rvws: 4200
  },
  artist: artistSummary(artist1),
  songs: [],
  songsUnavailable: false,
  topRvws: [],
};

const makeSong = (id: string, name: string, minutes: number, favs: number, rvws: number, score: number, releaseDate: string): Song => ({
  id,
  name,
  coverUrl: '/placeholderCards.png',
  releaseDate,
  score,
  stats: { minutes, favs, rvws },
  artist: artistSummary(artist1),
  album: albumSummary(album1),
  topRvws: [],
});

const song1 = makeSong('1001', 'Jukiar', 2.3, 12000, 800, 9.4, '2022-02-04');
const song2 = makeSong('1002', 'Gra Gra Boom 2', 3.1, 15000, 950, 9.2, '2022-03-18');
const song3 = makeSong('1003', 'Úsame', 2.5, 150, 95, 9.6, '2022-03-18');
const song4 = makeSong('1004', 'Escrito en piedra', 3, 100, 90, 8.6, '2022-03-18');

// 3. Una RVW del álbum
const review1: Review = {
  id: '5001',
  author: user1Summary,
  isOwn: false,
  target: {
    type: 'album',
    id: album1.id,
    name: album1.name,
    imageUrl: album1.coverUrl,
    artist: album1.artist,
    score: album1.score,
  },
  score: 10,
  title: 'Obra maestra vanguardista',
  text: 'La producción de este álbum rompe todos los esquemas...',
  day: '2022-03-20',
  createdAt: '2022-03-20T14:30:00Z',
  editedAt: null,
  stats: { comments: 0, favs: 0 },
};

const { text: review1Text, ...review1Rest } = review1;
const review1Summary: ReviewSummary = { ...review1Rest, excerpt: review1Text.slice(0, 140) };

const songs1 = [song1, song2, song3, song4];
artist1.albums.push(albumSummary(album1));
artist1.songs.push(...songs1.map(songSummary));
album1.songs.push(...songs1.map((s) => ({ ...songSummary(s), durationMs: null })));
album1.topRvws.push(review1Summary);
user1.topSongs[0] = songSummary(song1);

// Más artistas (cada uno con un álbum y sus canciones)
// para que el buscador y las fichas tengan algo con lo que probar
interface ExtraArtist {
  artistId: string;
  artistName: string;
  score: number;
  album: { id: string; name: string; releaseDate: string; score: number };
  songs: { id: string; name: string; minutes: number; score: number }[];
}

const EXTRA_ARTISTS: ExtraArtist[] = [
  {
    artistId: '2', artistName: 'Rosalía', score: 9.1,
    album: { id: '102', name: 'Motomami', releaseDate: '2022-03-18', score: 9.0 },
    songs: [
      { id: '1005', name: 'Saoko', minutes: 2.3, score: 8.9 },
      { id: '1006', name: 'Candy', minutes: 3.1, score: 8.7 },
      { id: '1007', name: 'Despechá', minutes: 2.6, score: 9.2 },
    ],
  },
  {
    artistId: '3', artistName: 'C. Tangana', score: 8.8,
    album: { id: '103', name: 'El Madrileño', releaseDate: '2021-02-26', score: 9.3 },
    songs: [
      { id: '1008', name: 'Tú me dejaste de querer', minutes: 3.3, score: 9.1 },
      { id: '1009', name: 'Comerte entera', minutes: 3.6, score: 8.8 },
    ],
  },
  {
    artistId: '4', artistName: 'Bad Bunny', score: 8.9,
    album: { id: '104', name: 'Un Verano Sin Ti', releaseDate: '2022-05-06', score: 8.9 },
    songs: [
      { id: '1010', name: 'Ojitos Lindos', minutes: 4.3, score: 9.0 },
      { id: '1011', name: 'Me Porto Bonito', minutes: 2.9, score: 8.6 },
    ],
  },
];

const extraArtists: Artist[] = [];
const extraAlbums: Album[] = [];
const extraSongs: Song[] = [];

for (const extra of EXTRA_ARTISTS) {
  const artist: Artist = {
    id: extra.artistId,
    name: extra.artistName,
    pictureUrl: '/placeholderCards.png',
    score: extra.score,
    stats: { followers: 1000000, favs: 50000, rvws: 3000 },
    pictureCredit: null,
    albums: [],
    singles: [],
    songs: [],
    topRvws: [],
  };
  const album: Album = {
    id: extra.album.id,
    name: extra.album.name,
    coverUrl: '/placeholderCards.png',
    releaseDate: extra.album.releaseDate,
    score: extra.album.score,
    stats: { minutes: 40, favs: 20000, rvws: 1200 },
    artist: artistSummary(artist),
    songs: [],
    songsUnavailable: false,
    topRvws: [],
  };
  const songs: Song[] = extra.songs.map((s) => ({
    id: s.id,
    name: s.name,
    coverUrl: '/placeholderCards.png',
    releaseDate: extra.album.releaseDate,
    score: s.score,
    stats: { minutes: s.minutes, favs: 5000, rvws: 300 },
    artist: artistSummary(artist),
    album: albumSummary(album),
    topRvws: [],
  }));
  album.songs.push(...songs.map((s) => ({ ...songSummary(s), durationMs: null })));
  artist.albums.push(albumSummary(album));
  artist.songs.push(...songs.map(songSummary));
  extraArtists.push(artist);
  extraAlbums.push(album);
  extraSongs.push(...songs);
}

export const mockArtists: Artist[] = [artist1, ...extraArtists];
export const mockAlbums: Album[] = [album1, ...extraAlbums];
export const mockSongs: Song[] = [...songs1, ...extraSongs];
export const mockUsers: CurrentUser[] = [user1];
export const mockReviews: Review[] = [review1];
