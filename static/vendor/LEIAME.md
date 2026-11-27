# Bibliotecas e fontes locais

Cópias servidas pelo próprio app, para a interface funcionar sem internet. Mesmas versões que o `index.html`
pedia ao CDN antes. Não edite estes arquivos; para trocar de versão, baixe de novo e atualize o `index.html`.

| Pasta | O que é | Versão | Origem | Licença |
|---|---|---|---|---|
| `chartjs/` | Chart.js (`chart.umd.min.js`) | 4.4.1 | `https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/` | MIT (`chartjs/LICENSE.md`) |
| `three/` | Three.js (`three.module.js`) | 0.160.0 | `https://cdn.jsdelivr.net/npm/three@0.160.0/build/` | MIT (`three/LICENSE`) |
| `three/addons/` | OrbitControls, RoomEnvironment, BufferGeometryUtils, RoundedBoxGeometry (os 4 que `js/cena3d.js` importa) | 0.160.0 | `https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/` | MIT |
| `fontes/` | Inter 400–700 e Poppins 500–700 (`fontes.css` + `.woff2`) | Google Fonts, 26/11/2026 | `https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@500;600;700&display=swap` | SIL OFL 1.1 |

Se `js/cena3d.js` passar a importar outro addon do Three.js, copie o arquivo para `three/addons/` com o mesmo
caminho de `examples/jsm/`.
