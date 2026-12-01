// Reglas de las cuentas que comparten los formularios y el servidor (Better Auth)

/** 3 a 30 caracteres: letras, números, puntos y guiones bajos. Se guarda en minúsculas */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
const USERNAME_PATTERN = /^[a-z0-9._]+$/i;

export const isValidUsername = (value: string) =>
    value.length >= USERNAME_MIN_LENGTH && value.length <= USERNAME_MAX_LENGTH && USERNAME_PATTERN.test(value);

export const USERNAME_RULES_TEXT =
    `Entre ${USERNAME_MIN_LENGTH} y ${USERNAME_MAX_LENGTH} caracteres: letras, números, puntos y guiones bajos.`;

/** Lo que duran los enlaces de los correos, en segundos (los textos de las pantallas dicen lo mismo) */
export const VERIFY_LINK_SECONDS = 24 * 60 * 60;
export const RESET_LINK_SECONDS = 60 * 60;
