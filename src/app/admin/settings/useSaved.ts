'use client';

import { useState } from 'react';
import { tryAction, type ActionResult } from '@/lib/tryAction';

/** Un ajuste que se guarda al cambiarlo: se ve al momento y, si no se puede guardar, vuelve a como estaba */
export function useSaved<T extends object>(initial: T, save: (changes: Partial<T>) => Promise<ActionResult>, notify: (message: string) => void) {
    const [value, setValue] = useState(initial);
    const change = async (changes: Partial<T>) => {
        const before = Object.fromEntries(Object.keys(changes).map((key) => [key, value[key as keyof T]])) as Partial<T>;
        setValue((prev) => ({ ...prev, ...changes }));
        const { error } = await tryAction(save(changes));
        if (error) setValue((prev) => ({ ...prev, ...before }));
        notify(error ?? 'Guardado');
    };
    return [value, change] as const;
}
