#!/usr/bin/env python3
"""Servidor local do deCloud.

- Serve a interface (pasta app/) em http://localhost:4531.
- Liga o rclone em modo controle remoto (rcd) só em 127.0.0.1, com usuário e senha
  sorteados a cada vez, e repassa para ele os comandos da interface e do MCP.
- Guarda fixados, recentes e sincronizações salvas em dados/decloud.json.
Nada sai da máquina além do que o próprio rclone manda para as nuvens.
"""
import atexit
import datetime
import http.server
import json
import os
import secrets
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import base64
import mimetypes
import re

ROOT = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.join(ROOT, "app")
DATA_DIR = os.environ.get("DECLOUD_DADOS") or os.path.join(ROOT, "dados")
DATA_FILE = os.path.join(DATA_DIR, "decloud.json")
PORT = int(os.environ.get("PORT", "4531"))
RC_PORT = int(os.environ.get("DECLOUD_RC_PORTA", str(PORT + 1)))
WINDOWS = os.name == "nt"


def achar_rclone():
    """RCLONE do ambiente, depois ~/.local/bin, rclone(.exe) ao lado deste arquivo e, por fim, o PATH."""
    if os.environ.get("RCLONE"):
        return os.environ["RCLONE"]
    exe = "rclone.exe" if WINDOWS else "rclone"
    for c in (os.path.expanduser(f"~/.local/bin/{exe}"), os.path.join(ROOT, exe)):
        if os.path.exists(c):
            return c
    return shutil.which("rclone") or os.path.expanduser(f"~/.local/bin/{exe}")


RCLONE = achar_rclone()
HOME = os.path.expanduser("~")
LOCAL = "local"  # nome da "conta" do próprio computador
ROTULO_LOCAL = "Este computador" if WINDOWS else "Este Mac"


def rel_local(absoluto):
    """Caminho absoluto do computador -> caminho do deCloud (barras '/', sem barra no começo).
    Mac: /Users/x -> Users/x. Windows: C:\\Users\\x -> C:/Users/x."""
    return absoluto.replace("\\", "/").lstrip("/")


def abs_local(caminho):
    """Caminho do deCloud -> caminho absoluto do computador."""
    caminho = caminho.strip("/")
    if WINDOWS:
        if re.fullmatch(r"[A-Za-z]:", caminho):
            caminho += "/"
        return os.path.normpath(caminho)
    return "/" + caminho


def fs_rem(conta, caminho):
    """(fs, remote) para o rclone. No Windows a conta local começa no disco: C:/Users -> ('C:/', 'Users')."""
    caminho = (caminho or "").strip("/")
    if conta != LOCAL:
        return f"{conta}:", caminho
    if WINDOWS:
        disco, _, resto = caminho.partition("/")
        return disco + "/", resto
    return "/", caminho


def fs_cheio(conta, caminho):
    fs, rem = fs_rem(conta, caminho)
    return fs + rem


