"""Monta a versão online (GitHub Pages) da interface MaBiYama, só de leitura e com login.

Uso (com o app rodando em http://localhost:5000):
    C:\\projetos\\Treinamento-T2-MaBiYama-Equipe-08\\.venv\\Scripts\\python.exe exportar.py

O que faz:
1. Copia o front do app (interface/static) para esta pasta. Os caminhos "/static/..." viram "static/..." (o Pages
   serve o site em /mabiyama-demo/) e o index.html ganha shim.js (antes de tudo), demo.js (depois de tudo) e
   <meta name="robots" content="noindex">.
2. Chama no app todos os GET que o front usa e grava cada resposta em d/<nome>.txt, criptografada com AES-256-GCM
   (chave de dados aleatória; o nome do arquivo entra como dado associado). O conteúdo é base64(iv || cifra).
3. Gera logins.json: para cada login, sal próprio e a chave de dados embrulhada (AES-GCM) por uma chave derivada da
   senha com PBKDF2-SHA256 (310 mil iterações). Nunca a senha.

Senhas e chave de dados ficam em C:\\projetos\\logins_mabiyama.txt, FORA desta pasta (não vai para o git). Se o
arquivo já existe, ele é reaproveitado (mesmas senhas); apague-o para gerar senhas novas.
"""
import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

AQUI = Path(__file__).resolve().parent
APP = Path(r"C:\projetos\Treinamento-T2-MaBiYama-Equipe-08\interface")
# de onde vem o front: --front <pasta interface> (ex.: extraída de um commit com git archive); padrão = repo do app
FRONT = Path(sys.argv[sys.argv.index("--front") + 1]) if "--front" in sys.argv else APP
URL_APP = "http://localhost:5000"
ARQ_LOGINS = Path(r"C:\projetos\logins_mabiyama.txt")
USUARIOS = ["maria@mabiyama.com.br", "beatriz@mabiyama.com.br", "lucas@mabiyama.com.br", "teste@mabiyama.com.br"]
ITERACOES = 310_000
# sem caracteres ambíguos (0/O/o, 1/l/I, 5/S, 2/Z, 8/B, u/v)
ALFABETO = "ACDEFGHJKMNPQRTWXYabcdefghijkmnpqrstwxyz34679"
LIMITE_BYTES, LIMITE_SEG = 150 * 1024 * 1024, 20 * 60


# ---------------------------------------------------------------- 1. front
def copiar_front():
    destino = AQUI / "static"
    if destino.exists():
        shutil.rmtree(destino)
    shutil.copytree(FRONT / "static", destino, ignore=shutil.ignore_patterns("index.html"))
    # mínimo nos JS do app: caminhos absolutos /static/ -> relativos ao index.html
    for rel in ("js/login.js", "js/tutorial.js"):
        arq = destino / rel
        arq.write_text(arq.read_text(encoding="utf-8").replace('"/static/', '"static/').replace("`/static/", "`static/"),
                       encoding="utf-8")
    for arq in ("shim.js", "demo.js"):
        shutil.copy2(AQUI / arq, destino / "js" / arq)

    html = (FRONT / "static" / "index.html").read_text(encoding="utf-8")
    html = html.replace("/static/", "./static/")   # import map exige "./"
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex, nofollow">', 1)
    html = html.replace('<script src="./static/js/base.js"></script>',
                        '<script src="./static/js/shim.js"></script>\n<script src="./static/js/base.js"></script>', 1)
    html = html.replace('<script src="./static/js/app.js"></script>',
                        '<script src="./static/js/app.js"></script>\n<script src="./static/js/demo.js"></script>', 1)
    # versão nos links (o Pages guarda cache por 10 min): hash do conteúdo de js/ e css/
    h = hashlib.sha1()
    for pasta in ("js", "css"):
        for arq in sorted((destino / pasta).glob("*.*")):
            h.update(arq.name.encode() + arq.read_bytes())
    v = h.hexdigest()[:10]
    html = re.sub(r'(static/(?:js|css)/[\w.-]+\.(?:js|css))"', rf'\1?v={v}"', html)
    assert html.count("shim.js") == 1 and html.count("demo.js") == 1 and "noindex" in html
    (AQUI / "index.html").write_text(html, encoding="utf-8")
    (AQUI / ".nojekyll").write_text("", encoding="utf-8")


# ---------------------------------------------------------------- 2. dados
def nome_arquivo(url):
    """/api/dados/maquinas/M001 -> api/dados/maquinas/M001.txt; /api/diagnostico?fonte=padrao ->
    api/diagnostico__fonte_padrao.txt (mesma regra do shim.js)."""
    caminho, _, q = url.partition("?")
    return caminho.lstrip("/") + ("__" + re.sub(r"[^A-Za-z0-9_-]", "_", q) if q else "") + ".txt"


