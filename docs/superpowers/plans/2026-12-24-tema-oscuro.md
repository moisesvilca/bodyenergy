# Tema oscuro: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar el tema oscuro, con la opción Claro / Oscuro / Según el celular en Configuración, a todo el frontend de Body Energy.

**Architecture:** Los colores neutros pasan a ser colores semánticos de Tailwind 4 (variables CSS en `@theme`) y `.dark` en `<html>` les cambia el valor. Un módulo `lib/theme.ts` lee, guarda y aplica la preferencia, y un script inline en `index.html` la aplica antes del primer render.

**Tech Stack:** React 19, Tailwind 4, Vite, Vitest + Testing Library (todo ya instalado).

**Spec:** `docs/superpowers/specs/2026-12-24-tema-oscuro-design.md`

## Global Constraints

- **Paleta clara:**
  - fondo `#FAFAF9`
  - superficie `#FFFFFF`
  - campo `#FFFFFF`
  - borde `#E7E5E4`
  - texto `#1A1A1A`
  - texto-suave `#57534E`
- **Paleta oscura:**
  - fondo `#121212`
  - superficie `#1E1E1E`
  - campo `#262626`
  - borde `#3A3A3A`
  - texto `#F5F5F4`
  - texto-suave `#A8A29E`
- `brand` `#FF3030`, `brand-dark` `#E02A2A` y `crema` `#FFE9A0` no cambian.
- La clave de `localStorage` es `be_tema` y sus valores son `'claro' | 'oscuro' | 'sistema'`. El default es `'sistema'`.
- `theme-color` es `#FF3030` en claro y `#121212` en oscuro.
- El cartel del QR se imprime siempre con la paleta clara.
- Textos en español rioplatense: "Apariencia", "Claro", "Oscuro", "Según el celular".
- No se cambia ningún comportamiento ni ningún texto existente fuera de lo que pide este plan.

## Review Focus

1. **Destello blanco al abrir en modo oscuro:** el script de `index.html` tiene que correr antes del bundle. Lo verifica el Step 5 de la Task 1: el script está antes del `<script type="module">`.
2. **`localStorage` inaccesible (modo privado de algunos navegadores) o con un valor inválido:** tiene que caer en `'sistema'` sin romper nada. Lo cubre el test de la Task 1.
3. **"Según el celular" y un cambio del sistema a oscuro con la app abierta:** la app tiene que cambiar en vivo. Lo cubre el test de la Task 1, con `matchMedia` mockeado.
4. **Un color claro que quedó escrito a mano y aparece blanco sobre negro:** lo cubre el grep del Step 3 de la Task 2.
5. **Pastillas de estado ilegibles en oscuro:** tienen que tener variantes `dark:`. Lo cubre la Task 2, en el Step 2.

---

### Task 1: Infraestructura del tema y selector en Configuración

**Files:**
- Create: `frontend/src/lib/theme.ts`, `frontend/src/lib/theme.test.ts`, `frontend/src/pages/admin/Config.test.tsx`
- Modify: `frontend/src/index.css`, `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/pages/admin/Config.tsx`

**Interfaces:**
- Produces:
  - `type Tema = 'claro' | 'oscuro' | 'sistema'`
  - `getTema(): Tema`: lee `be_tema`. Si el valor es inválido, o `localStorage` lanza un error, devuelve `'sistema'`.
  - `setTema(t: Tema): void`: guarda el valor (si falla al guardar, ignora el error) y llama a `aplicarTema()`.
  - `resolverTema(t: Tema, prefiereOscuro: boolean): 'claro' | 'oscuro'`
  - `aplicarTema(): void`:
    - lee `getTema()` y `matchMedia('(prefers-color-scheme: dark)').matches`;
    - hace `document.documentElement.classList.toggle('dark', ...)`;
    - actualiza `<meta name="theme-color">` con `#121212` o `#FF3030`.
  - `iniciarTema(): () => void`: llama a `aplicarTema()` y se suscribe a los cambios de `matchMedia` (ante cada cambio vuelve a llamar a `aplicarTema()`, que solo tiene efecto si el tema es `'sistema'`). Devuelve la función para desuscribirse. Se llama una vez en `main.tsx`.
  - `useTema(): [Tema, (t: Tema) => void]`: un hook para la UI.
  - En `index.css`:
    - en `@theme`, los colores `--color-fondo`, `--color-superficie`, `--color-campo`, `--color-borde`, `--color-texto` y `--color-texto-suave` con la paleta clara;
    - un bloque `.dark { ... }` que los redefine con la paleta oscura;
    - `@custom-variant dark (&:where(.dark, .dark *));`;
    - `body` con `bg-fondo text-texto`;
    - `@media print`, que vuelve a la paleta clara aunque `.dark` esté activa.

- [ ] **Step 1: Escribir los tests de `theme.test.ts`.** Cada test arranca con `localStorage` limpio y `document.documentElement.className = ''`, y con `matchMedia` mockeado de forma controlable.
  - `resolverTema('sistema', true) === 'oscuro'`; `resolverTema('sistema', false) === 'claro'`; `resolverTema('claro', true) === 'claro'`; `resolverTema('oscuro', false) === 'oscuro'`.
  - Sin nada guardado, `getTema() === 'sistema'`. Con `localStorage.setItem('be_tema', 'violeta')`, `getTema() === 'sistema'`. Si `localStorage.getItem` lanza un error, `getTema() === 'sistema'`.
  - `setTema('oscuro')` guarda `'oscuro'` en `be_tema`, deja `<html>` con la clase `dark` y pone el `content` del meta `theme-color` en `'#121212'`. Después, `setTema('claro')` saca la clase y pone `'#FF3030'`.
  - Con el tema en `'sistema'`, `iniciarTema()` y el sistema en claro, `<html>` no tiene `dark`. Al simular el cambio del sistema a oscuro (disparando el listener), `<html>` pasa a tener `dark`.
  - Con el tema en `'claro'` y el sistema cambiando a oscuro, `<html>` no tiene `dark`.
