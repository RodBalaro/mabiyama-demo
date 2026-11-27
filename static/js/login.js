/* Tela de login (só visual): "Entrar" leva ao Início, sem autenticação. Estilo em css/login.css.
   Fundo em camadas: a Planta SP-01 (imagem estática gerada da cena 3D da Início por
   interface/ferramentas/capturar_planta_login.mjs; o login não carrega Three.js), um degradê marinho, a água em
   WebGL (sem biblioteca) em modo "screen", uma vinheta e as ondas do rodapé. No centro, o logo, a frase e o
   cartão "Entrar". Nenhum dado real (máquina, risco, custo) aparece aqui: o acesso ainda não é verificado.
   Um único requestAnimationFrame move a água; pausa com a aba oculta, para ao sair do login e não roda com
   prefers-reduced-motion (fica o quadro parado). */
(function () {
  let pararAnterior = null;

  // ---------------------------------------------------------------- ondas periódicas (deslizam 1200 unidades em loop)
  function onda(base, amp, periodo) {
    const m = periodo / 2;
    let d = `M0 ${base} C ${periodo / 6} ${base - amp}, ${periodo / 3} ${base - amp}, ${m} ${base}`;
    for (let k = 1; k * m < 2400; k++) d += ` S ${k * m + periodo / 3} ${k % 2 ? base + amp : base - amp}, ${(k + 1) * m} ${base}`;
    return d + " V170 H0 Z";
  }

  function marcacao() {
    return `
  <div class="login">
    <div class="login-planta" aria-hidden="true"><img src="static/img/login_planta.jpg" alt="" decoding="async" fetchpriority="high"></div>
    <div class="login-tinta" aria-hidden="true"></div>
    <canvas class="login-agua" aria-hidden="true"></canvas>
    <div class="login-vinheta" aria-hidden="true"></div>
    <svg class="ondas" viewBox="0 0 1200 170" preserveAspectRatio="none" aria-hidden="true">
      <path class="o1" d="${onda(72, 30, 1200)}" style="fill: var(--login-onda)" opacity=".28"/>
      <path class="o2" d="${onda(104, -26, 600)}" style="fill: var(--login-onda)" opacity=".45"/>
      <path class="o3" d="${onda(136, 10, 400)}" style="fill: var(--login-onda-2)" opacity=".16"/>
    </svg>
    <main class="login-centro">
      <div class="login-marca">
        <div class="logo"><img src="static/logo_mabiyama.png" alt="MaBiYama · Bombas e Sistemas Hidráulicos" width="150" height="114"></div>
        <p class="login-frase">Antecipe a falha. Troque na hora certa.</p>
      </div>
      <form id="form-login" class="login-form" autocomplete="on" aria-labelledby="login-titulo">
        <div class="login-cab">
          <h1 id="login-titulo">Entrar</h1>
          <p class="nota">Plataforma de manutenção preditiva da MaBiYama</p>
        </div>
        <label class="campo">E-mail
          <span class="login-entrada">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
            <input type="text" name="email" inputmode="email" placeholder="nome@mabiyama.com.br" autocomplete="username" spellcheck="false">
          </span>
        </label>
        <label class="campo">Senha
          <span class="login-entrada">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
            <input type="password" name="senha" id="login-senha" placeholder="••••••••" autocomplete="current-password">
            <button type="button" class="login-ver" id="login-ver" aria-label="Mostrar senha" aria-pressed="false" aria-controls="login-senha">
              <svg class="olho" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg class="olho-fechado" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>
            </button>
          </span>
        </label>
        <button class="botao primario" type="submit"><span>Entrar</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
        <p class="nota login-aviso">Protótipo: o acesso ainda não é verificado.</p>
      </form>
      <p class="login-credito">Desenvolvido por <b>Poli Júnior · Equipe 8</b> para <b>MaBiYama</b></p>
    </main>
  </div>`;
  }

  // ---------------------------------------------------------------- água (WebGL 1, um shader de tela cheia)
  const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res; uniform float u_t; uniform vec3 u_m; uniform vec3 u_c0, u_c1, u_c2;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 17.17)); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), u.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * ruido(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }
