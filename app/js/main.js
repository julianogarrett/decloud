// deCloud: explorador de nuvens da deNoise. Fala com o server.py (que fala com o rclone).
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCAL = 'local';
// No Windows: Ctrl faz o papel do ⌘, e os textos falam de Explorador e Lixeira do Windows.
const WIN = /Win/i.test(navigator.platform || navigator.userAgent);
const cmd = (e) => cmd(e) || (WIN && e.ctrlKey);
const atalho = (t) => (WIN ? t.replace('⇧⌘', 'Ctrl+Shift+').replace('⌘⌫', 'Ctrl+Del').replace('⌘', 'Ctrl+').replace('⇧', 'Shift+') : t);
const SISTEMA = WIN
  ? { computador: 'Este computador', explorador: 'Explorador', lixeira: 'Lixeira do Windows', rclone: '%APPDATA%\\rclone' }
  : { computador: 'Este Mac', explorador: 'Finder', lixeira: 'Lixeira do Mac', rclone: '~/.config/rclone' };

// ---------------------------------------------------------------- ícones
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  pasta: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2.2h7.4A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" fill="currentColor" fill-opacity=".18"/>'),
  arquivo: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  img: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>'),
  video: svg('<rect x="3" y="5" width="13" height="14" rx="2.5"/><path d="m16 10 5-3v10l-5-3z"/>'),
  audio: svg('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  zip: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M11 6h1M11 9h1M11 12h1M10.5 15h2v3h-2z"/>'),
  proj: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9v6M12 9l-2 3 2 3M15 9h2.5a1.5 1.5 0 0 1 0 3H15v3"/>'),
  doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  pino: svg('<path d="M12 17v4"/><path d="M8.5 3h7l-1 6 3 3v2h-11v-2l3-3z" fill="currentColor" fill-opacity=".25"/>'),
  nuvem: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4.75 4.75 0 0 1-.5 9.5z"/>'),
  mac: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  voltar: svg('<path d="m15 18-6-6 6-6"/>'),
  avancar: svg('<path d="m9 18 6-6-6-6"/>'),
  subir: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  atualizar: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  novaPasta: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2.2h7.4A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 11v5M9.5 13.5h5"/>'),
  lista: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
  grade: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  sync: svg('<path d="M4 9h13l-3-3M20 15H7l3 3"/>'),
  busca: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
};
const EXT = {
  img: 'jpg jpeg png gif webp heic heif tif tiff bmp svg psd ai raw cr2 cr3 arw nef dng avif',
  video: 'mp4 mov m4v mkv avi webm mxf mts m2ts braw r3d prores 3gp',
  audio: 'mp3 wav aac m4a flac aif aiff ogg opus',
  zip: 'zip rar 7z tar gz tgz dmg iso',
  proj: 'prproj aep aepx mogrt drp fcpxml xml edl srt',
  doc: 'pdf doc docx txt md rtf pages key ppt pptx xls xlsx csv numbers json html',
};
const TIPO = {};
for (const [t, l] of Object.entries(EXT)) for (const e of l.split(' ')) TIPO[e] = t;
const extDe = (n) => (n.includes('.') ? n.split('.').pop().toLowerCase() : '');
const tipoDe = (it) => (it.IsDir ? 'pasta' : TIPO[extDe(it.Name)] || 'arquivo');
const iconeDe = (t) => ({ pasta: I.pasta, img: I.img, video: I.video, audio: I.audio, zip: I.zip, proj: I.proj, doc: I.doc }[t] || I.arquivo);

const PROVEDORES = {
  drive: { nome: 'Google Drive', dica: 'Abre o navegador para autorizar', oauth: true },
  onedrive: { nome: 'OneDrive', dica: 'Pessoal ou empresarial', oauth: true },
  dropbox: { nome: 'Dropbox', dica: 'Abre o navegador para autorizar', oauth: true },
  box: { nome: 'Box', dica: 'Abre o navegador para autorizar', oauth: true },
  pcloud: { nome: 'pCloud', dica: 'Abre o navegador para autorizar', oauth: true },
  mega: { nome: 'Mega', dica: 'E-mail e senha', campos: [['user', 'E-mail'], ['pass', 'Senha', 'password']] },
  sftp: { nome: 'SFTP', dica: 'Servidor com SSH', campos: [['host', 'Servidor'], ['user', 'Usuário'], ['port', 'Porta (22)'], ['pass', 'Senha', 'password']] },
  ftp: { nome: 'FTP', dica: 'Servidor FTP', campos: [['host', 'Servidor'], ['user', 'Usuário'], ['port', 'Porta (21)'], ['pass', 'Senha', 'password']] },
  webdav: { nome: 'WebDAV', dica: 'Nextcloud, ownCloud…', campos: [['url', 'Endereço (https://…)'], ['vendor', 'Tipo (nextcloud, owncloud, other)'], ['user', 'Usuário'], ['pass', 'Senha', 'password']] },
};
const nomeProvedor = (t) => (t === 'local' ? SISTEMA.computador : PROVEDORES[t]?.nome || t);

