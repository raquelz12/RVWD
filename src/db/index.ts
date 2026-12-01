// Conexión a la base de datos (Neon por HTTP). Solo se usa desde el servidor:
// Server Components, Server Actions y rutas de API, nunca desde un componente 'use client'.
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL (ver .env.example)');

export const db = drizzle({
    client: neon(url),
    schema,
    // Las columnas del esquema están en camelCase y en la base de datos en snake_case
    casing: 'snake_case',
});
