// Los emojis que pone el diseño por su cuenta: en las cajas sin icono propio, en «Inicio» del menú y en los botones.
// Se quitan con `emojis: false` en config/project.ts. Los que escribe el curso (títulos, menú, `icon`) no se tocan.

/** Un `project.ts` antiguo, sin la opción, los muestra. */
export const usaEmojis = (proyecto: object): boolean => (proyecto as { emojis?: boolean }).emojis !== false

/** `emoji texto`, o solo `texto` si el curso no los quiere. */
export const conEmoji = (proyecto: object, emoji: string, texto: string): string => (usaEmojis(proyecto) ? `${emoji} ${texto}` : texto)