// ---------------------------------------------------------------- formatação
const fmtTam = (b) => {
  if (b == null || b < 0) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
  return `${b >= 100 || i === 0 ? Math.round(b) : b.toFixed(1).replace('.', ',')} ${u[i]}`;
};
const fmtData = (s) => {
  if (!s) return '';
  const d = new Date(s);
  const hoje = new Date();
  const mesmoDia = d.toDateString() === hoje.toDateString();
  if (mesmoDia) return `Hoje, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  if (d.getFullYear() !== hoje.getFullYear()) return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '').replace(' de ', ' ') +
    `, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
const fmtVel = (b) => (b ? `${fmtTam(b)}/s` : '');
const fmtEta = (s) => (s == null ? '' : s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.', ',')} h`);

// ---------------------------------------------------------------- API
async function api(caminho, corpo) {
  const r = await fetch(caminho, corpo === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}

function toast(msg, erro = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast${erro ? ' erro' : ''}`;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, erro ? 6000 : 2600);
}

// ---------------------------------------------------------------- estado
const S = {
  contas: [],
  home: '',
  cotas: {},
  dados: { rev: 0, fixados: [], sincronizacoes: [], apelidos: {} },
  modo: Number(localStorage.getItem('decloud:modo') || 2),
  ocultos: localStorage.getItem('decloud:ocultos') === '1',
  foco: 0,
  paineis: [],
  transf: [],
};

function novoPainel(conta, caminho) {
  return {
    conta, caminho, itens: [], sel: new Set(), ancora: null, hist: [], fut: [],
    ordem: { col: 'nome', asc: true }, vista: 'lista', filtro: '', busca: null, carregando: false, erro: '',
  };
}

async function salvarDados(mudar) {
  for (let i = 0; i < 3; i++) {
    mudar(S.dados);
    const r = await fetch('/api/dados', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S.dados) });
    if (r.ok) { S.dados.rev = (await r.json()).rev; return; }
    if (r.status === 409) { S.dados = await api('/api/dados'); continue; }
    throw new Error('Não consegui salvar.');
  }
}

const contaInfo = (nome) => S.contas.find((c) => c.nome === nome.split(',')[0]);
const rotuloConta = (nome) => {
  if (nome.endsWith(',shared_with_me')) return `${contaInfo(nome)?.rotulo || nome.split(',')[0]} · Compartilhados`;
  return contaInfo(nome)?.rotulo || nome;
};
const caminhoInicial = (conta) => (conta === LOCAL ? S.home : '');

// ---------------------------------------------------------------- navegação
async function carregar(p, { manterSel = false } = {}) {
  p.carregando = true;
  p.erro = '';
  renderPainel(p);
  try {
    const { itens } = await api('/api/listar', { conta: p.conta, caminho: p.caminho });
    p.itens = itens.filter((it) => it.Name !== '.DS_Store' && !it.Name.startsWith('._') && it.Name !== 'Icon\r');
    if (!manterSel) p.sel.clear();
  } catch (e) {
    p.itens = [];
    p.erro = e.message;
  }
  p.carregando = false;
  renderPainel(p);
}

function ir(p, conta, caminho, { historico = true } = {}) {
  if (historico) { p.hist.push({ conta: p.conta, caminho: p.caminho }); p.fut = []; }
  p.conta = conta;
  p.caminho = caminho ?? caminhoInicial(conta);
  p.filtro = '';
  p.busca = null;
  carregar(p);
  renderNav();
}

function voltar(p) {
  const a = p.hist.pop();
  if (!a) return;
  p.fut.push({ conta: p.conta, caminho: p.caminho });
  ir(p, a.conta, a.caminho, { historico: false });
}
function avancar(p) {
  const a = p.fut.pop();
  if (!a) return;
  p.hist.push({ conta: p.conta, caminho: p.caminho });
  ir(p, a.conta, a.caminho, { historico: false });
}
const pai = (c) => (c.includes('/') ? c.slice(0, c.lastIndexOf('/')) : '');
function subir(p) {
  if (p.busca) { p.busca = null; return renderPainel(p); }
  if (!p.caminho) return;
  ir(p, p.conta, pai(p.caminho));
}

// ---------------------------------------------------------------- render: menu lateral
function renderNav() {
  const p = S.paineis[S.foco];
  const ativo = (conta, caminho) => p && p.conta === conta && p.caminho === caminho;
  let h = '';

  h += `<div class="nav-titulo">Fixados</div>`;
  if (!S.dados.fixados.length) h += `<div class="nav-vazio">Clique no alfinete de uma pasta para fixar aqui.</div>`;
  S.dados.fixados.forEach((f, i) => {
    h += `<button class="nav-item${ativo(f.conta, f.caminho) ? ' ativo' : ''}" draggable="true" data-fixo="${i}" title="${esc(rotuloConta(f.conta))}: /${esc(f.caminho)}">
      <span class="ico ico-pino">${I.pino}</span><span class="nome">${esc(f.nome)}</span>
      <span class="sub">${f.conta === LOCAL ? '' : esc(rotuloConta(f.conta)).slice(0, 14)}</span>
      <span class="tirar" data-tirar="${i}" title="Desafixar">×</span></button>`;
  });

  h += `<div class="nav-titulo">Contas</div>`;
  for (const c of S.contas) {
    if (c.incompleta) {
      h += `<button class="nav-item" data-incompleta="${esc(c.nome)}" title="O login desta conta não terminou"><span class="ico">${I.nuvem}</span><span class="nome">${esc(c.rotulo)}</span><span class="sub" style="color:var(--amarelo)">refazer login</span></button>`;
      continue;
    }
    const cota = S.cotas[c.nome];
    h += `<button class="nav-item${p && p.conta === c.nome && !S.dados.fixados.some((f) => ativo(f.conta, f.caminho)) ? ' ativo' : ''}" data-conta="${esc(c.nome)}" title="${esc(nomeProvedor(c.tipo))}">
      <span class="ico">${c.tipo === 'local' ? I.mac : I.nuvem}</span><span class="nome">${esc(c.rotulo)}</span>
      <span class="sub">${cota && cota.total ? fmtTam(cota.free ?? cota.total - cota.used) + ' livres' : c.tipo === 'local' ? '' : esc(nomeProvedor(c.tipo))}</span></button>`;
    if (cota && cota.total) {
      const pct = Math.min(100, ((cota.used || 0) / cota.total) * 100);
      h += `<div class="cota${pct > 90 ? ' cheia' : ''}" title="${fmtTam(cota.used)} de ${fmtTam(cota.total)}"><i style="width:${pct}%"></i></div>`;
    }
    if (c.tipo === 'drive') {
      const n = `${c.nome},shared_with_me`;
      h += `<button class="nav-item${p && p.conta === n ? ' ativo' : ''}" data-conta="${esc(n)}"><span class="ico"></span><span class="nome">Compartilhados comigo</span></button>`;
    }
  }
  if (S.contas.length === 1) h += `<div class="nav-vazio">Nenhuma nuvem ainda. Conecte a primeira no botão abaixo.</div>`;

  if (S.dados.sincronizacoes.length) {
    h += `<div class="nav-titulo">Sincronizações</div>`;
    S.dados.sincronizacoes.forEach((s, i) => {
      h += `<button class="nav-item" data-sync="${i}" title="${esc(s.origem.conta)}:/${esc(s.origem.caminho)} → ${esc(s.destino.conta)}:/${esc(s.destino.caminho)}">
        <span class="ico">${I.sync}</span><span class="nome">${esc(s.nome)}</span><span class="sub">${s.modo === 'espelhar' ? 'espelho' : 'cópia'}</span>
        <span class="tirar" data-tirar-sync="${i}" title="Remover">×</span></button>`;
    });
  }
  $('#nav').innerHTML = h;
}

$('#nav').addEventListener('click', (e) => {
  const tirar = e.target.closest('[data-tirar]');
  if (tirar) {
    e.stopPropagation();
    const i = Number(tirar.dataset.tirar);
    salvarDados((d) => d.fixados.splice(i, 1)).then(renderAll);
    return;
  }
  const tirarSync = e.target.closest('[data-tirar-sync]');
  if (tirarSync) {
    e.stopPropagation();
    const s = S.dados.sincronizacoes[Number(tirarSync.dataset.tirarSync)];
    if (confirm(`Remover a sincronização salva "${s.nome}"? (Nenhum arquivo é apagado.)`)) {
      salvarDados((d) => d.sincronizacoes.splice(Number(tirarSync.dataset.tirarSync), 1)).then(renderNav);
    }
    return;
  }
  const b = e.target.closest('.nav-item');
  if (!b) return;
  if (b.dataset.incompleta) {
    if (confirm(`O login de “${b.dataset.incompleta}” não terminou. Tirar essa conta e conectar de novo?`)) {
      api('/api/desconectar', { nome: b.dataset.incompleta }).then(carregarContas).then(abrirConectar);
    }
    return;
  }
  const p = S.paineis[S.foco];
  if (b.dataset.fixo) {
    const f = S.dados.fixados[Number(b.dataset.fixo)];
    ir(p, f.conta, f.caminho);
  } else if (b.dataset.conta) {
    ir(p, b.dataset.conta);
  } else if (b.dataset.sync) {
    abrirSync(S.dados.sincronizacoes[Number(b.dataset.sync)]);
  }
});

$('#nav').addEventListener('contextmenu', (e) => {
  const b = e.target.closest('[data-fixo]');
  if (!b) return;
  e.preventDefault();
  const i = Number(b.dataset.fixo);
  const f = S.dados.fixados[i];
  menu(e.clientX, e.clientY, [
    ['Abrir no outro painel', () => { if (S.modo === 1) setModo(2); ir(S.paineis[1 - S.foco], f.conta, f.caminho); }],
    ['Renomear atalho', async () => {
      const nome = await perguntar('Renomear atalho', 'Só muda o nome no menu; a pasta continua igual.', f.nome);
      if (nome) salvarDados((d) => { d.fixados[i].nome = nome; }).then(renderNav);
    }],
    f.conta === LOCAL && [`Mostrar no ${SISTEMA.explorador}`, () => api('/api/finder', { caminho: f.caminho })],
    '-',
    ['Desafixar', () => salvarDados((d) => d.fixados.splice(i, 1)).then(renderAll), 'perigo'],
  ]);
});

// arrastar fixados para reordenar; soltar arquivos num fixado copia para lá
let arrastandoFixo = null;
$('#nav').addEventListener('dragstart', (e) => {
  const b = e.target.closest('[data-fixo]');
  if (!b) return;
  arrastandoFixo = Number(b.dataset.fixo);
  b.classList.add('arrastando');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/x-decloud-fixo', String(arrastandoFixo));
});
$('#nav').addEventListener('dragend', () => { arrastandoFixo = null; renderNav(); });
$('#nav').addEventListener('dragover', (e) => {
  const b = e.target.closest('[data-fixo], [data-conta]');
  if (!b) return;
  e.preventDefault();
  document.querySelectorAll('.nav-item.alvo').forEach((x) => x.classList.remove('alvo'));
  b.classList.add('alvo');
});
$('#nav').addEventListener('drop', (e) => {
  const b = e.target.closest('[data-fixo], [data-conta]');
  document.querySelectorAll('.nav-item.alvo').forEach((x) => x.classList.remove('alvo'));
  if (!b) return;
  e.preventDefault();
  if (arrastandoFixo != null && b.dataset.fixo) {
    const de = arrastandoFixo;
    const para = Number(b.dataset.fixo);
    salvarDados((d) => { const [x] = d.fixados.splice(de, 1); d.fixados.splice(para, 0, x); }).then(renderNav);
    return;
  }
  const dados = e.dataTransfer.getData('text/x-decloud-itens');
  if (!dados) return;
  const destino = b.dataset.fixo ? S.dados.fixados[Number(b.dataset.fixo)] : { conta: b.dataset.conta, caminho: caminhoInicial(b.dataset.conta) };
  transferir(JSON.parse(dados), destino, e.altKey);
});

function estaFixado(conta, caminho) {
  return S.dados.fixados.findIndex((f) => f.conta === conta && f.caminho === caminho);
}
async function alternarFixado(conta, caminho) {
  const i = estaFixado(conta, caminho);
  const nome = caminho ? caminho.split('/').pop() : rotuloConta(conta);
  await salvarDados((d) => {
    if (i >= 0) d.fixados.splice(i, 1);
    else d.fixados.push({ id: `fx-${Date.now().toString(36)}`, nome, conta, caminho });
  });
  toast(i >= 0 ? `“${nome}” saiu dos fixados` : `“${nome}” fixado no menu`);
  renderAll();
}

// ---------------------------------------------------------------- render: painéis
function setModo(m) {
  S.modo = m;
  localStorage.setItem('decloud:modo', String(m));
  if (S.foco >= m) S.foco = 0;
  document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('ativo', Number(b.dataset.modo) === m));
  montarPaineis();
}
document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => setModo(Number(b.dataset.modo))));

function montarPaineis() {
  const box = $('#paineis');
  box.innerHTML = '';
  for (let i = 0; i < S.modo; i++) {
    const el = document.createElement('section');
    el.className = 'painel';
    el.dataset.i = i;
    box.appendChild(el);
    renderPainel(S.paineis[i]);
  }
}

function itensVisiveis(p) {
  let it = p.busca ? p.busca.itens : p.itens;
  if (!S.ocultos) it = it.filter((x) => !x.Name.startsWith('.'));
  if (p.filtro && !p.busca) {
    const f = semAcento(p.filtro);
    it = it.filter((x) => semAcento(x.Name).includes(f));
  }
  const { col, asc } = p.ordem;
  const k = asc ? 1 : -1;
  return [...it].sort((a, b) => {
    if (a.IsDir !== b.IsDir) return a.IsDir ? -1 : 1;
    if (col === 'tam') return ((a.Size || 0) - (b.Size || 0)) * k;
    if (col === 'data') return (new Date(a.ModTime) - new Date(b.ModTime)) * k;
    return a.Name.localeCompare(b.Name, 'pt-BR', { numeric: true, sensitivity: 'base' }) * k;
  });
}
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function renderPainel(p) {
  const i = S.paineis.indexOf(p);
  const el = document.querySelector(`.painel[data-i="${i}"]`);
  if (!el) return;
  el.classList.toggle('foco', S.modo > 1 && S.foco === i);

  const partes = p.caminho ? p.caminho.split('/') : [];
  const conta = contaInfo(p.conta);
  // no Mac, começa a migalha na pasta de usuário quando o caminho está dentro dela
  let base = 0;
  if (p.conta === LOCAL && S.home && (p.caminho + '/').startsWith(S.home + '/')) base = S.home.split('/').length;
  let mig = `<button class="conta-chip migalha" data-ir="${base ? esc(S.home) : ''}"><span class="ico">${p.conta === LOCAL ? I.mac : I.nuvem}</span>${base ? 'Início' : esc(rotuloConta(p.conta))}</button>`;
  partes.forEach((parte, k) => {
    if (k < base) return;
    mig += `<span class="migalha-sep">›</span><button class="migalha" data-ir="${esc(partes.slice(0, k + 1).join('/'))}">${esc(parte)}</button>`;
  });
  if (p.busca) mig += `<span class="migalha-sep">›</span><span class="migalha">Busca: “${esc(p.busca.texto)}”</span>`;

  const fixo = estaFixado(p.conta, p.caminho) >= 0;
  const visiveis = itensVisiveis(p);
  const seta = (c) => (p.ordem.col === c ? (p.ordem.asc ? ' ↑' : ' ↓') : '');

  let corpo;
  if (p.carregando) corpo = `<div class="estado"><div class="girando"></div></div>`;
  else if (p.erro) corpo = `<div class="estado erro"><div><b>Não consegui abrir esta pasta</b>${esc(p.erro)}</div></div>`;
  else if (!visiveis.length) corpo = `<div class="estado"><div><b>${p.filtro || p.busca ? 'Nada encontrado' : 'Pasta vazia'}</b>${p.busca ? 'Tente outro nome ou busque numa pasta acima.' : 'Arraste arquivos do outro painel para cá.'}</div></div>`;
  else if (p.vista === 'grade') {
    corpo = `<div class="lista grade" tabindex="0">${visiveis.map((it) => {
      const t = tipoDe(it);
      const thumb = t === 'img' && /^(jpe?g|png|gif|webp|avif|svg)$/.test(extDe(it.Name)) && (p.conta === LOCAL || (it.Size || 0) < 4e6)
        ? `<img loading="lazy" src="/arquivo?conta=${encodeURIComponent(p.conta)}&caminho=${encodeURIComponent(it.Path)}" alt="">` : `<span class="tipo-${t}">${iconeDe(t)}</span>`;
      return `<div class="bloco${p.sel.has(it.Path) ? ' sel' : ''}" draggable="true" data-p="${esc(it.Path)}" title="${esc(it.Name)}"><div class="big">${thumb}</div><div class="rot">${esc(it.Name)}</div></div>`;
    }).join('')}</div>`;
  } else {
    corpo = `<div class="cabecalho"><button data-ord="nome">Nome${seta('nome')}</button><button class="dir" data-ord="tam">Tamanho${seta('tam')}</button><button data-ord="data">Modificado${seta('data')}</button></div>
    <div class="lista" tabindex="0">${visiveis.map((it) => {
      const t = tipoDe(it);
      const onde = p.busca ? `<span class="caminho-busca">${esc(pai(it.Path).slice((p.caminho ? p.caminho.length + 1 : 0)) || '·')}</span>` : '';
      return `<div class="linha${p.sel.has(it.Path) ? ' sel' : ''}" draggable="true" data-p="${esc(it.Path)}">
        <div class="n"><span class="ico tipo-${t}">${iconeDe(t)}</span><span>${esc(it.Name)}</span>${onde}</div>
        <div class="tam">${it.IsDir ? '' : fmtTam(it.Size)}</div><div class="data">${fmtData(it.ModTime)}</div></div>`;
    }).join('')}</div>`;
  }

  const nSel = p.sel.size;
  const total = visiveis.length;
  const tamSel = [...p.sel].reduce((s, c) => { const x = visiveis.find((y) => y.Path === c); return s + (x && !x.IsDir ? x.Size || 0 : 0); }, 0);

  el.innerHTML = `
    <div class="barra">
      <button class="icone-btn" data-acao="voltar" title="Voltar" ${p.hist.length ? '' : 'disabled'}>${I.voltar}</button>
      <button class="icone-btn" data-acao="avancar" title="Avançar" ${p.fut.length ? '' : 'disabled'}>${I.avancar}</button>
      <button class="icone-btn" data-acao="subir" title="Pasta de cima (${atalho('⌘↑')})" ${p.caminho || p.busca ? '' : 'disabled'}>${I.subir}</button>
      <div class="migalhas">${mig}</div>
      <button class="icone-btn${fixo ? ' ligado' : ''}" data-acao="fixar" title="${fixo ? 'Desafixar esta pasta' : 'Fixar esta pasta no menu'}">${I.pino}</button>
      <button class="icone-btn" data-acao="nova" title="Nova pasta (${atalho('⇧⌘N')})">${I.novaPasta}</button>
      <button class="icone-btn" data-acao="vista" title="${p.vista === 'lista' ? 'Ver em grade' : 'Ver em lista'}">${p.vista === 'lista' ? I.grade : I.lista}</button>
      <button class="icone-btn" data-acao="atualizar" title="Atualizar (${atalho('⌘R')})">${I.atualizar}</button>
    </div>
    <div class="busca-linha"><span class="ico">${I.busca}</span><input class="filtro" placeholder="Filtrar esta pasta · ↵ busca nas subpastas (${atalho('⌘F')})" value="${esc(p.filtro)}" data-filtro></div>
    ${corpo}
    <div class="rodape"><span>${nSel ? `${nSel} selecionado${nSel > 1 ? 's' : ''}${tamSel ? ' · ' + fmtTam(tamSel) : ''}` : `${total} ite${total === 1 ? 'm' : 'ns'}`}</span><span>${esc(conta ? nomeProvedor(conta.tipo) : '')}</span></div>`;
}

function renderAll() {
  renderNav();
  S.paineis.slice(0, S.modo).forEach(renderPainel);
}

// ---------------------------------------------------------------- eventos dos painéis
const painelDe = (el) => S.paineis[Number(el.closest('.painel')?.dataset.i)];

$('#paineis').addEventListener('mousedown', (e) => {
  const el = e.target.closest('.painel');
  if (!el) return;
  const i = Number(el.dataset.i);
  if (S.foco !== i) { S.foco = i; document.querySelectorAll('.painel').forEach((x) => x.classList.toggle('foco', S.modo > 1 && Number(x.dataset.i) === i)); renderNav(); }
});

$('#paineis').addEventListener('click', (e) => {
  const p = painelDe(e.target);
  if (!p) return;
  const acao = e.target.closest('[data-acao]')?.dataset.acao;
  if (acao) return acaoBarra(p, acao);
  const m = e.target.closest('[data-ir]');
  if (m) return ir(p, p.conta, m.dataset.ir);
  const ord = e.target.closest('[data-ord]');
  if (ord) {
    const c = ord.dataset.ord;
    p.ordem = { col: c, asc: p.ordem.col === c ? !p.ordem.asc : c === 'nome' };
    return renderPainel(p);
  }
  const linha = e.target.closest('[data-p]');
  if (linha) {
    // duplo clique feito à mão: o primeiro clique redesenha a lista e o navegador perde o dblclick
    const agora = Date.now();
    const duplo = ultimoClique.caminho === linha.dataset.p && agora - ultimoClique.t < 450 && !cmd(e) && !e.shiftKey;
    ultimoClique = { caminho: duplo ? null : linha.dataset.p, t: agora };
    if (duplo) return abrirItem(p, achar(p, linha.dataset.p));
    return selecionar(p, linha.dataset.p, e);
  }
  if (e.target.closest('.lista')) { p.sel.clear(); renderPainel(p); }
});
let ultimoClique = { caminho: null, t: 0 };

function selecionar(p, caminho, e) {
  const vis = itensVisiveis(p).map((x) => x.Path);
  if (e.shiftKey && p.ancora) {
    const a = vis.indexOf(p.ancora);
    const b = vis.indexOf(caminho);
    if (!cmd(e)) p.sel.clear();
    for (let k = Math.min(a, b); k <= Math.max(a, b); k++) p.sel.add(vis[k]);
  } else if (cmd(e)) {
    p.sel.has(caminho) ? p.sel.delete(caminho) : p.sel.add(caminho);
    p.ancora = caminho;
  } else {
    p.sel = new Set([caminho]);
    p.ancora = caminho;
  }
  renderPainel(p);
  document.querySelector(`.painel[data-i="${S.paineis.indexOf(p)}"] .lista`)?.focus({ preventScroll: true });
}

const achar = (p, caminho) => (p.busca ? p.busca.itens : p.itens).find((x) => x.Path === caminho);

function abrirItem(p, it) {
  if (!it) return;
  if (it.IsDir) return ir(p, p.conta, it.Path);
  previsualizar(p.conta, it);
}

$('#paineis').addEventListener('input', (e) => {
  if (!e.target.matches('[data-filtro]')) return;
  const p = painelDe(e.target);
  p.filtro = e.target.value;
  if (p.busca && !p.filtro) p.busca = null;
  const pos = e.target.selectionStart;
  renderPainel(p);
  const novo = document.querySelector(`.painel[data-i="${S.paineis.indexOf(p)}"] [data-filtro]`);
  novo.focus();
  novo.setSelectionRange(pos, pos);
});
$('#paineis').addEventListener('keydown', async (e) => {
  if (!e.target.matches('[data-filtro]')) return;
  const p = painelDe(e.target);
  if (e.key === 'Escape') { p.filtro = ''; p.busca = null; renderPainel(p); return; }
  if (e.key !== 'Enter' || !p.filtro.trim()) return;
  const texto = p.filtro.trim();
  p.carregando = true;
  renderPainel(p);
  try {
    const { itens } = await api('/api/buscar', { conta: p.conta, caminho: p.caminho, texto });
    p.busca = { texto, itens };
    p.sel.clear();
  } catch (err) { toast(err.message, true); }
  p.carregando = false;
  renderPainel(p);
});

async function acaoBarra(p, acao) {
  if (acao === 'voltar') return voltar(p);
  if (acao === 'avancar') return avancar(p);
  if (acao === 'subir') return subir(p);
  if (acao === 'atualizar') return carregar(p, { manterSel: true });
  if (acao === 'fixar') return alternarFixado(p.conta, p.caminho);
  if (acao === 'vista') { p.vista = p.vista === 'lista' ? 'grade' : 'lista'; return renderPainel(p); }
  if (acao === 'nova') return novaPasta(p);
}

async function novaPasta(p) {
  const nome = await perguntar('Nova pasta', `Dentro de ${rotuloConta(p.conta)}/${p.caminho || ''}`, '');
  if (!nome) return;
  try {
    await api('/api/nova-pasta', { conta: p.conta, caminho: p.caminho, nome });
    await carregar(p);
    p.sel = new Set([[p.caminho, nome].filter(Boolean).join('/')]);
    renderPainel(p);
  } catch (e) { toast(e.message, true); }
}

// ---------------------------------------------------------------- arrastar e soltar entre painéis
$('#paineis').addEventListener('dragstart', (e) => {
  const linha = e.target.closest('[data-p]');
  if (!linha) return;
  const p = painelDe(linha);
  if (!p.sel.has(linha.dataset.p)) { p.sel = new Set([linha.dataset.p]); renderPainel(p); }
  const itens = [...p.sel].map((c) => ({ conta: p.conta, caminho: c, pasta: !!achar(p, c)?.IsDir }));
  e.dataTransfer.setData('text/x-decloud-itens', JSON.stringify(itens));
  e.dataTransfer.setData('text/x-decloud-de', String(S.paineis.indexOf(p)));
  e.dataTransfer.effectAllowed = 'copyMove';
});
$('#paineis').addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('text/x-decloud-itens')) return;
  const el = e.target.closest('.painel');
  if (!el) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = e.altKey ? 'move' : 'copy';
  document.querySelectorAll('.painel.soltar').forEach((x) => x !== el && x.classList.remove('soltar'));
  el.classList.add('soltar');
});
$('#paineis').addEventListener('dragleave', (e) => {
  const el = e.target.closest('.painel');
  if (el && !el.contains(e.relatedTarget)) el.classList.remove('soltar');
});
$('#paineis').addEventListener('drop', (e) => {
  const el = e.target.closest('.painel');
  document.querySelectorAll('.painel.soltar').forEach((x) => x.classList.remove('soltar'));
  if (!el) return;
  e.preventDefault();
  const itens = JSON.parse(e.dataTransfer.getData('text/x-decloud-itens') || '[]');
  const p = painelDe(el);
  // soltar em cima de uma pasta manda para dentro dela
  const linha = e.target.closest('[data-p]');
  const alvo = linha && achar(p, linha.dataset.p)?.IsDir ? linha.dataset.p : p.caminho;
  if (itens.some((it) => it.conta === p.conta && (it.caminho === alvo || pai(it.caminho) === alvo))) return;
  transferir(itens, { conta: p.conta, caminho: alvo }, e.altKey);
});

async function transferir(itens, destino, mover = false) {
  if (!itens.length) return;
  try {
    await api('/api/copiar', { itens, destino, mover });
    toast(`${mover ? 'Movendo' : 'Copiando'} ${itens.length} ite${itens.length > 1 ? 'ns' : 'm'} para ${rotuloConta(destino.conta)}/${(destino.caminho || '').split('/').pop()}`);
    abrirGaveta();
    pollTransf();
  } catch (e) { toast(e.message, true); }
}

// ---------------------------------------------------------------- menu de contexto
function menu(x, y, itens) {
  const m = $('#menu');
  m.innerHTML = itens.filter(Boolean).map((it, k) => (it === '-' ? '<hr>' : `<button data-k="${k}" class="${it[2] || ''}">${esc(it[0])}${it[3] ? `<kbd>${atalho(it[3])}</kbd>` : ''}</button>`)).join('');
  const lista = itens.filter(Boolean);
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
  m.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
  m.onclick = (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    m.hidden = true;
    lista[Number(b.dataset.k)][1]();
  };
}
document.addEventListener('mousedown', (e) => { if (!e.target.closest('#menu')) $('#menu').hidden = true; });

$('#paineis').addEventListener('contextmenu', (e) => {
  const p = painelDe(e.target);
  if (!p) return;
  e.preventDefault();
  const linha = e.target.closest('[data-p]');
  if (linha && !p.sel.has(linha.dataset.p)) { p.sel = new Set([linha.dataset.p]); p.ancora = linha.dataset.p; renderPainel(p); }
  const sel = [...p.sel].map((c) => achar(p, c)).filter(Boolean);
  const outro = S.modo > 1 ? S.paineis[1 - S.paineis.indexOf(p)] : null;
  const um = sel.length === 1 ? sel[0] : null;
  const itens = (lista) => lista.map((it) => ({ conta: p.conta, caminho: it.Path, pasta: it.IsDir }));
  if (!sel.length) {
    return menu(e.clientX, e.clientY, [
      ['Nova pasta', () => novaPasta(p), '', '⇧⌘N'],
      [estaFixado(p.conta, p.caminho) >= 0 ? 'Desafixar esta pasta' : 'Fixar esta pasta', () => alternarFixado(p.conta, p.caminho)],
      ['Atualizar', () => carregar(p), '', '⌘R'],
      [S.ocultos ? 'Esconder arquivos ocultos' : 'Mostrar arquivos ocultos', () => { S.ocultos = !S.ocultos; localStorage.setItem('decloud:ocultos', S.ocultos ? '1' : ''); renderAll(); }, '', '⇧⌘.'],
      p.conta === LOCAL && [`Abrir no ${SISTEMA.explorador}`, () => api('/api/finder', { caminho: p.caminho, revelar: false })],
    ]);
  }
  menu(e.clientX, e.clientY, [
    um && ['Abrir', () => abrirItem(p, um), '', '↵'],
    um?.IsDir && ['Abrir no outro painel', () => { if (S.modo === 1) setModo(2); ir(S.paineis[1 - S.paineis.indexOf(p)], p.conta, um.Path); }],
    outro && [`Copiar para o outro painel`, () => transferir(itens(sel), { conta: outro.conta, caminho: outro.caminho }), '', 'F5'],
    outro && [`Mover para o outro painel`, () => transferir(itens(sel), { conta: outro.conta, caminho: outro.caminho }, true), '', 'F6'],
    ['Copiar para…', () => escolherDestino(itens(sel), false)],
    p.conta !== LOCAL && ['Baixar para Downloads', () => transferir(itens(sel), { conta: LOCAL, caminho: `${S.home}/Downloads` })],
    '-',
    um?.IsDir && [estaFixado(p.conta, um.Path) >= 0 ? 'Desafixar' : 'Fixar no menu', () => alternarFixado(p.conta, um.Path)],
    um && ['Renomear', () => renomear(p, um), '', 'F2'],
    um && p.conta !== LOCAL && ['Copiar link de compartilhamento', () => linkPublico(p.conta, um)],
    p.conta === LOCAL && [`Mostrar no ${SISTEMA.explorador}`, () => api('/api/finder', { caminho: sel[0].Path })],
    ['Copiar caminho', () => navigator.clipboard.writeText(sel.map((it) => (p.conta === LOCAL ? '/' : `${p.conta}:`) + it.Path).join('\n')).then(() => toast('Caminho copiado'))],
    '-',
    ['Apagar', () => apagar(p, sel), 'perigo', '⌘⌫'],
  ]);
});

async function renomear(p, it) {
  const nome = await perguntar('Renomear', it.Path, it.Name);
  if (!nome || nome === it.Name) return;
  try {
    const r = await api('/api/renomear', { conta: p.conta, caminho: it.Path, nome, pasta: it.IsDir });
    await carregar(p);
    p.sel = new Set([r.caminho]);
    renderPainel(p);
  } catch (e) { toast(e.message, true); }
}

async function apagar(p, sel) {
  if (!sel.length) return;
  const ondeVai = p.conta === LOCAL ? `vai para a ${SISTEMA.lixeira}` : `vai para a lixeira do ${nomeProvedor(contaInfo(p.conta)?.tipo)} (se o serviço tiver lixeira)`;
  const nomes = sel.length === 1 ? `“${sel[0].Name}”` : `${sel.length} itens`;
  if (!confirm(`Apagar ${nomes}? O que for apagado ${ondeVai}.`)) return;
  try {
    await api('/api/apagar', { itens: sel.map((it) => ({ conta: p.conta, caminho: it.Path, pasta: it.IsDir })) });
    toast(`${nomes} apagado${sel.length > 1 ? 's' : ''}`);
    carregar(p);
  } catch (e) { toast(e.message, true); }
}

async function linkPublico(conta, it) {
  toast('Gerando link…');
  try {
    const r = await api('/api/link', { conta, caminho: it.Path });
    await navigator.clipboard.writeText(r.url);
    toast('Link copiado');
  } catch (e) { toast(e.message, true); }
}

// ---------------------------------------------------------------- teclado
document.addEventListener('keydown', (e) => {
  if (!$('#menu').hidden && e.key === 'Escape') { $('#menu').hidden = true; return; }
  if (!$('#modal-fundo').hidden) { if (e.key === 'Escape') fecharModal(); return; }
  if (e.target.matches('input, select, textarea')) return;
  const p = S.paineis[S.foco];
  if (!p) return;
  const vis = itensVisiveis(p);
  const sel = [...p.sel].map((c) => achar(p, c)).filter(Boolean);
  const outro = S.modo > 1 ? S.paineis[1 - S.foco] : null;
  const k = e.key;
  if (cmd(e) && (k === '1' || k === '2')) { e.preventDefault(); return setModo(Number(k)); }
  if (k === 'Tab' && S.modo > 1) { e.preventDefault(); S.foco = 1 - S.foco; return renderAll(); }
  if (cmd(e) && e.shiftKey && k === '.') { e.preventDefault(); S.ocultos = !S.ocultos; localStorage.setItem('decloud:ocultos', S.ocultos ? '1' : ''); return renderAll(); }
  if (cmd(e) && k === 'r') { e.preventDefault(); return carregar(p, { manterSel: true }); }
  if (cmd(e) && k === 'ArrowUp') { e.preventDefault(); return subir(p); }
  if (cmd(e) && e.shiftKey && k.toLowerCase() === 'n') { e.preventDefault(); return novaPasta(p); }
  if (cmd(e) && k === 'a') { e.preventDefault(); p.sel = new Set(vis.map((x) => x.Path)); return renderPainel(p); }
  if (cmd(e) && k === 'f') { e.preventDefault(); return document.querySelector(`.painel[data-i="${S.foco}"] [data-filtro]`)?.focus(); }
  if (k === 'Backspace' && cmd(e)) { e.preventDefault(); return apagar(p, sel); }
  if (k === 'Backspace' || (k === '[' && cmd(e))) { e.preventDefault(); return voltar(p); }
  if (k === 'Enter' && sel.length === 1) { e.preventDefault(); return abrirItem(p, sel[0]); }
  if (k === ' ' && sel.length === 1 && !sel[0].IsDir) { e.preventDefault(); return previsualizar(p.conta, sel[0]); }
  if (k === 'F2' && sel.length === 1) { e.preventDefault(); return renomear(p, sel[0]); }
  if ((k === 'F5' || k === 'F6') && outro && sel.length) {
    e.preventDefault();
    return transferir(sel.map((it) => ({ conta: p.conta, caminho: it.Path, pasta: it.IsDir })), { conta: outro.conta, caminho: outro.caminho }, k === 'F6');
  }
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    e.preventDefault();
    if (!vis.length) return;
    const atual = vis.findIndex((x) => x.Path === p.ancora);
    const passo = p.vista === 'grade' ? (k === 'ArrowDown' ? colunasGrade() : -colunasGrade()) : (k === 'ArrowDown' ? 1 : -1);
    const n = Math.max(0, Math.min(vis.length - 1, atual < 0 ? 0 : atual + passo));
    if (e.shiftKey) p.sel.add(vis[n].Path); else p.sel = new Set([vis[n].Path]);
    p.ancora = vis[n].Path;
    renderPainel(p);
    document.querySelector(`.painel[data-i="${S.foco}"] [data-p="${CSS.escape(vis[n].Path)}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  if (p.vista === 'grade' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
    e.preventDefault();
    const atual = vis.findIndex((x) => x.Path === p.ancora);
    const n = Math.max(0, Math.min(vis.length - 1, atual + (k === 'ArrowRight' ? 1 : -1)));
    p.sel = new Set([vis[n].Path]);
    p.ancora = vis[n].Path;
    renderPainel(p);
  }
});
function colunasGrade() {
  const g = document.querySelector(`.painel[data-i="${S.foco}"] .grade`);
  return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 1;
}

// ---------------------------------------------------------------- janelas
function abrirModal(html, largo = false) {
  $('#modal').innerHTML = html;
  $('#modal').classList.toggle('largo', largo);
  $('#modal-fundo').hidden = false;
}
function fecharModal() {
  $('#modal-fundo').hidden = true;
  $('#modal').innerHTML = '';
  fecharModal.depois?.();
  fecharModal.depois = null;
}
$('#modal-fundo').addEventListener('mousedown', (e) => { if (e.target.id === 'modal-fundo') fecharModal(); });

function perguntar(titulo, sub, valor) {
  return new Promise((ok) => {
    abrirModal(`<h3>${esc(titulo)}</h3><p class="sub">${esc(sub)}</p>
      <form id="f-perg"><input class="hu-input" style="width:100%" id="perg" value="${esc(valor)}" autocomplete="off">
      <div class="acoes"><button type="button" class="hu-button hu-button--secondary" id="perg-cancela">Cancelar</button><button class="hu-button hu-button--primary">OK</button></div></form>`);
    const inp = $('#perg');
    inp.focus();
    const ponto = valor.lastIndexOf('.');
    inp.setSelectionRange(0, ponto > 0 ? ponto : valor.length);
    fecharModal.depois = () => ok(null);
    $('#perg-cancela').onclick = fecharModal;
    $('#f-perg').onsubmit = (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      fecharModal.depois = null;
      fecharModal();
      ok(v || null);
    };
  });
}

function previsualizar(conta, it) {
  const url = `/arquivo?conta=${encodeURIComponent(conta)}&caminho=${encodeURIComponent(it.Path)}`;
  const t = tipoDe(it);
  const ext = extDe(it.Name);
  let corpo;
  if (t === 'img' && /^(jpe?g|png|gif|webp|avif|svg|heic|tiff?|bmp)$/.test(ext)) corpo = `<img src="${url}" alt="">`;
  else if (t === 'video' && /^(mp4|mov|m4v|webm)$/.test(ext)) corpo = `<video src="${url}" controls autoplay></video>`;
  else if (t === 'audio') corpo = `<audio src="${url}" controls autoplay></audio>`;
  else if (ext === 'pdf') corpo = `<iframe src="${url}"></iframe>`;
  else if (/^(txt|md|srt|json|csv|xml|html|edl|log)$/.test(ext) && (it.Size || 0) < 2e6) corpo = `<pre id="prev-txt">Carregando…</pre>`;
  else corpo = `<div class="estado"><div><span class="tipo-${t}" style="display:inline-block;width:64px">${iconeDe(t)}</span><b>Sem pré-visualização</b>Use “Baixar” ou abra no app do arquivo.</div></div>`;
  abrirModal(`<h3>${esc(it.Name)}</h3><p class="sub">${fmtTam(it.Size)} · ${fmtData(it.ModTime)} · ${esc(rotuloConta(conta))}</p>
    <div class="preview">${corpo}</div>
    <div class="acoes">${conta === LOCAL ? `<button class="hu-button hu-button--secondary" id="prev-abrir">Abrir no app padrão</button>` : `<button class="hu-button hu-button--secondary" id="prev-baixar">Baixar para Downloads</button>`}<button class="hu-button hu-button--primary" id="prev-fechar">Fechar</button></div>`, true);
  $('#prev-fechar').onclick = fecharModal;
  $('#prev-abrir')?.addEventListener('click', () => api('/api/finder', { caminho: it.Path, revelar: false }));
  $('#prev-baixar')?.addEventListener('click', () => { fecharModal(); transferir([{ conta, caminho: it.Path, pasta: false }], { conta: LOCAL, caminho: `${S.home}/Downloads` }); });
  if ($('#prev-txt')) fetch(url).then((r) => r.text()).then((x) => { $('#prev-txt').textContent = x; });
}

function escolherDestino(itens, mover) {
  const opcoes = [
    ...S.dados.fixados.map((f) => ({ rot: `📌 ${f.nome}`, conta: f.conta, caminho: f.caminho })),
    ...S.contas.map((c) => ({ rot: `${c.rotulo} (raiz)`, conta: c.nome, caminho: caminhoInicial(c.nome) })),
  ];
  abrirModal(`<h3>${mover ? 'Mover' : 'Copiar'} ${itens.length} ite${itens.length > 1 ? 'ns' : 'm'} para…</h3><p class="sub">Escolha um fixado ou a raiz de uma conta.</p>
    <div class="campo"><select id="dest">${opcoes.map((o, k) => `<option value="${k}">${esc(o.rot)}</option>`).join('')}</select></div>
    <div class="acoes"><button class="hu-button hu-button--secondary" id="d-cancela">Cancelar</button><button class="hu-button hu-button--primary" id="d-ok">${mover ? 'Mover' : 'Copiar'}</button></div>`);
  $('#d-cancela').onclick = fecharModal;
  $('#d-ok').onclick = () => {
    const o = opcoes[Number($('#dest').value)];
    fecharModal();
    transferir(itens, { conta: o.conta, caminho: o.caminho }, mover);
  };
}

// ---------------------------------------------------------------- conectar conta
$('#btn-conectar').addEventListener('click', abrirConectar);
function abrirConectar() {
  let tipo = 'drive';
  const desenhar = () => {
    const pv = PROVEDORES[tipo];
    const sugestao = { drive: 'gdrive', onedrive: 'onedrive', dropbox: 'dropbox' }[tipo] || tipo;
    abrirModal(`<h3>Conectar conta</h3><p class="sub">A conta fica guardada no rclone deste computador (${SISTEMA.rclone}). Nada passa por servidor da deNoise.</p>
      <div class="provedores">${Object.entries(PROVEDORES).map(([k, v]) => `<button class="prov${k === tipo ? ' ativo' : ''}" data-tipo="${k}"><b>${v.nome}</b><small>${v.dica}</small></button>`).join('')}</div>
      <form id="f-con" style="margin-top:16px">
        <div class="campo"><label>Nome curto da conta (sem espaço)</label><input name="nome" value="${sugestao}" pattern="[A-Za-z0-9_\\-]+" required></div>
        ${(pv.campos || []).map(([k, rot, t]) => `<div class="campo"><label>${rot}</label><input name="${k}" type="${t || 'text'}" autocomplete="off"></div>`).join('')}
        ${tipo === 'drive' ? `<details class="campo"><summary style="color:var(--fraco);cursor:pointer">Chave própria do Google (opcional, deixa o Drive mais rápido)</summary>
          <div class="campo" style="margin-top:10px"><label>Client ID</label><input name="client_id" autocomplete="off"></div>
          <div class="campo"><label>Client secret</label><input name="client_secret" autocomplete="off"></div></details>` : ''}
        ${pv.oauth ? `<p class="aviso">Ao clicar em Conectar, o navegador abre a página de login do ${pv.nome}. Entre na conta e autorize; depois volte para cá.</p>` : ''}
        <div id="con-estado"></div>
        <div class="acoes"><button type="button" class="hu-button hu-button--secondary" id="con-cancela">Cancelar</button><button class="hu-button hu-button--primary" id="con-ok">Conectar</button></div>
      </form>`);
    document.querySelectorAll('.prov').forEach((b) => b.onclick = () => { tipo = b.dataset.tipo; desenhar(); });
    $('#con-cancela').onclick = fecharModal;
    $('#f-con').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const nome = f.nome;
      delete f.nome;
      if (S.contas.some((c) => c.nome === nome)) return toast('Já existe uma conta com esse nome', true);
      $('#con-ok').disabled = true;
      $('#con-estado').innerHTML = `<p class="sub" style="display:flex;gap:10px;align-items:center"><span class="girando"></span>${pv.oauth ? 'Esperando a autorização no navegador…' : 'Conectando…'}</p>`;
      try {
        const { id } = await api('/api/conectar', { nome, tipo, params: f });
        for (;;) {
          await new Promise((r) => setTimeout(r, 1000));
          const st = await api(`/api/conexao?id=${id}`);
          if (st.status === 'aguardando') continue;
          if (st.status !== 'ok') throw new Error(st.log || 'Falhou');
          break;
        }
        fecharModal();
        toast(`${pv.nome} conectado`);
        await carregarContas();
        ir(S.paineis[S.foco], nome);
      } catch (err) {
        $('#con-ok').disabled = false;
        $('#con-estado').innerHTML = `<p class="aviso" style="white-space:pre-wrap">${esc(err.message).slice(-600)}</p>`;
      }
    };
  };
  desenhar();
}

// ---------------------------------------------------------------- sincronizar
$('#btn-sync').addEventListener('click', () => {
  const [a, b] = S.paineis;
  abrirSync({ origem: { conta: a.conta, caminho: a.caminho }, destino: { conta: b.conta, caminho: b.caminho }, modo: 'copiar' });
});

function abrirSync(cfg) {
  let { origem, destino, modo } = JSON.parse(JSON.stringify(cfg));
  const nomeSalvo = cfg.nome || '';
  const lado = (l, rot) => `<div class="lado"><small>${rot}</small><b title="${esc(l.caminho)}">${esc(rotuloConta(l.conta))}</b><small>/${esc(l.caminho || '')}</small></div>`;
  const desenhar = () => {
    abrirModal(`<h3>Sincronizar${nomeSalvo ? `: ${esc(nomeSalvo)}` : ''}</h3><p class="sub">Usa a pasta aberta em cada painel. Compare antes para ver o que vai acontecer.</p>
      <div class="sync-lados">${lado(origem, 'Origem')}<button class="icone-btn" id="s-troca" title="Inverter">${I.sync}</button>${lado(destino, 'Destino')}</div>
      <div class="modos">
        <button class="prov${modo === 'copiar' ? ' ativo' : ''}" data-modo="copiar"><b>Copiar novidades</b><small>Manda o que é novo ou mudou. Não apaga nada no destino.</small></button>
        <button class="prov${modo === 'espelhar' ? ' ativo' : ''}" data-modo="espelhar"><b>Espelhar</b><small>Destino fica idêntico à origem. Apaga o que sobra lá.</small></button>
      </div>
      ${modo === 'espelhar' ? `<p class="aviso">Espelhar apaga no destino tudo o que não existe na origem. Compare antes.</p>` : ''}
      <div id="s-res"></div>
      <div class="acoes"><button class="hu-button hu-button--secondary" id="s-salvar">Salvar no menu</button><button class="hu-button hu-button--secondary" id="s-comparar">Comparar</button><button class="hu-button hu-button--primary" id="s-ir">Sincronizar</button></div>`);
    $('#s-troca').onclick = () => { [origem, destino] = [destino, origem]; desenhar(); };
    document.querySelectorAll('.modos .prov').forEach((b) => b.onclick = () => { modo = b.dataset.modo; desenhar(); });
    $('#s-comparar').onclick = async () => {
      $('#s-res').innerHTML = `<p class="sub" style="display:flex;gap:10px;align-items:center"><span class="girando"></span>Comparando… (pastas grandes na nuvem demoram)</p>`;
      try {
        const r = await api('/api/comparar', { origem, destino });
        const bloco = (t, l) => (l.length ? `<h4>${t} (${l.length})</h4>${l.slice(0, 200).map((x) => `<div>${esc(x)}</div>`).join('')}${l.length > 200 ? `<div>… e mais ${l.length - 200}</div>` : ''}` : '');
        $('#s-res').innerHTML = `<div class="resultado">
          <div>${r.iguais.length} iguais · ${r.so_origem.length} só na origem · ${r.diferentes.length} diferentes · ${r.so_destino.length} só no destino</div>
          ${bloco('Vão para o destino (só na origem)', r.so_origem)}${bloco('Vão ser atualizados (diferentes)', r.diferentes)}
          ${bloco(modo === 'espelhar' ? 'Vão ser APAGADOS no destino' : 'Só no destino (ficam como estão)', r.so_destino)}${bloco('Erros', r.erro)}</div>`;
      } catch (e) { $('#s-res').innerHTML = `<p class="aviso">${esc(e.message)}</p>`; }
    };
    $('#s-ir').onclick = async () => {
      if (modo === 'espelhar' && !confirm('Espelhar vai apagar no destino o que não existe na origem. Continuar?')) return;
      try {
        await api('/api/sincronizar', { origem, destino, modo });
        fecharModal();
        abrirGaveta();
        pollTransf();
      } catch (e) { toast(e.message, true); }
    };
    $('#s-salvar').onclick = async () => {
      const nome = await perguntar('Salvar sincronização', 'Aparece no menu para rodar de novo com um clique.', nomeSalvo || `${(origem.caminho || rotuloConta(origem.conta)).split('/').pop()} → ${rotuloConta(destino.conta)}`);
      if (!nome) return desenhar();
      await salvarDados((d) => {
        const i = d.sincronizacoes.findIndex((s) => s.nome === nome);
        const s = { nome, origem, destino, modo };
        if (i >= 0) d.sincronizacoes[i] = s; else d.sincronizacoes.push(s);
      });
      renderNav();
      desenhar();
      toast('Sincronização salva no menu');
    };
  };
  desenhar();
}

// ---------------------------------------------------------------- transferências
function abrirGaveta() { $('#gaveta').hidden = false; }
$('#btn-transf').addEventListener('click', () => { $('#gaveta').hidden = !$('#gaveta').hidden; renderTransf(); });
$('#btn-fechar-gaveta').addEventListener('click', () => { $('#gaveta').hidden = true; });
$('#btn-limpar').addEventListener('click', async () => { await api('/api/limpar', {}); pollTransf(); });
$('#lista-transf').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-parar]');
  if (b) { await api('/api/parar', { jobid: b.dataset.parar }); pollTransf(); }
});

