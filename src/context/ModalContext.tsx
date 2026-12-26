"use client";

import { createContext, useContext, useState, ReactNode } from 'react';
import type { EditableReview } from '@/app/lib/reviewRules';
import type { ReportTarget } from '@/app/lib/reports';
import { useCurrentUser } from '@/lib/useCurrentUser';
import type { MediaType } from '@/types/music';

type ModalType = 'register' | 'login' | 'forgot' | 'add' | 'edit' | 'delete' | 'report' | null;

/** Qué se va a reseñar al abrir el modal de crear RVW desde una ficha */
export interface AddTarget {
  type: MediaType;
  id: string;
  title: string;
  /** El artista o, si se reseña un artista, "Artista" */
  subtitle: string;
  imageUrl: string;
}

/** A dónde ir al iniciar sesión: una ruta, quedarse en la página o, con null, la de siempre (feed o panel) */
export type LoginTarget = { path: string } | 'stay' | null;

interface ModalContextType {
  activeModal: ModalType;
  /** Crear RVW ('add') pide sesión: sin ella se abre el login */
  openModal: (modal: ModalType) => void;
  /** Abre el login y, al entrar, va a esa ruta */
  openLogin: (next: string | null) => void;
  loginTarget: LoginTarget;
  /** Hace la acción si hay sesión; si no, abre el login (y al entrar se queda en la página) */
  requireLogin: (action: () => void) => void;
  closeModal: () => void;
  /** Qué se está denunciando (solo con el modal de denuncia abierto) */
  reportTarget: ReportTarget | null;
  /** Abre el modal de denuncia para una RVW, un comentario o un perfil */
  openReport: (target: ReportTarget) => void;
  /** Qué se va a reseñar (solo si el modal de crear RVW se abrió desde una ficha) */
  addTarget: AddTarget | null;
  /** Abre el modal de crear RVW; con target, ya elegido lo que se reseña */
  openAdd: (target?: AddTarget) => void;
  /** La RVW propia que se edita o elimina. Se conserva al cerrar, para no perder los cambios sin guardar */
  reviewTarget: EditableReview | null;
  openEdit: (review: EditableReview) => void;
  openDelete: (review: EditableReview) => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);

  const [reviewTarget, setReviewTarget] = useState<EditableReview | null>(null);

  const [loginTarget, setLoginTarget] = useState<LoginTarget>(null);
  const { user, isPending } = useCurrentUser();

  // Mientras no se sabe si hay sesión se deja pasar: quien decide de verdad es el servidor
  const requireLogin = (action: () => void) => {
    if (user || isPending) {
      action();
      return;
    }
    setLoginTarget('stay');
    setActiveModal('login');
  };

  const openLogin = (next: string | null) => {
    setLoginTarget(next ? { path: next } : null);
    setActiveModal('login');
  };

  const openModal = (modal: ModalType) => {
    if (modal === 'add') requireLogin(() => setActiveModal('add'));
    else setActiveModal(modal);
  };
  const closeModal = () => {
    setActiveModal(null);
    setLoginTarget(null);
    setReportTarget(null);
    setAddTarget(null);
  };
  const openReport = (target: ReportTarget) => requireLogin(() => {
    setReportTarget(target);
    setActiveModal('report');
  });
  const openAdd = (target?: AddTarget) => requireLogin(() => {
    setAddTarget(target ?? null);
    setActiveModal('add');
  });

  const openOwnReview = (modal: 'edit' | 'delete') => (review: EditableReview) => {
    setReviewTarget(review);
    setActiveModal(modal);
  };
  const openEdit = openOwnReview('edit');
  const openDelete = openOwnReview('delete');

  return (
    <ModalContext.Provider value={{ activeModal, openModal, openLogin, loginTarget, requireLogin, closeModal, reportTarget, openReport, addTarget, openAdd, reviewTarget, openEdit, openDelete }}>
      {children}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal debe usarse dentro de un ModalProvider');
  }
  return context;
}
