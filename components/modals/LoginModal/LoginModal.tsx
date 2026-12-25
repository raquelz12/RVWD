"use client";

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '../../Modal/Modal';
import Button from '../../Button/Button';
import Input from '../../Input/Input';
import GoogleButton from '../GoogleButton/GoogleButton';
import { useModal } from '@/context/ModalContext';
import { authClient, tryAuth } from '@/lib/auth-client';
import { authErrorMessage, BAD_CREDENTIALS_TEXT, isBadCredentials } from '@/app/lib/authErrors';
import { VERIFY_CALLBACK_URL, VERIFY_LINK_DURATION } from '@/app/lib/emailVerification';
import { isValidEmail } from '@/app/lib/passwordReset';
import '@/styles/forms.css';
import './LoginModal.css';
import Rvw from '../../Rvw/Rvw';

export interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Enseña «Continuar con Google» */
  googleEnabled?: boolean;
}

/** user y password: error de ese campo; form: el de todo el formulario (con badCredentials, los dos en rojo) */
interface Errors {
  user?: string;
  password?: string;
  form?: string;
  badCredentials?: boolean;
}

export default function LoginModal({ isOpen, onClose, googleEnabled = false }: LoginModalProps) {
  const { openModal, loginTarget } = useModal();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  // Con los datos bien pero el email sin confirmar se ve otra vista, para reenviar el correo
  const [unverified, setUnverified] = useState(false);
  // Sube al cerrar: si la respuesta llega con el modal ya cerrado, se ignora
  const attempt = useRef(0);

  // Siempre está montado (GlobalModals): al cerrar se vacía para no dejar la contraseña escrita
  const reset = () => {
    setUsername('');
    setPassword('');
    setErrors({});
    setPending(false);
    setUnverified(false);
    attempt.current += 1;
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Se puede escribir con la @ delante, como sale en los perfiles
  const login = username.trim().replace(/^@/, '');
  const isEmail = login.includes('@');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!login) next.user = 'Escribe tu nombre de usuario o tu email.';
    if (!password) next.password = 'Escribe tu contraseña.';
    setErrors(next);
    if (next.user || next.password) {
      document.getElementById(next.user ? 'login-user' : 'login-password')?.focus();
      return;
    }

    const current = attempt.current;
    setPending(true);
    const { data, error } = isEmail
      ? await tryAuth(authClient.signIn.email({ email: login, password }))
      : await tryAuth(authClient.signIn.username({ username: login, password }));
    if (current !== attempt.current) return;

    if (error) {
      setPending(false);
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setPassword('');
        setUnverified(true);
      } else if (isBadCredentials(error)) {
        setErrors({ form: BAD_CREDENTIALS_TEXT, badCredentials: true });
        document.getElementById('login-password')?.focus();
      } else {
        setErrors({ form: authErrorMessage(error) });
      }
      return;
    }

    const role = (data?.user as { role?: string | null } | undefined)?.role;
    // Se abrió al pulsar un botón que pide sesión: se queda en la página (en la portada no, que es para quien no ha entrado)
    if (loginTarget === 'stay' && window.location.pathname !== '/') {
      // Si ha eliminado la cuenta, a la página de recuperarla (en las que piden sesión ya lo hace el servidor)
      const { data: session } = await tryAuth(authClient.getSession());
      if (session?.user.deactivatedAt) {
        window.location.assign('/recover-account');
        return;
      }
      handleClose();
      router.refresh();
      return;
    }
    const target = typeof loginTarget === 'object' ? loginTarget?.path : undefined;
    // Carga completa y no router.push: las páginas precargadas sin sesión son redirecciones al login
    window.location.assign(target ?? (role === 'admin' ? '/admin/dashboard' : '/feed'));
  };

  const edit = (setter: (value: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    setErrors({});
  };

  const errorProps = (field: 'user' | 'password') => ({
    'aria-invalid': errors[field] || errors.badCredentials ? true : undefined,
    'aria-describedby': errors[field] ? `login-${field}-error` : errors.badCredentials ? 'login-error' : undefined,
  });

  if (unverified) {
    return (
      <Modal isOpen={isOpen} onClose={handleClose} labelledBy="login-title">
        <UnverifiedNotice initialEmail={isEmail ? login : ''} onBack={() => setUnverified(false)} />
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} labelledBy="login-title">
      <div className="modal-header">
        <h2 id="login-title" className="section-title">Inicia sesión en <Rvw>RVWD</Rvw></h2>
        <p>Accede a tu cuenta para empezar a reseñar</p>
      </div>
      <form onSubmit={handleSubmit} className="modal-form" noValidate>
        <div className="form-group">
          <label htmlFor="login-user" className="form-label">Nombre de usuario o email*</label>
          <Input
            id="login-user"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            aria-required="true"
            value={username}
            onChange={edit(setUsername)}
            placeholder="tu nombre de usuario o email"
            {...errorProps('user')}
          />
          {errors.user && <p id="login-user-error" className="form-error">{errors.user}</p>}
        </div>
        <div className="form-group">
          <label htmlFor="login-password" className="form-label">Contraseña*</label>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            aria-required="true"
            value={password}
            onChange={edit(setPassword)}
            placeholder="••••••••"
            {...errorProps('password')}
          />
          {errors.password && <p id="login-password-error" className="form-error">{errors.password}</p>}
          <Button
            type="button"
            variant="text"
            onClick={() => { reset(); openModal('forgot'); }}
          >
            ¿Olvidaste tu contraseña?
          </Button>
        </div>
        {errors.form && <p id="login-error" className="form-error" role="alert">{errors.form}</p>}
        <p className="required-fields-note">* Campos obligatorios</p>
        <div className="button-group">
          <Button variant="primary" type="submit" disabled={pending}>
            {pending ? 'Entrando…' : 'Iniciar sesión'}
          </Button>
          {googleEnabled && <GoogleButton />}
        </div>
      </form>
      <div className="modal-footer">
        <p>
          ¿No tienes cuenta todavía?{' '}
          <Button type="button" variant="text" onClick={() => { reset(); openModal('register'); }}>
            Regístrate
          </Button>
        </p>
      </div>
    </Modal>
  );
}