const ativos = new Set();
function renderTransf() {
  const lista = S.transf;
  const rodando = lista.filter((t) => !t.terminou).length;
  $('#badge').hidden = !rodando;
  $('#badge').textContent = rodando;
  if (!lista.length) { $('#lista-transf').innerHTML = `<div class="estado" style="padding:24px">Nenhuma transferência por enquanto.</div>`; return; }
  $('#lista-transf').innerHTML = lista.map((t) => {
    const pct = t.total ? Math.round((t.bytes / t.total) * 100) : t.terminou ? 100 : 0;
    const estado = !t.terminou ? 'rodando' : t.sucesso ? 'ok' : 'falhou';
    const nomeO = t.origem.split('/').pop() || t.origem;
    const info = !t.terminou
      ? `${pct}% · ${fmtTam(t.bytes)} de ${fmtTam(t.total)}${t.velocidade ? ' · ' + fmtVel(t.velocidade) : ''}${t.eta ? ' · falta ' + fmtEta(t.eta) : ''}`
      : t.sucesso ? `Concluído · ${t.arquivos} arquivo${t.arquivos === 1 ? '' : 's'} · ${fmtTam(t.bytes)}` : 'Falhou';
    return `<div class="transf ${estado}">
      <div class="tt">${esc(t.tipo[0].toUpperCase() + t.tipo.slice(1))} <b>${esc(nomeO)}</b> <small>→ ${esc(t.destino)}</small></div>
      <div class="info">${info}${!t.terminou ? ` · <button class="parar" data-parar="${t.jobid}">parar</button>` : ''}</div>
      <div class="barra-p"><i style="width:${pct}%"></i></div>
      ${t.erro && t.terminou && !t.sucesso ? `<div class="err">${esc(t.erro)}</div>` : ''}</div>`;
  }).join('');
}

