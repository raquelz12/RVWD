// Configuración de Better Auth (servidor). Usa las tablas de src/db/schema/auth.ts.
// Lee BETTER_AUTH_SECRET y BETTER_AUTH_URL de las variables de entorno.
import 'server-only';
import { betterAuth } from 'better-auth';
import { after } from 'next/server';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { admin, username } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import * as schema from '@/db/schema';
import {
    NAME_MAX_LENGTH,
    RESET_LINK_SECONDS,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    VERIFY_LINK_SECONDS,
    isValidUsername,
} from '@/app/lib/accountRules';
import { PASSWORD_MIN_LENGTH } from '@/app/lib/passwordReset';
import { CONTACT_EMAIL } from '@/app/lib/siteSettings';
import { sendEmail } from './email';
import { hello } from './emailTemplate';
import { AUTH_LIMITS, authRateLimitStorage } from './rateLimit';
import { readSiteSettings } from './siteSettings';
import { generateUsername } from './username';

// Sin las claves de Google (ver .env.example) todo lo demás funciona igual
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;

/** Lo que ve al intentar entrar una cuenta baneada. Las suspendidas sí entran, pero no publican (src/lib/suspension.ts) */
const bannedMessage = (reason: unknown) =>
    `Tu cuenta está baneada.${typeof reason === 'string' && reason ? ` Motivo: ${reason}.` : ''} Si crees que es un error, escríbenos a ${CONTACT_EMAIL}.`;

/** En mantenimiento tampoco se crean cuentas */
async function isRegistrationOpen(): Promise<boolean> {
    const { registrationOpen, maintenance } = await readSiteSettings();
    return registrationOpen && !maintenance.active;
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
                title: 'Cambia tu contraseña',
                text: `${hello(user.name)} Has pedido cambiar tu contraseña. Elige una nueva con este botón.\n\nEl enlace caduca en 1 hora.`,
                reason: 'Te escribimos porque han pedido cambiar la contraseña de tu cuenta.\nSi no has sido tú, ignora este correo: seguirá siendo la misma.',
                action: { label: 'Cambiar mi contraseña', url },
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
                title: 'Confirma tu email',
                text: `${hello(user.name)} Ya casi está: solo falta confirmar que este email es tuyo.\n\nEl enlace caduca en 24 horas.`,
                reason: 'Te escribimos porque alguien ha usado este email en RVWD.\nSi no has sido tú, ignora este correo.',
                action: { label: 'Confirmar mi email', url },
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

    // Los correos se mandan ya con la respuesta enviada: lo que tarda no dice si un email tiene cuenta
    advanced: { backgroundTasks: { handler: (task) => after(() => task) } },

    // También en desarrollo, para que se comporte como la web publicada
    rateLimit: { enabled: true, customStorage: authRateLimitStorage, customRules: AUTH_LIMITS },

    // Errores al volver de Google que no traen su propia página
    onAPIError: { errorURL: '/auth-error' },

    user: {
        changeEmail: { enabled: true },
        // deleteUser no se activa: borraría la cuenta al momento, sin los 30 días para recuperarla (src/lib/accountDeletion.ts)
        // Columnas propias de `user` (ver src/db/schema/auth.ts). input: false = no se pueden mandar al registrarse
        additionalFields: {
            lastName: { type: 'string', required: false, input: false },
            bio: { type: 'string', required: false, defaultValue: '', input: false },
            privacy: { type: ['publica', 'privada'], required: false, defaultValue: 'publica', input: false },
            showFullName: { type: 'boolean', required: false, defaultValue: true, input: false },
            notificationPrefs: { type: 'json', required: false, input: false },
            lastLoginAt: { type: 'date', required: false, input: false },
            onboardedAt: { type: 'date', required: false, input: false },
            deactivatedAt: { type: 'date', required: false, input: false },
            suspendedUntil: { type: 'date', required: false, input: false },
        },
    },

    // Nombre, usuario y foto se cambian con src/app/settings/actions.ts, que valida los datos y la espera de 30 días.
    // Esta ruta de Better Auth se lo saltaría
    disabledPaths: ['/update-user'],

    hooks: {
        // Antes de mirar los datos: con el registro cerrado la respuesta es la misma tenga cuenta el email o no
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path === '/sign-up/email' && !(await isRegistrationOpen())) {
                throw new APIError('FORBIDDEN', { code: 'REGISTRATION_CLOSED', message: 'El registro está cerrado' });
            }
            // El formulario no manda foto, pero esta ruta la admite: podría ser la de otra persona o una de otra web
            if (ctx.path === '/sign-up/email' && (ctx.body?.image || String(ctx.body?.name ?? '').length > NAME_MAX_LENGTH)) {
                throw new APIError('BAD_REQUEST', { code: 'VALIDATION_ERROR', message: 'Los datos del registro no son válidos' });
            }
        }),
        after: createAuthMiddleware(async (ctx) => {
            // Al pedir un cambio de email se avisa al de siempre, por si no ha sido su dueño
            if (ctx.path !== '/change-email' || ctx.context.returned instanceof APIError) return;
            const session = await getSessionFromCtx(ctx);
            if (!session) return;
            await sendEmail({
                to: session.user.email,
                subject: 'Han pedido cambiar el email de tu cuenta de RVWD',
                title: '¿Quieres cambiar tu email?',
                text: `${hello(session.user.name)} Han pedido cambiar el email de tu cuenta. Si has sido tú, abre el enlace que hemos enviado al email nuevo. Hasta entonces sigue valiendo este.\n\nSi no has sido tú, cambia tu contraseña cuanto antes y escríbenos a ${CONTACT_EMAIL}.`,
                reason: 'Te escribimos porque este es el email de tu cuenta de RVWD.',
            }).catch((error) => console.error('No se ha podido avisar del cambio de email', error));
        }),
    },

    databaseHooks: {
        user: {
            create: {
                // Las cuentas de Google se crean al volver de allí: se le lleva a la página que lo explica
                before: async (newUser, ctx) => {
                    if (ctx && !(await isRegistrationOpen())) throw ctx.redirect('/auth-error?error=registration_closed');
                    // Venga de donde venga, sin foto: solo se pone desde el perfil (src/lib/avatars.ts)
                    return { data: { image: null, name: newUser.name.slice(0, NAME_MAX_LENGTH) } };
                },
            },
        },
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
            bannedUserMessage: (user) => bannedMessage(user.banReason),
        }),
        // Siempre el último: deja que las Server Actions pongan las cookies de sesión
        nextCookies(),
    ],
});

export type Session = typeof auth.$Infer.Session;