def get(url):
    with urllib.request.urlopen(URL_APP + url, timeout=600) as r:
        if r.status != 200:
            raise RuntimeError(f"{url}: HTTP {r.status}")
        corpo = r.read()
    json.loads(corpo)   # tem de ser JSON
    return corpo


def cifrar(aes, nome, dados):
    iv = os.urandom(12)
    return base64.b64encode(iv + aes.encrypt(iv, dados, nome.encode())).decode() + "\n"


def exportar_dados(chave):
    aes = AESGCM(chave)
    pasta = AQUI / "d"
    if pasta.exists():
        shutil.rmtree(pasta)
    resumo = json.loads(get("/api/dados/resumo"))
    urls = ["/api/info", "/api/status", "/api/config", "/api/premissas", "/api/nomes-pecas", "/api/guias",
            "/api/diagnostico?fonte=padrao", "/api/diagnostico?fonte=upload",
            "/api/dados/resumo", "/api/dados/pecas", "/api/dados/historico", "/api/dados/simulacao"]
    urls += [f"/api/dados/maquinas/{urllib.parse.quote(m['id'])}" for m in resumo["maquinas"]]
    inicio, total, nomes = time.time(), 0, []
    for url in urls:
        nome = nome_arquivo(url)
        texto = cifrar(aes, nome, get(url))
        arq = pasta / nome
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(texto, encoding="ascii")
        total += len(texto)
        nomes.append(nome)
        if total > LIMITE_BYTES or time.time() - inicio > LIMITE_SEG:
            raise SystemExit("Passou de 150 MB ou 20 min: reduzir o export.")
    # índice (também criptografado): o shim só busca arquivos que existem, sem 404 no console
    texto = cifrar(aes, "indice.txt", json.dumps(nomes).encode())
    (pasta / "indice.txt").write_text(texto, encoding="ascii")
    total += len(texto)
    return resumo, len(nomes), total, time.time() - inicio


# ---------------------------------------------------------------- 3. logins
def ler_ou_criar_segredos():
    if ARQ_LOGINS.exists():
        linhas = ARQ_LOGINS.read_text(encoding="utf-8").splitlines()
        chave = next(l.split(":", 1)[1].strip() for l in linhas if l.startswith("chave_de_dados:"))
        senhas = dict(l.split(None, 1) for l in linhas if "@" in l and not l.startswith("#"))
        if sorted(senhas) == sorted(USUARIOS):
            return base64.b64decode(chave), {u: s.strip() for u, s in senhas.items()}
    chave = AESGCM.generate_key(bit_length=256)
    senhas = {u: "".join(secrets.choice(ALFABETO) for _ in range(12)) for u in USUARIOS}
    texto = ["# Logins da versão online MaBiYama (https://rodbalaro.github.io/mabiyama-demo/).",
             "# NÃO versionar, NÃO copiar para mabiyama-pages. O e-mail não diferencia maiúsculas.", ""]
    texto += [f"{u}  {s}" for u, s in senhas.items()]
    texto += ["", "# chave que abre os dados (só para o exportar.py reaproveitar; não distribuir)",
              f"chave_de_dados: {base64.b64encode(chave).decode()}", ""]
    ARQ_LOGINS.write_text("\n".join(texto), encoding="utf-8")
    return chave, senhas


def gerar_logins(chave, senhas):
    logins = []
    for usuario, senha in senhas.items():
        sal = os.urandom(16)
        kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sal, iterations=ITERACOES)
        kek = AESGCM(kdf.derive(senha.encode()))
        iv = os.urandom(12)
        embrulhada = iv + kek.encrypt(iv, chave, usuario.encode())
        logins.append({"usuario": usuario, "sal": base64.b64encode(sal).decode(),
                       "chave": base64.b64encode(embrulhada).decode()})
    (AQUI / "logins.json").write_text(json.dumps({"iteracoes": ITERACOES, "logins": logins}, indent=1) + "\n",
                                      encoding="utf-8")


if __name__ == "__main__":
    if ARQ_LOGINS.resolve().is_relative_to(AQUI):
        sys.exit("O arquivo de logins não pode ficar dentro de mabiyama-pages.")
    copiar_front()
    if "--so-front" in sys.argv:
        sys.exit(f"Front copiado de {FRONT}.")
    chave, senhas = ler_ou_criar_segredos()
    gerar_logins(chave, senhas)
    resumo, n, total, seg = exportar_dados(chave)
    print(f"Dia exportado: {resumo['hoje']} · {n} respostas · {total / 1048576:.2f} MB de dados · {seg:.1f} s")