float voro(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float f1 = 8., f2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y)); vec2 h = h22(i + g);
    vec2 o = g + .5 + .38 * sin(t * (.6 + .5 * h) + 6.2831 * h) - f; float d = dot(o, o);
    if (d < f1){ f2 = f1; f1 = d; } else if (d < f2){ f2 = d; } }
  return sqrt(f2) - sqrt(f1); }
void main(){
  vec2 uv = gl_FragCoord.xy / u_res; float asp = u_res.x / u_res.y;
  vec2 p = vec2(uv.x * asp, uv.y), m = vec2(u_m.x * asp, u_m.y);
  vec2 dv = p - m; float d = length(dv);
  float rip = sin(d * 34. - u_t * 3.2) * exp(-d * 5.5) * u_m.z;   // ondulação em volta do mouse
  p += dv / (d + .001) * rip * .02;
  float t = u_t * .07;
  vec2 q = p * 1.5;
  vec2 w = vec2(fbm(q + vec2(t, -t * .7)), fbm(q + vec2(4.1 - t * .6, 1.3 + t * .4)));
  float campo = fbm(q * .9 + w * 1.7 + vec2(-t * .5, t * .3));
  float alto = smoothstep(-.1, 1.15, uv.y * .75 + uv.x * .45);       // mais claro no alto, à direita
  float k = clamp(alto * .62 + (campo - .5) * .55, 0., .66);
  vec3 cor = mix(u_c0, u_c1, k);
  float e = voro(p * 4. + w * 1.4, u_t * .3);                         // linhas de luz da água
  float linha = exp(-e * e / .0014) * .6 + exp(-e * e / .012) * .2;
  float foco = smoothstep(.38, .78, fbm(p * 1.3 + vec2(t * .5, -t * .4) + 7.));
  cor = mix(cor, u_c2, linha * foco * (.08 + .26 * alto));
  cor += u_c2 * max(rip, 0.) * .07;
  gl_FragColor = vec4(cor, 1.);
}`;

  function hexVec(nome) {
    const h = MB.css(nome).replace("#", "");
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255);
  }

  function criarAgua(canvas) {
    let gl = null;
    try { gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" }); } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const u = { res: U("u_res"), t: U("u_t"), m: U("u_m") };
    gl.uniform3fv(U("u_c0"), hexVec("--login-agua-0"));
    gl.uniform3fv(U("u_c1"), hexVec("--login-agua-1"));
    gl.uniform3fv(U("u_c2"), hexVec("--login-agua-2"));
    return {
      tamanho(w, h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(u.res, w, h); },
      desenhar(t, mx, my, forca) { gl.uniform1f(u.t, t); gl.uniform3f(u.m, mx, my, forca); gl.drawArrays(gl.TRIANGLES, 0, 3); },
      liberar() { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); },
    };
  }

  // ---------------------------------------------------------------- água na tela inteira, ondulação com o mouse, pausas
  function animar(raiz) {
    const canvas = raiz.querySelector(".login-agua");
    const reduzido = MB.movimentoReduzido();
    const celular = matchMedia("(max-width: 760px)").matches;
    const agua = criarAgua(canvas);
    if (!agua) raiz.classList.add("sem-webgl");
    let raf = null, ultimo = null, tempo = 0, fim = false, pronta = false;
    const mouse = { x: 0.7, y: 0.6, ax: 0.7, ay: 0.6, forca: 0 };

    function tamanho() {
      if (!agua) return;
      const s = Math.min(window.devicePixelRatio || 1, celular ? 0.75 : 1);   // água é suave: resolução de CSS basta
      agua.tamanho(Math.max(1, Math.round(raiz.clientWidth * s)), Math.max(1, Math.round(raiz.clientHeight * s)));
      if (reduzido) agua.desenhar(40, mouse.x, mouse.y, 0);
    }
    const ro = new ResizeObserver(tamanho);
    ro.observe(raiz);

    function passo(agora) {
      raf = null;
      if (fim) return;
      if (!document.body.contains(raiz)) { encerrar(); return; }
      if (document.hidden) return;                                  // volta no visibilitychange
      raf = requestAnimationFrame(passo);
      if (celular && ultimo != null && agora - ultimo < 31) return; // celular: 30 quadros/s
      const dt = ultimo == null ? 16 : Math.min(50, agora - ultimo);
      ultimo = agora; tempo += dt;
      mouse.ax += (mouse.x - mouse.ax) * 0.08; mouse.ay += (mouse.y - mouse.ay) * 0.08;
      mouse.forca *= 0.965;
      if (agua) {
        agua.desenhar(tempo / 1000, mouse.ax, mouse.ay, Math.min(1, mouse.forca));
        if (!pronta) { pronta = true; raiz.classList.add("agua-pronta"); }
      }
    }
    function seguir() { if (!raf && !fim && !reduzido) { ultimo = null; raf = requestAnimationFrame(passo); } }
    function visibilidade() { raiz.classList.toggle("pausado", document.hidden); if (!document.hidden) seguir(); }
    function mover(e) {
      const x = e.clientX / Math.max(1, raiz.clientWidth), y = 1 - e.clientY / Math.max(1, raiz.clientHeight);
      const dist = Math.hypot(x - mouse.x, y - mouse.y);
      mouse.x = x; mouse.y = y; mouse.forca = Math.min(1.2, mouse.forca + dist * 6);
    }
    function encerrar() {
      if (fim) return;
      fim = true;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      ro.disconnect();
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("hashchange", saiu);
      raiz.removeEventListener("pointermove", mover);
      if (agua) agua.liberar();
    }
    // o roteador troca o conteúdo no hashchange: ao sair do login, solta o WebGL e os ouvintes
    function saiu() { if (!document.body.contains(raiz)) encerrar(); }
    window.addEventListener("hashchange", saiu);

    if (reduzido) {
      raiz.classList.add("parado");
      tamanho();
      if (agua) raiz.classList.add("agua-pronta");
    } else {
      raiz.addEventListener("pointermove", mover);
      document.addEventListener("visibilitychange", visibilidade);
      seguir();
    }
    return encerrar;
  }

  // ---------------------------------------------------------------- planta da Início montada aqui, escondida
  // Depois da entrada do login, quando a página fica ociosa e ninguém digitou no último segundo, MB.prepararFabrica
  // monta a cena 3D da Início atrás do login (a montagem segura a página por uns décimos de segundo: por isso espera
  // uma pausa na digitação). Assim a transição do login não trava montando a planta.
  let ultimaTecla = 0;
  document.addEventListener("keydown", () => { ultimaTecla = performance.now(); }, true);
  function agendarPlanta(raiz) {
    if (!MB.prepararFabrica || !MB.temWebGL()) return;
    const ocioso = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 2500 }) : f => setTimeout(f, 300);
    const tentar = () => ocioso(() => {
      if (!document.body.contains(raiz)) return;
      if (performance.now() - ultimaTecla < 1000) { setTimeout(tentar, 700); return; }
      MB.prepararFabrica();
    });
    setTimeout(tentar, 1100);   // a entrada do login (logo, cartão, crédito) termina em ~1 s
  }

  // água e ondas reaproveitáveis por outras telas
  MB.criarAgua = criarAgua;
  MB.ondaPath = onda;

  MB.telaLogin = async function (el) {
    if (pararAnterior) pararAnterior();
    el.innerHTML = marcacao();
    const senha = document.getElementById("login-senha"), ver = document.getElementById("login-ver");
    ver.addEventListener("click", () => {
      const mostrar = senha.type === "password";
      senha.type = mostrar ? "text" : "password";
      ver.setAttribute("aria-pressed", String(mostrar));
      ver.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
    });
    document.getElementById("form-login").addEventListener("submit", e => {
      e.preventDefault();
      // a cada "Entrar": transição "Briefing da frota" (js/briefing.js); com movimento reduzido, troca direta
      if (MB.briefing && MB.briefing.deveTocar()) MB.briefing.iniciar(el.querySelector(".login"));
      else location.hash = "#/inicio";
    });
    pararAnterior = animar(el.querySelector(".login"));
    agendarPlanta(el.querySelector(".login"));
  };
})();
