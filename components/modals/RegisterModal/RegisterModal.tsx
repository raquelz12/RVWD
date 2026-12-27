"use client";

import { useEffect, useRef, useState } from 'react';
import Modal from '../../Modal/Modal';
import Button from '../../Button/Button';
import Input from '../../Input/Input';
import { useModal } from '@/context/ModalContext';
import GoogleButton from '../GoogleButton/GoogleButton';
import { authClient, tryAuth } from '@/lib/auth-client';
import { isValidUsername, USERNAME_RULES_TEXT } from '@/app/lib/accountRules';
import { authErrorMessage } from '@/app/lib/authErrors';
import { VERIFY_CALLBACK_URL, VERIFY_LINK_DURATION } from '@/app/lib/emailVerification';
import { isValidEmail, PASSWORD_MIN_LENGTH } from '@/app/lib/passwordReset';
import '@/styles/forms.css';
import './RegisterModal.css';
import Rvw from '../../Rvw/Rvw';

export interface RegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Enseña «Continuar con Google» */
  googleEnabled?: boolean;
  /** Los admin pueden cerrar el registro desde sus ajustes (el servidor también lo comprueba) */
  registrationOpen?: boolean;
}

type Field = 'user' | 'email' | 'password' | 'password-repeat' | 'terms';
type Errors = Partial<Record<Field | 'form', string>>;

const FIELDS: Field[] = ['user', 'email', 'password', 'password-repeat', 'terms'];
const TERMS_ERROR = 'Tienes que confirmar que tienes al menos 14 años y aceptar los términos y la política de privacidad.';

/** Los errores del servidor que son de un campo concreto; el resto van al final del formulario */
const SERVER_ERROR_FIELD: Record<string, Field> = {
  USERNAME_IS_ALREADY_TAKEN: 'user',
  INVALID_EMAIL: 'email',
  PASSWORD_TOO_LONG: 'password',
};

function FieldError({ field, errors }: { field: Field; errors: Errors }) {
  if (!errors[field]) return null;
  return <p id={`register-${field}-error`} className="form-error">{errors[field]}</p>;
}

