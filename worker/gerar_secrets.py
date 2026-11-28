"""Gera e envia os secrets do Worker mabiyama-api (LOGINS, CHAVE_DADOS, SEGREDO_HMAC). Não imprime nenhum valor.

Uso (nesta pasta worker/, com o wrangler logado):
    python -I gerar_secrets.py

Lê senhas e chave de dados de C:\\projetos\\logins_mabiyama.txt (fora do repositório), calcula PBKDF2-SHA256 com sal
próprio por login e envia tudo com `wrangler secret bulk` a partir de um arquivo temporário, apagado logo depois.
Rodar de novo troca sais, hashes e o segredo do token (as sessões abertas caem).

Iterações: 10 mil, porque o plano grátis dá ~10 ms de CPU por requisição. Os hashes nunca saem do Cloudflare,
as senhas são aleatórias de 12 caracteres (~66 bits) e o Worker bloqueia após 5 erros seguidos.
"""
import base64
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path

ITERACOES = 10_000
ARQ_LOGINS = Path(r"C:\projetos\logins_mabiyama.txt")

linhas = ARQ_LOGINS.read_text(encoding="utf-8").splitlines()
chave = next(l.split(":", 1)[1].strip() for l in linhas if l.startswith("chave_de_dados:"))
senhas = dict(l.split(None, 1) for l in linhas if "@" in l and not l.startswith("#"))
assert len(senhas) == 4 and len(base64.b64decode(chave)) == 32

logins = {}
for usuario, senha in senhas.items():
    sal = os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", senha.strip().encode(), sal, ITERACOES, 32)
    logins[usuario.strip().lower()] = {"sal": base64.b64encode(sal).decode(), "hash": base64.b64encode(h).decode()}

segredos = {"LOGINS": json.dumps({"iteracoes": ITERACOES, "logins": logins}),
            "CHAVE_DADOS": chave,
            "SEGREDO_HMAC": base64.b64encode(os.urandom(32)).decode()}
fd, tmp = tempfile.mkstemp(suffix=".secrets.json")
try:
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(segredos, f)
    subprocess.run(["npx", "wrangler", "secret", "bulk", tmp], check=True, shell=os.name == "nt",
                   cwd=Path(__file__).parent, stdin=subprocess.DEVNULL)
finally:
    os.remove(tmp)
