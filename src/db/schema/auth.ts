// Usuarios y sesión. Las tablas y columnas base son las que pide Better Auth (core + plugins
// `admin` y `username`); las de "RVWD" son nuestras y se declaran como additionalFields al configurarlo.
// Las columnas se escriben en camelCase y en la base de datos quedan en snake_case (casing en drizzle.config.ts y db/index.ts).
import { boolean, index, jsonb, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './common';

export const userRole = pgEnum('user_role', ['usuario', 'admin']);
export const profilePrivacy = pgEnum('profile_privacy', ['publica', 'privada']);

export type NotificationPrefs = Record<'comments' | 'favs' | 'follows', { bell: boolean; email: boolean }>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
    comments: { bell: true, email: false },
    favs: { bell: true, email: false },
    follows: { bell: true, email: true },
};

/** Qué avisos del panel quiere cada admin. urgentAt: denuncias de un mismo contenido que lo hacen urgente; null, apagado */
export type AdminPrefs = Record<'reports' | 'contact' | 'suggestions', { bell: boolean; email: boolean }> & { urgentAt: number | null; digest: boolean };

const timestamps = { createdAt: createdAt(), updatedAt: updatedAt() };

export const user = pgTable('user', {
    // Better Auth (core)
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    /** Foto de perfil (URL de Vercel Blob) */
    image: text(),
    ...timestamps,

    // Plugin username. Sin la @ delante
    username: text().notNull().unique(),
    displayUsername: text(),
    /** Último cambio desde Ajustes (hay que esperar 30 días para el siguiente) */
    usernameChangedAt: timestamp({ withTimezone: true }),

    // Plugin admin. Un baneo no deja entrar; para las suspensiones, que sí dejan, está suspendedUntil
    role: userRole().notNull().default('usuario'),
    banned: boolean().notNull().default(false),
    banReason: text(),
    banExpires: timestamp({ withTimezone: true }),

    // RVWD
    /** Hasta entonces puede entrar y leer, pero no publicar ni comentar */
    suspendedUntil: timestamp({ withTimezone: true }),
    lastName: text(),
    bio: text().notNull().default(''),
    privacy: profilePrivacy().notNull().default('publica'),
    showFullName: boolean().notNull().default(true),
    notificationPrefs: jsonb().$type<NotificationPrefs>().notNull().default(DEFAULT_NOTIFICATION_PREFS),
    /** Solo en los admin: qué avisos del panel quiere. Vacío: los de siempre (src/app/lib/adminPrefs.ts) */
    adminPrefs: jsonb().$type<AdminPrefs>(),
    lastLoginAt: timestamp({ withTimezone: true }),
    /** Cuándo terminó el onboarding. Vacío: al entrar en el feed se le lleva a hacerlo */
    onboardedAt: timestamp({ withTimezone: true }),
    /** Cuándo pidió su dueño eliminarla. Durante 30 días la puede recuperar entrando; después se borra la fila (src/lib/accountDeletion.ts) */
    deactivatedAt: timestamp({ withTimezone: true }),
    /** Al eliminarla marcó borrar también sus RVWs y comentarios */
    deleteContent: boolean().notNull().default(false),
});

export const session = pgTable('session', {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ...timestamps,
    ipAddress: text(),
    userAgent: text(),
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    /** Plugin admin: el admin que ha entrado como este usuario */
    impersonatedBy: text(),
}, (t) => [index().on(t.userId)]);

/** Cómo entra cada usuario. La contraseña (cifrada) vive aquí, nunca en `user` */
export const account = pgTable('account', {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    ...timestamps,
}, (t) => [index().on(t.userId)]);

/** Códigos de verificar el email y de recuperar la contraseña */
export const verification = pgTable('verification', {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
}, (t) => [index().on(t.identifier)]);
