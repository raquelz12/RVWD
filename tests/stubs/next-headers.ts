// La petición que está haciendo quien prueba (ver `as` en tests/helpers.ts)
let current = new Headers();

export const setRequestHeaders = (init: HeadersInit) => { current = new Headers(init); };
export const headers = async () => current;
export const cookies = async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} });
