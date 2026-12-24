/** Saca puntos, espacios y guiones. Devuelve 7 u 8 dígitos, o null si no es un DNI válido. */
export function normalizeDni(raw: string): string | null {
  const limpio = raw.replace(/[.\s-]/g, '');
  return /^\d{7,8}$/.test(limpio) ? limpio : null;
}
