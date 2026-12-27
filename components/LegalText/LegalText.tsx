import type { ReactNode } from 'react';
import Link from 'next/link';
import Rvw from '../Rvw/Rvw';
import './LegalText.css';

/* El texto de un apartado legal, escrito en Admin > Ajustes: cada línea es un párrafo, "- " es una lista,
   "| a | b |" una tabla (la primera fila es la cabecera), **negrita** y [texto](/ruta) un enlace */

// Un trozo especial cada vez: negrita, enlace, email o la marca
const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|([\w.+-]+@[\w-]+\.[\w.-]*\w)|(RVW[DS]?)(?!\w)/g;

/** Solo rutas de la web, https y correos: un enlace no puede ejecutar nada */
const isSafeHref = (href: string) => /^(\/(?!\/)|https:\/\/|mailto:)/.test(href);

export function LegalInline({ text }: { text: string }) {
    const parts: ReactNode[] = [];
    let from = 0;
    for (const match of text.matchAll(INLINE)) {
        const [all, bold, label, href, email, brand] = match;
        parts.push(text.slice(from, match.index));
        const key = match.index;
        if (bold) parts.push(<strong key={key}>{bold}</strong>);
        else if (label) {
            if (!isSafeHref(href)) parts.push(label);
            else if (href.startsWith('/')) parts.push(<Link key={key} href={href} className="inline-link">{label}</Link>);
            else parts.push(<a key={key} href={href} target="_blank" rel="noopener noreferrer" className="inline-link">{label}</a>);
        }
        else if (email) parts.push(<a key={key} href={`mailto:${email}`} className="inline-link">{email}</a>);
        else parts.push(<Rvw key={key}>{brand}</Rvw>);
        from = match.index + all.length;
    }
    parts.push(text.slice(from));
    return <>{parts}</>;
}

type Block = { kind: 'p' | 'ul' | 'table'; lines: string[] };

const kindOf = (line: string): Block['kind'] => (line.startsWith('- ') ? 'ul' : line.startsWith('|') ? 'table' : 'p');
const cells = (line: string) => line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

function toBlocks(body: string): Block[] {
    const blocks: Block[] = [];
    for (const line of body.split('\n').map((l) => l.trim())) {
        if (!line) continue;
        const kind = kindOf(line);
        const last = blocks.at(-1);
        if (kind !== 'p' && last?.kind === kind) last.lines.push(line);
        else blocks.push({ kind, lines: [line] });
    }
    return blocks;
}

function LegalTable({ lines }: { lines: string[] }) {
    const [head, ...rows] = lines.map(cells);
    // Con más de dos columnas, en móvil cada fila se apila: la primera celda hace de título y las demás llevan su etiqueta
    const isStacked = head.length > 2;
    return (
        <div className="table-responsive">
            <table className={`legal-table ${isStacked ? 'legal-table-stack' : ''}`.trim()}>
                <thead>
                    <tr>{head.map((cell, i) => <th key={i} scope="col"><LegalInline text={cell} /></th>)}</tr>
                </thead>
                <tbody>
                    {rows.map((row, r) => (
                        <tr key={r}>
                            {head.map((label, i) =>
                                isStacked && i === 0
                                    ? <th key={i} scope="row"><LegalInline text={row[i] ?? ''} /></th>
                                    : <td key={i} data-label={label}><LegalInline text={row[i] ?? ''} /></td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function LegalText({ body }: { body: string }) {
    const blocks = toBlocks(body);
    return blocks.map(({ kind, lines }, i) => {
        if (kind === 'table') return <LegalTable key={i} lines={lines} />;
        if (kind === 'ul') return <ul key={i}>{lines.map((line, j) => <li key={j}><LegalInline text={line.slice(2)} /></li>)}</ul>;
        // Lo que va justo debajo de una tabla es su nota
        return <p key={i} className={blocks[i - 1]?.kind === 'table' ? 'table-note' : undefined}><LegalInline text={lines[0]} /></p>;
    });
}