def discos():
    """Raiz da conta local no Windows: os discos que existem."""
    agora = datetime.datetime.now().strftime("%Y-%m-%dT%H:%M:%S")
    return [{"Path": f"{l}:", "Name": f"{l}:", "IsDir": True, "Size": -1, "ModTime": agora, "MimeType": "inode/directory"}
            for l in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" if os.path.exists(f"{l}:\\")]

RC_USER = "decloud"
RC_PASS = secrets.token_urlsafe(24)
RC_URL = f"http://127.0.0.1:{RC_PORT}/"
rclone_proc = None
lock = threading.Lock()

# Comandos do rclone que a interface e o MCP podem pedir. O resto fica de fora
# (config/dump, por exemplo, devolveria os tokens das contas).
PERMITIDOS = {
    "operations/list", "operations/stat", "operations/about", "operations/mkdir",
    "operations/copyfile", "operations/movefile", "operations/publiclink",
    "operations/deletefile", "operations/purge", "operations/check", "operations/size",
    "sync/copy", "sync/move", "sync/sync",
    "job/status", "job/list", "job/stop", "core/stats", "core/transferred",
    "config/listremotes", "config/providers", "core/version",
}

PADRAO = {
    "rev": 0,
    "fixados": [
        {"id": "fx-denoise", "nome": "deNoise", "conta": LOCAL,
         "caminho": rel_local(os.path.join(HOME, "deNoise"))},
        {"id": "fx-downloads", "nome": "Downloads", "conta": LOCAL,
         "caminho": rel_local(os.path.join(HOME, "Downloads"))},
    ],
    "recentes": [],
    "sincronizacoes": [],
    "apelidos": {},
}


# ---------------------------------------------------------------- dados locais

def ler_dados():
    if not os.path.exists(DATA_FILE):
        return json.loads(json.dumps(PADRAO))
    with open(DATA_FILE, encoding="utf-8") as f:
        doc = json.load(f)
    for k, v in PADRAO.items():
        doc.setdefault(k, json.loads(json.dumps(v)))
    return doc


def gravar_dados(doc):
    os.makedirs(DATA_DIR, exist_ok=True)
    hoje = datetime.date.today().isoformat()
    backup = os.path.join(DATA_DIR, "backups", f"decloud-{hoje}.json")
    if os.path.exists(DATA_FILE) and not os.path.exists(backup):
        os.makedirs(os.path.dirname(backup), exist_ok=True)
        shutil.copy2(DATA_FILE, backup)
    doc["rev"] = int(doc.get("rev", 0)) + 1
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    os.replace(tmp, DATA_FILE)
    return doc


# ---------------------------------------------------------------- rclone

def ligar_rclone():
    global rclone_proc
    if not os.path.exists(RCLONE):
        print(f"rclone não encontrado em {RCLONE}", file=sys.stderr)
        return
    os.makedirs(DATA_DIR, exist_ok=True)
    log = open(os.path.join(DATA_DIR, "rclone.log"), "a")
    rclone_proc = subprocess.Popen(
        [RCLONE, "rcd", "--rc-addr", f"127.0.0.1:{RC_PORT}", "--rc-user", RC_USER, "--rc-pass", RC_PASS,
         "--rc-serve", "--rc-job-expire-duration", "12h",
         "--transfers", "6", "--checkers", "12", "--retries", "5", "--low-level-retries", "10",
         "--multi-thread-streams", "6", "--drive-chunk-size", "64M",
         "--log-level", "NOTICE"],
        stdout=log, stderr=log,
        **({"creationflags": subprocess.CREATE_NO_WINDOW} if WINDOWS else {"start_new_session": True}))
    for _ in range(50):
        try:
            rc("core/version", {})
            return
        except Exception:  # noqa: BLE001
            time.sleep(0.1)


def desligar_rclone():
    if rclone_proc and rclone_proc.poll() is None:
        rclone_proc.terminate()


def _auth():
    return "Basic " + base64.b64encode(f"{RC_USER}:{RC_PASS}".encode()).decode()


def rc(cmd, params, timeout=600):
    req = urllib.request.Request(RC_URL + cmd, data=json.dumps(params).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "Authorization": _auth()})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            corpo = json.load(e)
            raise RuntimeError(corpo.get("error") or str(e)) from None
        except (ValueError, json.JSONDecodeError):
            raise RuntimeError(str(e)) from None


def contas():
    lista = [{"nome": LOCAL, "tipo": "local", "rotulo": ROTULO_LOCAL}]
    try:
        cfg = subprocess.run([RCLONE, "config", "dump"], capture_output=True, text=True, timeout=10)
        dump = json.loads(cfg.stdout or "{}")
    except Exception:  # noqa: BLE001
        dump = {}
    apelidos = ler_dados().get("apelidos", {})
    for nome, opcoes in sorted(dump.items()):
        lista.append({"nome": nome, "tipo": opcoes.get("type", "?"), "rotulo": apelidos.get(nome) or nome,
                      "incompleta": opcoes.get("type") in OAUTH and not opcoes.get("token")})
    return lista


# ---------------------------------------------------------------- transferências

# Cada operação longa vira um job assíncrono do rclone num grupo próprio, para
# acompanhar progresso, velocidade e erro de cada uma.
transferencias = []  # [{id, jobid, grupo, tipo, origem, destino, criado}]


def iniciar_job(tipo, cmd, params, origem, destino):
    tid = uuid.uuid4().hex[:8]
    grupo = f"t-{tid}"
    resp = rc(cmd, {**params, "_async": True, "_group": grupo})
    item = {"id": tid, "jobid": resp["jobid"], "grupo": grupo, "tipo": tipo,
            "origem": origem, "destino": destino, "criado": time.time()}
    with lock:
        transferencias.insert(0, item)
        del transferencias[200:]
    return item


