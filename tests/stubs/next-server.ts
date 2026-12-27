export const connection = async () => {};

const pending: Promise<unknown>[] = [];

export const after = (task: Promise<unknown> | (() => unknown)) => {
    pending.push(Promise.resolve(typeof task === 'function' ? task() : task));
};

/** Espera a todo lo que se ha dejado para después, y a lo que eso deje a su vez */
export async function settle(): Promise<void> {
    while (pending.length > 0) await Promise.all(pending.splice(0));
}