let pollTimer = null;
async function pollTransf() {
  clearTimeout(pollTimer);
  try {
    const { itens } = await api('/api/transferencias');
    // quando uma transferência termina, atualiza os painéis que mostram o destino
    for (const t of itens) {
      if (!t.terminou) ativos.add(t.id);
      else if (ativos.has(t.id)) {
        ativos.delete(t.id);
        S.paineis.forEach((p) => {
          const aqui = `${p.conta}:${p.caminho}`;
          if (t.destino.startsWith(aqui) || t.origem.startsWith(aqui)) carregar(p, { manterSel: true });
        });
        if (!t.sucesso) toast(`Falhou: ${t.origem.split('/').pop()}`, true);
      }
    }
    S.transf = itens;
    renderTransf();
    pollTimer = setTimeout(pollTransf, itens.some((t) => !t.terminou) ? 1000 : 6000);
  } catch {
    pollTimer = setTimeout(pollTransf, 6000);
  }
}

// ---------------------------------------------------------------- início
async function carregarContas() {
  const r = await api('/api/contas');
  S.contas = r.contas;
  S.home = r.home;
  renderNav();
  for (const c of S.contas) {
    if (c.incompleta) continue;
    api('/api/espaco', { conta: c.nome }).then((a) => { S.cotas[c.nome] = a; renderNav(); }).catch(() => {});
  }
}