def estado_transferencias():
    saida = []
    with lock:
        itens = list(transferencias)
    for t in itens:
        info = dict(t)
        try:
            st = rc("job/status", {"jobid": t["jobid"]}, timeout=5)
        except Exception as e:  # noqa: BLE001
            st = {"finished": True, "success": False, "error": str(e)}
        info.update({"terminou": st.get("finished"), "sucesso": st.get("success"),
                     "erro": st.get("error") or "", "duracao": st.get("duration")})
        try:
            s = rc("core/stats", {"group": t["grupo"]}, timeout=5)
            info.update({"bytes": s.get("bytes", 0), "total": s.get("totalBytes", 0),
                         "velocidade": s.get("speed", 0), "eta": s.get("eta"),
                         "arquivos": s.get("transfers", 0), "arquivos_total": s.get("totalTransfers", 0),
                         "erros": s.get("errors", 0), "ultimo_erro": s.get("lastError", ""),
                         "agora": [{"nome": x.get("name"), "pct": x.get("percentage", 0),
                                    "velocidade": x.get("speed", 0)} for x in (s.get("transferring") or [])][:5]})
        except Exception:  # noqa: BLE001
            pass
        if info.get("terminou") and not info.get("sucesso") and info.get("erro") == "" and info.get("ultimo_erro"):
            info["erro"] = info["ultimo_erro"]
        saida.append(info)
    return saida


def limpar_concluidas():
    with lock:
        ativos = []
        for t in transferencias:
            try:
                if not rc("job/status", {"jobid": t["jobid"]}, timeout=5).get("finished"):
                    ativos.append(t)
            except Exception:  # noqa: BLE001
                pass
        transferencias[:] = ativos


# ---------------------------------------------------------------- operações de alto nível

def juntar(caminho, nome):
    return f"{caminho.rstrip('/')}/{nome}".lstrip("/") if caminho else nome


def copiar_ou_mover(itens, destino, mover=False):
    """itens: [{conta, caminho, pasta}]; destino: {conta, caminho} (pasta)."""
    criados = []
    for it in itens:
        nome = it["caminho"].rstrip("/").split("/")[-1]
        alvo = juntar(destino.get("caminho", ""), nome)
        origem = f"{it['conta']}:{it['caminho']}"
        dest_txt = f"{destino['conta']}:{alvo}"
        if it.get("pasta"):
            cmd = "sync/move" if mover else "sync/copy"
            params = {"srcFs": fs_cheio(it["conta"], it["caminho"]), "dstFs": fs_cheio(destino["conta"], alvo),
                      "createEmptySrcDirs": True}
            if mover:
                params["deleteEmptySrcDirs"] = True
        else:
            cmd = "operations/movefile" if mover else "operations/copyfile"
            sfs, srem = fs_rem(it["conta"], it["caminho"])
            dfs, drem = fs_rem(destino["conta"], alvo)
            params = {"srcFs": sfs, "srcRemote": srem, "dstFs": dfs, "dstRemote": drem}
        criados.append(iniciar_job("mover" if mover else "copiar", cmd, params, origem, dest_txt))
    return criados


def apagar(itens):
    """Arquivo do computador vai para a Lixeira do Finder ou do Windows (dá para desfazer).
    Na nuvem, o rclone apaga pelo serviço: Drive, Dropbox, OneDrive e Box mandam para a lixeira deles."""
    feitos = []
    for it in itens:
        if it["conta"] == LOCAL:
            alvo = abs_local(it["caminho"])
            if WINDOWS:
                metodo = "DeleteDirectory" if os.path.isdir(alvo) else "DeleteFile"
                script = ("Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::"
                          f"{metodo}($env:DECLOUD_ALVO, 'OnlyErrorDialogs', 'SendToRecycleBin')")
                r = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True,
                                   env={**os.environ, "DECLOUD_ALVO": alvo}, creationflags=subprocess.CREATE_NO_WINDOW)
            else:
                script = f'tell application "Finder" to delete (POSIX file {json.dumps(alvo)} as alias)'
                r = subprocess.run(["osascript", "-e", script], capture_output=True, text=True)
            if r.returncode != 0:
                raise RuntimeError(f"Não consegui mandar {alvo} para a Lixeira: {r.stderr.strip()}")
        elif it.get("pasta"):
            fs, rem = fs_rem(it["conta"], it["caminho"])
            rc("operations/purge", {"fs": fs, "remote": rem})
        else:
            fs, rem = fs_rem(it["conta"], it["caminho"])
            rc("operations/deletefile", {"fs": fs, "remote": rem})
        feitos.append(it["caminho"])
    return feitos


