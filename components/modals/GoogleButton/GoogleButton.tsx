"use client";

import { useState } from 'react';
import Button from '../../Button/Button';
import { authClient, tryAuth } from '@/lib/auth-client';
import { authErrorMessage } from '@/app/lib/authErrors';
import '@/styles/forms.css';

export interface GoogleButtonProps {
  /** En el registro crea la cuenta si no existe; en el login solo entra en una que ya exista */
  signUp?: boolean;
  /** Se pregunta antes de ir a Google (p. ej. si ha aceptado los términos) */
  canContinue?: () => boolean;
}

export default function GoogleButton({ signUp = false, canContinue }: GoogleButtonProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const handleClick = async () => {
    setError('');
    if (canContinue && !canContinue()) return;
    setPending(true);
    // Si va bien, el propio cliente lleva a la página de Google
    const { error: signInError } = await tryAuth(authClient.signIn.social({
      provider: 'google',
      requestSignUp: signUp,
      callbackURL: '/feed',
      newUserCallbackURL: '/onboarding',
      errorCallbackURL: '/auth-error',
    }));
    setPending(false);
    if (signInError) setError(authErrorMessage(signInError));
  };

  return (
    <>
      <Button type="button" variant="secondary" onClick={handleClick} disabled={pending}>
        Continuar con Google
      </Button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}
