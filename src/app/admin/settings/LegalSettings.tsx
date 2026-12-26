'use client';

import { useState } from 'react';
import { formatDate } from '@/app/lib/adminFilters';
import { LEGAL_DOCS, type LegalDoc } from '@/app/lib/legalDocs';
import OptionRow from '../../settings/OptionRow';
import LegalEditor from './LegalEditor';

/** docs: con el día del último cambio (updatedOn), ya en hora de España */
export default function LegalSettings({ docs, notify }: { docs: (LegalDoc & { updatedOn: string })[]; notify: (message: string) => void }) {
    const [editing, setEditing] = useState<LegalDoc & { updatedOn: string } | null>(null);

    return (
        <>
            {docs.map((doc) => (
                <OptionRow
                    key={doc.id}
                    label={LEGAL_DOCS[doc.id].title}
                    value={`Actualizado el ${formatDate(doc.updatedOn)} · ${doc.sections.length} apartados`}
                    description={`Se muestra en ${LEGAL_DOCS[doc.id].href}.`}
                    actionLabel="Editar"
                    onClick={() => setEditing(doc)}
                />
            ))}
            {editing && (
                <LegalEditor
                    doc={editing}
                    updatedOn={editing.updatedOn}
                    onClose={() => setEditing(null)}
                    onPublished={(notified) => {
                        setEditing(null);
                        notify(notified ? 'Cambios publicados. Avisamos a los usuarios' : 'Cambios publicados');
                    }}
                />
            )}
        </>
    );
}