def renomear(conta, caminho, novo_nome, pasta):
    pai = caminho.rstrip("/").rsplit("/", 1)[0] if "/" in caminho.rstrip("/") else ""
    alvo = juntar(pai, novo_nome)
    if pasta:
        if conta == LOCAL:
            os.rename(abs_local(caminho), abs_local(alvo))
        else:
            rc("sync/move", {"srcFs": fs_cheio(conta, caminho), "dstFs": fs_cheio(conta, alvo),
                             "deleteEmptySrcDirs": True, "createEmptySrcDirs": True})
    else:
        sfs, srem = fs_rem(conta, caminho)
        dfs, drem = fs_rem(conta, alvo)
        rc("operations/movefile", {"srcFs": sfs, "srcRemote": srem, "dstFs": dfs, "dstRemote": drem})
    return alvo


def buscar(conta, caminho, texto, profundidade=6, limite=300):
    """Busca por nome (sem diferenciar maiúsculas nem acentos) dentro de uma pasta, até `profundidade` níveis."""
    resp = rc("operations/list", {
        "fs": fs_cheio(conta, caminho), "remote": "",
        "opt": {"recurse": True, "noModTime": False, "noMimeType": True},
        "_config": {"MaxDepth": int(profundidade)},
    })
    alvo = sem_acento(texto)
    itens = [it for it in resp.get("list") or [] if alvo in sem_acento(it["Name"])]
    for it in itens:
        it["Path"] = juntar(caminho, it["Path"])
    return itens[:limite]


def sem_acento(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s.casefold()) if unicodedata.category(c) != "Mn")


def comparar(origem, destino):
    """Compara duas pastas sem mudar nada (para a tela Sincronizar e o MCP)."""
    resp = rc("operations/check", {
        "srcFs": fs_cheio(origem["conta"], origem.get("caminho", "")),
        "dstFs": fs_cheio(destino["conta"], destino.get("caminho", "")),
        "combined": True, "oneWay": False,
    })
    linhas = resp.get("combined") or []
    grupos = {"=": "iguais", "-": "so_origem", "+": "so_destino", "*": "diferentes", "!": "erro"}
    out = {v: [] for v in grupos.values()}
    for l in linhas:
        if len(l) > 2:
            out[grupos.get(l[0], "erro")].append(l[2:])
    out["ok"] = resp.get("success", False)
    return out


def sincronizar(origem, destino, modo):
    """modo: copiar (só manda o que é novo ou mudou, não apaga nada) ou espelhar (destino fica idêntico,
    apaga o que sobra lá)."""
    cmd = {"copiar": "sync/copy", "espelhar": "sync/sync"}[modo]
    params = {"srcFs": fs_cheio(origem["conta"], origem.get("caminho", "")),
              "dstFs": fs_cheio(destino["conta"], destino.get("caminho", "")),
              "createEmptySrcDirs": True}
    return iniciar_job(f"sincronizar ({modo})", cmd, params,
                       f"{origem['conta']}:{origem.get('caminho', '')}",
                       f"{destino['conta']}:{destino.get('caminho', '')}")


# ---------------------------------------------------------------- conectar contas

conexoes = {}  # id -> {status, log, nome}
OAUTH = {"drive", "onedrive", "dropbox", "box", "pcloud", "yandex", "zoho", "jottacloud", "hidrive"}


def tem_token(nome):
    r = subprocess.run([RCLONE, "config", "dump"], capture_output=True, text=True)
    try:
        return bool(json.loads(r.stdout or "{}").get(nome, {}).get("token"))
    except json.JSONDecodeError:
        return False


