// Hace admin a un usuario que ya está registrado: npm run admin -- nombre_de_usuario
import { neon } from '@neondatabase/serverless';

const username = process.argv[2]?.trim().replace(/^@/, '').toLowerCase();
if (!username) {
    console.error('Falta el nombre de usuario: npm run admin -- nombre_de_usuario');
    process.exit(1);
}
if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL en .env.local');
    process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const [user] = await sql`update "user" set role = 'admin', updated_at = now() where username = ${username} returning username, email_verified`;
if (!user) {
    console.error(`No hay ningún usuario @${username}. Tiene que registrarse antes en la web.`);
    process.exit(1);
}
console.log(`@${user.username} ya es admin.`);
if (!user.email_verified) console.log('Ojo: todavía no ha confirmado su email, y sin eso no puede entrar.');
