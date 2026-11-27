/* Bomba centrífuga industrial em 3D (procedural), a mesma em todas as telas:
   - Detalhe da máquina (MB.montarBomba): a bomba inteira, peças A–D clicáveis, a peça em risco brilhando;
   - miniatura do cartão da tela Início (MB.montarBombaCompacta): só a peça de maior risco acesa;
   - planta da tela Início (js/fabrica3d.js): as 92 bombas instanciadas, a partir de MB.geometriasBomba.

   Receita única (MB.receitaBomba) em coordenadas da bomba: +X vai do motor para a voluta, Y para cima, eixo a
   0,66 m do piso. Duas versões: "detalhe" (aletas, parafusos e porcas, grade do protetor, rotor com pás) e
   "simples" (a mesma silhueta com poucos polígonos, para a planta vista de longe).

   Peças (nomes em interface/config/pecas.json; A e D provisórios, pelo que o cliente disse):
     A = rolamentos  → dois rolamentos de esferas dentro da caixa de mancais (a caixa é a casca)
     B = selo mecânico → no eixo, dentro da câmara de selagem (anel de arraste, mola, face de carbono e sede)
     C = rotor        → rotor fechado com pás curvas, dentro da voluta (a voluta fica translúcida ao selecionar)
     D = acoplamento  → acoplamento de garras com a aranha elástica, sob o protetor (translúcido ao selecionar)
   Cada primitiva tem `peca` (é a peça) ou `casca` (cobre a peça e acende por ela, vista de fora). As partes
   internas (rolamentos, selo, eixo dentro da bomba, garras) só entram com `internas` (Detalhe, miniatura e tela
   Peças); a planta da Início, vista de longe, usa a receita sem elas. */
