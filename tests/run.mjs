// npm test. En Windows, la terminal de VS Code escribe "c:" en minúscula y Vitest se carga dos veces: se le da la ruta como es
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

const root = realpathSync.native(process.cwd()).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const { status } = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], {
    cwd: root,
    stdio: 'inherit',
    // Un aviso sobre una versión futura de Vite
    env: { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true' },
});
process.exit(status ?? 1);
