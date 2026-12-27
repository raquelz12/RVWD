# RVWD

Una red social para reseñar música y descubrir música nueva a través de la gente que sigues.

**Demo:** [rvwd-demo.vercel.app](https://rvwd-demo.vercel.app/) (funciona con datos de prueba, así que el inicio de sesión y el contenido son simulados)

## Estado del proyecto

Está en desarrollo. El front está terminado y funciona con datos de prueba, y ahora estoy montando el backend.

## Qué se puede hacer

En la parte de usuario:

- Escribir reseñas (RVWS) de artistas, álbumes y canciones, con nota del 0 al 10.
- Comentar y dar fav a las reseñas de otros.
- Ver la ficha de cada artista, álbum o canción, con su nota media y sus reseñas.
- Seguir a otros usuarios y ver su actividad en el feed. Las cuentas pueden ser públicas o privadas.
- Buscar artistas, discos, canciones y usuarios (da igual si escribes con tildes o sin ellas).
- Recibir notificaciones, configurar la cuenta y la privacidad, y eliminar la cuenta si quieres.
- Registrarse, verificar el email y recuperar la contraseña.
- Denunciar contenido, y escribir al equipo por contacto o sugerencias.

Y un panel de administración con:

- Estadísticas de uso con gráficas.
- Moderación de denuncias, contenido y usuarios, con avisos, suspensiones y baneos.
- Una bandeja con los mensajes de contacto y sugerencias.
- Ajustes de la web, como el modo mantenimiento o los textos legales.

Todo está pensado primero para móvil y he intentado cuidar la accesibilidad (uso con teclado, etiquetas ARIA y foco en los modales).

## Tecnologías

- Next.js 16 (App Router) con React 19 y TypeScript
- Tailwind CSS 4
- PostgreSQL en Neon
- Drizzle ORM
- Better Auth

Más adelante añadiré Resend para los correos, MusicBrainz para los datos musicales y Vercel para el despliegue.

## Cómo ejecutarlo

Necesitas Node 20 y una base de datos PostgreSQL. Yo uso un proyecto gratuito de [Neon](https://neon.tech).

```bash
git clone https://github.com/raquelz12/RVWD.git
cd RVWD
npm install
cp .env.example .env.local
```

Rellena las variables de `.env.local` (en `.env.example` está explicado qué va en cada una) y después:

```bash
npm run db:migrate
npm run dev
```

Usa una base de datos solo para desarrollo, distinta de la de la web publicada. Para aplicar las migraciones en la publicada, pon su `DATABASE_URL` en un archivo `.env.real` y usa `npm run db:migrate:real`, que enseña lo que falta y pide confirmación.

### Tests

`npm test` prueba los permisos, los límites de intentos y los accesos. Necesita `DATABASE_URL_TEST` en `.env.local`, con una base de datos solo para esto: **la vacía en cada pasada**. No arranca si es la misma que la de desarrollo o la real.

La app queda en http://localhost:3000. En local los correos no se envían: se muestran en la terminal.

Para entrar en el panel de administración (`/admin`), regístrate en la web y haz admin a tu usuario:

```bash
npm run admin -- tu_usuario
```

## Lo que falta

- [x] Front completo con datos de prueba
- [x] Esquema de la base de datos
- [ ] Conectar la autenticación a las pantallas y enviar correos de verdad
- [ ] Traer el catálogo musical de MusicBrainz
- [ ] Reseñas, comentarios, feed, seguidores y notificaciones con datos reales
- [ ] Moderación y panel de admin con datos reales
- [ ] Límites de peticiones y tests
- [ ] Desplegar en Vercel

