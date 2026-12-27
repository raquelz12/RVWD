// En Next también cortan la acción lanzando un error
export const NOT_FOUND = 'NOT_FOUND';
export const REDIRECT = 'REDIRECT';

export const notFound = (): never => { throw new Error(NOT_FOUND); };
export const redirect = (path: string): never => { throw new Error(`${REDIRECT} ${path}`); };
