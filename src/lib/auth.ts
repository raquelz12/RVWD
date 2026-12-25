// Configuración de Better Auth (servidor). Usa las tablas de src/db/schema/auth.ts.
// Lee BETTER_AUTH_SECRET y BETTER_AUTH_URL de las variables de entorno.
import 'server-only';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { admin, username } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import {
    RESET_LINK_SECONDS,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    VERIFY_LINK_SECONDS,
    isValidUsername,
} from '@/app/lib/accountRules';
import { PASSWORD_MIN_LENGTH } from '@/app/lib/passwordReset';
import { CONTACT_EMAIL } from '@/app/lib/siteSettings';
import { formatDay } from './dates';
import { sendEmail } from './email';
import { generateUsername } from './username';

// Sin las claves de Google (ver .env.example) todo lo demás funciona igual
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;

/** Lo que ve al entrar una cuenta baneada (sin fecha de fin) o suspendida (con ella) */
function bannedMessage(banExpires: unknown): string {
    const help = `Si crees que es un error, escríbenos a ${CONTACT_EMAIL}.`;
    if (!banExpires) return `Tu cuenta está baneada. ${help}`;
    return `Tu cuenta está suspendida hasta el ${formatDay(new Date(banExpires as string | Date))}. ${help}`;
}

export const auth = betterAuth({
    database: drizzleAdapter(db, {
        provider: 'pg',
        schema,
        // La conexión HTTP de Neon no admite transacciones; con Postgres el adaptador no las necesita
        transaction: false,
    }),

    emailAndPassword: {
        enabled: true,
        // No se puede entrar hasta confirmar el email
        requireEmailVerification: true,
        minPasswordLength: PASSWORD_MIN_LENGTH,
        resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
        // Al cambiar la contraseña con el enlace del correo se cierran las sesiones abiertas
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, url }) => {
            await sendEmail({
                to: user.email,
                subject: 'Cambia tu contraseña de RVWD',
                text: 'Has pedido cambiar tu contraseña. El enlace caduca en 1 hora. Si no has sido tú, ignora este correo.',
                url,
            });
        },
    },

    emailVerification: {
        sendOnSignUp: true,
        expiresIn: VERIFY_LINK_SECONDS,
        // Al confirmar el email ya se queda dentro, para seguir con el onboarding
        autoSignInAfterVerification: true,
        // Sirve para la cuenta nueva y para el email nuevo de Ajustes
        sendVerificationEmail: async ({ user, url }) => {
            await sendEmail({
                to: user.email,
                subject: 'Confirma tu email en RVWD',
                text: 'Confirma tu email con el enlace. Caduca en 24 horas.',
                url,
            });
        },
    },

    socialProviders:
        GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
            ? {
                  google: {
                      clientId: GOOGLE_CLIENT_ID,
                      clientSecret: GOOGLE_CLIENT_SECRET,
                      prompt: 'select_account',
                      // Las cuentas solo se crean desde el registro, donde se aceptan los términos
                      disableImplicitSignUp: true,
                      mapProfileToUser: async (profile) => {
                          const firstName = profile.given_name || profile.name || '';
                          const username = await generateUsername(firstName);
                          return {
                              username,
                              displayUsername: username,
                              // Ni apellidos ni foto de Google: el perfil es público y no los ha elegido para RVWD
                              name: firstName || username,
                              image: undefined,
                          };
                      },
                  },
              }
            : {},

    // Errores al volver de Google que no traen su propia página
    onAPIError: { errorURL: '/auth-error' },

    user: {
        changeEmail: { enabled: true },
        // La acción de eliminar perfil (con la casilla de borrar también el contenido) se hace en el paso 3.5
        deleteUser: { enabled: true },
        // Columnas propias de `user` (ver src/db/schema/auth.ts). input: false = no se pueden mandar al registrarse
        additionalFields: {
            lastName: { type: 'string', required: false },
            bio: { type: 'string', required: false, defaultValue: '', input: false },
            privacy: { type: ['publica', 'privada'], required: false, defaultValue: 'publica', input: false },
            showFullName: { type: 'boolean', required: false, defaultValue: true, input: false },
            notificationPrefs: { type: 'json', required: false, input: false },
            lastLoginAt: { type: 'date', required: false, input: false },
            onboardedAt: { type: 'date', required: false, input: false },
            deactivatedAt: { type: 'date', required: false, input: false },
        },
    },

    // Nombre, usuario y foto se cambian con src/app/settings/actions.ts, que valida los datos y la espera de 30 días.
    // Esta ruta de Better Auth se lo saltaría
    disabledPaths: ['/update-user'],

    hooks: {
        after: createAuthMiddleware(async (ctx) => {
            // Al pedir un cambio de email se avisa al de siempre, por si no ha sido su dueño
            if (ctx.path !== '/change-email' || ctx.context.returned instanceof APIError) return;
            const session = await getSessionFromCtx(ctx);
            if (!session) return;
            await sendEmail({
                to: session.user.email,
                subject: 'Han pedido cambiar el email de tu cuenta de RVWD',
                text: `Si has sido tú, abre el enlace que hemos enviado al email nuevo. Hasta entonces sigue valiendo este. Si no has sido tú, cambia tu contraseña cuanto antes y escríbenos a ${CONTACT_EMAIL}.`,
            });
        }),
    },

    databaseHooks: {
        session: {
            create: {
                // Cada inicio de sesión apunta la fecha (la ve admin en la ficha del usuario)
                after: async (session) => {
                    await db.update(schema.user).set({ lastLoginAt: new Date() }).where(eq(schema.user.id, session.userId));
                },
            },
        },
    },

    plugins: [
        username({
            minUsernameLength: USERNAME_MIN_LENGTH,
            maxUsernameLength: USERNAME_MAX_LENGTH,
            usernameValidator: isValidUsername,
        }),
        admin({
            // Los mismos valores que el enum user_role de la base de datos
            defaultRole: 'usuario',
            adminRoles: ['admin'],
            bannedUserMessage: (user) => bannedMessage(user.banExpires),
        }),
        // Siempre el último: deja que las Server Actions pongan las cookies de sesión
        nextCookies(),
    ],
});

export type Session = typeof auth.$Infer.Session;
