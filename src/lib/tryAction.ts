/** Lo que devuelven las acciones de src/app/settings/actions.ts: nada, o el error que se enseña */
export type ActionResult = { error?: string };

export const ACTION_FAILED = 'Algo ha fallado. Vuelve a intentarlo en un momento.';

/** Sin conexión la acción lanza una excepción: así se trata como un error más */
export async function tryAction(call: Promise<ActionResult>): Promise<ActionResult> {
    try {
        return await call;
    } catch {
        return { error: ACTION_FAILED };
    }
}
