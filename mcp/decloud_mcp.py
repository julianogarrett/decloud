#!/usr/bin/env python3
"""Servidor MCP do deCloud (stdio, só biblioteca padrão).

Dá ao Claude as ações do app: ver contas e fixados, listar e buscar pastas,
copiar/mover entre nuvens e o Mac, criar pasta, renomear, link de compartilhamento,
comparar e sincronizar pastas, acompanhar transferências e fixar pastas no menu.
Não apaga nada: apagar fica só no app, com confirmação.
Fala com o servidor local do app (porta 4531) e liga ele se estiver desligado,
então o que o Claude faz aparece na hora na janela do deCloud.
"""
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

RAIZ = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
PORTA = int(os.environ.get("DECLOUD_PORTA", "4531"))
BASE = f"http://127.0.0.1:{PORTA}"
LOCAL = "local"
WINDOWS = os.name == "nt"


# ---------------------------------------------------------------- servidor do app

def _req(caminho, corpo=None, metodo=None, timeout=600):
    dados = None if corpo is None else json.dumps(corpo).encode("utf-8")
    req = urllib.request.Request(BASE + caminho, data=dados, method=metodo or ("POST" if dados else "GET"),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            msg = json.load(e).get("erro")
        except Exception:  # noqa: BLE001
            msg = None
        raise RuntimeError(msg or str(e)) from None


def garantir_servidor():
    try:
        _req("/api/contas", timeout=5)
        return
    except (urllib.error.URLError, OSError, RuntimeError):
        pass
    env = dict(os.environ, PORT=str(PORTA))
    extra = {"creationflags": subprocess.CREATE_NO_WINDOW} if WINDOWS else {"start_new_session": True}
    subprocess.Popen([sys.executable, "server.py"], cwd=RAIZ, env=env,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **extra)
    for _ in range(60):
        time.sleep(0.2)
        try:
            _req("/api/contas", timeout=5)
            return
        except (urllib.error.URLError, OSError, RuntimeError):
            continue
    raise RuntimeError("Não consegui ligar o servidor do deCloud.")


def api(caminho, corpo=None, metodo=None, timeout=600):
    garantir_servidor()
    return _req(caminho, corpo, metodo, timeout)


# ---------------------------------------------------------------- caminhos

def local_rel(c):
    return os.path.expanduser(c).replace("\\", "/").lstrip("/")


def eh_local_absoluto(c):
    """/Users/..., ~/... ou, no Windows, C:\\... / C:/..."""
    return c.startswith(("/", "~")) or (len(c) >= 2 and c[1] == ":" and c[0].isalpha() and (len(c) == 2 or c[2] in "/\\"))


def alvo(args, conta_k="conta", caminho_k="caminho"):
    """Aceita conta + caminho, ou um caminho só no formato `conta:pasta/arquivo`, ou um caminho
    absoluto do computador (`/Users/...`, `~/...` ou `C:\\...`), que vira a conta local."""
    conta = (args.get(conta_k) or "").strip()
    cam = (args.get(caminho_k) or "").strip()
    if not conta:
        if eh_local_absoluto(cam):
            conta = LOCAL
        elif ":" in cam:
            conta, cam = cam.split(":", 1)
        else:
            raise RuntimeError(f"Diga a conta ({conta_k}) ou use o formato conta:caminho.")
    if conta == LOCAL:
        cam = local_rel(cam) if cam else local_rel(os.path.expanduser("~"))
    return conta, cam.strip("/")


def fs_rem(conta, cam):
    """(fs, remote) para o rclone; no Windows a conta local começa no disco (C:/Users -> 'C:/', 'Users')."""
    cam = (cam or "").strip("/")
    if conta != LOCAL:
        return f"{conta}:", cam
    if WINDOWS:
        disco, _, resto = cam.partition("/")
        return disco + "/", resto
    return "/", cam


def mostrar(conta, cam):
    if conta == LOCAL:
        return cam if WINDOWS else "/" + cam
    return f"{conta}:{cam}"


def tam(b):
    if b is None or b < 0:
        return ""
    for u in ["B", "KB", "MB", "GB", "TB"]:
        if b < 1000 or u == "TB":
            return f"{b:.0f} {u}" if u == "B" or b >= 100 else f"{b:.1f} {u}"
        b /= 1000


def stat(conta, cam):
    r = api("/api/rc", {"cmd": "operations/stat", "params": dict(zip(("fs", "remote"), fs_rem(conta, cam)))})
    if not r.get("item"):
        raise RuntimeError(f"Não achei {mostrar(conta, cam)}")
    return r["item"]


def linha_item(it, base=""):
    nome = it["Path"][len(base):].lstrip("/") if base and it["Path"].startswith(base) else it["Name"]
    if it.get("IsDir"):
        return f"[pasta] {nome}/"
    return f"{nome}  ({tam(it.get('Size'))}, {(it.get('ModTime') or '')[:16].replace('T', ' ')})"


# ---------------------------------------------------------------- ferramentas

def t_contas(a):
    r = api("/api/contas")
    linhas = []
    for c in r["contas"]:
        try:
            e = api("/api/espaco", {"conta": c["nome"]}, timeout=30)
            esp = f" · {tam(e.get('free'))} livres de {tam(e.get('total'))}" if e.get("total") else ""
        except Exception:  # noqa: BLE001
            esp = ""
        linhas.append(f"- {c['nome']} ({c['rotulo']}, {c['tipo']}){esp}")
    linhas.append("\nGoogle Drive: use `<conta>,shared_with_me` como conta para ver o que foi compartilhado com ele.")
    return "\n".join(linhas)


def t_fixados(a):
    d = api("/api/dados")
    if not d["fixados"]:
        return "Nenhuma pasta fixada."
    return "\n".join(f"- {f['nome']}: {mostrar(f['conta'], f['caminho'])}" for f in d["fixados"])


def t_listar(a):
    conta, cam = alvo(a)
    if WINDOWS and conta == LOCAL and not cam:  # raiz = discos
        itens = api("/api/listar", {"conta": conta, "caminho": ""})["itens"]
        return "Discos:\n" + "\n".join(f"- {i['Name']}" for i in itens)
    fs, rem = fs_rem(conta, cam)
    params = {"fs": fs, "remote": rem}
    if a.get("recursivo"):
        params["opt"] = {"recurse": True}
        params["_config"] = {"MaxDepth": int(a.get("profundidade") or 3)}
    r = api("/api/rc", {"cmd": "operations/list", "params": params})
    if WINDOWS and conta == LOCAL:  # Path volta relativo ao disco
        for i in r.get("list") or []:
            i["Path"] = fs + i["Path"]
    itens = [i for i in r.get("list") or [] if not i["Name"].startswith((".DS_Store", "._"))]
    if not a.get("ocultos"):
        itens = [i for i in itens if not i["Name"].startswith(".")]
    itens.sort(key=lambda i: (not i["IsDir"], i["Path"].lower()))
    limite = int(a.get("limite") or 300)
    corpo = "\n".join(linha_item(i, cam) for i in itens[:limite])
    extra = f"\n… e mais {len(itens) - limite}" if len(itens) > limite else ""
    return f"{mostrar(conta, cam) or conta}: {len(itens)} itens\n{corpo}{extra}" if itens else f"{mostrar(conta, cam)} está vazia."


def t_buscar(a):
    conta, cam = alvo(a)
    r = api("/api/buscar", {"conta": conta, "caminho": cam, "texto": a["texto"],
                            "profundidade": int(a.get("profundidade") or 6)})
    itens = r["itens"]
    if not itens:
        return f"Nada com “{a['texto']}” em {mostrar(conta, cam)} (até {a.get('profundidade') or 6} níveis)."
    return f"{len(itens)} resultado(s):\n" + "\n".join(
        f"{'[pasta] ' if i['IsDir'] else ''}{mostrar(conta, i['Path'])}{'' if i['IsDir'] else '  (' + tam(i.get('Size')) + ')'}"
        for i in itens)


def t_info(a):
    conta, cam = alvo(a)
    it = stat(conta, cam)
    linhas = [f"{mostrar(conta, cam)}", f"tipo: {'pasta' if it['IsDir'] else it.get('MimeType', 'arquivo')}",
              f"modificado: {it.get('ModTime', '')}"]
    if it["IsDir"]:
        s = api("/api/rc", {"cmd": "operations/size", "params": {"fs": "".join(fs_rem(conta, cam))}}, timeout=900)
        linhas.append(f"conteúdo: {s.get('count')} arquivos, {tam(s.get('bytes'))}")
    else:
        linhas.append(f"tamanho: {tam(it.get('Size'))}")
    return "\n".join(linhas)


def t_criar_pasta(a):
    conta, cam = alvo(a)
    api("/api/rc", {"cmd": "operations/mkdir", "params": dict(zip(("fs", "remote"), fs_rem(conta, cam)))})
    return f"Pasta criada: {mostrar(conta, cam)}"


def t_copiar(a, mover=False):
    dconta, dcam = alvo(a, "destino_conta", "destino")
    origens = a.get("origens") or []
    if a.get("origem"):
        origens = [a["origem"]] + origens
    if not origens:
        raise RuntimeError("Diga o que copiar em `origem` (ou várias em `origens`).")
    itens = []
    for o in origens:
        conta, cam = alvo({"conta": a.get("origem_conta"), "caminho": o})
        itens.append({"conta": conta, "caminho": cam, "pasta": stat(conta, cam)["IsDir"]})
    r = api("/api/copiar", {"itens": itens, "destino": {"conta": dconta, "caminho": dcam}, "mover": mover})
    verbo = "Movendo" if mover else "Copiando"
    return (f"{verbo} {len(itens)} item(ns) para {mostrar(dconta, dcam)} (cada um vai para dentro dessa pasta).\n" +
            "\n".join(f"- {t['origem']} → {t['destino']} [transferência {t['id']}]" for t in r["itens"]) +
            "\nAcompanhe com `transferencias`.")


def t_renomear(a):
    conta, cam = alvo(a)
    it = stat(conta, cam)
    r = api("/api/renomear", {"conta": conta, "caminho": cam, "nome": a["novo_nome"], "pasta": it["IsDir"]})
    return f"Renomeado para {mostrar(conta, r['caminho'])}"


def t_link(a):
    conta, cam = alvo(a)
    if conta == LOCAL:
        raise RuntimeError("Link de compartilhamento só existe para arquivos na nuvem.")
    r = api("/api/link", {"conta": conta, "caminho": cam})
    return r.get("url") or json.dumps(r, ensure_ascii=False)


def t_transferencias(a):
    itens = api("/api/transferencias")["itens"]
    if not itens:
        return "Nenhuma transferência nesta sessão do app."
    out = []
    for t in itens[: int(a.get("limite") or 20)]:
        if not t.get("terminou"):
            pct = round(100 * t.get("bytes", 0) / t["total"]) if t.get("total") else 0
            st = f"rodando {pct}% ({tam(t.get('bytes'))} de {tam(t.get('total'))}, {tam(t.get('velocidade'))}/s)"
        elif t.get("sucesso"):
            st = f"concluída ({t.get('arquivos')} arquivo(s), {tam(t.get('bytes'))})"
        else:
            st = f"FALHOU: {t.get('erro') or t.get('ultimo_erro')}"
        out.append(f"- [{t['id']}] {t['tipo']}: {t['origem']} → {t['destino']} · {st}")
    return "\n".join(out)


def t_parar(a):
    for t in api("/api/transferencias")["itens"]:
        if t["id"] == a["id"]:
            api("/api/parar", {"jobid": t["jobid"]})
            return f"Transferência {a['id']} parada."
    raise RuntimeError("Não achei essa transferência.")


def t_comparar(a):
    oc, ocam = alvo(a, "origem_conta", "origem")
    dc, dcam = alvo(a, "destino_conta", "destino")
    r = api("/api/comparar", {"origem": {"conta": oc, "caminho": ocam}, "destino": {"conta": dc, "caminho": dcam}}, timeout=1800)

    def bloco(t, l):
        if not l:
            return ""
        mais = f"\n  … e mais {len(l) - 50}" if len(l) > 50 else ""
        return f"\n{t} ({len(l)}):\n" + "\n".join(f"  {x}" for x in l[:50]) + mais

    return (f"{mostrar(oc, ocam)} × {mostrar(dc, dcam)}\n"
            f"{len(r['iguais'])} iguais, {len(r['so_origem'])} só na origem, {len(r['diferentes'])} diferentes, "
            f"{len(r['so_destino'])} só no destino." +
            bloco("Só na origem", r["so_origem"]) + bloco("Diferentes", r["diferentes"]) +
            bloco("Só no destino", r["so_destino"]) + bloco("Erros", r["erro"]))


def t_sincronizar(a):
    oc, ocam = alvo(a, "origem_conta", "origem")
    dc, dcam = alvo(a, "destino_conta", "destino")
    modo = a.get("modo") or "copiar"
    if modo == "espelhar" and not a.get("confirmado"):
        raise RuntimeError("Espelhar apaga no destino o que não existe na origem. Rode `comparar` antes, mostre à "
                           "pessoa o que vai ser apagado e só repita com confirmado=true depois do ok dela.")
    t = api("/api/sincronizar", {"origem": {"conta": oc, "caminho": ocam},
                                 "destino": {"conta": dc, "caminho": dcam}, "modo": modo})
    return f"Sincronização ({modo}) começou: {t['origem']} → {t['destino']} [transferência {t['id']}]"


def t_fixar(a):
    conta, cam = alvo(a)
    stat(conta, cam) if cam else None
    nome = a.get("nome") or (cam.split("/")[-1] if cam else conta)
    tirar = bool(a.get("desafixar"))
    for _ in range(3):
        d = api("/api/dados")
        i = next((k for k, f in enumerate(d["fixados"]) if f["conta"] == conta and f["caminho"] == cam), -1)
        if tirar:
            if i < 0:
                return "Essa pasta não estava fixada."
            d["fixados"].pop(i)
        else:
            if i >= 0:
                return f"Já está fixada como “{d['fixados'][i]['nome']}”."
            d["fixados"].append({"id": f"fx-{int(time.time() * 1000):x}", "nome": nome, "conta": conta, "caminho": cam})
        try:
            api("/api/dados", d, metodo="PUT")
            return ("Desafixada: " if tirar else f"Fixada no menu como “{nome}”: ") + mostrar(conta, cam)
        except RuntimeError:
            continue
    raise RuntimeError("Não consegui gravar; tente de novo.")


STR = {"type": "string"}
CONTA = {"type": "string", "description": "nome da conta (veja listar_contas). 'local' = este computador. Opcional se o caminho vier como conta:caminho ou /Users/..."}
CAMINHO = {"type": "string", "description": "caminho dentro da conta, sem barra no começo (ex.: 'Clientes/Vivi'). Também aceita 'gdrive:Clientes/Vivi' ou '/Users/voce/...'"}

FERRAMENTAS = [
    ("listar_contas", "Lista as contas conectadas no deCloud (nuvens e este Mac) com o espaço livre de cada uma.", {}, [], t_contas),
    ("listar_fixados", "Lista as pastas fixadas no menu do deCloud (os atalhos do Juliano).", {}, [], t_fixados),
    ("listar_pasta", "Lista o conteúdo de uma pasta. Sem caminho, lista a raiz da conta.", {
        "conta": CONTA, "caminho": CAMINHO, "recursivo": {"type": "boolean"},
        "profundidade": {"type": "integer", "description": "com recursivo: até quantos níveis (padrão 3)"},
        "ocultos": {"type": "boolean"}, "limite": {"type": "integer"},
    }, [], t_listar),
    ("buscar", "Procura arquivos e pastas pelo nome (sem diferenciar maiúsculas e acentos) dentro de uma pasta e subpastas.", {
        "conta": CONTA, "caminho": CAMINHO, "texto": STR,
        "profundidade": {"type": "integer", "description": "níveis de subpasta (padrão 6). Na nuvem, pastas enormes demoram."},
    }, ["texto"], t_buscar),
    ("info", "Mostra tipo, data e tamanho de um arquivo, ou quantos arquivos e quanto ocupa uma pasta.", {
        "conta": CONTA, "caminho": CAMINHO}, ["caminho"], t_info),
    ("criar_pasta", "Cria uma pasta (e as de cima, se faltarem).", {"conta": CONTA, "caminho": CAMINHO}, ["caminho"], t_criar_pasta),
    ("copiar", "Copia arquivos ou pastas para dentro de uma pasta de destino, entre quaisquer contas (nuvem↔nuvem, nuvem↔Mac). Roda em segundo plano; acompanhe com transferencias.", {
        "origem": {"type": "string", "description": "arquivo ou pasta (conta:caminho ou /Users/...)"},
        "origens": {"type": "array", "items": STR, "description": "vários de uma vez"},
        "origem_conta": CONTA,
        "destino": {"type": "string", "description": "pasta de destino (conta:caminho ou /Users/...)"},
        "destino_conta": CONTA,
    }, ["destino"], t_copiar),
    ("mover", "Move arquivos ou pastas para dentro de uma pasta de destino (copia e tira da origem). Roda em segundo plano.", {
        "origem": STR, "origens": {"type": "array", "items": STR}, "origem_conta": CONTA,
        "destino": STR, "destino_conta": CONTA,
    }, ["destino"], lambda a: t_copiar(a, mover=True)),
    ("renomear", "Renomeia um arquivo ou pasta (fica na mesma pasta).", {
        "conta": CONTA, "caminho": CAMINHO, "novo_nome": STR}, ["caminho", "novo_nome"], t_renomear),
    ("link_compartilhado", "Gera o link de compartilhamento de um arquivo ou pasta na nuvem (quando o serviço permite).", {
        "conta": CONTA, "caminho": CAMINHO}, ["caminho"], t_link),
    ("comparar", "Compara duas pastas sem mudar nada: iguais, só na origem, diferentes, só no destino.", {
        "origem": STR, "origem_conta": CONTA, "destino": STR, "destino_conta": CONTA}, ["origem", "destino"], t_comparar),
    ("sincronizar", "Sincroniza uma pasta com outra. modo copiar (padrão) manda o que é novo ou mudou e não apaga nada; "
                    "espelhar deixa o destino idêntico e APAGA o que sobra lá (exige confirmado=true depois do ok da pessoa).", {
        "origem": STR, "origem_conta": CONTA, "destino": STR, "destino_conta": CONTA,
        "modo": {"type": "string", "enum": ["copiar", "espelhar"]}, "confirmado": {"type": "boolean"},
    }, ["origem", "destino"], t_sincronizar),
    ("transferencias", "Mostra as transferências (cópias, movimentos, sincronizações) com progresso, velocidade e erros.", {
        "limite": {"type": "integer"}}, [], t_transferencias),
    ("parar_transferencia", "Para uma transferência em andamento.", {"id": STR}, ["id"], t_parar),
    ("fixar_pasta", "Fixa uma pasta no menu do deCloud (ou desafixa, com desafixar=true).", {
        "conta": CONTA, "caminho": CAMINHO, "nome": {"type": "string", "description": "nome do atalho no menu (padrão: nome da pasta)"},
        "desafixar": {"type": "boolean"}}, ["caminho"], t_fixar),
]
POR_NOME = {f[0]: f for f in FERRAMENTAS}


# ---------------------------------------------------------------- protocolo MCP (JSON-RPC por stdio)

def responder(id_, result=None, error=None):
    msg = {"jsonrpc": "2.0", "id": id_}
    if error:
        msg["error"] = error
    else:
        msg["result"] = result
    sys.stdout.write(json.dumps(msg, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def tratar(msg):
    metodo, id_ = msg.get("method"), msg.get("id")
    if id_ is None:
        return
    if metodo == "initialize":
        versao = (msg.get("params") or {}).get("protocolVersion") or "2025-06-18"
        return responder(id_, {
            "protocolVersion": versao,
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "decloud", "version": "1.0.0"},
            "instructions": "deCloud é o explorador de nuvens do Juliano (local, no Mac, com rclone por baixo). "
                            "Comece por listar_contas e listar_fixados. Caminhos: conta + caminho, ou 'conta:caminho', "
                            "ou '/Users/...' (Mac) / 'C:\\...' (Windows) para o computador. Copiar/mover/sincronizar rodam em segundo plano: confira com "
                            "transferencias. Não há ferramenta de apagar; espelhar exige comparar antes e o ok dele.",
        })
    if metodo == "ping":
        return responder(id_, {})
    if metodo == "tools/list":
        return responder(id_, {"tools": [
            {"name": n, "description": desc, "inputSchema": {"type": "object", "properties": props, "required": req}}
            for n, desc, props, req, _ in FERRAMENTAS]})
    if metodo == "tools/call":
        params = msg.get("params") or {}
        f = POR_NOME.get(params.get("name"))
        if not f:
            return responder(id_, error={"code": -32602, "message": f"Ferramenta desconhecida: {params.get('name')}"})
        try:
            return responder(id_, {"content": [{"type": "text", "text": f[4](params.get("arguments") or {})}]})
        except Exception as e:  # noqa: BLE001
            return responder(id_, {"content": [{"type": "text", "text": f"Erro: {e}"}], "isError": True})
    return responder(id_, error={"code": -32601, "message": f"Método não suportado: {metodo}"})


def main():
    for bruto in sys.stdin:
        bruto = bruto.strip()
        if not bruto:
            continue
        try:
            msg = json.loads(bruto)
        except json.JSONDecodeError:
            continue
        for m in msg if isinstance(msg, list) else [msg]:
            tratar(m)


if __name__ == "__main__":
    main()
