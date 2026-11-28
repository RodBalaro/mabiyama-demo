/* mabiyama-api: backend de login da versão online MaBiYama (GitHub Pages).
   POST /login   {email, senha} -> {ok, token, chave, expira}   token HMAC-SHA256 válido por 8 h
   GET  /sessao  Authorization: Bearer <token> -> {ok, usuario, expira}
   5 senhas erradas seguidas (por e-mail ou por IP) bloqueiam por 1 minuto (KV).
   Senha errada e bloqueio respondem 200 com ok:false (sem "erro" de rede no console do navegador).
   CORS só para a origem do Pages. Hashes, chave dos dados e segredo do HMAC vêm de secrets. */
const SESSAO_SEG = 8 * 3600;
const MAX_ERROS = 5;
const BLOQUEIO_SEG = 60;
const TTL_CONTADOR = 15 * 60;

const te = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = u => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = s => deB64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

function cabecalhos(env, origem) {
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Origin",
    "X-Content-Type-Options": "nosniff" };
  if (origem === env.ORIGEM) {
    h["Access-Control-Allow-Origin"] = env.ORIGEM;
    h["Access-Control-Allow-Methods"] = "POST, GET, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}
const json = (env, origem, status, corpo, extra = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cabecalhos(env, origem), ...extra } });

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

async function pbkdf2(senha, sal, iteracoes) {
  const base = await crypto.subtle.importKey("raw", te.encode(senha), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes }, base, 256));
}

async function chaveHmac(env) {
  return crypto.subtle.importKey("raw", te.encode(env.SEGREDO_HMAC), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function assinar(env, dados) {
  const corpo = b64url(te.encode(JSON.stringify(dados)));
  const sig = await crypto.subtle.sign("HMAC", await chaveHmac(env), te.encode(corpo));
  return corpo + "." + b64url(sig);
}
async function conferir(env, token) {
  const [corpo, sig] = String(token || "").split(".");
  if (!corpo || !sig) return null;
  let ok = false;
  try { ok = await crypto.subtle.verify("HMAC", await chaveHmac(env), deB64url(sig), te.encode(corpo)); } catch (e) { return null; }
  if (!ok) return null;
  const d = JSON.parse(new TextDecoder().decode(deB64url(corpo)));
  return d.exp > Date.now() / 1000 ? d : null;
}

// ---------------------------------------------------------------- tentativas (KV + memória do isolate)
const memoria = new Map();
async function lerEstado(env, k) {
  const m = memoria.get(k);
  let v = null;
  try { v = await env.RL.get(k, "json"); } catch (e) { /* KV fora: fica a memória */ }
  if (!v) return m || { n: 0, ate: 0 };
  if (m && (m.ate > v.ate || (m.ate === v.ate && m.n > v.n))) return m;
  return v;
}
async function gravarEstado(env, k, v) {
  memoria.set(k, v);
  try { await env.RL.put(k, JSON.stringify(v), { expirationTtl: TTL_CONTADOR }); } catch (e) { /* limite do KV: fica a memória */ }
}
async function limparEstado(env, k) {
  memoria.delete(k);
  try { await env.RL.delete(k); } catch (e) { /* nada */ }
}

async function login(req, env, origem) {
  let corpo;
  try { corpo = await req.json(); } catch (e) { return json(env, origem, 400, { ok: false, erro: "Requisição inválida." }); }
  const email = String(corpo.email || "").trim().toLowerCase().slice(0, 200);
  const senha = String(corpo.senha || "").slice(0, 200);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const chaves = ["u:" + email, "ip:" + ip];
  const agora = Date.now();
  const estados = await Promise.all(chaves.map(k => lerEstado(env, k)));
  const ate = Math.max(...estados.map(e => e.ate || 0));
  if (ate > agora) {
    const seg = Math.ceil((ate - agora) / 1000);
    return json(env, origem, 200, { ok: false, bloqueado: true, segundos: seg,
      erro: `Muitas tentativas erradas. Tente de novo em ${seg} s.` }, { "Retry-After": String(seg) });
  }

  const cfg = JSON.parse(env.LOGINS);
  const item = cfg.logins[email];
  // mesmo custo com ou sem e-mail cadastrado
  const h = await pbkdf2(senha, item ? deB64(item.sal) : new Uint8Array(16), cfg.iteracoes);
  if (item && iguais(h, deB64(item.hash))) {
    await Promise.all(chaves.map(k => limparEstado(env, k)));
    const exp = Math.floor(agora / 1000) + SESSAO_SEG;
    const token = await assinar(env, { u: email, exp });
    return json(env, origem, 200, { ok: true, token, chave: env.CHAVE_DADOS, expira: exp });
  }

  let bloqueou = false;
  await Promise.all(chaves.map((k, i) => {
    const n = (estados[i].n || 0) + 1;
    if (n >= MAX_ERROS) { bloqueou = true; return gravarEstado(env, k, { n: 0, ate: agora + BLOQUEIO_SEG * 1000 }); }
    return gravarEstado(env, k, { n, ate: 0 });
  }));
  if (bloqueou) return json(env, origem, 200, { ok: false, bloqueado: true, segundos: BLOQUEIO_SEG,
    erro: `Muitas tentativas erradas. Tente de novo em ${BLOQUEIO_SEG} s.` }, { "Retry-After": String(BLOQUEIO_SEG) });
  return json(env, origem, 200, { ok: false, erro: "Usuário ou senha inválidos" });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origem = req.headers.get("Origin");
    // navegador de outra origem: recusa (sem cabeçalho CORS, o navegador também bloqueia a leitura)
    if (origem && origem !== env.ORIGEM) return json(env, origem, 403, { ok: false, erro: "Origem não permitida." });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(env, origem) });
    try {
      if (url.pathname === "/login" && req.method === "POST") return await login(req, env, origem);
      if (url.pathname === "/sessao" && req.method === "GET") {
        const d = await conferir(env, (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
        return d ? json(env, origem, 200, { ok: true, usuario: d.u, expira: d.exp })
                 : json(env, origem, 401, { ok: false, erro: "Sessão expirada." });
      }
      return json(env, origem, 404, { ok: false, erro: "Não encontrado." });
    } catch (e) {
      return json(env, origem, 500, { ok: false, erro: "Erro no servidor de login." });
    }
  },
};