- [ ] **Step 2:** Correr `npm test -w frontend -- theme`. Lo esperado es FAIL: el módulo no existe.
- [ ] **Step 3: Implementar** `theme.ts`, los cambios de `index.css` y la llamada `iniciarTema()` en `main.tsx`, antes del render.
- [ ] **Step 4:** Correr el test. Lo esperado es PASS.
- [ ] **Step 5: Script inline en `index.html`.**
  - Va en el `<head>`, **antes** de `<script type="module" src="/src/main.tsx">`.
  - Hace lo mismo que `aplicarTema()`, dentro de un `try/catch`: lee `be_tema` (si no hay valor, `'sistema'`), mira `matchMedia` y, si corresponde, agrega `dark` a `<html>` y cambia el `theme-color`.
  - Verificar a ojo el orden en el HTML.
- [ ] **Step 6: Tarjeta "Apariencia" en `Config.tsx`.**
  - Va antes de "Avisos por Telegram".
  - Tiene el título `Apariencia` (con el mismo estilo `font-display text-2xl` que las demás tarjetas) y un grupo de 3 radios con `role="radiogroup"` y `aria-label="Tema"`: `Claro`, `Oscuro` y `Según el celular`.
  - Cada opción es un botón grande (`min-h-11`), y la seleccionada se ve en `border-brand`.
  - Usa `useTema()`.
- [ ] **Step 7: Escribir `Config.test.tsx`.** Con `QueryClientProvider` y `fetch` mockeado:
  - al renderizar sin nada guardado, `Según el celular` está seleccionado (`aria-checked="true"` o `checked`);
  - después de un clic en `Oscuro`, `<html>` tiene `dark` y `be_tema` vale `'oscuro'`.
- [ ] **Step 8: Verificar.** Correr `npm test -w frontend`, `npm run build -w frontend` y `npm run lint -w frontend`. Todo tiene que dar PASS.
- [ ] **Step 9: Commit.** `git commit -m "Tema oscuro: preferencia por dispositivo y selector en Configuración"`.

### Task 2: Pasar todas las pantallas a los colores semánticos

**Files:**
- Modify: todos los `.tsx` de `frontend/src` (sin contar los tests) que usan colores neutros escritos a mano: `components/ui.tsx`, `EstadoBadge.tsx`, `PagoEstadoBadge.tsx`, `RegistrarPagoDialog.tsx`, `BrandHeader.tsx`, `demo/DemoBanner.tsx`, y las páginas en `pages/public/*` y `pages/admin/*`. Además, `pages/admin/QR.tsx` (impresión).

**Interfaces:**
- Consumes: los colores de la Task 1 (`bg-fondo`, `bg-superficie`, `bg-campo`, `border-borde`, `text-texto`, `text-texto-suave`) y la variante `dark:`.

**Reglas de reemplazo:**

| Color actual | Pasa a |
|---|---|
| `bg-white` (en tarjetas, modales y menús) | `bg-superficie` |
| `bg-white` en inputs, selects y textareas | `bg-campo` |
| `bg-stone-50` y `bg-stone-100` (fondos y hovers suaves) | `bg-fondo`, o `hover:bg-fondo` |
| `text-tinta`, `text-stone-900` y `text-stone-800` | `text-texto` |
| `text-stone-500`, `text-stone-600` y `text-stone-700` | `text-texto-suave` |
| `border-stone-*` y `divide-stone-*` | `border-borde` y `divide-borde` |
| `text-gray-*`, `bg-gray-*` y `border-gray-*` | el equivalente de arriba |

El texto sobre rojo (`text-crema`, `text-white` sobre `bg-brand`) **no se toca**. Los fondos de los overlays (`bg-black/50`) se quedan como están.

- [ ] **Step 1: Reemplazar** según la tabla.
- [ ] **Step 2: Pastillas de estado.**
  - `EstadoBadge`, `PagoEstadoBadge` y los mensajes de éxito o error (`text-green-700`, `text-red-600`) llevan variantes `dark:`. Por ejemplo, `bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300`, y lo mismo con ámbar, rojo y gris (`dark:bg-stone-800 dark:text-stone-300`).
  - Los mensajes de texto llevan `dark:text-green-400` y `dark:text-red-400`.
- [ ] **Step 3: Verificar con grep** que no queden neutros escritos a mano. En `frontend/src`, sin contar `*.test.tsx`, este patrón tiene que dar **0 coincidencias**, salvo las variantes `dark:` del Step 2 y los usos sobre fondo rojo que se justifiquen en el informe:

  ```
  bg-white|bg-stone-|text-stone-|border-stone-|divide-stone-|text-tinta|bg-gray-|text-gray-|border-gray-
  ```
- [ ] **Step 4: Cartel del QR.** El contenido del cartel (fondo y texto) usa los colores semánticos. Como el `@media print` de la Task 1 vuelve a la paleta clara, se imprime en claro. Verificarlo leyendo el CSS.
- [ ] **Step 5: Verificar.** Correr `npm test -w frontend` (todos los tests anteriores tienen que seguir pasando), `npm run build -w frontend`, `npm run lint -w frontend` y el grep de mojibake (`Ã|â€|Â` tiene que dar 0).
- [ ] **Step 6: Commit.** `git commit -m "Tema oscuro: todas las pantallas usan colores semánticos"`.
