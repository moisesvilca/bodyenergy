/** Navegación completa del navegador; aislada para poder mockearla en los tests. */
export function redirectTo(url: string): void {
  window.location.assign(url)
}
