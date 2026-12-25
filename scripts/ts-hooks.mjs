// Para ejecutar con Node los scripts que usan código de src: entiende "@/..." y los import sin extensión.
// (Node ya sabe leer TypeScript; el resto lo hace Next cuando es la web.)
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../src/', import.meta.url);
const isFile = (url) => existsSync(url) && statSync(url).isFile();

registerHooks({
    resolve(specifier, context, nextResolve) {
        const isAlias = specifier.startsWith('@/');
        if (!isAlias && !specifier.startsWith('.')) return nextResolve(specifier, context);
        // Dentro de node_modules se queda como está
        if (!isAlias && context.parentURL?.includes('/node_modules/')) return nextResolve(specifier, context);
        const base = isAlias ? new URL(specifier.slice(2), SRC) : new URL(specifier, context.parentURL);
        const found = ['', '.ts', '.tsx', '/index.ts'].map((end) => new URL(base.href + end)).find((url) => isFile(fileURLToPath(url)));
        return nextResolve(found ? found.href : specifier, context);
    },
});
