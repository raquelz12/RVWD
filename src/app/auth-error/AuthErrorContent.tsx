'use client';

import Button from '../../../components/Button/Button';
import { useModal } from '@/context/ModalContext';
import { CONTACT_EMAIL } from '../lib/siteSettings';

interface ErrorText {
    title: string;
    text: string;
    modal: 'login' | 'register';
    action: string;
}

const DEFAULT_ERROR: ErrorText = {
    title: 'No hemos podido entrar con Google',
    text: 'Algo ha fallado por el camino. Vuelve a intentarlo o entra con tu correo y contraseña.',
    modal: 'login',
    action: 'Iniciar sesión',
};

/** Por el código que manda Better Auth (o Google) en ?error= */
const ERRORS: Record<string, ErrorText> = {
    signup_disabled: {
        title: 'Todavía no tienes cuenta',
        text: 'No hay ninguna cuenta de RVWD con ese correo de Google. Regístrate y podrás usar Google para entrar.',
        modal: 'register',
        action: 'Crear cuenta',
    },
    account_not_linked: {
        title: 'Confirma antes tu correo',
        text: 'Ya hay una cuenta con ese correo, pero está sin confirmar. Abre el enlace que te enviamos al registrarte y después podrás entrar con Google.',
        modal: 'login',
        action: 'Iniciar sesión',
    },
    banned: {
        title: 'Tu cuenta está baneada',
        text: `No puedes entrar con ella. Si crees que es un error, escríbenos a ${CONTACT_EMAIL}.`,
        modal: 'login',
        action: 'Entrar con otra cuenta',
    },
    registration_closed: {
        title: 'El registro está cerrado',
        text: 'Ahora mismo no se pueden crear cuentas nuevas. Vuelve a probar dentro de unos días.',
        modal: 'login',
        action: 'Ya tengo cuenta',
    },
    access_denied: {
        title: 'Has cancelado la entrada con Google',
        text: 'No pasa nada: puedes volver a intentarlo o entrar con tu correo y contraseña.',
        modal: 'login',
        action: 'Iniciar sesión',
    },
};

export default function AuthErrorContent({ code }: { code: string }) {
    const { openModal } = useModal();
    const { title, text, modal, action } = Object.hasOwn(ERRORS, code) ? ERRORS[code] : DEFAULT_ERROR;

    return (
        <>
            <h1 className="page-title">{title}</h1>
            <p className="status-description">{text}</p>
            <Button type="button" className="status-action" onClick={() => openModal(modal)}>{action}</Button>
        </>
    );
}