/**
 * Falta confirmar el email. Si ha entrado con el nombre de usuario no sabemos su correo
 * (y el servidor no lo dice), así que se le pide
 */
function UnverifiedNotice({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);

  // Al cambiar de vista desaparece lo que tenía el foco: pasa al título y, al enviar, al aviso
  useEffect(() => {
    (sent ? sentRef : titleRef).current?.focus({ preventScroll: true });
  }, [sent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError('Escribe un email válido.');
      return;
    }
    setPending(true);
    const { error: sendError } = await tryAuth(
      authClient.sendVerificationEmail({ email: email.trim(), callbackURL: VERIFY_CALLBACK_URL }),
    );
    setPending(false);
    if (sendError) setError(authErrorMessage(sendError));
    else setSent(true);
  };

  return (
    <>
      <div className="modal-header">
        <h2 id="login-title" ref={titleRef} className="section-title login-focus" tabIndex={-1}>Confirma tu correo</h2>
        {!sent && <p>Para entrar, abre el enlace que te enviamos al registrarte. Si no lo encuentras, te mandamos otro.</p>}
      </div>
      <form onSubmit={handleSubmit} className="modal-form" noValidate>
        {sent ? (
          <p ref={sentRef} className="success-message login-focus" tabIndex={-1}>
            <span>
              Si <strong className="login-email">{email.trim()}</strong> es el correo de tu cuenta, te hemos enviado un enlace nuevo.
              Caduca en {VERIFY_LINK_DURATION}. Si no lo ves, mira también en la carpeta de spam.
            </span>
          </p>
        ) : (
          !initialEmail && (
            <div className="form-group">
              <label htmlFor="login-verify-email" className="form-label">Correo electrónico*</label>
              <Input
                id="login-verify-email"
                type="email"
                autoComplete="email"
                aria-required="true"
                aria-invalid={error && !isValidEmail(email) ? true : undefined}
                aria-describedby={error ? 'login-verify-error' : undefined}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(''); }}
                placeholder="tu@correo.com"
              />
            </div>
          )
        )}
        {error && <p id="login-verify-error" className="form-error" role="alert">{error}</p>}
        <div className="button-group">
          {!sent && (
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? 'Enviando…' : 'Reenviar correo'}
            </Button>
          )}
          <Button type="button" variant={sent ? 'primary' : 'text'} onClick={onBack}>
            Volver a iniciar sesión
          </Button>
        </div>
      </form>
    </>
  );
}
