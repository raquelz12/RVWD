import { afterEach, vi } from 'vitest';
import { settle } from './stubs/next-server';

// Los correos se escriben en la consola: aquí solo estorban
vi.spyOn(console, 'info').mockImplementation(() => {});

// Lo que las acciones dejan para después de contestar
afterEach(settle);
