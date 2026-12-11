# deCloud

Explorador de nuvens da deNoise, no lugar do Air Explorer. Roda inteiro no computador (Windows ou Mac), de graça,
com o [rclone](https://rclone.org) por baixo (`~/.local/bin/rclone`) e um MCP para o Claude.

## Abrir no Windows

1. Instale o **Python 3** (python.org → Downloads; na instalação, marque **Add python.exe to PATH**).
2. Instale o **rclone**: no PowerShell, `winget install Rclone.Rclone`. Ou baixe o zip em rclone.org/downloads
   e ponha o `rclone.exe` dentro desta pasta, ao lado do `server.py`.
3. Baixe este repositório (botão verde **Code → Download ZIP**) e descompacte.
4. Dê dois cliques em `windows\Abrir-deCloud.bat`. O navegador abre em http://localhost:4531.
   A janela preta precisa ficar aberta enquanto você usa; fechar desliga o deCloud.

No Windows a conta local começa nos discos (C:, D:…), apagar manda para a Lixeira do Windows e
“Mostrar no Explorador” abre a pasta. Os atalhos com ⌘ abaixo são **Ctrl** no Windows.
As contas ficam no rclone (`%APPDATA%\rclone\rclone.conf`).

## Abrir no Mac

- App: `/Applications/deCloud.app` (ou `./mac/build.sh --instalar` para recompilar).
- Navegador: `python3 server.py` → http://localhost:4531
- No Claude: MCP `decloud` (registrado em `~/.claude.json`, igual ao `detasks`).

## O que tem

| | |
|---|---|
| **Fixados** | Alfinete na barra de cada painel (ou botão direito → Fixar). Arraste para reordenar; botão direito renomeia o atalho. Soltar arquivos num fixado copia para lá. |
| **Um ou dois painéis** | ⌘1 / ⌘2. Tab troca o painel ativo. Arrastar de um para o outro copia (⌥ move); F5 copia, F6 move. |
| **Lista ou grade** | Grade mostra miniatura das imagens. Colunas ordenam com clique. |
| **Filtro e busca** | Digitar filtra a pasta; ↵ busca nas subpastas (sem diferenciar acento e maiúscula). |
| **Pré-visualização** | Espaço ou duplo clique: imagem, vídeo, áudio, PDF e texto. |
| **Transferências** | Fila com progresso, velocidade, tempo restante, parar e erro. Até 6 arquivos ao mesmo tempo, 5 tentativas. |
| **Sincronizar** | Copiar novidades (não apaga) ou Espelhar (apaga o que sobra no destino). Comparar antes mostra o que vai acontecer. Dá para salvar no menu. |
| **Contas** | Google Drive (com “Compartilhados comigo”), OneDrive, Dropbox, Box, pCloud, Mega, SFTP, FTP, WebDAV. Espaço livre de cada uma no menu. |
| **Apagar** | Do Mac vai para a Lixeira; da nuvem vai para a lixeira do serviço. O MCP não apaga. |

## Atalhos

↵ abrir · Espaço pré-visualizar · ⌘↑ ou ⌫ voltar · F2 renomear · ⇧⌘N nova pasta · ⌘F filtrar · ⌘R atualizar · ⇧⌘. ocultos · ⌘⌫ apagar

## Arquivos

- `server.py`: servidor local (só 127.0.0.1) que liga o `rclone rcd` com senha sorteada e só repassa comandos permitidos.
- `app/`: interface (HTML/JS puro + `heroui-bokashi.css`).
- `mcp/decloud_mcp.py`: MCP (stdio, biblioteca padrão). Liga o servidor se ele estiver desligado.
- `mac/`: janela nativa do Mac (WKWebView), ícone e build.
- `windows/Abrir-deCloud.bat`: liga o servidor e abre o navegador no Windows.
- `dados/decloud.json`: fixados e sincronizações (backup diário em `dados/backups`). As contas ficam no rclone (`~/.config/rclone/rclone.conf`).

## Google Drive mais rápido

O rclone usa por padrão uma chave do Google dividida entre todos os usuários dele, o que às vezes dá limite.
Para ter a sua: Google Cloud Console → novo projeto → ativar Google Drive API → tela de consentimento
(Externo, você como testador) → Credenciais → ID do cliente OAuth do tipo “App para computador”.
Cole o Client ID e o secret em “Chave própria do Google” ao conectar.
