# SushiFit

Remedios del día y de la semana, pauta de alimentación, agua, entrenamiento, peso, bitácora de molestias, stock de remedios y un resumen imprimible para la consulta.

Web estática (HTML + CSS + JS, sin dependencias ni build). Las marcas se guardan en el navegador de cada dispositivo (`localStorage`).

- `data.js` — remedios, dosis y pauta. Es el único archivo que hay que tocar cuando cambia el tratamiento.
- `app.js` — lógica.
- `sw.js` — copia local de la app para que abra sin conexión.
- `styles.css` — estilo Frutiger Aero.

Para verla en local: `python -m http.server 5173` y abrir http://localhost:5173

Al publicar cambios en `app.js`, `data.js` o `styles.css`, subir el número `?v=` de `index.html` para que los celulares no se queden con la versión anterior en caché.