def conectar_conta(nome, tipo, params):
    cid = uuid.uuid4().hex[:8]
    args = [RCLONE, "config", "create", nome, tipo]
    for k, v in (params or {}).items():
        if v not in (None, ""):
            args.append(f"{k}={v}")
    conexoes[cid] = {"status": "aguardando", "log": "", "nome": nome}

    def rodar():
        try:
            p = subprocess.run(args, capture_output=True, text=True, timeout=900)
            ok, log = p.returncode == 0, (p.stdout + p.stderr)[-3000:]
        except subprocess.TimeoutExpired:
            ok, log = False, "A autorização demorou mais de 15 minutos. Tente de novo."
        if ok and tipo in OAUTH and not tem_token(nome):
            ok, log = False, log + "\nO login não terminou (sem autorização)."
        if not ok:  # não deixa conta pela metade no rclone
            subprocess.run([RCLONE, "config", "delete", nome], capture_output=True)
        conexoes[cid] = {"status": "ok" if ok else "erro", "log": log, "nome": nome}

    threading.Thread(target=rodar, daemon=True).start()
    return cid



# ---------------------------------------------------------------- HTTP

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=APP_DIR, **kw)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, code, obj):
        corpo = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def corpo(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def origem_local(self):
        # bloqueia páginas de outros sites tentando chamar a API pelo navegador
        o = self.headers.get("Origin")
        return o is None or urllib.parse.urlparse(o).hostname in ("localhost", "127.0.0.1")

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(url.query)
        if url.path == "/api/dados":
            return self.send_json(200, ler_dados())
        if url.path == "/api/contas":
            return self.send_json(200, {"contas": contas(), "home": rel_local(HOME), "windows": WINDOWS,
                                        "rclone": os.path.exists(RCLONE)})
        if url.path == "/api/transferencias":
            return self.send_json(200, {"itens": estado_transferencias()})
        if url.path == "/api/conexao":
            return self.send_json(200, conexoes.get(q.get("id", [""])[0], {"status": "desconhecida"}))
        if url.path == "/arquivo":
            return self.arquivo(q.get("conta", [""])[0], q.get("caminho", [""])[0], "baixar" in q)
        if url.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def arquivo(self, conta, caminho, baixar):
        """Entrega um arquivo para a pré-visualização (imagem, vídeo, áudio, PDF)."""
        if conta == LOCAL:
            alvo = abs_local(caminho)
            if not os.path.isfile(alvo):
                return self.send_json(404, {"erro": "arquivo não encontrado"})
            url = None
        else:
            url = RC_URL + "[" + urllib.parse.quote(conta, safe=",=") + ":]/" + urllib.parse.quote(caminho)
        cabecalhos = {"Authorization": _auth()}
        if self.headers.get("Range"):
            cabecalhos["Range"] = self.headers["Range"]
        try:
            if url:
                resp = urllib.request.urlopen(urllib.request.Request(url, headers=cabecalhos), timeout=60)
                code, headers, fonte = resp.status, resp.headers, resp
            else:
                tamanho = os.path.getsize(alvo)
                ini, fim = 0, tamanho - 1
                code = 200
                if self.headers.get("Range", "").startswith("bytes="):
                    a, _, b = self.headers["Range"][6:].partition("-")
                    ini = int(a or 0)
                    fim = int(b) if b else tamanho - 1
                    code = 206
                headers = {"Content-Type": mimetypes.guess_type(alvo)[0] or "application/octet-stream",
                           "Content-Length": str(fim - ini + 1), "Accept-Ranges": "bytes"}
                if code == 206:
                    headers["Content-Range"] = f"bytes {ini}-{fim}/{tamanho}"
                fonte = open(alvo, "rb")
                fonte.seek(ini)
                restante = fim - ini + 1
            self.send_response(code)
            for k in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                if headers.get(k):
                    self.send_header(k, headers[k])
            if baixar:
                nome = caminho.rsplit("/", 1)[-1]
                self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(nome))
            self.end_headers()
            while True:
                n = 256 * 1024
                if not url:
                    if restante <= 0:
                        break
                    n = min(n, restante)
                bloco = fonte.read(n)
                if not bloco:
                    break
                if not url:
                    restante -= len(bloco)
                self.wfile.write(bloco)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except urllib.error.HTTPError as e:
            self.send_json(e.code, {"erro": str(e)})

    def do_PUT(self):
        if not self.origem_local():
            return self.send_json(403, {"erro": "origem não permitida"})
        if urllib.parse.urlparse(self.path).path != "/api/dados":
            return self.send_json(404, {"erro": "não encontrado"})
        novo = self.corpo()
        with lock:
            atual = ler_dados()
            if novo.get("rev") != atual.get("rev"):
                return self.send_json(409, {"rev": atual["rev"]})
            doc = gravar_dados(novo)
        return self.send_json(200, {"rev": doc["rev"]})

    def do_POST(self):
        if not self.origem_local():
            return self.send_json(403, {"erro": "origem não permitida"})
        caminho = urllib.parse.urlparse(self.path).path
        try:
            b = self.corpo()
            if caminho == "/api/rc":
                if b.get("cmd") not in PERMITIDOS:
                    return self.send_json(400, {"erro": f"comando não permitido: {b.get('cmd')}"})
                return self.send_json(200, rc(b["cmd"], b.get("params") or {}))
            if caminho == "/api/listar":
                conta, cam = b["conta"], b.get("caminho", "")
                if WINDOWS and conta == LOCAL and not cam.strip("/"):
                    return self.send_json(200, {"itens": discos()})
                fs, rem = fs_rem(conta, cam)
                resp = rc("operations/list", {"fs": fs, "remote": rem})
                if conta == LOCAL and WINDOWS:  # Path volta relativo ao disco; o deCloud usa o caminho inteiro
                    for it in resp.get("list") or []:
                        it["Path"] = (fs + it["Path"]).rstrip("/")
                return self.send_json(200, {"itens": resp.get("list") or []})
            if caminho == "/api/espaco":
                fs = fs_rem(b["conta"], "C:" if WINDOWS else "")[0]
                return self.send_json(200, rc("operations/about", {"fs": fs}, timeout=30))
            if caminho == "/api/copiar":
                return self.send_json(200, {"itens": copiar_ou_mover(b["itens"], b["destino"], b.get("mover", False))})
            if caminho == "/api/apagar":
                return self.send_json(200, {"apagados": apagar(b["itens"])})
            if caminho == "/api/renomear":
                return self.send_json(200, {"caminho": renomear(b["conta"], b["caminho"], b["nome"], b.get("pasta"))})
            if caminho == "/api/nova-pasta":
                alvo = juntar(b.get("caminho", ""), b["nome"])
                fs, rem = fs_rem(b["conta"], alvo)
                rc("operations/mkdir", {"fs": fs, "remote": rem})
                return self.send_json(200, {"caminho": alvo})
            if caminho == "/api/buscar":
                return self.send_json(200, {"itens": buscar(b["conta"], b.get("caminho", ""), b["texto"],
                                                            b.get("profundidade", 6))})
            if caminho == "/api/link":
                fs, rem = fs_rem(b["conta"], b["caminho"])
                r = rc("operations/publiclink", {"fs": fs, "remote": rem}, timeout=60)
                return self.send_json(200, r)
            if caminho == "/api/comparar":
                return self.send_json(200, comparar(b["origem"], b["destino"]))
            if caminho == "/api/sincronizar":
                return self.send_json(200, sincronizar(b["origem"], b["destino"], b.get("modo", "copiar")))
            if caminho == "/api/parar":
                rc("job/stop", {"jobid": int(b["jobid"])})
                return self.send_json(200, {"ok": True})
            if caminho == "/api/limpar":
                limpar_concluidas()
                return self.send_json(200, {"ok": True})
            if caminho == "/api/finder":
                alvo = abs_local(b["caminho"])
                if WINDOWS:
                    subprocess.run(["explorer", f"/select,{alvo}"] if b.get("revelar", True) else ["explorer", alvo])
                else:
                    subprocess.run(["open", "-R", alvo] if b.get("revelar", True) else ["open", alvo])
                return self.send_json(200, {"ok": True})
            if caminho == "/api/conectar":
                return self.send_json(200, {"id": conectar_conta(b["nome"], b["tipo"], b.get("params"))})
            if caminho == "/api/desconectar":
                subprocess.run([RCLONE, "config", "delete", b["nome"]], check=True)
                return self.send_json(200, {"ok": True})
            return self.send_json(404, {"erro": "não encontrado"})
        except Exception as e:  # noqa: BLE001
            return self.send_json(400, {"erro": str(e)})


class Servidor(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    ligar_rclone()
    atexit.register(desligar_rclone)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    srv = Servidor(("127.0.0.1", PORT), Handler)
    print(f"deCloud em http://localhost:{PORT}")
    if "--abrir" in sys.argv:  # atalho do Windows: abre o navegador quando o servidor já está de pé
        import webbrowser
        threading.Timer(0.5, webbrowser.open, [f"http://localhost:{PORT}"]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