export default function RegisterModal({ isOpen, onClose, googleEnabled = false, registrationOpen = true }: RegisterModalProps) {
  const { openModal } = useModal();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordRepeat, setPasswordRepeat] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  // Al registrarse se ve el aviso de «Revisa tu correo» en vez del formulario (el enlace del correo lleva a /verify-email)
  const [sentTo, setSentTo] = useState<string | null>(null);
  // Cuántas veces se ha reenviado: cambia el texto del aviso y vuelve a llevar el foco a él
  const [resendCount, setResendCount] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [resendError, setResendError] = useState('');
  // Sube al cerrar: si la respuesta llega con el modal ya cerrado, se ignora
  const attempt = useRef(0);
  const sentRef = useRef<HTMLParagraphElement>(null);

  // Al enviar desaparece el botón que tenía el foco: se lleva al aviso (y el lector lo lee). Al reenviar, se vuelve a leer
  useEffect(() => {
    if (sentTo !== null) sentRef.current?.focus({ preventScroll: true });
  }, [sentTo, resendCount]);

  // Siempre está montado (GlobalModals): al cerrar se vacía para no dejar la contraseña escrita
  const reset = () => {
    setUsername('');
    setEmail('');
    setPassword('');
    setPasswordRepeat('');
    setAcceptedTerms(false);
    setSentTo(null);
    setResendCount(0);
    setErrors({});
    setPending(false);
    setResendError('');
    attempt.current += 1;
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  /** Enseña los errores y lleva el foco al primer campo que falla (el lector lee su error) */
  const showErrors = (next: Errors) => {
    setErrors(next);
    const first = FIELDS.find((field) => next[field]);
    if (first) document.getElementById(`register-${first}`)?.focus();
  };

  const clearError = (field: Field) => setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));

  const errorProps = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `register-${field}-error` : undefined,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();

    const next: Errors = {};
    if (!isValidUsername(cleanUsername)) next.user = USERNAME_RULES_TEXT;
    if (!isValidEmail(cleanEmail)) next.email = 'Escribe un email válido.';
    if (password.length < PASSWORD_MIN_LENGTH) next.password = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    else if (password !== passwordRepeat) next['password-repeat'] = 'Las contraseñas no coinciden.';
    if (!acceptedTerms) next.terms = TERMS_ERROR;
    showErrors(next);
    if (Object.keys(next).length > 0) return;

    const current = attempt.current;
    setPending(true);
    const { error } = await tryAuth(authClient.signUp.email({
      username: cleanUsername,
      // Es obligatorio y el formulario no lo pide: se cambia después en Ajustes
      name: cleanUsername,
      email: cleanEmail,
      password,
      callbackURL: VERIFY_CALLBACK_URL,
    }));
    if (current !== attempt.current) return;
    setPending(false);

    if (error) {
      const field = (error.code && SERVER_ERROR_FIELD[error.code]) || 'form';
      showErrors({ [field]: authErrorMessage(error) });
      return;
    }
    // Si el email ya tenía cuenta, la respuesta es la misma: no se puede averiguar quién está registrado
    setPassword('');
    setPasswordRepeat('');
    setSentTo(cleanEmail);
  };

  const resend = async () => {
    if (sentTo === null) return;
    const current = attempt.current;
    setResendError('');
    setPending(true);
    const { error } = await tryAuth(authClient.sendVerificationEmail({ email: sentTo, callbackURL: VERIFY_CALLBACK_URL }));
    if (current !== attempt.current) return;
    setPending(false);
    if (error) setResendError(authErrorMessage(error));
    else setResendCount((n) => n + 1);
  };

  if (sentTo !== null) {
    return (
      <Modal isOpen={isOpen} onClose={handleClose} labelledBy="register-title">
        <div className="modal-header">
          <h2 id="register-title" className="section-title">Revisa tu correo</h2>
        </div>
        <div className="modal-form">
          <p ref={sentRef} className="success-message register-sent" tabIndex={-1}>
            <span>
              {resendCount > 0 ? 'Te hemos enviado otro enlace' : 'Te hemos enviado un enlace'} a{' '}
              <strong className="register-email">{sentTo}</strong> para confirmar tu cuenta.
              Caduca en {VERIFY_LINK_DURATION}. Si no lo ves, mira también en la carpeta de spam.
            </span>
          </p>
          {resendError && <p className="form-error" role="alert">{resendError}</p>}
          <div className="button-group">
            <Button type="button" variant="primary" onClick={handleClose}>
              Entendido
            </Button>
            <Button type="button" variant="text" onClick={resend} disabled={pending}>
              {pending ? 'Enviando…' : 'Reenviar correo'}
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  if (!registrationOpen) {
    return (
      <Modal isOpen={isOpen} onClose={handleClose} labelledBy="register-title">
        <div className="modal-header">
          <h2 id="register-title" className="section-title">El registro está cerrado</h2>
          <p>Ahora mismo no se pueden crear cuentas nuevas. Vuelve a probar dentro de unos días.</p>
        </div>
        <div className="button-group">
          <Button type="button" variant="primary" onClick={() => { reset(); openModal('login'); }}>
            Ya tengo cuenta
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} labelledBy="register-title">
      <div className="modal-header">
        <h2 id="register-title" className="section-title">Únete a <Rvw>RVWD</Rvw></h2>
        <p>Crea tu cuenta para empezar a reseñar</p>
      </div>
      <form onSubmit={handleSubmit} className="modal-form" noValidate>
        <div className="form-group">
          <label htmlFor="register-user" className="form-label">Nombre de usuario*</label>
          <Input
            id="register-user"
            type="text"
            autoComplete="username"
            aria-required="true"
            value={username}
            onChange={(e) => { setUsername(e.target.value); clearError('user'); }}
            placeholder="tu nombre de usuario"
            {...errorProps('user')}
          />
          <FieldError field="user" errors={errors} />
        </div>
        <div className="form-group">
          <label htmlFor="register-email" className="form-label">Correo electrónico*</label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            aria-required="true"
            value={email}
            onChange={(e) => { setEmail(e.target.value); clearError('email'); }}
            placeholder="tu@correo.com"
            {...errorProps('email')}
          />
          <FieldError field="email" errors={errors} />
        </div>
        <div className="form-group">
          <label htmlFor="register-password" className="form-label">Contraseña*</label>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            aria-required="true"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError('password'); }}
            placeholder="••••••••"
            {...errorProps('password')}
          />
          <FieldError field="password" errors={errors} />
        </div>
        <div className="form-group">
          <label htmlFor="register-password-repeat" className="form-label">Confirmar contraseña*</label>
          <Input
            id="register-password-repeat"
            type="password"
            autoComplete="new-password"
            aria-required="true"
            value={passwordRepeat}
            onChange={(e) => { setPasswordRepeat(e.target.value); clearError('password-repeat'); }}
            placeholder="••••••••"
            {...errorProps('password-repeat')}
          />
          <FieldError field="password-repeat" errors={errors} />
        </div>
        <div className="register-terms">
          <input
            type="checkbox"
            id="register-terms"
            aria-required="true"
            checked={acceptedTerms}
            onChange={(e) => { setAcceptedTerms(e.target.checked); clearError('terms'); }}
            {...errorProps('terms')}
          />
          <label htmlFor="register-terms">
            Tengo al menos 14 años y he leído y acepto los <a href="/legal" target="_blank" rel="noopener noreferrer" className="inline-link">Términos y Condiciones</a> y la <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-link">Política de Privacidad</a>*
          </label>
        </div>
        <FieldError field="terms" errors={errors} />
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <p className="required-fields-note">* Campos obligatorios</p>
        <div className="button-group">
          <Button variant="primary" type="submit" disabled={pending}>
            {pending ? 'Creando cuenta…' : 'Registrarse'}
          </Button>
          {googleEnabled && (
            <GoogleButton
              signUp
              canContinue={() => {
                if (!acceptedTerms) showErrors({ terms: TERMS_ERROR });
                return acceptedTerms;
              }}
            />
          )}
        </div>
      </form>
      <div className="modal-footer">
        <p>
          ¿Ya tienes cuenta?{' '}
          <Button type="button" variant="text" onClick={() => { reset(); openModal('login'); }}>
            Inicia sesión
          </Button>
        </p>
      </div>
    </Modal>
  );
}
