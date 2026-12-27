// La imagen de las vistas previas en las páginas que no tienen portada: la marca de la cabecera
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'RVWD, la red social para reseñar música';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Fuera de la función: así la imagen se genera una sola vez, al compilar
const anton = await readFile(join(process.cwd(), 'src/app/fonts/AntonReversedR-Regular.ttf'));

export default function Image() {
    return new ImageResponse(
        (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(#0a0a0a, #243b44)', fontFamily: 'Anton', fontSize: 300, color: '#E2F0F0' }}>
                <span style={{ color: '#94314F' }}>Я</span>VWD
            </div>
        ),
        { ...size, fonts: [{ name: 'Anton', data: anton }] },
    );
}
