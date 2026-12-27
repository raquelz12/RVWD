// Los tests vacían su base de datos: que no pueda ser otra
import { describe, expect, it } from 'vitest';
import { pickTestUrl } from './database';

const url = (host: string) => `postgresql://user:clave@${host}.eu-central-1.aws.neon.tech/neondb`;

describe('la base de datos de los tests', () => {
    it('hace falta', () => expect(() => pickTestUrl(undefined, [])).toThrow('Falta'));
    it('no puede ser la de desarrollo ni la real', () => {
        expect(() => pickTestUrl(url('ep-uno'), [url('ep-uno')])).toThrow('la misma');
        expect(() => pickTestUrl(url('ep-uno-pooler'), [undefined, url('ep-uno')])).toThrow('la misma');
        expect(pickTestUrl(url('ep-uno'), [url('ep-dos'), url('ep-tres')])).toBe(url('ep-uno'));
    });
});
