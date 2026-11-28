/* Versão online (GitHub Pages): carregado antes de todos os scripts do app.
   - Intercepta fetch("/api/...") e devolve o JSON exportado por exportar.py (d/<nome>.txt), descriptografado na hora
     com AES-GCM (WebCrypto) e a chave de dados que o login (Worker mabiyama-api) guarda em sessionStorage.
   - Sem login, só a tela de login abre: qualquer outra rota volta para #/login.
   - POST: /api/config (limiares) fica só nesta aba (sessionStorage); o resto responde com o aviso da demonstração. */
(function () {
  const AVISO = "Versão online de demonstração: dados até 29/09/2023. Envio de bases só na versão instalada na fábrica.";
  const SS_CHAVE = "mb-demo-chave", SS_CONFIG = "mb-demo-config";
  const fetchOriginal = window.fetch.bind(window);
  const te = new TextEncoder();
  const deB64 = s => Uint8Array.from(atob(s.trim()), c => c.charCodeAt(0));
  const paraB64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));

  const ler = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const aberto = () => !!ler(SS_CHAVE);
  let chave = null, indice = null;

  async function chaveDados() {
    if (!chave) {
      const raw = ler(SS_CHAVE);
      if (!raw) return null;
      chave = crypto.subtle.importKey("raw", deB64(raw), "AES-GCM", false, ["decrypt"]);
    }
    return chave;
  }
  async function abrir(nome, k) {
    const r = await fetchOriginal(`d/${nome}`, { cache: "no-cache" });
    const b = deB64(await r.text());
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: te.encode(nome) }, k, b.slice(12));
  }
  async function nomesExportados(k) {
    if (!indice) indice = abrir("indice.txt", k).then(b => new Set(JSON.parse(new TextDecoder().decode(b))));
    return indice;
  }
  // mesma regra de exportar.py (nome_arquivo)
  function nomeArquivo(url) {
    const [caminho, q] = url.split("?");
    return caminho.replace(/^\//, "") + (q ? "__" + q.replace(/[^A-Za-z0-9_-]/g, "_") : "") + ".txt";
  }
  const resposta = (status, corpo) => new Response(typeof corpo === "string" || corpo instanceof ArrayBuffer ? corpo : JSON.stringify(corpo),
    { status, headers: { "Content-Type": "application/json" } });

  async function api(url, opcoes) {
    const metodo = String((opcoes && opcoes.method) || "GET").toUpperCase();
    const caminho = url.split("?")[0];
    if (metodo !== "GET") {
      if (caminho === "/api/config" && aberto()) {
        try { sessionStorage.setItem(SS_CONFIG, String(opcoes.body || "{}")); } catch (e) { /* sem armazenamento */ }
        return resposta(200, { ok: true });
      }
      return resposta(403, { ok: false, erro: AVISO, erros: [AVISO] });
    }
    const k = await chaveDados();
    if (!k) return resposta(401, { ok: false, erro: "Faça login para ver os dados." });
    if (caminho === "/api/config" && ler(SS_CONFIG)) return resposta(200, ler(SS_CONFIG));
    const nome = nomeArquivo(url);
    try {
      if (!(await nomesExportados(k)).has(nome)) return resposta(404, { ok: false, erro: "Arquivo de resultados não encontrado (404)." });
      return resposta(200, await abrir(nome, k));
    } catch (e) {
      return resposta(500, { ok: false, erro: "Não foi possível abrir os dados (faça login de novo)." });
    }
  }

  window.fetch = function (entrada, opcoes) {
    if (typeof entrada === "string" && entrada.startsWith("/api/")) return api(entrada, opcoes);
    return fetchOriginal(entrada, opcoes);
  };

  // ---------------------------------------------------------------- login (backend: Cloudflare Worker mabiyama-api)
  // o Worker confere a senha (hash PBKDF2 em secret), controla as tentativas e devolve a chave dos dados e um token
  // de sessão assinado (8 h). A chave fica só nesta aba (sessionStorage) e some ao sair ou quando o token vence.
  const API_LOGIN = "https://mabiyama-api.rodrigo-balaro.workers.dev";
  const SS_TOKEN = "mb-demo-token", SS_EXPIRA = "mb-demo-expira";
  async function entrar(usuario, senha) {
    usuario = String(usuario || "").trim().toLowerCase();
    let r, d;
    try {
      r = await fetchOriginal(API_LOGIN + "/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: usuario, senha: String(senha || "") }), cache: "no-store" });
      d = await r.json();
    } catch (e) {
      return { ok: false, erro: "Não foi possível falar com o servidor de login. Verifique a internet e tente de novo." };
    }
    if (!r.ok || !d.ok || !d.chave) return { ok: false, erro: d.erro || "Usuário ou senha inválidos" };
    try {
      sessionStorage.setItem(SS_CHAVE, d.chave);
      sessionStorage.setItem(SS_TOKEN, d.token);
      sessionStorage.setItem(SS_EXPIRA, String(d.expira));
    } catch (e) {
      return { ok: false, erro: "O navegador bloqueou o armazenamento da sessão." };
    }
    chave = null; indice = null;
    return { ok: true };
  }
  function sair() {
    try { [SS_CHAVE, SS_CONFIG, SS_TOKEN, SS_EXPIRA].forEach(k => sessionStorage.removeItem(k)); } catch (e) { /* nada */ }
    chave = null; indice = null;
  }

  // ---------------------------------------------------------------- rotas protegidas
  if (aberto() && !(Number(ler(SS_EXPIRA)) > Date.now() / 1000)) sair();
  const rota = () => (location.hash.replace(/^#\/?/, "") || "login").split("/")[0];
  if (!aberto() && rota() !== "login") history.replaceState(null, "", location.pathname + location.search + "#/login");
  // registrado antes do roteador do app (app.js): barra a troca de tela sem login; "Sair" (#/login) apaga a chave
  window.addEventListener("hashchange", e => {
    if (!aberto() && rota() !== "login") { e.stopImmediatePropagation(); location.replace("#/login"); return; }
    if (aberto() && rota() === "login") { e.stopImmediatePropagation(); sair(); location.reload(); }
  });

  window.MBDemo = { AVISO, aberto, entrar, sair };
})();
