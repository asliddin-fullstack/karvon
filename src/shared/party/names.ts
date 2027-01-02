import type { Lang } from '../boards';
import type { Kind } from './core';
const N: Record<Kind, Record<Lang, string>> = { mafia: { en: 'Mafia', ru: 'Мафия', uz: 'Mafiya' }, bunker: { en: 'Bunker', ru: 'Бункер', uz: 'Bunker' }, durak: { en: 'Durak', ru: 'Дурак', uz: 'Durak' }, burkozel: { en: 'Burkozyol', ru: 'Буркозёл', uz: 'Burkozyol' }, clouds: { en: 'Above the Clouds', ru: 'Выше облаков', uz: 'Bulutlar ustida' } };
export const gameName = (k: Kind, l: Lang) => N[k][l];
