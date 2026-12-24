# Tema oscuro (diseño corto)

Fecha: 2026-12-24 · Estado: aprobado por el usuario

**Para qué:** que el dueño (y quien quiera) pueda usar la app en modo oscuro, cómodo de noche, sin perder la identidad de Body Energy.

**Qué se ve:**
- En **Configuración** del panel, una tarjeta "Apariencia" con tres opciones: **Claro / Oscuro / Según el celular**. Por defecto es "Según el celular".
- La elección se guarda en ese dispositivo (`localStorage`) y aplica a toda la app en ese dispositivo, incluido `/pagar`. Las alumnas no tienen esa configuración: `/pagar` sigue el tema de su teléfono.

**Paleta oscura:**
- fondo `#121212`
- tarjetas `#1E1E1E`
- campos `#262626`
- bordes `#3A3A3A`
- texto `#F5F5F4`
- texto secundario `#A8A29E`

El rojo `#FF3030`, el rojo oscuro `#E02A2A` y el crema `#FFE9A0` no cambian. Las pastillas de estado (de alumna y de pago) tienen variantes oscuras que se leen bien.

**Reglas:**
- El tema se aplica antes del primer render, con un script inline en `index.html`, para que no haya destello blanco.
- Si está en "Según el celular" y el sistema cambia de modo, la app cambia en vivo.
- `<meta name="theme-color">` es `#FF3030` en claro y `#121212` en oscuro.
- El cartel del QR se imprime siempre en claro.

**Enfoques considerados:**
- **Elegido: colores semánticos.** Se definen colores con nombre (`fondo`, `superficie`, `campo`, `borde`, `texto`, `texto-suave`) en el `@theme` de Tailwind, y `.dark` les cambia el valor. Cada pantalla usa esos nombres, así que una pantalla nueva funciona en los dos temas sin pensar.
- **Descartado: agregar `dark:` en cada uso.** Habría que hacerlo en ~41 lugares de ~20 archivos, y se olvida fácil.

**No-objetivos:**
- Guardar la preferencia en el servidor.
- Un selector de tema en `/pagar`.
- Temas extra.
