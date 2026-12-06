# iLateralPile

**Método de Broms para pilotes y pilas bajo carga lateral — interactivo, con verificaciones según prácticas de EE. UU.**

*[Read in English](README.md)*

iLateralPile implementa el método de resistencia lateral última de Broms (1964a, 1964b, 1965) para pilotes con cabeza libre o empotrada en suelos cohesivos y granulares, dentro de una aplicación web en la que **todos los gráficos se recalculan en vivo al cambiar cualquier parámetro**. Incluye las verificaciones habituales en EE. UU.: capacidad lateral ASD y LRFD, flexión de la sección (tubo de acero AISC 360-22, pila circular de concreto ACI 318-19), combinaciones ASCE 7-22 y una estimación elástica (Winkler) de deflexiones de servicio.

![Gráficos de diseño](docs/screenshot-design-charts.png)

## Inicio rápido (correrlo en tu computador)

1. Descarga el repositorio: **Code → Download ZIP** en GitHub y descomprime (o `git clone https://github.com/andresxmontoya/iLateralPile.git`).
2. Abre la carpeta `web` y haz doble clic en **`iLateralPile.html`** — se abre en tu navegador. No requiere instalación ni internet.

Mantén toda la carpeta `web` junta (la carpeta `vendor` contiene las fuentes de las ecuaciones).

![Memoria de cálculo](docs/screenshot-report.png)

## Contenido

* **Capacidad última**: modos corto, intermedio y largo (rótula plástica); cabeza libre y empotrada; arcilla (9·cu·b) y arena (3·Kp·γ'·b·z); gobierna el menor mecanismo válido.
* **Gráficos de diseño** (Figs. A.3, A.4, A.8 y gráfico derivado para arena) redibujados desde las ecuaciones, con el diseño actual marcado.
* **Capacidad vs longitud**, curvas por modo, líneas de Pa·FS y Pu/φR, barridos de sensibilidad.
* **Diagramas últimos** (p, V, M) y **respuesta en servicio** (viga sobre base elástica por elementos finitos).
* **Secciones**: tubo de acero (AISC 360-22), pila circular de concreto (ACI 318-19) o My/EI definidos por el usuario.
* **Cargas**: solo el resultado gobernante del análisis estructural: cortante máximo V con su momento concomitante M en cabeza (servicio/ASD y mayorado/LRFD); M entra como excentricidad equivalente e + M/V.
* **Salida**: informe imprimible y vista de tabla de cada gráfico. Español/inglés, unidades US/SI.

## Uso

```bash
open web/iLateralPile.html                  # sin compilación ni dependencias
pip install -e . && pytest -q        # núcleo Python y CLI (ilateralpile example | run)
node --test web/tests/core.test.js   # núcleo JS y paridad con Python
```

## Validación

Se reproducen (±1 %) todos los resultados del ejemplo resuelto del artículo (tubo de 305 mm, e = 0.61 m, My = 430 kN·m): 59.4, 77, 224, 5.8 m, 281, 419, 7.27 m, 22.2, 1.259, 32.2, 153, 180, 251. La pestaña *Verificación* los recalcula en vivo; ver [docs/verification.md](docs/verification.md) (incluye erratas del artículo).

## Limitaciones

Broms es un método de **diseño preliminar**; el diseño final debe verificarse con análisis p–y (FHWA GEC-10, AASHTO LRFD 10.7). La pestaña *p–y no lineal* (Matlock, Reese/API) lo complementa con EI constante, suelo homogéneo y sin arcilla rígida ni efecto de grupo; está implementada en Python y JavaScript con pruebas de paridad. FS, φR, φb, Ωb y los nh de Terzaghi son valores **ilustrativos**; los define el ingeniero responsable. No cubre efectos de grupo, pilotes inclinados, socavación, licuación ni interacción axial–lateral.

Teoría: [docs/theory.md](docs/theory.md) · Normas: [docs/standards.md](docs/standards.md)
