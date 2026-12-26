"use client";

import { useModal } from '@/context/ModalContext';
import RegisterModal from '../components/modals/RegisterModal/RegisterModal';
import LoginModal from '../components/modals/LoginModal/LoginModal';
import ForgotPasswordModal from './modals/ForgotPasswordModal/ForgotPasswordModal';
import AddModal from './modals/AddModal/AddModal';
import DeleteReviewModal from './modals/DeleteReviewModal/DeleteReviewModal';
import ReportModal from './modals/ReportModal/ReportModal';

export default function GlobalModals({ googleEnabled, registrationOpen }: { googleEnabled: boolean; registrationOpen: boolean }) {
  const { activeModal, closeModal, reportTarget, addTarget, reviewTarget } = useModal();

  return (
    <>
      <RegisterModal
        isOpen={activeModal === 'register'}
        onClose={closeModal}
        registrationOpen={registrationOpen}
        googleEnabled={googleEnabled}
      />

      <LoginModal
        isOpen={activeModal === 'login'}
        onClose={closeModal}
        googleEnabled={googleEnabled}
      />

      <ForgotPasswordModal
        isOpen={activeModal === 'forgot'}
        onClose={closeModal}
      />

      <AddModal
        isOpen={activeModal === 'add'}
        onClose={closeModal}
        target={addTarget}
      />

      {/* Aparte del de crear, para no pisar una RVW a medias. key: otra RVW, u otra versión, empieza de cero */}
      {reviewTarget && (
        <AddModal
          key={`${reviewTarget.reviewId} ${reviewTarget.version}`}
          isOpen={activeModal === 'edit'}
          onClose={closeModal}
          editing={reviewTarget}
        />
      )}

      <DeleteReviewModal
        isOpen={activeModal === 'delete'}
        onClose={closeModal}
        review={reviewTarget}
      />

      <ReportModal
        isOpen={activeModal === 'report'}
        onClose={closeModal}
        target={reportTarget}
      />
    </>
  );
}
