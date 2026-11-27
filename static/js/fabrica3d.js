/* Gêmeo digital da Planta SP-01 (tela Início): chão de fábrica visto de cima em ângulo, as 6 linhas como baias e
   as 92 bombas reais nas posições da planta atual (uma fileira por linha, máquinas em ordem de id).

   Desempenho (meta: 60 quadros/s num notebook comum):
   - cada material da bomba é um InstancedMesh com as 92 máquinas (uma chamada de desenho por material);
   - LOD: bomba "simples" de longe e "detalhe" (aletas, parafusos, grade do protetor) só nas mais próximas da câmera;
   - sombra só das bombas em detalhe e da estrutura; as de longe têm sombra de contato pintada no piso;
   - o mapa de sombra só é refeito quando a câmera ou o LOD mudam (não a cada quadro);
   - pixel ratio no máximo 2, render pausado com a aba escondida (núcleo em js/cena3d.js).

   O que aparece em cada máquina (cor do piso, peça acesa, pílula) vem da camada que a tela Início manda
   (MB.montarFabrica(...).camada(spec)); este arquivo só desenha. */
(function () {
  const DX = 3.3, DZ = 7.6;           // passo entre bombas numa linha e entre linhas (m)
  const LIM_DETALHE = 46;             // distância da câmera (m) abaixo da qual a bomba aparece em detalhe
  const MAX_DETALHE = 12;             // no máximo tantas bombas em detalhe ao mesmo tempo (as mais próximas)

  // posições: a mesma organização da planta atual (linhas em ordem, máquinas em ordem de id, alinhadas à esquerda)
  MB.layoutFabrica = function (ms) {
    const linhas = [...new Set(ms.map(m => m.linha))].sort();
    const porLinha = Object.fromEntries(linhas.map(l => [l, ms.filter(m => m.linha === l).sort((a, b) => a.id.localeCompare(b.id))]));
    const maxN = Math.max(...linhas.map(l => porLinha[l].length));
    const itens = [], faixas = [];
    linhas.forEach((l, li) => {
      const z = (li - (linhas.length - 1) / 2) * DZ, n = porLinha[l].length;
      const x0 = -(maxN - 1) / 2 * DX;
      faixas.push({ linha: l, z, n, x0, x1: x0 + (n - 1) * DX });
      porLinha[l].forEach((m, i) => itens.push({ m, li, i, x: x0 + i * DX, z }));
    });
    return { itens, linhas, faixas, maxN, largura: (maxN - 1) * DX, profundidade: (linhas.length - 1) * DZ };
  };

  // contorno da planta e áreas do entorno (m): o piso pintado e a estrutura usam as mesmas medidas
  function zonas(L) {
    const f0 = L.faixas[0], fN = L.faixas[L.faixas.length - 1];
    const P = { x0: f0.x0 - 2.1, x1: f0.x0 + L.largura + 2.1, z0: f0.z - 2.95, z1: fN.z + 2.45 };
    return {
      P,
      corredor: f0.x0 - 6.5,                                                   // corredor principal (oeste)
      tanques: { x0: P.x0 - 25, x1: P.x0 - 10, z0: P.z0 + 1, z1: P.z1 - 1 },  // parque de tanques com dique
      paineis: P.z0 - 3.25,                                                    // fileira de painéis elétricos (norte)
      racks: { x0: P.x0 - 2, x1: P.x1 + 2, z0: P.z0 - 19, z1: P.z0 - 9 },     // porta-paletes ao norte
      leste: { x0: P.x1 + 9, x1: P.x1 + 25, z0: P.z0 - 2, z1: P.z1 + 2 },     // porta-paletes a leste
      oficina: { x0: P.x0 + 2, x1: P.x1 - 2, z0: P.z1 + 9, z1: P.z1 + 17 },    // oficina e bancadas (sul)
      empilhadeira: P.z1 + 5.2,                                                // pista de empilhadeira (sul)
    };
  }

  // ---------------------------------------------------------------- piso pintado (concreto, baias, faixas)
  // concreto liso que se repete até o horizonte (fora da área pintada)
  function texturaConcreto(THREE) {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = MB.css("--gemeo-piso"); x.fillRect(0, 0, 256, 256);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.globalAlpha = 0.05;
    for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() > 0.5 ? "#fff" : "#000"; x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2); }
    x.globalAlpha = 1;
    x.strokeStyle = MB.css("--gemeo-junta"); x.lineWidth = 2; x.strokeRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }

  function texturaPiso(THREE, L, B) {
    const PX = 18;   // pixels por metro
    const c = document.createElement("canvas");
    c.width = Math.round((B.x1 - B.x0) * PX); c.height = Math.round((B.z1 - B.z0) * PX);
    const x = c.getContext("2d");
    const X = v => (v - B.x0) * PX, Z = v => (v - B.z0) * PX;
    const tk = MB.css;
    x.fillStyle = tk("--gemeo-piso"); x.fillRect(0, 0, c.width, c.height);
    // ruído e manchas do concreto (semente fixa: o piso é sempre o mesmo)
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.globalAlpha = 0.05;
    for (let i = 0; i < 140000; i++) { x.fillStyle = rnd() > 0.5 ? "#fff" : "#000"; x.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 3, 1 + rnd() * 3); }
    x.globalAlpha = 1;
    for (let i = 0; i < 110; i++) {
      const cx = rnd() * c.width, cy = rnd() * c.height, r = 30 + rnd() * 200;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(0,0,0,${0.04 + rnd() * 0.06})`); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }
    // juntas de dilatação a cada 6 m
    x.strokeStyle = tk("--gemeo-junta"); x.lineWidth = 2;
    for (let v = Math.ceil(B.x0 / 6) * 6; v <= B.x1; v += 6) { x.beginPath(); x.moveTo(X(v), 0); x.lineTo(X(v), c.height); x.stroke(); }
    for (let v = Math.ceil(B.z0 / 6) * 6; v <= B.z1; v += 6) { x.beginPath(); x.moveTo(0, Z(v)); x.lineTo(c.width, Z(v)); x.stroke(); }
    // corredores de pedestres entre as baias (verde, com linha central tracejada)
    for (let i = 0; i < L.faixas.length - 1; i++) {
      const zz = (L.faixas[i].z + L.faixas[i + 1].z) / 2 - 0.25;
      const xa = L.faixas[0].x0 - 4.3, xb = L.faixas[0].x0 + L.largura + 4;
      x.fillStyle = tk("--gemeo-corredor"); x.fillRect(X(xa), Z(zz - 0.55), (xb - xa) * PX, 1.1 * PX);
      x.strokeStyle = tk("--gemeo-seta"); x.lineWidth = 0.06 * PX; x.setLineDash([0.8 * PX, 0.6 * PX]);
      x.beginPath(); x.moveTo(X(xa), Z(zz)); x.lineTo(X(xb), Z(zz)); x.stroke(); x.setLineDash([]);
    }
    // baias: fundo, borda amarela de segurança e área zebrada no fim da linha
    L.faixas.forEach(f => {
      const bx0 = f.x0 - 2.1, bx1 = f.x1 + 2.1, bz0 = f.z - 2.95, bz1 = f.z + 2.45;
      x.fillStyle = tk("--gemeo-baia"); x.fillRect(X(bx0), Z(bz0), (bx1 - bx0) * PX, (bz1 - bz0) * PX);
      x.strokeStyle = tk("--gemeo-faixa"); x.lineWidth = 0.12 * PX; x.strokeRect(X(bx0), Z(bz0), (bx1 - bx0) * PX, (bz1 - bz0) * PX);
      x.save(); x.beginPath(); x.rect(X(bx1) - 1.5 * PX, Z(bz0), 1.5 * PX, (bz1 - bz0) * PX); x.clip();
      x.lineWidth = 0.14 * PX; x.globalAlpha = 0.8;
      for (let k = -30; k < 30; k++) { x.beginPath(); x.moveTo(X(bx1) - 1.5 * PX + k * 0.55 * PX, Z(bz0)); x.lineTo(X(bx1) - 1.5 * PX + k * 0.55 * PX + (bz1 - bz0) * PX, Z(bz1)); x.stroke(); }
      x.restore();
    });
    const Zn = zonas(L);
    const ret = (r, cor, larg) => { x.strokeStyle = tk(cor); x.lineWidth = larg * PX; x.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * PX, (r.z1 - r.z0) * PX); };
    const area = (r, cor) => { x.fillStyle = tk(cor); x.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * PX, (r.z1 - r.z0) * PX); };
    // zebrado amarelo/escuro (borda de dique, área de carga)
    const zebra = (r, larg) => {
      x.save(); x.beginPath();
      x.rect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * PX, (r.z1 - r.z0) * PX);
      x.rect(X(r.x0 + larg), Z(r.z0 + larg), (r.x1 - r.x0 - 2 * larg) * PX, (r.z1 - r.z0 - 2 * larg) * PX);
      x.clip("evenodd");
      area(r, "--gemeo-faixa");
      x.strokeStyle = "rgba(15,18,24,.75)"; x.lineWidth = 0.3 * PX;
      const n = Math.ceil(((r.x1 - r.x0) + (r.z1 - r.z0)) / 0.7);
      for (let k = 0; k < n; k++) { const s0 = X(r.x0) + k * 0.7 * PX; x.beginPath(); x.moveTo(s0, Z(r.z0)); x.lineTo(s0 - (r.z1 - r.z0) * PX, Z(r.z1)); x.stroke(); }
      x.restore();
    };
    // seta de sentido no piso (aponta para +z ou −z / +x)
    const seta = (px, pz, dx, dz) => {
      const nx = -dz, nz = dx;
      x.fillStyle = tk("--gemeo-seta"); x.beginPath();
      x.moveTo(X(px + dx * 1.2), Z(pz + dz * 1.2)); x.lineTo(X(px + nx * 0.6), Z(pz + nz * 0.6)); x.lineTo(X(px - nx * 0.6), Z(pz - nz * 0.6)); x.fill();
      x.beginPath(); x.moveTo(X(px + nx * 0.15), Z(pz + nz * 0.15)); x.lineTo(X(px - nx * 0.15), Z(pz - nz * 0.15));
      x.lineTo(X(px - nx * 0.15 - dx * 1.4), Z(pz - nz * 0.15 - dz * 1.4)); x.lineTo(X(px + nx * 0.15 - dx * 1.4), Z(pz + nz * 0.15 - dz * 1.4)); x.fill();
    };
    // corredor principal (oeste), com setas de sentido
    const ax = Zn.corredor;
    ret({ x0: ax - 2.2, x1: ax + 2.2, z0: B.z0 + 2, z1: B.z1 - 2 }, "--gemeo-faixa", 0.12);
    for (let zz = B.z0 + 6; zz < B.z1 - 6; zz += 8) seta(ax, zz + 1.2, 0, -1);
    // pista de empilhadeira ao sul (verde, tracejada, setas nos dois sentidos) e passarela ao norte
    const pe = Zn.empilhadeira;
    area({ x0: ax + 2.2, x1: B.x1 - 3, z0: pe - 1.8, z1: pe + 1.8 }, "--gemeo-corredor");
    ret({ x0: ax + 2.2, x1: B.x1 - 3, z0: pe - 1.8, z1: pe + 1.8 }, "--gemeo-faixa", 0.1);
    x.strokeStyle = tk("--gemeo-seta"); x.lineWidth = 0.08 * PX; x.setLineDash([1.2 * PX, 0.9 * PX]);
    x.beginPath(); x.moveTo(X(ax + 2.2), Z(pe)); x.lineTo(X(B.x1 - 3), Z(pe)); x.stroke(); x.setLineDash([]);
    for (let xx = ax + 8; xx < B.x1 - 8; xx += 14) { seta(xx, pe - 0.9, 1, 0); seta(xx + 7, pe + 0.9, -1, 0); }
    area({ x0: Zn.P.x0, x1: Zn.P.x1, z0: Zn.paineis + 1.1, z1: Zn.P.z0 - 0.4 }, "--gemeo-corredor");
    // parque de tanques: dique com borda zebrada
    area(Zn.tanques, "--gemeo-baia"); zebra(Zn.tanques, 0.45);
    // porta-paletes: pegada de cada fileira e faixa de segurança
    for (let zz = Zn.racks.z0; zz < Zn.racks.z1; zz += 5) ret({ x0: Zn.racks.x0, x1: Zn.racks.x1, z0: zz, z1: zz + 1.4 }, "--gemeo-faixa", 0.1);
    for (let xx = Zn.leste.x0; xx < Zn.leste.x1; xx += 5.5) ret({ x0: xx, x1: xx + 1.4, z0: Zn.leste.z0, z1: Zn.leste.z1 }, "--gemeo-faixa", 0.1);
    // oficina de manutenção (área demarcada) e área de carga zebrada ao lado
    area(Zn.oficina, "--gemeo-baia"); ret(Zn.oficina, "--gemeo-faixa", 0.12);
    zebra({ x0: Zn.leste.x0 - 1, x1: Zn.leste.x1, z0: Zn.oficina.z0, z1: Zn.oficina.z1 }, 0.5);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  // retângulo de cantos arredondados com borda mais forte (piso colorido sob cada máquina)
  function texturaPlaca(THREE) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 128;
    const x = c.getContext("2d");
    const rr = (p, a) => { x.beginPath(); x.roundRect(p, p, 64 - 2 * p, 128 - 2 * p, 12); x.fillStyle = `rgba(255,255,255,${a})`; x.fill(); };
    rr(2, 0.95); x.globalCompositeOperation = "destination-out"; rr(8, 0.7);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // sombra de contato (mancha macia sob as bombas sem sombra projetada)
  function texturaSombra(THREE) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // ---------------------------------------------------------------- estrutura fixa (tubulação, eletrocalha, painéis)
  function estrutura(T3, L, mats) {
    const { THREE } = T3;
    const lotes = {};
    const M = () => new THREE.Matrix4();
    const put = (mat, geo, m) => { geo.applyMatrix4(m); (lotes[mat] = lotes[mat] || []).push(geo); };
    const T = (x, y, z) => M().makeTranslation(x, y, z);
    const box = (mat, w, h, d, x, y, z) => put(mat, new THREE.BoxGeometry(w, h, d), T(x, y, z));
    const cilX = (mat, r, l, x, y, z, s = 24) => put(mat, new THREE.CylinderGeometry(r, r, l, s), M().multiplyMatrices(T(x, y, z), M().makeRotationZ(Math.PI / 2)));
    const cilY = (mat, r, l, x, y, z, s = 20) => put(mat, new THREE.CylinderGeometry(r, r, l, s), T(x, y, z));
    const cilZ = (mat, r, l, x, y, z, s = 20) => put(mat, new THREE.CylinderGeometry(r, r, l, s), M().multiplyMatrices(T(x, y, z), M().makeRotationX(Math.PI / 2)));
    const cy = MB.EIXO_BOMBA, yTopo = MB.TOPO_RECALQUE;
    L.faixas.forEach(f => {
      const xa = f.x0 - 2.2, xb = f.x1 + 2.2, xm = (xa + xb) / 2, len = xb - xa;
      const zr = f.z - MB.X_RECALQUE, zs = f.z - 2.25;
      cilX("tubo", 0.2, len, xm, cy, zs);                    // coletor de sucção
      cilX("tubo", 0.15, len, xm, yTopo + 0.25, zr);         // coletor de recalque, passando sobre as bombas
      for (let x = f.x0; x <= f.x1 + 0.01; x += DX) {
        cilZ("tubo", 0.13, (f.z - MB.X_SUCCAO) - zs, x, cy, (zs + f.z - MB.X_SUCCAO) / 2);   // ramal de sucção
        cilZ("aco2", 0.23, 0.05, x, cy, f.z - MB.X_SUCCAO - 0.04);
        cilY("tubo", 0.1, 0.25, x, yTopo + 0.12, zr);        // ramal de recalque até o coletor
        cilX("aco2", 0.2, 0.06, x + DX / 2, cy, zs); cilX("aco2", 0.19, 0.06, x + DX / 2, yTopo + 0.25, zr);   // flanges dos coletores
      }
      // suportes da tubulação e eletrocalha do lado dos motores
      for (let x = f.x0 - DX / 2; x <= f.x1 + DX / 2 + 0.01; x += DX * 2) {
        box("skid", 0.14, yTopo + 0.55, 0.14, x, (yTopo + 0.55) / 2, f.z - 2.75);
        box("skid", 0.12, 0.1, 1.75, x, yTopo + 0.05, f.z - 1.9);
        box("skid", 0.12, 2.9, 0.12, x, 1.45, f.z + 2.25);
        box("skid", 0.12, 0.08, 0.6, x, 2.82, f.z + 2.0);
      }
      box("aco2", len, 0.05, 0.42, xm, 2.88, f.z + 2.0);
      box("aco2", len, 0.12, 0.02, xm, 2.94, f.z + 1.8); box("aco2", len, 0.12, 0.02, xm, 2.94, f.z + 2.2);
    });
    const Zn = zonas(L), P = Zn.P;
    let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;   // semente fixa: o entorno é sempre o mesmo
    // painéis elétricos ao norte (três centros de controle de motores)
    const zf = Zn.paineis, xi = L.faixas[0].x0;
    for (let g = 0; g < 3; g++) {
      const x0 = xi + g * 20;
      for (let i = 0; i < 14; i++) {
        box("protetor", 0.8, 2.1, 0.6, x0 + i * 0.82, 1.05, zf);
        box("aco2", 0.02, 1.8, 0.01, x0 + i * 0.82 + 0.2, 1.05, zf + 0.305);
        box("borracha", 0.28, 0.18, 0.01, x0 + i * 0.82 - 0.1, 1.6, zf + 0.305);
      }
      box("aco2", 14 * 0.82 + 0.2, 0.1, 0.8, x0 + 13 * 0.41, 2.15, zf);
      box("concreto", 14 * 0.82 + 0.6, 0.08, 1.1, x0 + 13 * 0.41, 0.04, zf);
    }
    // porta-paletes: montantes, longarinas em 3 níveis e cargas paletizadas (algumas vagas vazias)
    const carga = (x, y, z, giro) => {
      if (rnd() < 0.18) return;
      const w = 1.0, d = 1.1, hc = 0.55 + rnd() * 0.7;
      box("skid", giro ? d : w, 0.14, giro ? w : d, x, y + 0.07, z);
      box(rnd() < 0.7 ? "carga" : "carga2", (giro ? d : w) - 0.06, hc, (giro ? w : d) - 0.06, x, y + 0.14 + hc / 2, z);
    };
    const NIVEIS = [0, 1.6, 3.1], ALT = 4.6, VAO = 2.7;
    const rackX = (xa, xb, z) => {   // fileira ao longo de x, profundidade 1,4 m a partir de z
      for (let x = xa; x <= xb + 0.01; x += VAO) [z, z + 1.4].forEach(zz => box("rack", 0.09, ALT, 0.09, x, ALT / 2, zz));
      NIVEIS.slice(1).concat([ALT - 0.1]).forEach(y => [z, z + 1.4].forEach(zz => box("rack", xb - xa, 0.12, 0.06, (xa + xb) / 2, y, zz)));
      for (let x = xa; x < xb - 0.1; x += VAO) NIVEIS.forEach(y => { carga(x + 0.72, y + 0.06, z + 0.7, false); carga(x + 1.98, y + 0.06, z + 0.7, false); });
    };
    const rackZ = (za, zb, x) => {   // fileira ao longo de z, profundidade 1,4 m a partir de x
      for (let z = za; z <= zb + 0.01; z += VAO) [x, x + 1.4].forEach(xx => box("rack", 0.09, ALT, 0.09, xx, ALT / 2, z));
      NIVEIS.slice(1).concat([ALT - 0.1]).forEach(y => [x, x + 1.4].forEach(xx => box("rack", 0.06, 0.12, zb - za, xx, y, (za + zb) / 2)));
      for (let z = za; z < zb - 0.1; z += VAO) NIVEIS.forEach(y => { carga(x + 0.7, y + 0.06, z + 0.72, true); carga(x + 0.7, y + 0.06, z + 1.98, true); });
    };
    for (let z = Zn.racks.z0; z < Zn.racks.z1; z += 5) rackX(Zn.racks.x0, Zn.racks.x0 + Math.floor((Zn.racks.x1 - Zn.racks.x0) / VAO) * VAO, z);
    for (let x = Zn.leste.x0; x < Zn.leste.x1; x += 5.5) rackZ(Zn.leste.z0, Zn.leste.z0 + Math.floor((Zn.leste.z1 - Zn.leste.z0) / VAO) * VAO, x);
    // parque de tanques: costado, tampo abaulado, anel de base, escada e ligação ao coletor do dique
    const Tq = Zn.tanques, xc = [Tq.x0 + 4.2, Tq.x0 + 10.6];
    const coletorX = Tq.x1 - 1.6;
    cilZ("tubo", 0.18, Tq.z1 - Tq.z0 - 3, coletorX, 0.55, (Tq.z0 + Tq.z1) / 2);
    for (let z = Tq.z0 + 5; z < Tq.z1 - 3; z += 9.5) xc.forEach(x => {
      const r = 2.1, ht = 5.6;
      cilY("concreto", r + 0.35, 0.3, x, 0.15, z, 32);
      cilY("tanque", r, ht, x, 0.3 + ht / 2, z, 40);
      put("tanque", new THREE.SphereGeometry(r, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.28, 1), T(x, 0.3 + ht, z));
      cilY("aco2", r + 0.04, 0.12, x, 0.42, z, 40); cilY("aco2", r + 0.04, 0.08, x, 0.3 + ht * 0.5, z, 40);
      for (let y = 0.6; y < ht; y += 0.35) box("skid", 0.42, 0.04, 0.04, x + r + 0.12, y, z + 0.6);
      [-0.21, 0.21].forEach(dz => box("skid", 0.05, ht + 0.4, 0.05, x + r + 0.12, (ht + 0.4) / 2 + 0.2, z + 0.6 + dz));
      cilX("tubo", 0.12, coletorX - x - r, (x + r + coletorX) / 2, 0.55, z - 0.8);
      cilY("aco2", 0.2, 0.06, x + r + 0.05, 0.55, z - 0.8, 16);
    });
    // ligação do parque à tubulação das linhas, passando pelo corredor
    cilX("tubo", 0.18, (L.faixas[0].x0 - 2.2) - coletorX, (coletorX + L.faixas[0].x0 - 2.2) / 2, 0.55, (Tq.z0 + Tq.z1) / 2);
    // oficina de manutenção: bancadas, armários de ferramentas e tambores
    const O = Zn.oficina;
    for (let x = O.x0 + 3; x < O.x1 - 3; x += 7) {
      box("protetor", 2.4, 0.06, 0.9, x, 0.9, O.z0 + 1.6);
      [[-1.1, -0.38], [1.1, -0.38], [-1.1, 0.38], [1.1, 0.38]].forEach(([dx, dz]) => box("skid", 0.06, 0.88, 0.06, x + dx, 0.44, O.z0 + 1.6 + dz));
      box("borracha", 0.5, 0.25, 0.3, x - 0.5, 1.06, O.z0 + 1.6);
      box("rack", 1.0, 1.9, 0.55, x + 3.2, 0.95, O.z1 - 0.8); box("aco2", 0.9, 0.02, 0.01, x + 3.2, 1.3, O.z1 - 0.52);
    }
    for (let k = 0; k < 9; k++) cilY("carga2", 0.3, 0.9, O.x1 - 1.2 - (k % 3) * 0.7, 0.45, O.z0 + 1.5 + Math.floor(k / 3) * 0.7, 18);
    // pilares do galpão: duas fileiras dentro da planta e o contorno do prédio
    const pilar = (x, z) => { box("skid", 0.4, 6, 0.12, x, 3, z - 0.16); box("skid", 0.4, 6, 0.12, x, 3, z + 0.16); box("skid", 0.1, 6, 0.3, x, 3, z); };
    const zl = L.faixas[L.faixas.length - 1].z;
    [L.faixas[0].z - 4, zl + 4.6].forEach(z => { for (let x = xi - 4; x <= L.faixas[0].x1 + 6; x += 13.2) pilar(x, z); });
    for (let x = Zn.tanques.x0 - 4; x <= Zn.leste.x1 + 4; x += 13.2) { pilar(x, Zn.racks.z0 - 3.5); pilar(x, O.z1 + 3); }
    for (let z = Zn.racks.z0 - 3.5; z <= O.z1 + 3; z += 12) { pilar(Zn.tanques.x0 - 4, z); pilar(Zn.leste.x1 + 4, z); }
    const out = [];
    Object.entries(lotes).forEach(([k, l]) => {
      const me = new THREE.Mesh(MB.juntarGeometrias(T3, l), mats[k]);
      me.castShadow = me.receiveShadow = true; out.push(me);
    });
    return out;
  }

  // ---------------------------------------------------------------- posição de uma máquina na tela
  // A planta no ar (a última montada e ainda não liberada) responde onde cada máquina aparece na janela:
  // MB.posicaoMaquinaNaTela("M002") → { x, y, visivel } em px da janela (clientX/clientY), ou null antes do
  // primeiro quadro, sem planta 3D ou com id desconhecido. Usada pela transição do login (js/briefing.js).
  let pontoVivo = null;
  MB.posicaoMaquinaNaTela = id => (pontoVivo ? pontoVivo(id) : null);

  // ---------------------------------------------------------------- cena
  // op: { aoSelecionar(m | null), aoFalhar(), rotulo, centro(): {x, y} (centro da área livre, px do canvas) }.
  // As funções de op são lidas a cada uso: quem adota a cena (MB.adotarFabrica) troca op depois de montada.
  MB.montarFabrica = async function (visor, r, op = {}) {
    const L = MB.layoutFabrica(r.maquinas);
    const Zn = zonas(L);
    // área pintada: a planta e o entorno (tanques, racks, oficina); fora dela o concreto se repete até o horizonte
    const B = { x0: Zn.tanques.x0 - 8, x1: Zn.leste.x1 + 8, z0: Zn.racks.z0 - 7, z1: Zn.oficina.z1 + 7 };
    let ctl = null;
    const dica = op.dica || MB.dicaGemeo || (m => MB.esc(m.id));
    const h = await MB.visor3d(visor, {
      nome: "fabrica", ambiente: true, luzes: false, aoFalhar: e => op.aoFalhar && op.aoFalhar(e), rotulo: op.rotulo,
      persistente: !!op.persistente,
      camera: { pos: [0, 80, 60], olhar: [0, 0, 0], fov: 30, perto: 1, longe: 500 },
      distancia: [7, 230],
      montar(h) {
        const { THREE, T3, cena, camera, controles, leve } = h;
        const n = L.itens.length;
        const mats = MB.materiaisBomba(T3);
        const fosco = (tk, metal, rug) => new THREE.MeshStandardMaterial({ color: h.cor(tk), metalness: metal, roughness: rug, envMapIntensity: 0.7 });
        Object.assign(mats, { tanque: fosco("--gemeo-tanque", 0.55, 0.38), rack: fosco("--gemeo-rack", 0.3, 0.55),
          carga: fosco("--gemeo-carga", 0, 0.9), carga2: fosco("--gemeo-carga-2", 0.2, 0.7) });
        const o = new THREE.Object3D(), mtx = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
        const giro = new THREE.Matrix4().makeRotationY(Math.PI / 2);    // +X da bomba → −Z do mundo: motor virado para a câmera, tubulação atrás
        const base = L.itens.map(it => new THREE.Matrix4().makeTranslation(it.x, 0, it.z).multiply(giro));
        const fundo = h.cor("--gemeo-fundo");
        cena.fog = new THREE.Fog(fundo, 80, 200);

        // ---- luzes: céu/chão, sol com sombra que acompanha o foco
        cena.add(new THREE.HemisphereLight(h.cor("--gemeo-ceu"), h.cor("--gemeo-chao-luz"), 0.75));
        const sol = new THREE.DirectionalLight(h.cor("--gemeo-sol"), 2.4);
        sol.castShadow = !leve;
        sol.shadow.mapSize.set(2048, 2048);
        sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
        sol.shadow.camera.near = 1; sol.shadow.camera.far = 200;
        cena.add(sol, sol.target);
        h.renderer.shadowMap.autoUpdate = false;
        const luzSel = new THREE.PointLight(h.cor("--laranja"), 0, 6, 2);   // fica sempre na cena (sem recompilar)
        cena.add(luzSel);

        // ---- piso
        const piso = new THREE.Mesh(new THREE.PlaneGeometry(B.x1 - B.x0, B.z1 - B.z0).rotateX(-Math.PI / 2),
          new THREE.MeshStandardMaterial({ map: texturaPiso(THREE, L, B), roughness: 0.82, metalness: 0, envMapIntensity: 0.4 }));
        piso.position.set((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2);
        piso.receiveShadow = true; cena.add(piso);
        // concreto até o horizonte: a cena enche a tela em qualquer vista (tile de 6 m)
        const tc = texturaConcreto(THREE); tc.repeat.set(900 / 6, 900 / 6);
        const borda = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2),
          new THREE.MeshStandardMaterial({ map: tc, roughness: 0.85, metalness: 0, envMapIntensity: 0.4 }));
        borda.position.set(piso.position.x, -0.02, piso.position.z); borda.receiveShadow = true; cena.add(borda);
        estrutura(T3, L, mats).forEach(me => cena.add(me));

        // ---- bombas: um InstancedMesh por material, em dois níveis de detalhe
        const niveis = {};
        ["simples", "detalhe"].forEach(nv => {
          const g = MB.geometriasBomba(T3, nv, { leve });
          const ims = Object.entries(g.porMat).map(([k, geo]) => {
            const im = new THREE.InstancedMesh(geo, mats[k], n);
            im.castShadow = nv === "detalhe"; im.receiveShadow = true;
            im.frustumCulled = false;
            // instâncias compactadas: as primeiras `count` posições são as máquinas deste nível (o resto nem é desenhado)
            for (let i = 0; i < n; i++) im.setMatrixAt(i, base[i]);
            im.count = nv === "simples" ? n : 0;
            cena.add(im); return im;
          });
          niveis[nv] = { ims, cascas: g.cascas };
        });
        const emDetalhe = new Array(n).fill(false);
        // sombra de contato das bombas de longe
        const manchas = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 4.2).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: texturaSombra(THREE), transparent: true, depthWrite: false }), n);
        L.itens.forEach((it, i) => { o.position.set(it.x - 0.15, 0.006, it.z - 0.1); o.updateMatrix(); manchas.setMatrixAt(i, o.matrix); });
        cena.add(manchas);

        // ---- placa colorida no piso sob cada máquina (cor da camada) e caixas invisíveis para o clique
        const placas = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.9, 3.9).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: texturaPlaca(THREE), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.7 }), n);
        placas.renderOrder = 1;
        cena.add(placas);
        const alvo = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 2.4, 3.5), new THREE.MeshBasicMaterial({ visible: false }), n);
        L.itens.forEach((it, i) => { o.position.set(it.x, 1.2, it.z - 0.1); o.updateMatrix(); alvo.setMatrixAt(i, o.matrix); });
        alvo.userData.chave = "maquina";
        cena.add(alvo);

        // ---- marcadores de risco (Visão Geral): pino acima de cada máquina, com altura e brilho pelo risco, na cor
        // do nível. op.marcadores(m) → { k: 0..1 (altura e brilho), cor: token, pulsa } ou null
        let pinos = null;
        const topoPilula = new Array(n).fill(2.9);   // altura da pílula da máquina (acima do pino, quando há)
        if (op.marcadores) {
          const haste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 8).translate(0, 0.5, 0),
            new THREE.MeshBasicMaterial({ toneMapped: false }), n);
          const cabeca = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 18, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
          const escuro = h.cor("--gemeo-baia");
          const y0 = MB.TOPO_RECALQUE + 0.6;
          pinos = L.itens.map((it, i) => {
            const mk = op.marcadores(it.m);
            if (!mk) { haste.setMatrixAt(i, zero); cabeca.setMatrixAt(i, zero); return null; }
            const alt = 0.5 + 6.5 * mk.k;
            o.position.set(it.x, y0, it.z - 0.1); o.scale.set(1, alt, 1); o.updateMatrix(); haste.setMatrixAt(i, o.matrix);
            topoPilula[i] = y0 + alt + 0.9;
            o.position.set(it.x, y0 + alt, it.z - 0.1); o.scale.setScalar(0.8 + 0.9 * mk.k); o.updateMatrix(); cabeca.setMatrixAt(i, o.matrix);
            o.scale.set(1, 1, 1);
            // brilho: risco baixo fica perto da cor do piso, risco alto na cor cheia
            const base = h.cor(mk.cor), cor = base.clone().lerp(escuro, 0.65 * (1 - mk.k));
            haste.setColorAt(i, cor); cabeca.setColorAt(i, cor);
            return { i, cor, base, pulsa: !!mk.pulsa };
          });
          [haste, cabeca].forEach(im => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; cena.add(im); });
          pinos = { lista: pinos.filter(Boolean), haste, cabeca };
        }

        // ---- máquina selecionada: volume laranja translúcido com arestas e luz
        const acento = h.cor("--laranja");
        const sel = new THREE.Group(); sel.visible = false; cena.add(sel);
        const caixaSel = new THREE.BoxGeometry(1.9, 2.5, 3.8);
        sel.add(new THREE.Mesh(caixaSel, new THREE.MeshBasicMaterial({ color: acento, transparent: true, opacity: 0.1, depthWrite: false })));
        sel.add(new THREE.LineSegments(new THREE.EdgesGeometry(caixaSel), new THREE.LineBasicMaterial({ color: acento, transparent: true, opacity: 0.9 })));
        const pisoSel = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.3).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: acento, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
        pisoSel.position.y = -1.23; sel.add(pisoSel);

        // ---- peças acesas (casca da peça um pouco maior, na cor do nível): uma malha por máquina acesa
        const matsBrilho = {};
        const matBrilho = token => matsBrilho[token] || (matsBrilho[token] = new THREE.MeshStandardMaterial({
          color: h.cor(token), emissive: h.cor(token), emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.45 }));
        let acesas = [];

        // ---- rótulos em HTML (pílulas): linhas e máquinas da camada
        const camadaHtml = document.createElement("div");
        camadaHtml.className = "fabrica-rotulos";
        visor.appendChild(camadaHtml);
        const rotLinhas = L.faixas.map(f => {
          const s = document.createElement("span");
          s.className = "pilula-linha"; s.setAttribute("aria-hidden", "true");
          s.innerHTML = `<i></i><b>Linha ${MB.esc(f.linha.replace(/^L/, ""))}</b> · ${f.n} bombas`;
          camadaHtml.appendChild(s);
          return { el: s, pos: new THREE.Vector3(f.x0 - 4.6, 0.2, f.z + 1.6) };
        });
        let rotMaq = [];

        // ---- câmera: vista geral (≈50° de inclinação), pan no chão, giro e zoom limitados
        controles.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
        controles.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
        controles.screenSpacePanning = false;
        controles.minPolarAngle = 0.25; controles.maxPolarAngle = 1.1;
        controles.enablePan = true; controles.zoomToCursor = false;
        controles.autoRotate = false;
        const centroPlanta = new THREE.Vector3(L.faixas[0].x0 + L.largura / 2, 0, 0);
        // vista geral: inclinação de 40° do zênite; a distância é ajustada projetando os cantos da planta até ela
        // caber na área livre (fora dos painéis), já com o deslocamento da projeção aplicado
        const cantos = [];
        const xa = L.faixas[0].x0 - 3, xb = L.faixas[0].x0 + L.largura + 3, za = L.faixas[0].z - 3.5, zb = L.faixas[L.faixas.length - 1].z + 3;
        [[xa, za], [xb, za], [xa, zb], [xb, zb]].forEach(([x, z]) => { cantos.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 3, z)); });
        const AZ = THREE.MathUtils.degToRad(op.azimute ?? -20);   // vista girada na diagonal
        const direcao = polGraus => {
          const pol = THREE.MathUtils.degToRad(polGraus);
          return new THREE.Vector3(Math.sin(pol) * Math.sin(AZ), Math.cos(pol), Math.sin(pol) * Math.cos(AZ));
        };
        // câmera de teste com o deslocamento de projeção final (não o que ainda está animando)
        const camTeste = () => {
          alvoDesvio();
          const w = Math.max(1, visor.clientWidth), hh = Math.max(1, visor.clientHeight);
          const cam = camera.clone();
          cam.setViewOffset(w, hh, Math.round(desvio.x), Math.round(desvio.y), w, hh);
          return { cam, w, hh, a: op.areaLivre ? op.areaLivre() : { x0: 0, y0: 0, x1: w, y1: hh, w, h: hh } };
        };
        const geral = () => {
          const dirv = direcao(op.inclinacaoGeral ?? 42);
          const { cam, w, hh, a } = camTeste();
          let d = 90;
          for (let k = 0; k < 4; k++) {
            cam.position.copy(centroPlanta).addScaledVector(dirv, d); cam.lookAt(centroPlanta); cam.updateMatrixWorld();
            let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
            cantos.forEach(c => { v.copy(c).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * hh; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
            d *= Math.max((x1 - x0) / Math.max(40, a.w), (y1 - y0) / Math.max(40, a.h));
          }
          d = THREE.MathUtils.clamp(d, 20, 230);
          return { alvo: centroPlanta.clone(), cam: centroPlanta.clone().addScaledVector(dirv, d) };
        };
        // vista de perto (a inicial): centrada na máquina de foco (a de maior risco do dia), com cerca de 2,5 linhas
        // na altura da área livre, para as bombas aparecerem grandes e com detalhe
        const iFoco = () => Math.max(0, L.itens.findIndex(it => it.m.id === op.foco));
        // câmera a 57° de elevação (33° do zênite), girada 20° na diagonal; distância ajustada para a bomba (skid de 3 m) medir ~18,5% da altura da
        // área livre (≈110 px em 1440 × 900, cerca de 2,5 linhas); a máquina de foco fica no terço esquerdo da área
        const perto = () => {
          const it = L.itens[iFoco()];
          const dirv = direcao(op.inclinacaoPerto ?? 33);
          const { cam, w, hh, a } = camTeste();
          const pM = new THREE.Vector3(it.x, 0.6, it.z - 0.1);
          const e0 = new THREE.Vector3(it.x, 0.6, it.z + 1.45), e1 = new THREE.Vector3(it.x, 0.6, it.z - 1.6);
          const querPx = THREE.MathUtils.clamp(a.h * 0.185, 56, 130);
          const quer = { x: a.x0 + a.w * (op.focoX ?? 0.24), y: a.y0 + a.h * 0.5 };
          const alvo = new THREE.Vector3(it.x, 0, it.z);
          const tela = p => { v.copy(p).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * hh]; };
          const raio = new THREE.Vector3();
          let d = 40;
          for (let k = 0; k < 5; k++) {
            cam.position.copy(alvo).addScaledVector(dirv, d); cam.lookAt(alvo); cam.updateMatrixWorld();
            const [x0, y0] = tela(e0), [x1, y1] = tela(e1);
            d = THREE.MathUtils.clamp(d * Math.hypot(x1 - x0, y1 - y0) / querPx, 12, 90);
            cam.position.copy(alvo).addScaledVector(dirv, d); cam.updateMatrixWorld();
            // raio da câmera pelo ponto desejado da tela até a altura da bomba: desloca o alvo para a máquina cair lá
            raio.set(quer.x / w * 2 - 1, 1 - quer.y / hh * 2, 0.5).unproject(cam).sub(cam.position);
            const t = (pM.y - cam.position.y) / raio.y;
            const W = cam.position.clone().addScaledVector(raio, t);
            alvo.x += pM.x - W.x; alvo.z += pM.z - W.z;
          }
          return { alvo, cam: alvo.clone().addScaledVector(dirv, d) };
        };
        // enquadramento de um grupo de máquinas (a chegada da transição do login: as em risco alto e médio): a caixa
        // que contém as máquinas ocupa até 84% da área livre (fora dos painéis), com o centro dela no centro da área.
        // Mesma inclinação da vista de perto, nunca mais perto que ela
        let idsGrupo = [];
        const chao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), raioG = new THREE.Ray();
        const enquadramento = () => {
          const its = L.itens.filter(it => idsGrupo.includes(it.m.id));
          const p = perto(), dPerto = p.cam.distanceTo(p.alvo);
          if (!its.length) return { ...p, d: dPerto };
          const dirv = direcao(op.inclinacaoPerto ?? 33);
          const { cam, w, hh, a } = camTeste();
          const pts = [];
          its.forEach(it => [[-1.1, -2.2], [1.1, -2.2], [-1.1, 2], [1.1, 2]].forEach(([dx, dz]) => {
            pts.push(new THREE.Vector3(it.x + dx, 0, it.z + dz), new THREE.Vector3(it.x + dx, 3.2, it.z + dz));
          }));
          const alvo = new THREE.Vector3(its.reduce((s, it) => s + it.x, 0) / its.length, 0, its.reduce((s, it) => s + it.z, 0) / its.length);
          const usa = 0.84, ca = { x: a.x0 + a.w / 2, y: a.y0 + a.h / 2 };
          // ponto do chão sob um ponto da tela (px do canvas)
          const noChao = (x, y, out) => {
            raioG.origin.copy(cam.position);
            raioG.direction.set(x / w * 2 - 1, 1 - y / hh * 2, 0.5).unproject(cam).sub(cam.position).normalize();
            return raioG.intersectPlane(chao, out);
          };
          let d = 40;
          const pa = new THREE.Vector3(), pb = new THREE.Vector3();
          for (let k = 0; k < 6; k++) {
            cam.position.copy(alvo).addScaledVector(dirv, d); cam.lookAt(alvo); cam.updateMatrixWorld();
            let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
            pts.forEach(q => { v.copy(q).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * hh; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
            // recentra: o centro da caixa projetada vai para o centro da área livre
            if (noChao((x0 + x1) / 2, (y0 + y1) / 2, pb) && noChao(ca.x, ca.y, pa)) { alvo.x += pb.x - pa.x; alvo.z += pb.z - pa.z; }
            d = THREE.MathUtils.clamp(d * Math.max((x1 - x0) / Math.max(40, a.w * usa), (y1 - y0) / Math.max(40, a.h * usa)), 12, 230);
          }
          d = Math.max(d, dPerto);
          return { alvo, cam: alvo.clone().addScaledVector(dirv, d), d };
        };
        // "perto" (máquina de foco), "grupo" (enquadramento acima) ou "planta" (a planta inteira)
        let modo = op.vista || "perto";
        const inicial = () => (modo === "perto" ? perto() : modo === "grupo" ? enquadramento() : geral());
        const v = new THREE.Vector3();

        // limita o pan à planta
        const lim = { x0: L.faixas[0].x0 - 18, x1: L.faixas[0].x0 + L.largura + 18, z0: L.faixas[0].z - 16, z1: L.faixas[L.faixas.length - 1].z + 16 };
        controles.addEventListener("change", () => {
          const t = controles.target, dx = THREE.MathUtils.clamp(t.x, lim.x0, lim.x1) - t.x, dz = THREE.MathUtils.clamp(t.z, lim.z0, lim.z1) - t.z;
          if (dx || dz) { t.x += dx; t.z += dz; camera.position.x += dx; camera.position.z += dz; }
          t.y = 0;
          mudou = true;
        });

        // ---- deslocamento da projeção: o centro da cena fica no centro da área livre (fora dos painéis)
        const desvio = { x: 0, y: 0, ax: 0, ay: 0 };
        function aplicarDesvio() {
          const w = Math.max(1, visor.clientWidth), hh = Math.max(1, visor.clientHeight);
          camera.setViewOffset(w, hh, Math.round(desvio.ax), Math.round(desvio.ay), w, hh);
        }
        function alvoDesvio() {
          const w = Math.max(1, visor.clientWidth), hh = Math.max(1, visor.clientHeight);
          const c = op.centro ? op.centro() : { x: w / 2, y: hh / 2 };
          desvio.x = w / 2 - c.x; desvio.y = hh / 2 - c.y;
        }

        // ---- LOD e sombra: refeitos só quando a câmera muda
        let mudou = true;
        const pos = L.itens.map(it => new THREE.Vector3(it.x, 0.8, it.z - 0.1));
        let selecionado = null;
        function atualizarLod() {
          const cam = camera.position;
          const ordem = L.itens.map((_, i) => [i, cam.distanceTo(pos[i])]).filter(([i, d]) => d < LIM_DETALHE || i === selecionado)
            .sort((a, b) => a[1] - b[1]).slice(0, leve ? 4 : MAX_DETALHE).map(([i]) => i);
          const quer = new Array(n).fill(false); ordem.forEach(i => { quer[i] = true; });
          let troca = false;
          for (let i = 0; i < n; i++) if (quer[i] !== emDetalhe[i]) { troca = true; emDetalhe[i] = quer[i]; }
          if (troca) {
            const det = [], sim = [];
            for (let i = 0; i < n; i++) (emDetalhe[i] ? det : sim).push(i);
            const encher = (ims, lista) => ims.forEach(im => {
              lista.forEach((i, j) => im.setMatrixAt(j, base[i]));
              im.count = lista.length; im.instanceMatrix.needsUpdate = true;
            });
            encher(niveis.detalhe.ims, det); encher(niveis.simples.ims, sim);
          }
          // sombra: caixa do sol em volta do foco, do tamanho do que a câmera enxerga
          const d = cam.distanceTo(controles.target), meia = THREE.MathUtils.clamp(d * 0.55, 8, 48);
          const sc = sol.shadow.camera;
          sc.left = sc.bottom = -meia; sc.right = sc.top = meia; sc.updateProjectionMatrix();
          sol.target.position.copy(controles.target);
          sol.position.copy(controles.target).add(new THREE.Vector3(-30, 48, -22));
          sol.target.updateMatrixWorld();
          h.renderer.shadowMap.needsUpdate = true;
          cena.fog.near = d + 30; cena.fog.far = d + 150;
        }

        // ---- voo da câmera (≈0,8 s, ease-in-out); sem voo com movimento reduzido
        let voo = null;
        // semLod: o voo é curto e no mesmo alvo (chegada): LOD e sombra só no fim, não a cada quadro
        function voar(alvoFim, camFim, dur = 0.8, depois, semLod = false) {
          if (h.reduzido) { controles.target.copy(alvoFim); camera.position.copy(camFim); controles.update(); mudou = true; if (depois) depois(); h.pedirQuadro(); return; }
          voo = { t: 0, dur, a0: controles.target.clone(), c0: camera.position.clone(), a1: alvoFim, c1: camFim, depois, semLod };
          controles.enabled = false;
          h.pedirQuadro();
        }
        const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

        // ---- camada: placa no piso, peça acesa e pílulas
        function aplicarCamada(spec) {
          const branco = new THREE.Color(1, 1, 1), c = new THREE.Color(), piso = h.cor("--gemeo-baia");
          L.itens.forEach((it, i) => {
            const s = spec.porId[it.m.id];
            if (s && s.cor) {
              c.copy(h.cor(s.cor)); if (s.fraco) c.lerp(piso, 0.55);
              placas.setColorAt(i, c);
              o.position.set(it.x - 0.15, 0.012, it.z - 0.1); o.updateMatrix(); placas.setMatrixAt(i, o.matrix);
            } else { placas.setColorAt(i, branco); placas.setMatrixAt(i, zero); }
          });
          placas.instanceMatrix.needsUpdate = true; if (placas.instanceColor) placas.instanceColor.needsUpdate = true;
          // peças acesas
          acesas.forEach(a => cena.remove(a.me)); acesas = [];
          L.itens.forEach((it, i) => {
            const s = spec.porId[it.m.id];
            if (!s || !s.brilho) return;
            const me = new THREE.Mesh(niveis.detalhe.cascas[s.brilho.peca], matBrilho(s.brilho.cor));
            me.matrixAutoUpdate = false; me.matrix.copy(base[i]);
            cena.add(me); acesas.push({ me, pulsa: s.brilho.pulsa, cor: s.brilho.cor });
          });
          // pílulas das máquinas
          rotMaq.forEach(x => x.el.remove()); rotMaq = [];
          L.itens.forEach((it, i) => {
            const s = spec.porId[it.m.id];
            if (!s || !s.pilula) return;
            const b = document.createElement("button");
            b.type = "button"; b.className = `pilula-maq ${s.pilula.classe || ""}`;
            b.innerHTML = s.pilula.html;
            b.setAttribute("aria-label", s.pilula.rotulo);
            b.addEventListener("click", () => op.aoSelecionar && op.aoSelecionar(it.m));
            camadaHtml.appendChild(b);
            rotMaq.push({ el: b, pos: new THREE.Vector3(it.x, topoPilula[i], it.z + (pinos ? -0.1 : 0.2)), i });
          });
          h.pedirQuadro();
        }

        function selecionar(id, voa = true) {
          const i = L.itens.findIndex(it => it.m.id === id);
          if (i < 0) return;
          selecionado = i;
          const it = L.itens[i];
          sel.position.set(it.x, 1.25, it.z - 0.1); sel.visible = true;
          luzSel.position.set(it.x + 0.8, 2.2, it.z + 1.4);
          rotMaq.forEach(x => { x.el.classList.toggle("selecionada", x.i === i); x.lw = 0; });
          if (voa) {
            const dir = camera.position.clone().sub(controles.target).normalize();
            // inclinação um pouco mais baixa para ver a bomba de lado
            const pol = THREE.MathUtils.clamp(Math.acos(dir.y), 0.6, 0.9), az = Math.atan2(dir.x, dir.z);
            const alvoFim = new THREE.Vector3(it.x, 0.9, it.z - 0.1);
            // mantém o zoom da vista de perto (como na referência); da planta inteira, aproxima até ela
            const d = THREE.MathUtils.clamp(camera.position.distanceTo(controles.target), 22, 45);
            voar(alvoFim, alvoFim.clone().add(new THREE.Vector3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az)).multiplyScalar(d)));
          }
          mudou = true; h.pedirQuadro();
        }
        function limpar(voltar = true) {
          selecionado = null; sel.visible = false; luzSel.intensity = 0;
          rotMaq.forEach(x => { x.el.classList.remove("selecionada"); x.lw = 0; });
          if (voltar) { const g = inicial(); voar(g.alvo, g.cam); }
          mudou = true; h.pedirQuadro();
        }

        visor.querySelector(".esqueleto-3d")?.remove();
        let primeiro = true, avisarPronta = null;
        const pronta = new Promise(ok => { avisarPronta = ok; });   // resolve no primeiro quadro desenhado
        const pontoTela = id => {
          if (primeiro) return null;
          const p = ctl.ponto(id);
          if (!p) return null;
          const b = visor.getBoundingClientRect();
          return { x: b.left + p.x, y: b.top + p.y, visivel: p.visivel };
        };
        pontoVivo = pontoTela;
        ctl = {
          camada: aplicarCamada, selecionar, limpar,
          // "perto" (a máquina de foco com 2 a 3 linhas) ou "planta" (a planta inteira)
          vista: m => { modo = m; if (op.aoMudarVista) op.aoMudarVista(modo); const g = inicial(); voar(g.alvo, g.cam); },
          // enquadra as máquinas `ids` (sem voo e sem desenhar: a câmera já fica na posição, para medir onde cada
          // máquina cai na tela). Se a caixa pede a câmera longe demais (≥ 85% da distância da planta inteira), usa a
          // planta inteira. É a nova vista inicial: fechar o cartão volta para ela. Devolve o modo escolhido
          enquadrar: ids => {
            idsGrupo = [...ids];
            alvoDesvio(); desvio.ax = desvio.x; desvio.ay = desvio.y; aplicarDesvio();
            const e = enquadramento(), g = geral();
            modo = e.d >= 0.85 * g.cam.distanceTo(g.alvo) ? "planta" : "grupo";
            const f = inicial();
            controles.target.copy(f.alvo); camera.position.copy(f.cam); camera.lookAt(f.alvo); camera.updateMatrixWorld();
            mudou = true;
            if (op.aoMudarVista) op.aoMudarVista(modo);
            return modo;
          },
          modo: () => modo,
          // ponto da máquina na tela (px do canvas), para ancorar o cartão
          ponto: id => {
            const i = L.itens.findIndex(it => it.m.id === id);
            if (i < 0) return null;
            v.set(L.itens[i].x, 1.2, L.itens[i].z - 0.1).project(camera);
            return { x: (v.x + 1) / 2 * visor.clientWidth, y: (1 - v.y) / 2 * visor.clientHeight, visivel: v.z < 1 };
          },
          redesenhar: () => { alvoDesvio(); h.pedirQuadro(); },
          voando: () => !!voo,
          layout: L,
          canvas: h.canvas,
          liberar: () => h.liberar(),
          // recalcula o centro da área livre e põe a câmera na vista inicial, sem voo (cena adotada pela Início)
          reposicionar: () => {
            alvoDesvio(); desvio.ax = desvio.x; desvio.ay = desvio.y; aplicarDesvio();
            const g = inicial();
            controles.target.copy(g.alvo); camera.position.copy(g.cam); camera.lookAt(g.alvo); camera.updateMatrixWorld();
            mudou = true; h.pedirQuadro();
          },
          pronta,                      // Promise: primeiro quadro desenhado (câmera já na vista inicial)
          // transição do login: 60% da resolução e sem sombras (volta ao normal com false). Os shaders sem sombra já
          // vêm compilados do login (preaquecer), então a troca não recompila nada
          modoTransicao: on => {
            if (leve) return;
            sol.castShadow = !on;
            h.resolucao(on ? 0.6 : 1);
            if (!on) h.renderer.shadowMap.needsUpdate = true;
            mudou = true; h.pedirQuadro();
          },
          preaquecer: async () => {
            if (leve || !h.renderer.compileAsync) return;
            sol.castShadow = false;
            try { await h.renderer.compileAsync(cena, camera); } catch (e) { /* compila na hora */ }
            sol.castShadow = true;
          },
          pausar: sim => h.pausar(sim),
          // chegada da câmera em dois tempos: afastar(fator) põe a câmera `fator` vezes mais longe da vista inicial
          // (e desenha, para o custo da troca cair num momento parado); chegada(dur) avança até a vista inicial em
          // `dur` s (ease-in-out). Sem voo com movimento reduzido.
          afastar: (fator = 1.04) => {
            if (h.reduzido) return;
            const g = inicial();
            controles.target.copy(g.alvo);
            camera.position.copy(g.alvo).addScaledVector(g.cam.clone().sub(g.alvo), fator);
            controles.update(); mudou = true; h.pedirQuadro();
          },
          chegada: (dur = 1.2) => { const g = inicial(); voar(g.alvo, g.cam, dur, () => { mudou = true; }, true); },
        };

        return {
          alvos: [alvo],
          quadro(t, dt) {
            if (primeiro) {   // primeiro quadro: já com o tamanho real do canvas
              primeiro = false; alvoDesvio(); desvio.ax = desvio.x; desvio.ay = desvio.y; aplicarDesvio();
              const g = inicial(); camera.position.copy(g.cam); controles.target.copy(g.alvo); controles.update(); mudou = true;
            }
            // desvio da projeção acompanha o cartão aberto/fechado suavemente
            if (Math.abs(desvio.ax - desvio.x) > 0.5 || Math.abs(desvio.ay - desvio.y) > 0.5) {
              const k = h.reduzido ? 1 : Math.min(1, dt * 7);
              desvio.ax += (desvio.x - desvio.ax) * k; desvio.ay += (desvio.y - desvio.ay) * k;
              aplicarDesvio(); h.pedirQuadro();
            }
            if (voo) {
              voo.t = Math.min(1, voo.t + dt / voo.dur);
              const e = ease(voo.t);
              controles.target.lerpVectors(voo.a0, voo.a1, e);
              camera.position.lerpVectors(voo.c0, voo.c1, e);
              mudou = true;
              if (voo.t >= 1) { const f = voo.depois; voo = null; controles.enabled = true; if (f) f(); }
            }
            if (mudou && !(voo && voo.semLod)) { mudou = false; atualizarLod(); }
            // pinos de risco alto pulsam (cor entre a do nível e o branco)
            if (pinos && !h.reduzido) {
              const k = 0.3 * (0.5 + 0.5 * Math.sin(t * 4.2)), c = new THREE.Color(), branco = new THREE.Color(1, 1, 1);
              pinos.lista.forEach(pn => { if (pn.pulsa) { c.copy(pn.cor).lerp(branco, k); pinos.cabeca.setColorAt(pn.i, c); pinos.haste.setColorAt(pn.i, c); } });
              pinos.cabeca.instanceColor.needsUpdate = pinos.haste.instanceColor.needsUpdate = true;
            }
            // peça em risco pulsando devagar; seleção respirando
            const p = h.reduzido ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2);
            Object.entries(matsBrilho).forEach(([tk, m]) => { m.emissiveIntensity = tk === "--critico" ? 0.35 + 0.65 * p : 0.55; });
            if (sel.visible) luzSel.intensity = 5 + (h.reduzido ? 0 : 3 * p);
          },
          aposRender() {
            if (avisarPronta) { avisarPronta(ctl); avisarPronta = null; }
            const w = visor.clientWidth, hh = visor.clientHeight;
            // rótulo que cairia sob um painel (fora da área livre do mapa) ou sobre outro rótulo fica escondido;
            // prioridade: máquina selecionada, depois as máquinas da camada, depois os nomes das linhas
            const a = op.areaLivre ? op.areaLivre() : { x0: 0, y0: 0, x1: w, y1: hh };
            const ocupados = [];
            const pinta = (x0, centro) => {
              const { el, pos } = x0;
              v.copy(pos).project(camera);
              const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * hh;
              let fora = v.z >= 1 || y < a.y0 + 24 || y > a.y1;
              if (!fora) {
                if (!x0.lw) { el.hidden = false; x0.lw = el.offsetWidth; x0.lh = el.offsetHeight; }
                const r = { l: x - x0.lw / 2, r: x + x0.lw / 2, t: centro ? y - x0.lh / 2 : y - x0.lh, b: centro ? y + x0.lh / 2 : y };
                fora = r.l < a.x0 + 4 || r.r > a.x1 - 4 || ocupados.some(o => r.l < o.r + 4 && r.r > o.l - 4 && r.t < o.b + 2 && r.b > o.t - 2);
                if (!fora) ocupados.push(r);
              }
              el.hidden = fora;
              if (!fora) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            };
            rotMaq.filter(x => x.i === selecionado).forEach(x => pinta(x, false));
            rotMaq.filter(x => x.i !== selecionado).forEach(x => pinta(x, false));
            rotLinhas.forEach(x => pinta(x, true));
            if (op.aposRender) op.aposRender();
          },
          aoApontar(a, ev) {
            if (a && a.instancia != null) MB.dica(ev, dica(L.itens[a.instancia].m));
            else MB.dica(null, null);
          },
          aoMover(a, ev) { if (a && a.instancia != null && ev) MB.dica(ev, dica(L.itens[a.instancia].m)); },
          aoClicar(a) {
            MB.dica(null, null);
            if (op.aoSelecionar) op.aoSelecionar(a && a.instancia != null ? L.itens[a.instancia].m : null);
          },
          aoRedimensionar() { alvoDesvio(); desvio.ax = desvio.x; desvio.ay = desvio.y; aplicarDesvio(); mudou = true; },
          liberar() { camadaHtml.remove(); MB.dica(null, null); if (pontoVivo === pontoTela) pontoVivo = null; },
        };
      },
    });
    return h ? ctl : null;
  };

  // ---------------------------------------------------------------- planta montada antes da Início
  // A tela de login chama MB.prepararFabrica() quando fica ociosa: a planta da Início (geometria, materiais,
  // compilação dos shaders e o primeiro quadro, ~0,7 s de GPU) é montada ali, escondida atrás do login, e fica pausada.
  // A Início adota a cena pronta (MB.adotarFabrica): move o visor para o mapa, troca as funções de op e retoma.
  // Montada com os dados que já estão em memória (resumo.json); se o resumo mudou, ou a rota foi para outra tela,
  // a cena é solta e a Início monta a sua como antes.
  let previa = null;
  function descartarPrevia() {
    const p = previa;
    if (!p) return;
    previa = null;
    window.removeEventListener("hashchange", p.vigia);
    if (p.ctl) p.ctl.liberar();
    p.visor.remove();
  }
  MB.prepararFabrica = function () {
    if (previa || !MB.temWebGL()) return;
    const visor = document.createElement("div");
    visor.className = "fabrica-previa";
    visor.setAttribute("aria-hidden", "true");
    document.body.appendChild(visor);
    const p = previa = { visor, op: { persistente: true }, ctl: null, r: null };
    p.vigia = () => {   // saiu do login para outra tela que não a Início: não vai ser usada
      const rota = (location.hash.replace(/^#\/?/, "") || "login").split("/")[0];
      if (previa === p && rota !== "login" && rota !== "inicio") descartarPrevia();
    };
    window.addEventListener("hashchange", p.vigia);
    p.op.aoFalhar = () => { if (previa === p) { p.ctl = null; descartarPrevia(); } };
    p.promessa = MB.resumo()
      .then(r => { p.r = r; return previa === p ? MB.montarFabrica(visor, r, p.op) : null; })
      .then(ctl => {
        if (!ctl) { if (previa === p) descartarPrevia(); return null; }
        if (previa !== p) { ctl.liberar(); return null; }
        p.ctl = ctl;
        // camada neutra: as placas ganham cor por instância já aqui (senão o shader recompila na primeira camada da Início)
        ctl.camada({ porId: {} });
        return ctl.pronta.then(() => ctl.preaquecer()).then(() => { if (previa === p) ctl.pausar(true); return ctl; });
      })
      .catch(e => { console.warn("Planta não montada no login:", e.message); if (previa === p) descartarPrevia(); return null; });
  };
  // devolve a cena montada no login (já no mapa e com as funções de op da Início) ou null
  MB.adotarFabrica = async function (mapa, r, op) {
    const p = previa;
    if (!p) return null;
    const geracao = MB.geracaoTela();
    const ctl = await p.promessa;
    if (previa !== p) return null;
    if (!ctl || geracao !== MB.geracaoTela() || !mapa.isConnected || !p.r || p.r.gerado_em !== r.gerado_em || p.r.hoje !== r.hoje) {
      descartarPrevia(); return null;
    }
    previa = null;
    window.removeEventListener("hashchange", p.vigia);
    Object.assign(p.op, op);
    mapa.querySelector(".esqueleto-3d")?.remove();
    p.visor.className = "fabrica-visor";
    p.visor.removeAttribute("aria-hidden");
    mapa.appendChild(p.visor);
    if (op.rotulo) { ctl.canvas.setAttribute("role", "img"); ctl.canvas.setAttribute("aria-label", op.rotulo); }
    MB.aoSair(() => ctl.liberar());
    ctl.pausar(false);
    ctl.reposicionar();
    return ctl;
  };
})();