async function iniciar() {
  S.dados = await api('/api/dados');
  await carregarContas();
  const salvo = JSON.parse(localStorage.getItem('decloud:paineis') || 'null');
  const nuvem = S.contas.find((c) => c.nome !== LOCAL);
  const padrao = [{ conta: LOCAL, caminho: S.home }, nuvem ? { conta: nuvem.nome, caminho: '' } : { conta: LOCAL, caminho: `${S.home}/Downloads` }];
  S.paineis = (salvo || padrao).map((x, i) => {
    const ok = S.contas.some((c) => c.nome === x.conta.split(',')[0]);
    const base = ok ? x : padrao[i];
    const p = novoPainel(base.conta, base.caminho);
    if (x.vista) p.vista = x.vista;
    return p;
  });
  setModo(S.modo);
  S.paineis.forEach((p) => carregar(p));
  pollTransf();
  addEventListener('beforeunload', () => {
    localStorage.setItem('decloud:paineis', JSON.stringify(S.paineis.map((p) => ({ conta: p.conta, caminho: p.caminho, vista: p.vista }))));
  });
  setInterval(() => localStorage.setItem('decloud:paineis', JSON.stringify(S.paineis.map((p) => ({ conta: p.conta, caminho: p.caminho, vista: p.vista })))), 5000);
}
iniciar().catch((e) => toast(e.message, true));
