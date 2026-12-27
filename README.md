# RVWD

Una red social para reseñar música y descubrir música nueva a través de la gente que sigues.

**Demo:** [rvwd-demo.vercel.app](https://rvwd-demo.vercel.app/)

## Estado del proyecto

Está publicada y funciona entera con datos reales: cuentas, catálogo musical, reseñas, avisos y panel de administración. Sigo añadiendo mejoras.

## Qué se puede hacer

En la parte de usuario:

- Escribir reseñas (RVWS) de artistas, álbumes y canciones, con nota del 0 al 10.
- Comentar y dar fav a las reseñas de otros.
- Ver la ficha de cada artista, álbum o canción, con su nota media y sus reseñas.
- Seguir a otros usuarios y ver su actividad en el feed. Las cuentas pueden ser públicas o privadas.
- Buscar artistas, discos, canciones y usuarios (da igual si escribes con tildes o sin ellas).
- Recibir avisos en la web o por email, configurar la cuenta y la privacidad, descargar tus datos y eliminar la cuenta si quieres.
- Registrarse, verificar el email y recuperar la contraseña.
- Denunciar contenido, y escribir al equipo por contacto o sugerencias.

Y un panel de administración con:

- Estadísticas de uso con gráficas.
- Moderación de denuncias, contenido y usuarios, con avisos, suspensiones y baneos.
- Reglas automáticas: palabras prohibidas y contenido que se oculta al recibir varias denuncias.
- Una bandeja con los mensajes de contacto y sugerencias.
- Ajustes de la web, como el modo mantenimiento o los textos legales.

Todo está pensado primero para móvil y he intentado cuidar la accesibilidad (uso con teclado, etiquetas ARIA y foco en los modales).

## Tecnologías

- Next.js 16 (App Router) con React 19 y TypeScript
- Tailwind CSS 4
- PostgreSQL en Neon
- Drizzle ORM
- Better Auth, con límites de intentos guardados en la base de datos
- MusicBrainz y Cover Art Archive para la música y las portadas, y Wikimedia Commons para las fotos de artistas
- Nodemailer para los correos (ahora con Gmail)
- Vitest para los tests
- Vercel para el despliegue, las tareas diarias y las imágenes (Vercel Blob)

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

La app queda en http://localhost:3000. En local los correos no se envían: se muestran en la terminal.

Para entrar en el panel de administración (`/admin`), regístrate en la web y haz admin a tu usuario. Esa cuenta solo sirve para el panel: para escribir reseñas hace falta otra.

```bash
npm run admin -- tu_usuario
```

### Tests

`npm test` prueba los permisos, los límites de intentos y los accesos. Necesita `DATABASE_URL_TEST` en `.env.local`, con una base de datos solo para esto: **la vacía en cada pasada**. No arranca si es la misma que la de desarrollo o la real.

## Lo que falta

- [ ] Dominio propio, y Resend para los correos
- [ ] Verificación en dos pasos para los administradores
- [ ] Registro de errores de la web publicada