(function () {
  const { PECAS, LETRA } = MB;
  const CY = 0.66;   // altura do eixo (m)
  const TOKEN_NIVEL = { baixo: "--ok", medio: "--atencao", alto: "--critico" };
  // onde cada peça fica e o ponto do rótulo (coordenadas da bomba)
  // funcao: o que a peça faz, em poucas palavras (etiqueta da vista explodida na tela Peças); lugar: onde fica
  const LOCAL = {
    peca_A: { onde: "na caixa de mancais, entre o acoplamento e o selo", ancora: [0.61, CY + 0.32, 0.05],
      funcao: "apoiam o eixo", lugar: "dentro da caixa de mancais, entre o acoplamento e o selo" },
    peca_B: { onde: "na câmara de selagem, onde o eixo entra na voluta", ancora: [0.93, CY + 0.27, 0.12],
      funcao: "veda o eixo", lugar: "no eixo, dentro da câmara de selagem, onde ele entra na voluta" },
    peca_C: { onde: "dentro da voluta (a voluta fica translúcida ao selecionar)", ancora: [1.2, CY + 0.05, 0.42],
      funcao: "impulsiona a água", lugar: "dentro da voluta, na ponta do eixo" },
    peca_D: { onde: "entre o motor e a bomba, sob o protetor (o protetor fica translúcido ao selecionar)", ancora: [0.2, CY + 0.36, 0.05],
      funcao: "liga motor e bomba", lugar: "entre o motor e a bomba, sob o protetor" },
  };
  MB.LOCAL_PECA = LOCAL;
  MB.EIXO_BOMBA = CY;

  // ---------------------------------------------------------------- materiais PBR (cores dos tokens 3D)
  // pintura industrial levemente fosca no motor, aço escovado no eixo e flanges, ferro fundido na voluta
  MB.materiaisBomba = function (T3) {
    const { THREE } = T3;
    const c = tk => new THREE.Color(MB.css(tk) || "gray");
    const S = (cor, metal, rug, extra = {}) => new THREE.MeshStandardMaterial({ color: c(cor), metalness: metal, roughness: rug, envMapIntensity: 0.9, ...extra });
    const fis = (cor, metal, rug, extra = {}) => new THREE.MeshPhysicalMaterial({ color: c(cor), metalness: metal, roughness: rug, envMapIntensity: 0.9, ...extra });
    return {
      pintura: fis("--bomba-pintura", 0.25, 0.5, { clearcoat: 0.35, clearcoatRoughness: 0.55 }),
      pintura2: fis("--bomba-pintura-2", 0.25, 0.55, { clearcoat: 0.25, clearcoatRoughness: 0.6 }),
      ferro: S("--bomba-ferro", 0.55, 0.68),
      aco: fis("--bomba-aco", 1, 0.3, { anisotropy: 0.6 }),
      aco2: S("--bomba-aco-2", 0.8, 0.42),
      protetor: S("--bomba-protetor", 0.55, 0.42),
      skid: S("--bomba-skid", 0.45, 0.6),
      concreto: S("--bomba-concreto", 0, 0.95, { envMapIntensity: 0.3 }),
      borracha: S("--bomba-borracha", 0.1, 0.75),
      placa: S("--bomba-placa", 0.85, 0.32),
      tubo: S("--bomba-tubo", 0.75, 0.36),
      vidro: fis("--bomba-vidro", 0, 0.08, { transparent: true, opacity: 0.55, envMapIntensity: 1.2 }),
    };
  };

  // ---------------------------------------------------------------- receita
  // op: { nivel: "detalhe" | "simples", leve, rotor (default: só no detalhe), internas (default: como o rotor) }
  // devolve [{ mat, geo, peca, casca }] com cada geometria já posicionada nas coordenadas da bomba
  MB.receitaBomba = function (T3, op = {}) {
    const { THREE, RoundedBoxGeometry } = T3;
    const det = op.nivel !== "simples";
    const internas = op.internas ?? (det && op.rotor !== false);
    const S = det ? (op.leve ? 24 : 36) : 12;    // segmentos dos cilindros grandes
    const SP = det ? 16 : 8;                      // segmentos de peças pequenas
    const itens = [];
    let tag = { peca: null, casca: null };
    const com = (t, fn) => { const a = tag; tag = { peca: null, casca: null, ...t }; fn(); tag = a; };
    const M = () => new THREE.Matrix4();
    const T = (x, y, z) => M().makeTranslation(x, y, z);
    const RX = a => M().makeRotationX(a), RY = a => M().makeRotationY(a), RZ = a => M().makeRotationZ(a);
    const mul = (...ms) => ms.reduce((a, b) => a.multiply(b), M());
    const put = (mat, geo, m) => { geo.applyMatrix4(m); itens.push({ mat, geo, ...tag }); };
    // caixa com bordas chanfradas (no simples, caixa reta)
    const cx = (mat, w, h, d, x, y, z, raio = 0.02, extra) => put(mat,
      det && raio > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(raio, w / 2.2, h / 2.2, d / 2.2)) : new THREE.BoxGeometry(w, h, d),
      extra ? mul(T(x, y, z), extra) : T(x, y, z));
    const cilX = (mat, r, l, x, y, z, s = S, r2) => put(mat, new THREE.CylinderGeometry(r2 ?? r, r, l, s), mul(T(x, y, z), RZ(Math.PI / 2)));
    const cilY = (mat, r, l, x, y, z, s = S, r2) => put(mat, new THREE.CylinderGeometry(r2 ?? r, r, l, s), T(x, y, z));
    const cilZ = (mat, r, l, x, y, z, s = S) => put(mat, new THREE.CylinderGeometry(r, r, l, s), mul(T(x, y, z), RX(Math.PI / 2)));
    const torX = (mat, R, t, x, y, z, arco = Math.PI * 2) => put(mat, new THREE.TorusGeometry(R, t, det ? 14 : 6, S, arco), mul(T(x, y, z), RY(Math.PI / 2)));
    const torY = (mat, R, t, x, y, z) => put(mat, new THREE.TorusGeometry(R, t, det ? 10 : 6, S), mul(T(x, y, z), RX(Math.PI / 2)));
    const esf = (mat, r, x, y, z, esc = [1, 1, 1]) => put(mat, new THREE.SphereGeometry(r, det ? 24 : 10, det ? 16 : 8), mul(T(x, y, z), M().makeScale(...esc)));
    // anel em volta do eixo X (raio de dentro, raio de fora, largura), centrado em x
    const anelX = (mat, ri, re, w, x, s = S) => put(mat, new THREE.LatheGeometry(
      [[ri, -w / 2], [re, -w / 2], [re, w / 2], [ri, w / 2], [ri, -w / 2]].map(([r, y]) => new THREE.Vector2(r, y)), s), mul(T(x, CY, 0), RZ(-Math.PI / 2)));
    // perfil plano (no plano YZ) extrudado ao longo de +X a partir de x
    const extrudeX = (mat, forma, prof, x) => {
      const g = new THREE.ExtrudeGeometry(forma, { depth: prof, bevelEnabled: false, curveSegments: 6 });
      put(mat, g, mul(T(x, CY, 0), RY(Math.PI / 2)));
    };
    // parafusos com porca sextavada num círculo, em volta do eixo X ou Y
    function parafusosX(x, y, z, R, n, l = 0.08) {
      if (!det) return;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n, py = y + Math.cos(a) * R, pz = z + Math.sin(a) * R;
        cilX("aco", 0.012, l, x, py, pz, 8);
        cilX("aco2", 0.024, 0.022, x + l / 2 - 0.011, py, pz, 6);
        cilX("aco2", 0.024, 0.022, x - l / 2 + 0.011, py, pz, 6);
      }
    }
    function parafusosY(x, y, z, R, n, l = 0.08) {
      if (!det) return;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R;
        cilY("aco", 0.012, l, px, y, pz, 8);
        cilY("aco2", 0.024, 0.022, px, y + l / 2 - 0.011, pz, 6);
        cilY("aco2", 0.024, 0.022, px, y - l / 2 + 0.011, pz, 6);
      }
    }

    // ---------------- base metálica (skid) sobre o bloco de concreto, com chumbadores e placa
    cx("concreto", 3.24, 0.1, 1.28, 0.08, 0.05, 0, 0.03);
    if (det) {
      [0.44, -0.44].forEach(z => {
        cx("skid", 3.04, 0.16, 0.03, 0.08, 0.18, z + Math.sign(z) * 0.035, 0.008);     // alma do perfil U
        cx("skid", 3.04, 0.02, 0.1, 0.08, 0.11, z, 0.006);                              // aba de baixo
        cx("skid", 3.04, 0.02, 0.1, 0.08, 0.25, z, 0.006);                              // aba de cima
      });
      [-1.33, -0.4, 0.5, 1.45].forEach(x => cx("skid", 0.08, 0.14, 0.82, x, 0.18, 0, 0.01));
      cx("skid", 3.04, 0.02, 0.98, 0.08, 0.27, 0, 0.008);
      // chumbadores: barra roscada, arruela e porca nos 4 cantos e no meio
      [[-1.4, 0.57], [-1.4, -0.57], [1.56, 0.57], [1.56, -0.57], [0.08, 0.57], [0.08, -0.57]].forEach(([x, z]) => {
        cilY("aco", 0.014, 0.1, x, 0.14, z, 8);
        cilY("aco2", 0.03, 0.006, x, 0.103, z, 12);
        cilY("aco2", 0.025, 0.024, x, 0.118, z, 6);
        cx("skid", 0.09, 0.012, 0.09, x, 0.104 - 0.004, z, 0);
      });
      cx("placa", 0.24, 0.09, 0.006, -0.6, 0.18, 0.5, 0.004);                           // placa de identificação no skid
      cx("aco2", 0.2, 0.012, 0.007, -0.6, 0.2, 0.502, 0);
      cx("aco2", 0.14, 0.008, 0.007, -0.63, 0.172, 0.502, 0);
    } else {
      cx("skid", 3.04, 0.18, 0.98, 0.08, 0.19, 0);
    }

    // ---------------- motor elétrico: carcaça aletada, tampas, ventilador e caixa de ligação
    cx("pintura", 0.16, 0.3, 0.66, -0.95, 0.43, 0, 0.02); cx("pintura", 0.16, 0.3, 0.66, -0.3, 0.43, 0, 0.02);
    cilX("pintura", 0.3, 1.02, -0.62, CY, 0);
    const nAletas = det ? (op.leve ? 20 : 28) : 10;
    for (let i = 0; i < nAletas; i++) {
      const a = (i / nAletas) * Math.PI * 2;
      if (Math.cos(a) < -0.55) continue;   // embaixo ficam os pés
      cx("pintura", 0.88, det ? 0.07 : 0.06, 0.02, -0.62, CY + Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0, RX(-a));
    }
    cilX("pintura2", 0.335, 0.09, -0.08, CY, 0); cilX("pintura2", 0.335, 0.09, -1.15, CY, 0);
    cilX("pintura2", 0.13, 0.05, -0.01, CY, 0);
    // tampa do ventilador com grade
    cilX("pintura2", 0.3, 0.24, -1.34, CY, 0);
    if (det) {
      cilX("borracha", 0.272, 0.02, -1.465, CY, 0);
      [0.07, 0.13, 0.19, 0.25].forEach(R => torX("aco2", R, 0.006, -1.472, CY, 0));
      for (let i = 0; i < 6; i++) cx("aco2", 0.008, 0.52, 0.012, -1.472, CY, 0, 0, RX((i / 6) * Math.PI));
      [-1.22, -1.46].forEach(x => parafusosX(x, CY, 0, 0.31, 4, 0.03));
    } else cilX("borracha", 0.27, 0.02, -1.46, CY, 0);
    // caixa de ligação, tampa, prensa-cabo e olhal
    cx("pintura2", 0.3, 0.22, 0.28, -0.58, CY + 0.42, -0.04, 0.025);
    cx("pintura", 0.32, 0.03, 0.3, -0.58, CY + 0.545, -0.04, 0.012);
    cilZ("aco2", 0.035, 0.12, -0.58, CY + 0.4, 0.15, SP);
    if (det) {
      cilZ("borracha", 0.028, 0.05, -0.58, CY + 0.4, 0.23, SP);
      [[-0.7, -0.15], [-0.46, -0.15], [-0.7, 0.07], [-0.46, 0.07]].forEach(([x, z]) => cilY("aco", 0.008, 0.012, x, CY + 0.565, z, 6));
      put("aco", new THREE.TorusGeometry(0.045, 0.012, 8, 16), T(-1.0, CY + 0.39, 0));
      cx("placa", 0.17, 0.1, 0.005, -0.82, CY + 0.02, 0.362, 0.004);
    }

    // ---------------- eixo e acoplamento (Peça D) sob o protetor
    cilX("aco", 0.045, 0.66, 0.24, CY, 0, SP);
    if (internas) {
      cilX("aco", 0.045, 0.62, 0.875, CY, 0, SP);   // o eixo segue pela caixa de mancais e pelo selo até o rotor
      // acoplamento de garras: um cubo em cada eixo, três garras de cada cubo intercaladas e a aranha elástica
      // (estrela de 6 pontas) entre elas
      com({ peca: "peca_D" }, () => {
        // cubos e garras em aço fosco (o aço polido, de frente para a câmera, reflete o fundo e fica preto)
        cilX("protetor", 0.105, 0.08, 0.07, CY, 0, S);
        cilX("protetor", 0.105, 0.08, 0.33, CY, 0, S);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, x = i % 2 ? 0.215 : 0.185;   // garras pares saem do cubo do motor
          cx("protetor", 0.17, 0.05, 0.05, x, CY + Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.008, RX(-a));
        }
        const estrela = new THREE.Shape();
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.046 : 0.1;
          if (i) estrela.lineTo(Math.cos(a) * r, Math.sin(a) * r); else estrela.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        extrudeX("borracha", estrela, 0.15, 0.125);
      });
    } else com({ peca: "peca_D" }, () => {
      cilX("aco", 0.105, 0.1, 0.1, CY, 0, S);
      cilX("aco", 0.105, 0.1, 0.3, CY, 0, S);
      cilX("borracha", 0.09, 0.08, 0.2, CY, 0, S);
      if (det) for (let i = 0; i < 6; i++) {   // garras do acoplamento elástico
        const a = (i / 6) * Math.PI * 2;
        cx("aco", 0.1, 0.05, 0.05, 0.2, CY + Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.008, RX(-a));
      }
    });
    com({ casca: "peca_D" }, () => {   // protetor de chapa: meio cilindro + caixa até o skid, com nervuras e furos
      put("protetor", new THREE.CylinderGeometry(0.19, 0.19, 0.46, S, 1, false, 0, Math.PI), mul(T(0.2, CY + 0.02, 0), RZ(Math.PI / 2)));
      cx("protetor", 0.46, 0.4, 0.38, 0.2, CY - 0.18, 0, 0.012);
      if (det) {
        for (let i = 0; i < 6; i++) put("aco2", new THREE.CylinderGeometry(0.196, 0.196, 0.012, S, 1, true, 0, Math.PI), mul(T(0.0 + i * 0.08, CY + 0.02, 0), RZ(Math.PI / 2)));
        // furos da grade (chapa perfurada): pontos escuros nas laterais
        for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) [1, -1].forEach(s =>
          cx("borracha", 0.05, 0.05, 0.004, 0.04 + i * 0.08, CY - 0.33 + j * 0.085, s * 0.191, 0));
      }
    });

    // ---------------- caixa de mancais (casca da Peça A): pedestal, corpo, tampas, copo de óleo e visor
    cx("ferro", 0.32, 0.36, 0.36, 0.61, 0.46, 0, 0.03);
    com({ casca: "peca_A" }, () => {
      cilX("ferro", 0.16, 0.46, 0.61, CY, 0);
      cilX("ferro", 0.19, 0.06, 0.39, CY, 0); cilX("ferro", 0.19, 0.06, 0.83, CY, 0);
      parafusosX(0.39, CY, 0, 0.165, 6, 0.08); parafusosX(0.83, CY, 0, 0.165, 6, 0.08);
      cilY("aco", 0.03, 0.12, 0.52, CY + 0.2, 0, SP);
      esf("vidro", 0.045, 0.52, CY + 0.29, 0);
      cilY("aco", 0.022, 0.08, 0.72, CY + 0.19, 0, SP);
      if (det) {
        cilZ("vidro", 0.03, 0.02, 0.61, CY - 0.05, 0.162, SP);
        torX("aco", 0.032, 0.006, 0.61, CY - 0.05, 0.172);
        for (let i = 0; i < 5; i++) cx("ferro", 0.36, 0.015, 0.02, 0.61, CY + Math.cos(i * 0.5 - 1) * 0.165, Math.sin(i * 0.5 - 1) * 0.165, 0, RX(-(i * 0.5 - 1)));
      }
    });
    // rolamentos (Peça A): dois rolamentos de esferas no eixo, dentro da caixa (anel externo, anel interno, esferas)
    if (internas) com({ peca: "peca_A" }, () => {
      [0.47, 0.75].forEach(x => {
        anelX("aco", 0.112, 0.135, 0.05, x);
        anelX("aco", 0.046, 0.07, 0.05, x);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; esf("aco", 0.022, x, CY + Math.cos(a) * 0.091, Math.sin(a) * 0.091); }
      });
    });

    // ---------------- câmara de selagem (casca da Peça B): câmara, sobreposta, prisioneiros e linha de flush
    com({ casca: "peca_B" }, () => {
      cilX("aco2", 0.15, 0.1, 0.94, CY, 0);
      cilX("aco", 0.175, 0.03, 0.885, CY, 0);
      parafusosX(0.9, CY, 0, 0.14, 4, 0.12);
      if (det) {
        cilY("aco", 0.012, 0.12, 0.92, CY + 0.2, 0.08, 8);
        cilX("aco", 0.012, 0.16, 1.0, CY + 0.26, 0.08, 8);
        cilY("aco", 0.012, 0.06, 1.08, CY + 0.23, 0.08, 8);
      }
    });
    // selo mecânico (Peça B) no eixo, dentro da câmara: anel de arraste, mola, face rotativa (carbono) e sede (cerâmica)
    if (internas) com({ peca: "peca_B" }, () => {
      anelX("aco2", 0.046, 0.08, 0.022, 0.905);
      const mola = [];
      for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 5; mola.push(new THREE.Vector3(0.918 + t * 0.044, CY + Math.cos(a) * 0.063, Math.sin(a) * 0.063)); }
      put("aco", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mola), 240, 0.0065, 6), M());
      anelX("borracha", 0.05, 0.085, 0.03, 0.977);
      anelX("placa", 0.05, 0.095, 0.022, 1.003);
    });

    // ---------------- voluta em ferro fundido (casca da Peça C), bocais e flanges com parafusos e porcas
    com({ casca: "peca_C" }, () => {
      cilX("ferro", 0.46, 0.06, 1.02, CY, 0);
      cilX("ferro", 0.42, 0.27, 1.18, CY, 0);
      // espiral da voluta: arcos com seção crescendo até o bocal de recalque
      const n = det ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const t = i / n, arco = (Math.PI * 2 - 0.4) / n;
        put("ferro", new THREE.TorusGeometry(0.33 + t * 0.03, 0.075 + t * 0.05, det ? 14 : 6, Math.max(4, Math.round(S / n * 1.4)), arco + 0.02),
          mul(T(1.18, CY, 0), RY(Math.PI / 2), RZ(Math.PI / 2 + 0.2 + i * arco)));
      }
      parafusosX(1.03, CY, 0, 0.43, det ? 12 : 0, 0.07);
      cilX("ferro", 0.16, 0.04, 1.33, CY, 0);
    });
    cx("ferro", 0.3, 0.26, 0.56, 1.18, 0.4, 0, 0.03);   // pé da voluta
    // sucção (entrada axial) com flange
    cilX("ferro", 0.13, 0.3, 1.49, CY, 0, S, 0.15);
    cilX("ferro", 0.23, 0.05, 1.665, CY, 0);
    parafusosX(1.665, CY, 0, 0.185, 8, 0.1);
    // recalque (saída para cima) com flange
    cilY("ferro", 0.1, 0.42, 1.18, CY + 0.6, 0, S, 0.08);
    cilY("ferro", 0.19, 0.05, 1.18, CY + 0.835, 0);
    parafusosY(1.18, CY + 0.835, 0, 0.155, 8, 0.1);
    // dreno e manômetro
    cilZ("aco", 0.022, 0.12, 1.18, CY - 0.38, 0.22, SP);
    if (det) {
      cilZ("aco", 0.014, 0.12, 1.18, CY + 0.5, 0.13, 8);
      cilZ("borracha", 0.06, 0.035, 1.18, CY + 0.5, 0.21, 24);
      cilZ("placa", 0.05, 0.038, 1.18, CY + 0.5, 0.212, 24);
      cx("borracha", 0.004, 0.04, 0.004, 1.18, CY + 0.51, 0.232, 0, RZ(-0.7));
    }

    // ---------------- rotor (Peça C) dentro da voluta: rotor fechado (disco de trás, disco da frente com o olho de
    // sucção), cubo e 7 pás curvadas para trás entre os discos
    if (op.rotor ?? det) com({ peca: "peca_C" }, () => {
      cilX("aco", 0.33, 0.02, 1.1, CY, 0);
      anelX("aco", 0.12, 0.33, 0.02, 1.25);
      cilX("aco", 0.075, 0.18, 1.18, CY, 0, SP);
      for (let i = 0; i < 7; i++) {
        const a0 = (i / 7) * Math.PI * 2, pa = new THREE.Shape(), ida = [], volta = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10, r = 0.075 + t * 0.245, a = a0 + t * 1.15;
          ida.push([Math.cos(a) * r, Math.sin(a) * r]);
          volta.push([Math.cos(a + 0.075) * r, Math.sin(a + 0.075) * r]);
        }
        pa.moveTo(...ida[0]); ida.slice(1).forEach(q => pa.lineTo(...q)); volta.reverse().forEach(q => pa.lineTo(...q));
        extrudeX("aco", pa, 0.13, 1.11);
      }
    });

    // ---------------- trecho curto de tubulação com válvula gaveta e volante, acima do recalque
    const yv = CY + 1.02;
    cilY("aco2", 0.19, 0.05, 1.18, yv - 0.13, 0);
    esf("ferro", 0.16, 1.18, yv, 0, [1, 0.95, 1.1]);
    cilY("aco2", 0.19, 0.05, 1.18, yv + 0.13, 0);
    parafusosY(1.18, yv - 0.13, 0, 0.155, 8, 0.07); parafusosY(1.18, yv + 0.13, 0, 0.155, 8, 0.07);
    cilZ("ferro", 0.085, 0.26, 1.18, yv, 0.24, SP);
    cilZ("aco", 0.02, 0.22, 1.18, yv, 0.45, 10);
    put("aco2", new THREE.TorusGeometry(0.13, 0.014, det ? 10 : 6, det ? 32 : 12), T(1.18, yv, 0.55));
    for (let i = 0; i < 3; i++) cx("aco2", 0.24, 0.016, 0.016, 1.18, yv, 0.55, 0, RZ((i / 3) * Math.PI));
    cilY("tubo", 0.1, 0.3, 1.18, yv + 0.3, 0);
    cilY("aco2", 0.19, 0.05, 1.18, yv + 0.47, 0);
    parafusosY(1.18, yv + 0.47, 0, 0.155, 8, 0.07);
    return itens;
  };
  MB.TOPO_RECALQUE = CY + 1.02 + 0.495;   // altura da última flange do trecho de recalque
  MB.X_RECALQUE = 1.18;                   // posição do recalque ao longo da bomba
  MB.X_SUCCAO = 1.69;                     // face da flange de sucção

  // geometrias de mesma família num só buffer (posição, normal e uv; sem índice)
  function juntar(T3, lista) {
    const gs = lista.map(g => {
      const n = g.index ? g.toNonIndexed() : g;
      Object.keys(n.attributes).forEach(a => { if (!["position", "normal", "uv"].includes(a)) n.deleteAttribute(a); });
      return n;
    });
    const m = T3.mergeGeometries(gs, false);
    lista.forEach(g => g.dispose());
    return m;
  }
  MB.juntarGeometrias = juntar;

  // para a planta: uma geometria por material (a bomba inteira, sem o rotor escondido) e a casca de cada peça
  MB.geometriasBomba = function (T3, nivel, op = {}) {
    const itens = MB.receitaBomba(T3, { nivel, leve: op.leve, rotor: false });
    const porMat = {}, cascas = {};
    itens.forEach(it => {
      (porMat[it.mat] = porMat[it.mat] || []).push(it.geo);
      const k = it.casca || it.peca;
      if (k && nivel === "detalhe") (cascas[k] = cascas[k] || []).push(it.geo.clone());
    });
    const out = { porMat: {}, cascas: {} };
    Object.entries(porMat).forEach(([k, l]) => { out.porMat[k] = juntar(T3, l); });
    Object.entries(cascas).forEach(([k, l]) => {
      const g = juntar(T3, l);
      // um pouco maior que a peça (em volta do próprio centro): a casca acesa cobre a original sem piscar
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new T3.THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z); g.scale(1.03, 1.03, 1.03); g.translate(c.x, c.y, c.z);
      out.cascas[k] = g;
    });
    return out;
  };

  // uma bomba montada (Detalhe e miniatura): malhas agrupadas por peça, materiais próprios de cada peça
  function montarModelo(T3, op = {}) {
    const { THREE } = T3;
    const base = MB.materiaisBomba(T3);
    const itens = MB.receitaBomba(T3, { nivel: "detalhe", leve: op.leve, internas: true });
    const grupo = new THREE.Group();
    // grupo da peça (clique e brilho: a peça e a casca) com um subgrupo `interna` só com a peça, que é o que sai da
    // bomba na vista explodida da tela Peças
    const pecas = Object.fromEntries(PECAS.map(p => {
      const g = new THREE.Group(); g.userData.chave = p; grupo.add(g);
      const interna = new THREE.Group(); g.add(interna);
      return [p, { grupo: g, interna, mats: [], cascas: [] }];
    }));
    // o rotor gira em volta do próprio eixo: subgrupo centrado no eixo, dentro da Peça C
    const centro = new THREE.Vector3(MB.X_RECALQUE, CY, 0);
    const rotor = new THREE.Group(); rotor.position.copy(centro); pecas.peca_C.interna.add(rotor);
    const lotes = {};
    itens.forEach(it => {
      const dono = it.peca || it.casca;
      const k = `${it.mat}|${dono || ""}|${it.peca ? "p" : it.casca ? "c" : ""}`;
      (lotes[k] = lotes[k] || { ...it, dono, lista: [] }).lista.push(it.geo);
    });
    Object.values(lotes).forEach(l => {
      const mat = l.dono ? base[l.mat].clone() : base[l.mat];
      const me = new THREE.Mesh(juntar(T3, l.lista), mat);
      me.castShadow = me.receiveShadow = !op.leve;
      if (l.dono) {
        if (l.dono === "peca_C" && l.peca) { me.geometry.translate(-centro.x, -centro.y, -centro.z); rotor.add(me); }
        else if (l.peca) pecas[l.dono].interna.add(me);
        else pecas[l.dono].grupo.add(me);
        if (l.peca) pecas[l.dono].mats.push(mat);
        else { pecas[l.dono].cascas.push(mat); mat.userData.opaco = { transparent: mat.transparent, opacity: mat.opacity }; }
        if (l.peca && l.casca) pecas[l.dono].cascas.push(mat);
      } else grupo.add(me);
    });
    return { grupo, pecas, base, rotor };
  }
  MB.montarModeloBomba = montarModelo;

  // brilho de uma peça: cor do nível (pulsando devagar se alto), destaque ao apontar/fixar, casca translúcida
  function pintarPeca(info, cor, intensidade, translucida) {
    info.mats.concat(info.cascas).forEach(m => { m.emissive.copy(cor); m.emissiveIntensity = intensidade; });
    info.cascas.forEach(m => {
      if (info.mats.includes(m)) return;   // A e B: a casca é a própria peça
      const t = !!translucida;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = t ? 0.2 : m.userData.opaco.opacity;
      m.depthWrite = !t;
    });
  }

  // ---------------------------------------------------------------- HTML da seção (Detalhe)
  MB.secaoBomba = function (m) {
    return `
    <div class="grade g-bomba">
      <div class="cartao cartao-3d">
        <div class="cartao-cab"><div><h2>Bomba ${MB.esc(m.id)} em 3D</h2>
          <p>A peça em risco brilha na cor do nível de hoje. Passe o mouse ou toque numa peça para ver os detalhes; arraste para girar e use a roda ou o gesto de pinça para aproximar.</p></div>
          <span class="etiqueta cinza" title="O cliente disse que A e D são do conjunto de acionamento; qual é rolamento e qual é acoplamento é escolha da equipe">A e D: nomes provisórios</span></div>
        <div class="visor-bomba">
          <div class="visor" id="visor-bomba"><div class="esqueleto-3d" aria-hidden="true"><span>Montando a bomba em 3D…</span></div></div>
          <aside class="painel-peca" id="painel-peca" aria-live="polite"></aside>
        </div>
        <div class="legenda legenda-3d">
          <span><i style="background:var(--ok)"></i>Baixo (sem brilho)</span><span><i style="background:var(--atencao)"></i>Médio</span>
          <span><i style="background:var(--critico)"></i>Alto (pulsa)</span>
          <span class="nota">Limiares de Configurações: Médio ≥ ${MB.pct(MB.lim().medio, 0)}, Alto ≥ ${MB.pct(MB.lim().alto, 0)}</span>
        </div>
      </div>
      <div class="cartao ficha">
        <div class="cartao-cab"><div><h2>Ficha da máquina</h2><p>Cadastro em <code>maquinas</code></p></div></div>
        <dl class="ficha-lista">
          <div><dt>Modelo</dt><dd>${MB.nomeModelo(m.modelo)}</dd></div>
          <div><dt>Linha de produção</dt><dd>${MB.esc(m.linha)}</dd></div>
          <div><dt>Planta</dt><dd>${MB.esc(m.planta)}</dd></div>
          <div><dt>Idade</dt><dd class="num">${MB.num(m.idade)} anos</dd></div>
          <div><dt>Instalação</dt><dd class="num">${m.instalacao ? MB.data(m.instalacao) : "–"}</dd></div>
          <div><dt>Capacidade nominal</dt><dd class="num">${MB.num(m.capacidade)} peças/h</dd></div>
          ${m.potencia != null ? `<div><dt>Potência</dt><dd class="num">${MB.num(m.potencia, 1)} kW</dd></div>` : ""}
          <div><dt>Na próxima rodada da grade (${MB.rodadas().proxima})</dt><dd>${m.grade_hoje ? "Sim" : "Não"}</dd></div>
          <div><dt>Maior risco hoje</dt><dd>${MB.rotuloPeca(MB.pecaMax(m))} · <span class="num">${MB.pct(MB.pMax(m))}</span> ${MB.seloNivel(MB.pMax(m))}</dd></div>
        </dl>
      </div>
    </div>`;
  };

  MB.painelPeca = function (m, r, d, p, fixado) {
    const v = m.p[p];
    const prov = MB.estado.nomes && MB.estado.nomes[p] && MB.estado.nomes[p].provisorio;
    return `<div class="painel-cab"><h3>${MB.marcaPeca(p)}</h3>${MB.seloNivel(v)}</div>
      <div class="painel-valor num">${MB.pct(v, v != null && v < 0.01 ? 2 : null)}</div>
      <div class="nota">probabilidade de falha até ${MB.data(r.horizonte[1], true)}</div>
      <dl class="painel-lista">
        <div><dt>Dias desde a última troca</dt><dd class="num">${MB.num(m.dias_manut[p], 0)}</dd></div>
        <div><dt>Na próxima rodada da grade (${MB.rodadas().proxima})</dt><dd>${m.grade_hoje ? "Sim" : "Não"}</dd></div>
        <div><dt>Conjunto</dt><dd>${MB.esc(MB.conjuntoPeca(p))}</dd></div>
      </dl>
      <p class="nota painel-onde">Fica ${LOCAL[p].onde}.${prov ? " <b>Nome provisório</b> (A × D)." : ""}${fixado ? "" : " Clique para fixar."}</p>
      ${m.falha_real && m.falha_real[p] ? '<span class="etiqueta falha">falhou na janela (verificação)</span>' : ""}`;
  };

  // ---------------------------------------------------------------- vista explodida ("Peça em foco"), comum às telas
  // Referência: interface/referencias/referencia_vista_explodida.html (modelo "foco"). Só a peça escolhida sai da
  // bomba e vem para a frente, subindo, crescendo e girando para a câmera (1,5 s, ease in-out cúbico); o resto vira
  // raio X (cor puxada para --raio-x, opacidade 0,14, depthWrite ligado) e a peça ganha um brilho laranja visível e
  // pulsante e uma etiqueta com linha-guia. Trocar de peça monta a anterior e abre a nova ao mesmo tempo.
  // Movimento reduzido: a peça não se move (sem explosão); raio X, brilho fixo e etiqueta aparecem direto.
  // Usada pela tela Peças (MB.montarBombaPecas) e pelo Detalhe da máquina (MB.montarBomba).
  const FOCO = {
    peca_A: { sai: [-0.05, 0.62, 0.95], escala: 1.25, giro: 0.9 },
    peca_B: { sai: [0.02, 0.55, 1.05], escala: 1.7, giro: 0.9 },
    peca_C: { sai: [0.1, 0.5, 1.0], escala: 1.2, giro: 1.05, brilho: 0.6 },
    peca_D: { sai: [-0.08, 0.6, 1.05], escala: 1.7, giro: 0.3 },
  };
  const DUR_FOCO = 1500;
  const emOut = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  // h: o visor 3D; b: o modelo (montarModelo); op: { inicial, aberta }. Chamada dentro de montar(h): não pede quadro
  // ao ser criada (o primeiro quadro vem do visor).
  function criarExplosao(h, b, visor, op = {}) {
    const { THREE } = h;
    const RAIO_X = h.cor("--raio-x"), LARANJA = h.cor("--laranja");
    // dono de cada malha: a peça p (só a peça, sem a casca), a base (skid e concreto, nunca em raio X) ou o resto
    const malhas = [], dono = new Map();
    PECAS.forEach(p => b.pecas[p].interna.traverse(o => { if (o.isMesh) dono.set(o, p); }));
    b.grupo.traverse(o => {
      if (!o.isMesh) return;
      const d = dono.get(o) || (o.material === b.base.skid || o.material === b.base.concreto ? "base" : "resto");
      const m = o.material;
      if (!m.userData.olhar0) m.userData.olhar0 = { cor: m.color.clone(), op: m.opacity, transp: m.transparent, emis: m.emissive.clone(), ei: m.emissiveIntensity };
      malhas.push({ o, m, d, sombra: o.castShadow });
    });
    // centro de cada peça (coordenadas da bomba): a peça cresce e gira em volta dele
    b.grupo.updateMatrixWorld(true);
    const centros = Object.fromEntries(PECAS.map(p => [p, new THREE.Box3().setFromObject(b.pecas[p].interna).getCenter(new THREE.Vector3())]));

    // estado: k de cada peça (0 montada, 1 aberta), animado de `de` a `para` desde t0
    let foco = op.inicial || PECAS[0], aberta = !!op.aberta, pintada = false;
    const anim = Object.fromEntries(PECAS.map(p => [p, { de: 0, para: 0, t0: 0 }]));
    const valor = (a, agora) => a.de + (a.para - a.de) * emOut(Math.min(1, Math.max(0, (agora - a.t0) / DUR_FOCO)));
    const animando = agora => PECAS.some(p => anim[p].de !== anim[p].para && agora - anim[p].t0 < DUR_FOCO);
    function ir(p, para) {
      const agora = performance.now(), a = anim[p];
      if (a.para === para && !animando(agora)) return;
      a.de = h.reduzido ? para : valor(a, agora); a.para = para; a.t0 = agora;
    }
    const aplicar = () => PECAS.forEach(p => ir(p, aberta && p === foco ? 1 : 0));
    aplicar();

    // etiqueta com linha-guia (HTML sobre o canvas)
    const camada = document.createElement("div");
    camada.className = "foco-camada"; camada.setAttribute("aria-hidden", "true");
    camada.innerHTML = '<svg class="foco-guia"><line/><circle r="3.5"/></svg><div class="foco-etiqueta"></div>';
    visor.appendChild(camada);
    const guia = camada.querySelector("line"), pontoGuia = camada.querySelector("circle"), etiqueta = camada.querySelector(".foco-etiqueta");
    let textoEtiqueta = null;

    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), q = new THREE.Quaternion(),
      eixoY = new THREE.Vector3(0, 1, 0), zero = new THREE.Vector3(), esc = new THREE.Vector3(), ancora = new THREE.Vector3();
    const k = {};

    return {
      focar(p) { if (FOCO[p]) { foco = p; aplicar(); h.pedirQuadro(); } },
      abrir(sim) { aberta = !!sim; aplicar(); h.pedirQuadro(); return aberta; },
      aberta: () => aberta,
      foco: () => foco,
      k: p => k[p] || 0,
      animando: () => animando(performance.now()),
      // quadro: posição das peças e aparência. Devolve true quando a vista explodida está na tela (alguma peça fora
      // do lugar): aí quem chama não pinta por cima (o Detalhe só pinta o risco com a bomba montada)
      quadro() {
        const agora = performance.now();
        PECAS.forEach(p => { k[p] = valor(anim[p], agora); });
        const pulso = h.reduzido ? 0.5 : 0.5 + 0.5 * Math.sin(agora / 380);
        // peça: sai da bomba, sobe, cresce e gira para a câmera em volta do próprio centro
        PECAS.forEach(p => {
          const kp = h.reduzido ? 0 : k[p], f = FOCO[p], c = centros[p], s = 1 + (f.escala - 1) * kp;
          q.setFromAxisAngle(eixoY, -f.giro * kp);
          M.makeTranslation(f.sai[0] * kp + c.x, f.sai[1] * kp + c.y, f.sai[2] * kp + c.z)
            .multiply(M2.compose(zero, q, esc.set(s, s, s))).multiply(M3.makeTranslation(-c.x, -c.y, -c.z));
          const g = b.pecas[p].interna;
          M.decompose(g.position, g.quaternion, g.scale);
        });
        const kMax = Math.max(...PECAS.map(p => k[p]));
        // montada e já restaurada: não mexe nos materiais (quem chama pinta o que quiser)
        if (kMax < 1e-4 && !pintada) return false;
        pintada = kMax >= 1e-4;
        // raio X do resto e brilho da peça. Ao trocar `transparent`, o material precisa recompilar (needsUpdate)
        malhas.forEach(x => {
          const { m, d } = x, o = m.userData.olhar0;
          const fant = d === "base" ? 0 : d === "resto" ? kMax : Math.max(0, ...PECAS.filter(p => p !== d).map(p => k[p]));
          // emissive de 0,08 a 0,20 (era 0,015 a 0,055, quase invisível): a peça fica com um tom laranja claro e
          // pulsante sem perder o relevo. O rotor leva 60% disso (FOCO.brilho): as faces grandes de aço escuro
          // viravam uma chapa cor de cobre com o valor cheio
          const brilho = FOCO[d] ? k[d] * (FOCO[d].brilho ?? 1) * (0.08 + 0.12 * pulso) : 0;
          m.color.copy(o.cor).lerp(RAIO_X, fant * 0.7);
          const opac = o.op * (1 - 0.86 * fant), transp = o.transp || opac < 0.999;
          if (m.transparent !== transp) { m.transparent = transp; m.needsUpdate = true; }
          m.opacity = opac; m.depthWrite = true;
          if (brilho > 0.001) { m.emissive.copy(LARANJA); m.emissiveIntensity = brilho; }
          else { m.emissive.copy(o.emis); m.emissiveIntensity = o.ei; }
          x.o.castShadow = x.sombra && fant < 0.5;
        });
        return pintada;
      },
      aposRender() {
        // etiqueta da peça em foco, presa ao centro dela, com a linha-guia até a etiqueta acima
        const kf = k[foco] || 0, mostra = aberta && kf > 0.5;
        camada.classList.toggle("visivel", mostra);
        if (!mostra) return;
        const f = FOCO[foco], kp = h.reduzido ? 0 : kf;
        ancora.copy(centros[foco]).add(esc.set(f.sai[0] * kp, f.sai[1] * kp, f.sai[2] * kp));
        const a = h.projetar(ancora), y = Math.max(34, a.y - 74);
        const txt = `<b>${MB.esc(MB.nomePeca(foco))}</b> (${LETRA(foco)}) · ${MB.esc(LOCAL[foco].funcao)}`;
        if (txt !== textoEtiqueta) { etiqueta.innerHTML = txt; textoEtiqueta = txt; }
        etiqueta.style.transform = `translate(${a.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        guia.setAttribute("x1", a.x.toFixed(1)); guia.setAttribute("y1", a.y.toFixed(1));
        guia.setAttribute("x2", a.x.toFixed(1)); guia.setAttribute("y2", y.toFixed(1));
        pontoGuia.setAttribute("cx", a.x.toFixed(1)); pontoGuia.setAttribute("cy", a.y.toFixed(1));
      },
      liberar() { camada.remove(); },
      // Antes do primeiro quadro: compila também a outra variante de cada material (opaco ↔ translúcido). O Three.js
      // usa um shader diferente para cada uma; sem isso, a primeira peça aberta no Detalhe recompilava todos os
      // materiais da bomba de uma vez, num quadro travado de 130 a 210 ms (GPU Intel integrada). A compilação é em
      // paralelo (compileAsync) e a variante original continua no cache do material: voltar para ela não recompila.
      async preaquecer() {
        if (!h.renderer.compileAsync) return;
        const mats = [...new Set(malhas.map(x => x.m))];
        const inverter = () => mats.forEach(m => { m.transparent = !m.transparent; m.needsUpdate = true; });
        inverter();
        try { await h.renderer.compileAsync(h.cena, h.camera); } finally { inverter(); }
      },
    };
  }

  // ---------------------------------------------------------------- tela Detalhe
  // Passar o mouse (no marcador A–D, na peça no 3D ou no cartão da peça embaixo) só destaca; clicar abre a peça (vista
  // explodida) e mostra o botão "Montar". Devolve { abrirPeca(p), apontar(p | null) } (também no desenho 2D).
  MB.montarBomba = async function (m, r, d) {
    const visor = document.getElementById("visor-bomba"), painel = document.getElementById("painel-peca");
    let fixada = MB.pecaMax(m), apontada = null, sobRotulo = null;
    const mostrar = (p, fix) => {
      painel.innerHTML = MB.painelPeca(m, r, d, p, fix);
      painel.style.setProperty("--cor", MB.css(TOKEN_NIVEL[MB.nivel(m.p[p])]));
      visor.querySelectorAll(".peca-2d").forEach(g => {
        g.classList.toggle("ativo", g.dataset.p === p);
        g.setAttribute("aria-pressed", String(g.dataset.p === fixada));
      });
      visor.querySelectorAll(".rotulo-3d").forEach(b => {
        b.classList.toggle("ativo", b.dataset.p === p);
        b.setAttribute("aria-pressed", String(b.dataset.p === fixada));
      });
    };
    mostrar(fixada, true);
    // desenho 2D (sem WebGL): clicar fixa a peça, sem vista explodida
    const ctl2d = {
      abrirPeca: p => { fixada = p; mostrar(p, true); },
      apontar: p => mostrar(p || fixada, !p || p === fixada),
    };
    const em2d = () => MB.bomba2d(visor, m, { fixar: ctl2d.abrirPeca, apontar: ctl2d.apontar });

    if (!MB.temWebGL()) { em2d(); return ctl2d; }

    let ctl = null;
    try {
      await MB.visor3d(visor, {
        nome: "bomba",
        aoFalhar: () => { ctl = ctl2d; em2d(); },
        ambiente: true,
        rotulo: `Bomba ${m.id} em 3D. ` + PECAS.map(p => `${MB.rotuloPeca(p)}: ${MB.pct(m.p[p])}, risco ${MB.NOME_NIVEL[MB.nivel(m.p[p])]}`).join("; ") + ". Clique numa peça para tirá-la da bomba.",
        camera: { pos: [3.3, 2.3, 4.3], olhar: [0.15, 0.85, 0], fov: 34 },
        distancia: [2.2, 9],
        autoRotacao: 0.55,
        montar(h) {
          const { THREE } = h;
          const b = montarModelo(h.T3, { leve: h.leve });
          h.cena.add(b.grupo);
          const piso = new THREE.Mesh(new THREE.CircleGeometry(5, 64).rotateX(-Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: h.cor("--piso"), roughness: 1 }));
          piso.receiveShadow = !h.leve; h.cena.add(piso);
          const corNivel = Object.fromEntries(PECAS.map(p => [p, h.cor(TOKEN_NIVEL[MB.nivel(m.p[p])])]));
          const acento = h.cor("--laranja"), preto = new THREE.Color(0, 0, 0);
          const ex = criarExplosao(h, b, visor, { inicial: fixada, aberta: false });

          // botão "Montar": visível enquanto uma peça está fora da bomba
          const btMontar = document.createElement("button");
          btMontar.type = "button"; btMontar.className = "botao foco-montar"; btMontar.hidden = true;
          btMontar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>Montar';
          btMontar.addEventListener("click", () => { ex.abrir(false); btMontar.hidden = true; });
          visor.appendChild(btMontar);
          // clicar numa peça: fixa no painel e tira da bomba (a rotação automática para, para a peça ficar de frente)
          const abrirPeca = p => {
            fixada = p; mostrar(p, true);
            h.controles.autoRotate = false;
            ex.focar(p); ex.abrir(true);
            btMontar.hidden = false;
            btMontar.setAttribute("aria-label", `Montar a bomba: devolver ${MB.rotuloPeca(p)} ao lugar`);
          };
          const apontar = p => { apontada = p || sobRotulo; mostrar(apontada || fixada, !apontada || apontada === fixada); h.pedirQuadro(); };

          // rótulos A–D em HTML, presos aos pontos da cena (botões: teclado e leitor de tela)
          const rotulos = PECAS.map(p => {
            const bt = document.createElement("button");
            bt.type = "button";
            bt.className = `rotulo-3d ${MB.nivel(m.p[p])}`;
            bt.dataset.p = p;
            bt.textContent = LETRA(p);
            bt.setAttribute("aria-label", `${MB.rotuloPeca(p)}: ${MB.pct(m.p[p])}, risco ${MB.NOME_NIVEL[MB.nivel(m.p[p])]}. Tirar da bomba.`);
            bt.addEventListener("click", () => abrirPeca(p));
            bt.addEventListener("mouseenter", () => { sobRotulo = apontada = p; mostrar(p, p === fixada); h.pedirQuadro(); });
            bt.addEventListener("mouseleave", () => { sobRotulo = apontada = null; mostrar(fixada, true); h.pedirQuadro(); });
            bt.addEventListener("focus", () => { apontada = p; mostrar(p, p === fixada); h.pedirQuadro(); });
            bt.addEventListener("blur", () => { apontada = null; h.pedirQuadro(); });
            visor.appendChild(bt);
            return { bt, p, pos: new THREE.Vector3(...LOCAL[p].ancora) };
          });
          mostrar(fixada, true);
          visor.querySelector(".esqueleto-3d")?.remove();
          ctl = { abrirPeca, apontar };

          return {
            alvos: PECAS.map(p => b.pecas[p].grupo),
            quadro(t, dt) {
              // rotor girando devagar em volta do próprio eixo (parado enquanto a vista explodida está na tela)
              const explodida = ex.quadro();
              if (!h.reduzido && !explodida) b.rotor.rotation.x -= dt * 2.4;
              if (explodida) return;
              PECAS.forEach(p => {
                const nv = MB.nivel(m.p[p]), foco = p === apontada || p === fixada;
                let cor = preto, k = 0;
                if (nv !== "baixo") {
                  cor = corNivel[p];
                  k = nv === "alto" && !h.reduzido ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.2)) : 0.45;
                  if (p === apontada) k += 0.25;
                } else if (foco) { cor = acento; k = p === apontada ? 0.35 : 0.18; }
                pintarPeca(b.pecas[p], cor, k, (p === "peca_C" || p === "peca_D") && foco);
              });
            },
            aposRender() {
              ex.aposRender();
              rotulos.forEach(({ bt, p, pos }) => {
                const s = h.projetar(pos);
                bt.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
                // a peça fora da bomba tem a etiqueta: o marcador dela some enquanto está fora
                bt.hidden = !s.visivel || (ex.aberta() && ex.foco() === p && ex.k(p) > 0.5);
              });
              btMontar.hidden = !ex.aberta();
            },
            aoApontar(a) {
              apontada = a ? a.chave : sobRotulo;
              mostrar(apontada || fixada, !apontada || apontada === fixada);
              h.pedirQuadro(true);
            },
            aoClicar(a) { if (a) abrirPeca(a.chave); },
            liberar() { rotulos.forEach(({ bt }) => bt.remove()); btMontar.remove(); ex.liberar(); },
            preaquecer: ex.preaquecer,
          };
        },
      });
    } catch (e) {   // CDN fora do ar ou WebGL recusado: cai no desenho 2D
      console.warn("Visualizador 3D indisponível, usando o desenho 2D:", e.message);
      visor.querySelector(".esqueleto-3d")?.remove();
      em2d();
      return ctl2d;
    }
    return ctl || ctl2d;
  };

  // ---------------------------------------------------------------- tela Peças: "Peça em foco"
  // A cena só desenha enquanto algo anima ou o usuário mexe (com a peça aberta, o pulso roda a 24 quadros/s).
  // op: { inicial: "peca_A", aberta (true), aoEscolher(p) (clique numa peça) }. Devolve { focar(p), abrir(sim),
  // aberta(), liberar } ou null (sem WebGL).
  MB.montarBombaPecas = async function (visor, op = {}) {
    if (!MB.temWebGL()) return null;
    let ctl = null;
    const h = await MB.visor3d(visor, {
      nome: "bomba-pecas", ambiente: true, sobDemanda: true,
      rotulo: "Bomba centrífuga genérica em 3D com as quatro peças do projeto. Escolha a peça nas abas ou clicando nela; arraste para girar.",
      camera: { pos: [0.9, 1.9, 5.05], olhar: [0.16, 0.98, 0], fov: 30 },
      distancia: [3, 9],
      montar(h) {
        const { THREE } = h;
        const b = montarModelo(h.T3, { leve: h.leve });
        h.cena.add(b.grupo);
        const piso = new THREE.Mesh(new THREE.CircleGeometry(5, 64).rotateX(-Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: h.cor("--piso"), roughness: 1 }));
        piso.receiveShadow = !h.leve; h.cena.add(piso);
        h.controles.maxPolarAngle = 1.45;
        const ex = criarExplosao(h, b, visor, { inicial: op.inicial, aberta: op.aberta !== false });
        visor.querySelector(".esqueleto-3d")?.remove();
        ctl = { focar: ex.focar, abrir: ex.abrir, aberta: ex.aberta, liberar: () => h.liberar() };
        return {
          alvos: PECAS.map(p => b.pecas[p].grupo),
          // laço sob demanda: true enquanto algo anima; "pulso" com a peça aberta parada (brilho pulsando)
          ritmo() { return ex.animando() ? true : ex.aberta() && !h.reduzido ? "pulso" : false; },
          quadro() { ex.quadro(); },
          aposRender() { ex.aposRender(); },
          aoApontar(a, ev) {
            if (a) MB.dica(ev, `<b>${MB.esc(MB.rotuloPeca(a.chave))}</b><br><span class="nota">Clique para ver a peça</span>`);
            else MB.dica(null, null);
          },
          aoMover(a, ev) { if (a && ev) MB.dica(ev, `<b>${MB.esc(MB.rotuloPeca(a.chave))}</b><br><span class="nota">Clique para ver a peça</span>`); },
          aoClicar(a) { MB.dica(null, null); if (a && op.aoEscolher) op.aoEscolher(a.chave); },
          liberar() { ex.liberar(); MB.dica(null, null); },
          preaquecer: ex.preaquecer,
        };
      },
    });
    return h ? ctl : null;
  };

  // ---------------------------------------------------------------- miniatura (cartão da tela Início)
  // Só a peça crítica acesa na cor do nível (pulsando devagar se alto); arrastar gira. op: { so2d, fps }
  MB.montarBombaCompacta = async function (visor, m, op = {}) {
    const critica = MB.pecaMax(m);
    const em2d = () => { MB.bomba2d(visor, m, { fixar() {}, apontar() {} }); visor.inert = true; };
    if (!MB.temWebGL() || op.so2d) { em2d(); return null; }
    try {
      return await MB.visor3d(visor, {
        nome: "bomba-miniatura", fps: op.fps, aoFalhar: em2d, ambiente: true,
        rotulo: `Bomba ${m.id} em 3D: ${MB.rotuloPeca(critica)} acesa, ${MB.pct(m.p[critica])}. Arraste para girar.`,
        camera: { pos: [3.1, 1.9, 3.6], olhar: [0.12, 0.8, 0], fov: 30 },
        distancia: [2.6, 8],
        autoRotacao: 0.7,
        montar(h) {
          const { THREE } = h;
          const b = montarModelo(h.T3, { leve: true });
          h.cena.add(b.grupo);
          h.controles.enableZoom = false;
          const nv = MB.nivel(m.p[critica]);
          const cor = h.cor(nv === "baixo" ? "--laranja" : TOKEN_NIVEL[nv]);
          visor.querySelector(".esqueleto-3d")?.remove();
          return {
            quadro(t) {
              const k = h.reduzido || nv !== "alto" ? 0.5 : 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.2));
              pintarPeca(b.pecas[critica], cor, k, critica === "peca_C" || critica === "peca_D");
            },
          };
        },
      });
    } catch (e) {
      console.warn("Miniatura 3D da bomba indisponível, usando o desenho 2D:", e.message);
      visor.querySelector(".esqueleto-3d")?.remove();
      em2d();
      return null;
    }
  };
})();
