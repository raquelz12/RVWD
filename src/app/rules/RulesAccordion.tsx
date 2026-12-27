'use client';

import { useState, type ReactNode } from 'react';

/** Las normas, plegadas: se abre una cada vez */
export default function RulesAccordion({ rules }: { rules: { id: string; title: string; text: ReactNode }[] }) {
    const [openRule, setOpenRule] = useState<string | null>(null);

    return (
        <ol className="accordion-list">
            {rules.map((rule) => {
                const isOpen = openRule === rule.id;
                const contentId = `rule-content-${rule.id}`;
                return (
                    <li key={rule.id} className={`accordion-item ${isOpen ? 'is-open' : ''}`}>
                        <button
                            type="button"
                            className="accordion-header"
                            onClick={() => setOpenRule(isOpen ? null : rule.id)}
                            aria-expanded={isOpen}
                            aria-controls={contentId}
                        >
                            {rule.title}
                            <span className="accordion-chevron" aria-hidden="true">▼</span>
                        </button>
                        {/* inert: cerrada, el texto no se lee ni recibe foco aunque siga en el DOM para la animación */}
                        <div id={contentId} className="accordion-content-wrapper" inert={!isOpen}>
                            <div className="accordion-content text-block">{rule.text}</div>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
