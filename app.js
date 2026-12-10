import { db, MODO_TESTE } from './db.js';
import { esc, dinheiro, lerValor, valorParaCampo, soma, hojeISO, addDias, addMeses, mesAtual, mesDe, nomeMes, nomeDia, horaCurta } from './util.js';

function mesFatura(dataISO, cartao) {
  const diaNum = Number(String(dataISO).slice(8, 10));
  const [y, m] = String(mesDe(dataISO)).split('-').map(Number);
  const dias = new Date(y, m, 0).getDate();
  let fechamento = mesDe(dataISO);
  if (diaNum >= Math.min(cartao.dia_fechamento, dias)) fechamento = addMeses(fechamento, 1);
  return cartao.dia_vencimento > cartao.dia_fechamento ? fechamento : addMeses(fechamento, 1);
}
function dividir(total, n) {
  const cent = Math.round(total * 100);
  const base = Math.floor(cent / n);
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? cent - base * n : 0)) / 100);
}

const st = {
  user: null,
  tela: 'hoje',
  mes: mesAtual(),
  cats: [],
  cartoes: [],
  avisoVisto: false,
  filtro: 'todos',
  passados: false,
  vistaClientes: 'lista',
  ano: new Date().getFullYear(),
  rankTipo: 'feito'
};
const app = document.getElementById('app');
let renderSeq = 0;

const PADRAO_SERVICOS = ['Lavagem simples', 'Lavagem completa', 'Cera', 'Higienização', 'Polimento', 'Motor'];
const FORMAS = [['pix', 'Pix'], ['dinheiro', 'Dinheiro'], ['debito', 'Débito'], ['cartao', 'Cartão']];
const STATUS = {
  marcado: 'Marcado',
  confirmado: 'Confirmado',
  feito: 'Feito',
  faltou: 'Faltou',
  cancelado: 'Cancelado'
};
const IC = {
  hoje: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  agenda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  mais: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>',
  caixa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/></svg>',
  clientes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  esq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg>',
  dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg>',
  olho: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  olhoFechado: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l18 18M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-4.4M9.9 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-4.1 4.9M6.1 6.1C3.7 7.8 2 12 2 12a18 18 0 0 0 6.2 5.9"/></svg>'
};

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
const cat = id => st.cats.find(c => c.id === id);
const dia = iso => String(iso || '').slice(0, 10);
const formaNome = id => (FORMAS.find(([k]) => k === id) || [, 'Pix'])[1];

const camadas = [];
let popIgnorado = 0;

function estadoAtual() {
  return {
    tela: st.tela, mes: st.mes, passados: st.passados, vistaClientes: st.vistaClientes,
    filtro: st.filtro, ano: st.ano, rankTipo: st.rankTipo
  };
}
function sincronizarHistorico() {
  if (camadas.length || popIgnorado || (history.state && history.state.camada)) return;
  history.replaceState(estadoAtual(), '');
}
function restaurarTela() {
  const s = history.state;
  if (!s || !s.tela || s.camada) return;
  st.tela = s.tela;
  if (s.mes) st.mes = s.mes;
  st.passados = !!s.passados;
  if (s.vistaClientes) st.vistaClientes = s.vistaClientes;
  if (s.filtro) st.filtro = s.filtro;
  if (s.ano) st.ano = s.ano;
  if (s.rankTipo) st.rankTipo = s.rankTipo;
  window.scrollTo(0, 0);
  render();
}
function empurrarCamada(tirar) {
  camadas.push(tirar);
  const publicar = () => history.pushState({ camada: camadas.length }, '');
  if (popIgnorado) {
    const depois = () => {
      window.removeEventListener('popstate', depois);
      publicar();
    };
    window.addEventListener('popstate', depois);
  } else publicar();
}
function fecharCamadaPeloUsuario(tirar) {
  const i = camadas.lastIndexOf(tirar);
  if (i < 0) { tirar(); return; }
  camadas.splice(i, 1);
  tirar();
  if (history.state && history.state.camada) {
    popIgnorado++;
    history.back();
  }
}
window.addEventListener('popstate', () => {
  if (popIgnorado) { popIgnorado--; return; }
  if (camadas.length) {
    const tirar = camadas.pop();
    tirar();
    return;
  }
  restaurarTela();
});

function abrirModal(titulo, html, aoMontar, canto) {
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-topo"><h3>${esc(titulo)}</h3>${canto || ''}</div>${html}</div>`;
  let fechado = false;
  const tirar = () => { if (fundo.isConnected) fundo.remove(); };
  const fechar = () => {
    if (fechado) return;
    fechado = true;
    fecharCamadaPeloUsuario(tirar);
  };
  empurrarCamada(tirar);
  fundo.addEventListener('click', e => { if (e.target === fundo && !fundo.dataset.trava) fechar(); });
  document.body.appendChild(fundo);
  aoMontar && aoMontar($('.modal', fundo), fechar);
  return fechar;
}
function confirmar(msg) {
  return new Promise(res => {
    abrirModal(msg, `<div class="acoes"><button type="button" class="botao sec" data-n>Cancelar</button><button type="button" class="botao perigo" data-s>Excluir</button></div>`,
      (m, fechar) => {
        $('[data-n]', m).onclick = () => { fechar(); res(false); };
        $('[data-s]', m).onclick = () => { fechar(); res(true); };
      });
  });
}
async function tentar(fn, msg = 'Não foi possível salvar') {
  try { return await fn(); }
  catch (e) { console.error(e); toast(`${msg}: ${e.message || e}`); throw e; }
}

function textosDe(v, saida, visto) {
  if (v == null || visto.has(v)) return;
  if (typeof v === 'string' || typeof v === 'number') {
    const s = String(v).trim();
    if (s) saida.push(s);
    return;
  }
  if (typeof v !== 'object') return;
  visto.add(v);
  const n = typeof v.length === 'number' ? v.length : 0;
  if (n > 0 && n < 30) {
    for (let i = 0; i < n; i++) textosDe(v[i], saida, visto);
    return;
  }
  ['value', 'name', 'number', 'tel', 'phone', 'phoneNumber'].forEach(k => { if (v[k] != null) textosDe(v[k], saida, visto); });
}
function telLimpo(bruto) {
  let tel = String(bruto || '').replace(/\D/g, '');
  if (tel.startsWith('55') && tel.length > 11) tel = tel.slice(2);
  return tel;
}
function dadosContato(c) {
  if (!c || typeof c !== 'object') return { nome: '', tels: [] };
  const textos = [];
  textosDe(c, textos, new Set());
  try { textosDe(JSON.parse(JSON.stringify(c)), textos, new Set()); } catch { /* o contato já foi lido acima */ }
  const nomes = [];
  const tels = [];
  const vistos = new Set();
  textos.forEach(s => {
    const tel = telLimpo(s);
    if (tel.length >= 8 && tel.length <= 13) {
      if (!vistos.has(tel)) { vistos.add(tel); tels.push(tel); }
    } else if (s.length > 1) nomes.push(s.slice(0, 80));
  });
  tels.sort((a, b) => (b.length >= 11) - (a.length >= 11));
  return { nome: nomes[0] || '', tels };
}
function lerContatoTexto(bruto) {
  const texto = String(bruto || '').replace(/\r/g, '');
  let nome = '';
  const tels = [];
  if (/BEGIN:VCARD/i.test(texto)) {
    const fn = texto.match(/^FN:(.+)$/im);
    const n = texto.match(/^N:([^;\n]*);([^;\n]*)/im);
    nome = fn ? fn[1].trim() : '';
    if (!nome && n) nome = `${n[2]} ${n[1]}`.trim();
    const re = /^TEL[^:]*:(.+)$/gim;
    let achou;
    while ((achou = re.exec(texto))) {
      const tel = telLimpo(achou[1]);
      if (tel.length >= 8 && tel.length <= 13) tels.push(tel);
    }
  }
  if (!tels.length) {
    for (const linha of texto.split('\n').map(s => s.trim()).filter(Boolean)) {
      const tel = telLimpo(linha);
      if (tel.length >= 8 && tel.length <= 13) tels.push(tel);
      else if (!nome && linha.length > 1 && !/^https?:/i.test(linha) && !/BEGIN:|END:/i.test(linha)) nome = linha.slice(0, 80);
    }
  }
  return { nome: nome.replace(/\\,/g, ',').slice(0, 80), tels: [...new Set(tels)] };
}
async function guardarContato(dados) {
  const telefone = String(dados.telefone || dados.tels?.[0] || '').trim();
  const nome = String(dados.nome || '').trim() || telefone;
  if (!nome && !telefone) return null;
  const clientes = await db.list('clientes');
  const tel = telLimpo(telefone);
  let c = (tel && clientes.find(x => telLimpo(x.telefone) === tel)) || clientes.find(x => x.nome.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'));
  if (!c) c = (await db.insert('clientes', [{ nome, telefone, carro: '' }]))[0];
  else if (telefone && telLimpo(c.telefone) !== tel) c = await db.update('clientes', c.id, { telefone, nome: dados.nome ? nome : c.nome });
  return c;
}
async function usarContatoPendente() {
  if (new URLSearchParams(location.search).get('contato') !== '1') return;
  let dados = null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const chave = new URL('contato-pendente', reg?.scope || location.href).href;
    const cache = await caches.open('lj-contato');
    const resp = await cache.match(chave);
    if (resp) dados = await resp.json();
    await cache.delete(chave);
  } catch { /* sem contato guardado */ }
  history.replaceState(history.state, '', location.pathname + location.hash);
  if (!dados || (!dados.nome && !dados.telefone)) {
    toast('Não achei nome nem telefone nesse contato.');
    return;
  }
  let c = null;
  try { c = await guardarContato(dados); } catch { /* o formulário ainda recebe os dados */ }
  abrirAgendamento({ nome: c?.nome || dados.nome, telefone: c?.telefone || dados.telefone, carro: c?.carro || '', status: 'marcado' });
  toast('Contato guardado. O telefone já entra na próxima vez.');
}
function preencherContato(dados) {
  const tel = dados.tels[0] || '';
  const nomeEl = () => document.querySelector('#mf [name=nome]');
  const telEl = () => document.querySelector('#mf [name=telefone]');
  let parar = false;
  const aplicar = () => {
    if (parar) return;
    const nome = nomeEl();
    const fone = telEl();
    if (dados.nome && nome) nome.value = dados.nome;
    if (tel && fone && (fone.value === '' || dados.tels.includes(fone.value) === false || fone.value === tel)) fone.value = tel;
  };
  const caixa = document.querySelector('#nums-contato');
  if (caixa) {
    caixa.innerHTML = dados.tels.length > 1 ? dados.tels.map((t, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-tel="${t}">${t}</button>`).join('') : '';
    caixa.querySelectorAll('[data-tel]').forEach(b => b.onclick = () => {
      parar = true;
      const fone = telEl();
      if (fone) fone.value = b.dataset.tel;
      caixa.querySelectorAll('[data-tel]').forEach(c => c.classList.toggle('on', c === b));
    });
  }
  const nome = nomeEl();
  const fone = telEl();
  const pararDigitando = () => { parar = true; };
  if (nome) nome.addEventListener('input', pararDigitando);
  if (fone) fone.addEventListener('input', pararDigitando);
  aplicar();
  const id = setInterval(aplicar, 150);
  window.addEventListener('focus', aplicar);
  document.addEventListener('visibilitychange', aplicar);
  setTimeout(() => {
    clearInterval(id);
    window.removeEventListener('focus', aplicar);
    document.removeEventListener('visibilitychange', aplicar);
    if (nome) nome.removeEventListener('input', pararDigitando);
    if (fone) fone.removeEventListener('input', pararDigitando);
  }, 3000);
}
function waLink(tel, texto) {
  let n = String(tel || '').replace(/\D/g, '');
  if (n.length < 10) return '';
  if (n.length <= 11) n = '55' + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}
function textoAviso(a) {
  const quando = dia(a.data) === addDias(hojeISO(), 1) ? 'amanhã' : nomeDia(a.data);
  return `Oi ${a.nome}! Passando para confirmar seu horário ${quando} às ${horaCurta(a.hora)} para ${a.servico}. Você consegue vir?`;
}

async function iniciar() {
  try {
    try { sessionStorage.removeItem('lj_tenta'); } catch { /* segue */ }
    try { st.user = await db.getUser(); } catch { st.user = null; }
    if (!st.user) return telaLogin();
    st.cats = await db.list('categorias');
    await carregarCartoes();
    render();
    usarContatoPendente();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="card" style="margin:16px"><p>Não foi possível abrir.</p><p class="erro">${esc(e.message || e)}</p>
      <button class="botao" onclick="location.reload()">Tentar de novo</button></div>`;
  }
}

function telaLogin() {
  app.innerHTML = `
    <div class="login">
      <div class="marca"><img src="logo.png" alt="Carro clássico"><h1>Lava Jato</h1><p>Caixa e agenda</p></div>
      <form id="f">
        <label class="campo"><span>E-mail</span><input type="email" name="email" required autocomplete="username"></label>
        <label class="campo"><span>Senha</span>
          <div class="senha-box">
            <input type="password" name="senha" required autocomplete="current-password">
            <button type="button" class="olho" id="b-olho" aria-label="Mostrar senha">${IC.olho}</button>
          </div>
        </label>
        <p class="erro" id="erro" hidden></p>
        <button class="botao bloco">Entrar</button>
      </form>
    </div>`;
  const senha = $('input[name=senha]');
  $('#b-olho').onclick = () => {
    const mostra = senha.type === 'password';
    senha.type = mostra ? 'text' : 'password';
    $('#b-olho').innerHTML = mostra ? IC.olhoFechado : IC.olho;
  };
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const erro = $('#erro');
    try {
      st.user = await db.signIn(fd.get('email'), fd.get('senha'));
      st.cats = await db.list('categorias');
      await carregarCartoes();
      render();
      usarContatoPendente();
    } catch (err) {
      erro.hidden = false;
      erro.textContent = err.message || 'Não foi possível entrar.';
    }
  };
}

function casca(titulo, corpo, comMes) {
  const mes = comMes ? `<div class="mes-sel">
      <button type="button" class="icone-btn" data-mes="-1" aria-label="Mês anterior">${IC.esq}</button>
      <span>${esc(nomeMes(st.mes))}</span>
      <button type="button" class="icone-btn" data-mes="1" aria-label="Próximo mês">${IC.dir}</button>
    </div>` : '';
  const itens = [['hoje', 'Hoje'], ['agenda', 'Agenda'], ['novo', 'Novo'], ['caixa', 'Caixa'], ['clientes', 'Clientes']];
  app.innerHTML = `
    <div class="layout">
      <header class="topo"><h1>${esc(titulo)}</h1>${mes}</header>
      <main class="conteudo">${corpo}</main>
      <nav class="nav">
        <img class="marca-nav" src="logo.png" alt=""><div class="marca-nome">Lava Jato</div>
        ${itens.map(([id, rot]) => `<button type="button" data-tela="${id}" class="${id === 'novo' ? 'lancar ' : ''}${st.tela === id ? 'ativo' : ''}">
          ${id === 'novo' ? `<span class="bolha">${IC.mais}</span>` : IC[id]}<span>${rot}</span></button>`).join('')}
      </nav>
    </div>`;
  $$('[data-tela]').forEach(b => b.onclick = () => {
    if (b.dataset.tela === 'novo') return abrirAgendamento(null);
    if (b.dataset.tela === st.tela) return;
    st.tela = b.dataset.tela;
    window.scrollTo(0, 0);
    history.pushState(estadoAtual(), '');
    render();
  });
  $$('[data-mes]').forEach(b => b.onclick = () => { st.mes = addMeses(st.mes, Number(b.dataset.mes)); render(); });
}

async function render() {
  const seq = ++renderSeq;
  try {
    if (st.tela === 'hoje') await telaHoje(seq);
    else if (st.tela === 'agenda') await telaAgenda(seq);
    else if (st.tela === 'caixa') await telaCaixa(seq);
    else if (st.tela === 'clientes') await telaClientes(seq);
  } catch (e) {
    if (seq !== renderSeq) return;
    console.error(e);
    casca('Ops', `<div class="card"><p>Não foi possível carregar.</p><p class="erro">${esc(e.message || e)}</p>
      <button class="botao" onclick="location.reload()">Tentar de novo</button></div>`);
  }
  sincronizarHistorico();
}

function pendente(a) { return a.status === 'feito' && !a.lancamento_id; }
function atrasado(a) {
  return dia(a.data) < hojeISO() && (a.status === 'marcado' || a.status === 'confirmado');
}
function vaiReceber(a) { return pendente(a) || atrasado(a); }
function pago(a) { return a.status === 'feito' && !!a.lancamento_id; }
function selo(a) {
  if (pendente(a) || atrasado(a)) return '<span class="status st-pendente">A receber</span>';
  if (pago(a)) return `<span class="status st-feito">Pago${a.forma ? ' · ' + esc(formaNome(a.forma)) : ''}</span>`;
  if (a.status === 'confirmado') return '<span class="status st-marcado">Marcado</span>';
  return `<span class="status st-${a.status}">${STATUS[a.status] || ''}</span>`;
}
function linhaAg(a, comConcluir) {
  const acao = comConcluir && (a.status === 'marcado' || a.status === 'confirmado')
    ? `<button type="button" class="botao pq" data-conc="${a.id}">Concluir</button>`
    : selo(a);
  return `<div class="linha clicavel" data-ag="${a.id}">
    <div class="hora">${esc(horaCurta(a.hora))}</div>
    <div class="info">
      <div class="tit">${esc(a.nome)}</div>
      <div class="sub">${esc(a.servico)}${a.carro ? ' · ' + esc(a.carro) : ''}${a.valor ? ' · ' + dinheiro(a.valor) : ''}${a.aviso_em ? ' · Avisado' : ''}</div>
    </div>
    ${acao}
  </div>`;
}

async function carregarCartoes() {
  try { st.cartoes = await db.list('cartoes'); }
  catch { st.cartoes = []; }
}
function cartaoAtivo() {
  return st.cartoes.find(c => c.ativo !== false) || null;
}
function parcelasDa(reg) {
  if (!reg || !(Number(reg.parcelado_vezes) >= 2) || !reg.parcelado_inicio) return [];
  const n = Number(reg.parcelado_vezes);
  const inicio = mesDe(String(reg.parcelado_inicio));
  let lista = reg.parcelado_valores;
  if (typeof lista === 'string') { try { lista = JSON.parse(lista); } catch { lista = []; } }
  lista = Array.isArray(lista) ? lista.map(Number) : [];
  const vals = lista.length === n && lista.every(v => v > 0) ? lista : (reg.parcelado_resto == null ? [] : dividir(Number(reg.parcelado_resto), n));
  if (!vals.length) return [];
  return vals.map((v, i) => ({ mes: addMeses(inicio, i), valor: v, i: i + 1, n }));
}
async function dadosDoMes(mes) {
  const doMes = await db.list('lancamentos', { gte: { data: mes }, lt: { data: addMeses(mes, 1) } });
  try {
    const [itens, faturas] = await Promise.all([
      db.list('lancamentos', { eq: { forma: 'cartao', fatura_mes: mes } }),
      db.list('faturas')
    ]);
    return { ok: true, doMes, itens, faturas };
  } catch {
    return { ok: false, doMes, itens: [], faturas: [] };
  }
}
function contaMes(pacote, mes) {
  const { doMes } = pacote;
  if (!pacote.ok) {
    return {
      ok: false, doMes,
      entradas: soma(doMes.filter(l => l.tipo === 'entrada')),
      saidas: soma(doMes.filter(l => l.tipo === 'saida')),
      caixa: doMes, itens: [], plano: [], destePlano: [], saiFatura: 0, calculado: 0, reg: null, cartao: null
    };
  }
  const c = cartaoAtivo();
  const itens = c ? pacote.itens.filter(l => l.cartao_id === c.id) : pacote.itens;
  const calculado = soma(itens, l => (l.estorno || l.antecipado) ? -Number(l.valor) : Number(l.valor));
  const reg = pacote.faturas.find(f => c && f.cartao_id === c.id && mesDe(String(f.mes)) === mes) || null;
  const plano = parcelasDa(reg);
  const saiFatura = plano.length ? (Number(reg.valor_pago) || 0) : Math.round(calculado * 100) / 100;
  const destePlano = pacote.faturas.flatMap(parcelasDa).filter(p => mesDe(p.mes) === mes);
  const parc = soma(destePlano, p => p.valor);
  const entradas = soma(doMes.filter(l => l.tipo === 'entrada'));
  const antigo = l => l.forma === 'cartao' && !l.fatura_mes && !l.antecipado && !l.estorno;
  const vista = soma(doMes.filter(l => l.tipo === 'saida' && !l.antecipado && !l.estorno && (l.forma !== 'cartao' || antigo(l))));
  const pagouAntes = soma(doMes.filter(l => l.antecipado));
  const saidas = Math.round((vista + pagouAntes + saiFatura + parc) * 100) / 100;
  const caixa = doMes.filter(l => l.tipo === 'entrada' || l.antecipado || (l.tipo === 'saida' && !l.estorno && (l.forma !== 'cartao' || antigo(l))));
  return { ok: true, doMes, entradas, saidas, caixa, itens, calculado, reg, plano, saiFatura, destePlano, parc, cartao: c };
}

async function telaHoje(seq) {
  const hoje = hojeISO();
  const amanha = addDias(hoje, 1);
  const [ags, pacote] = await Promise.all([db.list('agendamentos'), dadosDoMes(st.mes)]);
  if (seq !== renderSeq) return;
  const tot = contaMes(pacote, st.mes);
  const doDia = ags.filter(a => dia(a.data) === hoje && a.status !== 'cancelado')
    .sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
  const deAmanha = ags.filter(a => dia(a.data) === amanha && (a.status === 'marcado' || a.status === 'confirmado'));
  const aReceber = ags.filter(vaiReceber).sort((a, b) => dia(a.data).localeCompare(dia(b.data)) || String(a.hora).localeCompare(String(b.hora)));
  const entradas = tot.entradas;
  const saidas = tot.saidas;
  casca('Hoje', `
    <div class="hero"><img src="logo.png" alt="Carro clássico"><div class="txt"><h2>Lava Jato</h2><p>${esc(nomeDia(hoje))}</p></div></div>
    ${MODO_TESTE ? '<p class="dica">Os dados ficam só neste aparelho, até ligar o banco.</p>' : ''}
    ${deAmanha.length ? `<div class="card"><div class="sec-tit"><h2>Amanhã, ${deAmanha.length} ${deAmanha.length === 1 ? 'horário' : 'horários'}</h2>
      <button type="button" class="botao pq wa" id="b-avisar">Avisar</button></div>
      <p class="dica">O aviso abre o WhatsApp com a mensagem pronta. Um toque envia.</p></div>` : ''}
    ${aReceber.length ? `<div class="card"><h2>A receber · ${dinheiro(soma(aReceber))}</h2>
      ${aReceber.map(a => `<div class="linha">
        <div class="info"><div class="tit">${esc(a.nome)}</div>
          <div class="sub">${esc(nomeDia(a.data))} · ${esc(a.servico)} · ${dinheiro(a.valor)}</div></div>
        <button type="button" class="botao pq" data-conc="${a.id}">Recebeu</button>
      </div>`).join('')}
      <p class="dica">Horário que já passou e não foi cancelado fica aqui, até você marcar. Quando receber, entra no caixa.</p></div>` : ''}
    <div class="card"><h2>Horários de hoje</h2>
      ${doDia.map(a => linhaAg(a, true)).join('') || '<div class="vazio">Nenhum horário hoje.</div>'}
      <button type="button" class="botao bloco" id="b-novo" style="margin-top:8px">Novo horário</button>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="rot">Entrou no mês</div><div class="val pos">${dinheiro(entradas)}</div></div>
      <div class="kpi"><div class="rot">Saiu no mês</div><div class="val neg">${dinheiro(saidas)}</div></div>
      <div class="kpi saldo"><div class="rot">Saldo do mês</div><div class="val ${entradas - saidas >= 0 ? 'pos' : 'neg'}">${dinheiro(entradas - saidas)}</div></div>
    </div>`);
  $$('[data-ag]').forEach(el => el.onclick = () => abrirAgendamento(ags.find(a => a.id === el.dataset.ag)));
  $$('[data-conc]').forEach(b => b.onclick = e => { e.stopPropagation(); abrirConcluir(ags.find(a => a.id === b.dataset.conc)); });
  $('#b-novo').onclick = () => abrirAgendamento(null);
  const av = $('#b-avisar');
  if (av) av.onclick = () => mostrarAvisos(deAmanha);
  if (!st.avisoVisto && deAmanha.some(a => !a.aviso_em)) mostrarAvisos(deAmanha.filter(a => !a.aviso_em));
}

function mostrarAvisos(lista) {
  if (!lista.length || document.querySelector('.aviso-fundo')) return;
  st.avisoVisto = true;
  const fundo = document.createElement('div');
  fundo.className = 'aviso-fundo';
  const desenhar = itens => {
    fundo.innerHTML = `<div class="aviso-tela" role="dialog" aria-modal="true">
      <h2>Confirmar amanhã</h2>
      <p class="dica">Toque em WhatsApp, confira a mensagem e envie.</p>
      ${itens.map(a => `<div class="linha" data-id="${a.id}">
        <div class="info"><div class="tit">${esc(horaCurta(a.hora))} · ${esc(a.nome)}</div>
          <div class="sub">${esc(a.servico)}${a.aviso_em ? ' · Avisado' : ''}${a.telefone ? '' : ' · sem telefone'}</div></div>
        <button type="button" class="botao pq ${a.aviso_em ? 'sec' : 'wa'}" data-wa="${a.id}" ${a.telefone ? '' : 'disabled'}>${a.aviso_em ? 'Avisado' : 'WhatsApp'}</button>
      </div>`).join('') || '<div class="vazio">Ninguém pendente.</div>'}
      <button type="button" class="botao sec bloco" id="b-fechar" style="margin-top:12px">Fechar</button>
    </div>`;
    $('#b-fechar', fundo).onclick = () => fecharAviso();
    $$('[data-wa]', fundo).forEach(b => b.onclick = async () => {
      const a = itens.find(x => x.id === b.dataset.wa);
      const link = waLink(a.telefone, textoAviso(a));
      if (!link) return toast('Cadastre o telefone com DDD.');
      window.open(link, '_blank', 'noopener');
      await tentar(() => db.update('agendamentos', a.id, { aviso_em: new Date().toISOString() }));
      a.aviso_em = new Date().toISOString();
      b.textContent = 'Avisado';
      b.classList.remove('wa');
      b.classList.add('sec');
      toast('Avisado');
      render();
    });
  };
  desenhar(lista);
  let fechado = false;
  const tirar = () => { if (fundo.isConnected) fundo.remove(); };
  const fecharAviso = () => {
    if (fechado) return;
    fechado = true;
    fecharCamadaPeloUsuario(tirar);
  };
  empurrarCamada(tirar);
  fundo.addEventListener('click', e => { if (e.target === fundo) fecharAviso(); });
  document.body.appendChild(fundo);
}

async function telaAgenda(seq) {
  const ags = await db.list('agendamentos');
  if (seq !== renderSeq) return;
  const hoje = hojeISO();
  const visiveis = ags
    .filter(a => st.passados ? dia(a.data) < hoje : dia(a.data) >= hoje)
    .sort((a, b) => dia(a.data).localeCompare(dia(b.data)) || String(a.hora).localeCompare(String(b.hora)));
  const grupos = new Map();
  for (const a of visiveis) {
    const k = dia(a.data);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(a);
  }
  const blocos = [...grupos.entries()].map(([data, itens]) =>
    `<div class="dia">${esc(nomeDia(data))}${data === hoje ? ' · hoje' : ''}${data === addDias(hoje, 1) ? ' · amanhã' : ''}</div>
     <div class="card">${itens.map(linhaAg).join('')}</div>`).join('');
  casca('Agenda', `
    <div class="chips" style="margin-bottom:12px">
      <button type="button" class="chip ${st.passados ? '' : 'on'}" id="b-prox">Próximos</button>
      <button type="button" class="chip ${st.passados ? 'on' : ''}" id="b-ant">Anteriores</button>
    </div>
    ${blocos || '<div class="card"><div class="vazio">Nenhum horário aqui.</div></div>'}
    <button type="button" class="botao bloco" id="b-novo">Novo horário</button>`);
  $('#b-prox').onclick = () => { st.passados = false; render(); };
  $('#b-ant').onclick = () => { st.passados = true; render(); };
  $('#b-novo').onclick = () => abrirAgendamento(null);
  $$('[data-ag]').forEach(el => el.onclick = () => abrirAgendamento(ags.find(a => a.id === el.dataset.ag)));
}

function chips(opcoes, atual, attr) {
  return opcoes.map(o => {
    const [id, rot] = Array.isArray(o) ? o : [o, o];
    return `<button type="button" class="chip ${atual === id ? 'on' : ''}" data-${attr}="${esc(id)}">${esc(rot)}</button>`;
  }).join('');
}

async function garantirServicos() {
  try {
    let lista = await db.list('servicos');
    if (!lista.length) lista = await db.insert('servicos', PADRAO_SERVICOS.map(nome => ({ nome, preco: null, ativo: true })));
    return lista.filter(s => s.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  } catch (e) {
    const m = String(e.message || e);
    toast(/servicos|schema cache|relation|does not exist/i.test(m)
      ? 'Para cadastrar serviços novos, cole o SQL no Supabase e clique em Run.'
      : m);
    if (/servicos|schema cache|relation|does not exist/i.test(m)) {
      return PADRAO_SERVICOS.map(nome => ({ id: null, nome, preco: null, ativo: true }));
    }
    return null;
  }
}
function somaPrecos(nomes, lista) {
  let tem = false, total = 0;
  for (const n of nomes) {
    const s = lista.find(x => x.nome === n);
    if (s && s.preco != null && s.preco !== '' && !isNaN(Number(s.preco))) { tem = true; total += Number(s.preco); }
  }
  return tem ? Math.round(total * 100) / 100 : null;
}
function escolhidosDe(texto) {
  const bruto = String(texto || '').trim();
  if (!bruto) return [];
  return bruto.split(' · ').map(s => s.trim()).filter(Boolean);
}

function abrirCadastroServicos(lista, aoSalvar) {
  const atuais = lista.filter(s => s.id);
  abrirModal('Serviços', `
    <p class="dica">Coloque o preço nos que já existem. Pode mudar o nome. O preço pode ficar em branco.</p>
    ${atuais.map(s => `<label class="campo"><span>Já cadastrado</span>
      <input data-nome="${s.id}" maxlength="40" value="${esc(s.nome)}">
      <input data-id="${s.id}" inputmode="decimal" value="${esc(valorParaCampo(s.preco))}" placeholder="Preço, ex.: 40" style="margin-top:6px"></label>`).join('')}
    <label class="campo"><span>Novo serviço</span><input id="novo-nome" maxlength="40" placeholder="Ex.: Banco de couro"></label>
    <label class="campo"><span>Preço do novo</span><input id="novo-preco" inputmode="decimal" placeholder="Opcional"></label>
    <button type="button" class="botao bloco" id="b-salvar-serv">Salvar</button>`, (m, fechar) => {
    $('#b-salvar-serv', m).onclick = async () => {
      const nome = $('#novo-nome', m).value.trim();
      const precoTxt = $('#novo-preco', m).value.trim();
      const nomes = $$('[data-nome]', m).map(inp => inp.value.trim());
      if (nomes.some(n => !n)) return toast('O serviço precisa de um nome.');
      if (nome && [...nomes, ...lista.filter(s => !s.id).map(s => s.nome)].some(n => n.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))) return toast('Esse serviço já existe.');
      const repetido = nomes.map(n => n.toLocaleLowerCase('pt-BR')).filter((n, i, arr) => arr.indexOf(n) !== i);
      if (repetido.length) return toast('Tem dois serviços com o mesmo nome.');
      let precoNovo = null;
      if (precoTxt) {
        precoNovo = lerValor(precoTxt);
        if (isNaN(precoNovo) || precoNovo < 0) return toast('Preço inválido.');
      }
      for (const inp of $$('[data-id]', m)) {
        const txt = inp.value.trim();
        if (!txt) continue;
        const p = lerValor(txt);
        if (isNaN(p) || p < 0) return toast('Preço inválido.');
      }
      const trocas = {};
      let criado = null;
      try {
        await tentar(async () => {
          for (const inp of $$('[data-nome]', m)) {
            const s = lista.find(x => String(x.id) === inp.dataset.nome);
            const novoNome = inp.value.trim();
            const precoInp = $(`[data-id="${inp.dataset.nome}"]`, m);
            const txt = precoInp ? precoInp.value.trim() : '';
            const p = txt ? lerValor(txt) : null;
            if (!s) continue;
            const mesmoNome = s.nome === novoNome;
            const mesmoPreco = (s.preco == null && p == null) || (s.preco != null && Number(s.preco) === p);
            if (mesmoNome && mesmoPreco) continue;
            if (!mesmoNome) trocas[s.nome] = novoNome;
            Object.assign(s, await db.update('servicos', s.id, { nome: novoNome, preco: p }));
          }
          if (nome) {
            criado = (await db.insert('servicos', [{ nome, preco: precoNovo, ativo: true }]))[0];
            lista.push(criado);
            lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
          }
        });
      } catch { return; }
      fechar();
      aoSalvar(criado?.nome || null, trocas);
      toast('Serviços salvos');
    };
  });
}

async function abrirAgendamento(atual) {
  const servicos = await garantirServicos();
  if (!servicos) return;
  const existente = atual?.id ? atual : null;
  const clientes = await db.list('clientes');
  clientes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const o = {
    nome: atual?.nome || '',
    telefone: atual?.telefone || '',
    carro: atual?.carro || '',
    data: dia(atual?.data) || hojeISO(),
    hora: horaCurta(atual?.hora) || '08:00',
    escolhidos: escolhidosDe(atual?.servico, servicos),
    valor: atual?.valor ?? '',
    status: atual?.status || 'marcado',
    auto: null
  };
  o.auto = somaPrecos(o.escolhidos, servicos);
  abrirModal(existente ? 'Horário' : 'Novo horário', `
    <form id="mf" autocomplete="off">
      ${clientes.length ? `<div class="campo"><span class="rotulo">Cliente já cadastrado</span><div class="chips">${
        clientes.slice(0, 12).map(c => `<button type="button" class="chip" data-cli="${c.id}">${esc(c.nome)}</button>`).join('')
      }</div></div>` : ''}
      <button type="button" class="botao agenda" id="b-agenda">Meus contatos</button>
      <button type="button" class="botao sec bloco" id="b-colar">Colar contato</button>
      <p class="dica">Se o botão não preencher, abra o contato no celular, toque em Compartilhar e escolha Lava Jato. O nome e o telefone ficam guardados.</p>
      <p class="dica" id="aviso-contato" hidden></p>
      <label class="campo"><span>Nome</span><input name="nome" required maxlength="80" value="${esc(o.nome)}"></label>
      <label class="campo"><span>Telefone com DDD</span><input name="telefone" type="tel" inputmode="tel" value="${esc(o.telefone)}" placeholder="11999998888"></label>
      <div class="chips" id="nums-contato"></div>
      <label class="campo"><span>Carro</span><input name="carro" maxlength="60" value="${esc(o.carro)}" placeholder="Ex.: Gol prata"></label>
      <label class="campo"><span>Data</span><input name="data" type="date" required value="${esc(o.data)}"></label>
      <label class="campo"><span>Hora</span><input name="hora" type="time" required value="${esc(o.hora)}"></label>
      <div class="campo"><span class="rotulo">Serviços</span><div class="chips" id="servicos"></div>
        <p class="dica">Pode marcar mais de um. Em Preços dá para colocar o valor nos que já existem.</p></div>
      <label class="campo"><span>Valor</span><input name="valor" inputmode="decimal" value="${esc(valorParaCampo(o.valor))}" placeholder="0,00"></label>
      ${existente ? `<div class="campo"><span class="rotulo">Só se não aconteceu</span><div class="chips" id="status">${chips([['faltou', 'Faltou'], ['cancelado', 'Cancelado']], o.status, 'st')}</div>
        <p class="dica">O horário fica marcado. Se o dia passar e não cancelar, ele vai para A receber.</p></div>
        ${pago(existente) ? `<p class="dica">Pago no ${esc(formaNome(existente.forma))}. Já entrou no caixa.</p>` : `<button type="button" class="botao bloco" id="b-conc">Concluir</button>
        <p class="dica">Escolhe como pagou e toca em Salvar. Receber depois fica no canto.</p>`}` : '<p class="dica">O pagamento fica para o fim do serviço. Se o dia passar sem cancelar, fica em A receber.</p>'}
      <button type="submit" class="botao agenda" id="b-salvar">Salvar</button>
    </form>
    ${existente ? '<button type="button" class="botao perigo bloco" id="b-exc" style="margin-top:8px">Excluir horário</button>' : ''}`, (m, fechar) => {
    const ler = () => {
      const fd = new FormData($('#mf', m));
      o.nome = String(fd.get('nome') || '').trim();
      o.telefone = String(fd.get('telefone') || '').trim();
      o.carro = String(fd.get('carro') || '').trim();
      o.data = fd.get('data');
      o.hora = fd.get('hora');
      const v = String(fd.get('valor') || '').trim();
      o.valor = v ? lerValor(v) : null;
    };
    $$('[data-cli]', m).forEach(b => b.onclick = () => {
      const c = clientes.find(x => x.id === b.dataset.cli);
      if (!c) return;
      $('[name=nome]', m).value = c.nome;
      $('[name=telefone]', m).value = c.telefone || '';
      $('[name=carro]', m).value = c.carro || '';
    });
    $('#b-agenda', m).onclick = async () => {
      if (!navigator.contacts || !navigator.contacts.select) return toast('Meus contatos abre no Chrome do Android.');
      const fundo = m.closest('.modal-fundo');
      const aviso = $('#aviso-contato', m);
      if (fundo) fundo.dataset.trava = '1';
      if (aviso) aviso.hidden = true;
      m.removeAttribute('aria-modal');
      let lista;
      try { lista = await navigator.contacts.select(['name', 'tel'], { multiple: true }); }
      catch (e) {
        m.setAttribute('aria-modal', 'true');
        setTimeout(() => fundo && delete fundo.dataset.trava, 800);
        if (!e || e.name !== 'AbortError') toast('Não foi possível abrir os contatos.');
        return;
      }
      m.setAttribute('aria-modal', 'true');
      const corta = ev => { ev.preventDefault(); ev.stopPropagation(); };
      document.addEventListener('click', corta, true);
      setTimeout(() => { document.removeEventListener('click', corta, true); fundo && delete fundo.dataset.trava; }, 900);
      const itens = Array.isArray(lista) ? lista : (lista ? [lista] : []);
      const escolhido = itens.map(dadosContato).find(d => d.nome || (d.tels && d.tels.length));
      if (!escolhido || (!escolhido.nome && !escolhido.tels.length)) {
        if (aviso) { aviso.hidden = false; aviso.textContent = 'Este celular não entregou o contato. Abra a pessoa nos contatos, toque em Compartilhar e escolha Lava Jato.'; }
        return;
      }
      try { await guardarContato(escolhido); } catch { /* preenche mesmo assim */ }
      preencherContato(escolhido);
      toast('Contato guardado');
    };
    $('#b-colar', m).onclick = async () => {
      let texto = '';
      try { texto = await navigator.clipboard.readText(); }
      catch { return toast('Copie o contato no celular e toque em Colar de novo.'); }
      const lido = lerContatoTexto(texto);
      if (!lido.nome && !lido.tels.length) return toast('Não achei nome nem telefone no que foi copiado.');
      try { await guardarContato(lido); } catch { /* preenche mesmo assim */ }
      preencherContato(lido);
      toast('Contato colado e guardado');
    };
    const desenharServicos = () => {
      $('#servicos', m).innerHTML = servicos.map((s, i) => {
        const tem = s.preco != null && s.preco !== '' && !isNaN(Number(s.preco));
        const rot = tem ? `${s.nome} · ${dinheiro(s.preco)}` : s.nome;
        return `<button type="button" class="chip ${o.escolhidos.includes(s.nome) ? 'on' : ''}" data-i="${i}">${esc(rot)}</button>`;
      }).join('') + '<button type="button" class="chip" id="b-mais-serv">Preços</button>';
      $$('[data-i]', m).forEach(b => b.onclick = () => {
        const nome = servicos[Number(b.dataset.i)].nome;
        o.escolhidos = o.escolhidos.includes(nome) ? o.escolhidos.filter(n => n !== nome) : o.escolhidos.concat(nome);
        const campo = $('[name=valor]', m);
        const digitado = campo.value.trim() === '' ? null : lerValor(campo.value);
        const soma = somaPrecos(o.escolhidos, servicos);
        if (digitado == null || digitado === o.auto) campo.value = soma != null ? valorParaCampo(soma) : '';
        o.auto = soma;
        desenharServicos();
      });
      $('#b-mais-serv', m).onclick = () => abrirCadastroServicos(servicos, (novo, trocas) => {
        if (trocas) o.escolhidos = o.escolhidos.map(n => trocas[n] || n);
        if (novo && !o.escolhidos.includes(novo)) o.escolhidos = o.escolhidos.concat(novo);
        const campo = $('[name=valor]', m);
        const digitado = campo && campo.value.trim() !== '' ? lerValor(campo.value) : null;
        const soma = somaPrecos(o.escolhidos, servicos);
        if (campo && (digitado == null || digitado === o.auto)) campo.value = soma != null ? valorParaCampo(soma) : '';
        o.auto = soma;
        desenharServicos();
      });
    };
    desenharServicos();
    $$('[data-st]', m).forEach(b => b.onclick = () => {
      o.status = o.status === b.dataset.st ? 'marcado' : b.dataset.st;
      $$('[data-st]', m).forEach(c => c.classList.toggle('on', c.dataset.st === o.status));
    });
    const gravar = async () => {
      if (!o.escolhidos.length) { toast('Escolha pelo menos um serviço.'); return null; }
      const cliente = await garantirCliente(clientes, o);
      let status = o.status || 'marcado';
      if (status === 'confirmado') status = 'marcado';
      if (status !== 'faltou' && status !== 'cancelado' && status !== 'feito') status = 'marcado';
      const dados = {
        cliente_id: cliente?.id || null, nome: o.nome, telefone: o.telefone, carro: o.carro,
        data: o.data, hora: o.hora, servico: o.escolhidos.join(' · '), valor: o.valor, status
      };
      if (!dados.servico) return null;
      if (existente) return db.update('agendamentos', existente.id, dados);
      return (await db.insert('agendamentos', [dados]))[0];
    };
    const conc = $('#b-conc', m);
    if (conc) conc.onclick = async () => {
      ler();
      if (!(o.valor > 0)) return toast('Escreva o valor.');
      let salvo;
      try { salvo = await tentar(gravar); } catch { return; }
      if (!salvo) return;
      fechar();
      abrirConcluir(salvo);
    };
    $('#mf', m).onsubmit = async e => {
      e.preventDefault();
      ler();
      if (!o.nome) return toast('Escreva o nome.');
      if (!o.escolhidos.length) return toast('Escolha pelo menos um serviço.');
      if (o.valor != null && (isNaN(o.valor) || o.valor < 0)) return toast('Valor inválido.');
      const btn = $('#b-salvar', e.target);
      if (btn) btn.disabled = true;
      let salvo;
      try { salvo = await tentar(gravar); }
      catch { if (btn) btn.disabled = false; return; }
      if (!salvo) { if (btn) btn.disabled = false; return; }
      fechar();
      toast('Horário salvo');
      render();
    };
    const exc = $('#b-exc', m);
    if (exc) exc.onclick = async () => {
      if (!await confirmar('Excluir este horário?')) return;
      await tentar(() => db.remove('agendamentos', { eq: { id: existente.id } }), 'Não foi possível excluir');
      fechar();
      render();
    };
  });
}

async function garantirCliente(clientes, o) {
  const nome = o.nome.toLocaleLowerCase('pt-BR');
  let c = clientes.find(x => x.nome.toLocaleLowerCase('pt-BR') === nome);
  if (!c) {
    c = (await db.insert('clientes', [{ nome: o.nome, telefone: o.telefone, carro: o.carro }]))[0];
    clientes.push(c);
  } else if ((o.telefone && o.telefone !== c.telefone) || (o.carro && o.carro !== c.carro)) {
    c = await db.update('clientes', c.id, { telefone: o.telefone || c.telefone, carro: o.carro || c.carro });
  }
  return c;
}

async function lancarDoAgendamento(ag, forma) {
  const categoria = st.cats.find(c => c.tipo === 'entrada' && c.nome === 'Lavagem') || st.cats.find(c => c.tipo === 'entrada');
  const [l] = await db.insert('lancamentos', [{
    tipo: 'entrada', data: hojeISO(), descricao: `${ag.servico} · ${ag.nome}`,
    categoria_id: categoria?.id || null, valor: Number(ag.valor), forma, agendamento_id: ag.id
  }]);
  await db.update('agendamentos', ag.id, { status: 'feito', forma, lancamento_id: l.id });
}

function abrirConcluir(ag) {
  if (!ag) return;
  let forma = '';
  const jaPendente = pendente(ag);
  const soPagamento = jaPendente && Number(ag.valor) > 0;
  abrirModal('Recebeu', `
    <p><b>${esc(ag.nome)}</b> · ${esc(ag.servico)}</p>
    ${soPagamento ? '' : `<label class="campo"><span>Valor</span><input id="v-conc" inputmode="decimal" value="${esc(valorParaCampo(ag.valor))}" placeholder="0,00"></label>`}
    <div class="campo" style="margin-bottom:22px"><span class="rotulo">Forma de pagamento</span><div class="chips">${chips(FORMAS, '', 'forma')}</div></div>
    <button type="button" class="botao bloco" id="b-salvar-pag">Salvar</button>`, (m, fechar) => {
    const valorAtual = () => {
      const campo = $('#v-conc', m);
      if (!campo) return Number(ag.valor) > 0 ? Number(ag.valor) : 0;
      const valor = lerValor(campo.value);
      if (!(valor > 0)) { toast('Escreva o valor.'); return 0; }
      ag.valor = valor;
      return valor;
    };
    $$('[data-forma]', m).forEach(b => b.onclick = () => {
      forma = b.dataset.forma;
      $$('[data-forma]', m).forEach(c => c.classList.toggle('on', c === b));
    });
    $('#b-salvar-pag', m).onclick = async () => {
      if (!forma) return toast('Escolha como pagou.');
      if (!valorAtual()) return;
      const btn = $('#b-salvar-pag', m);
      btn.disabled = true;
      try {
        await tentar(async () => {
          await db.update('agendamentos', ag.id, { valor: ag.valor });
          await lancarDoAgendamento(ag, forma);
        });
      } catch { btn.disabled = false; return; }
      fechar();
      toast('Entrou no caixa');
      render();
    };
    const pend = $('#b-pend', m);
    if (pend) pend.onclick = async () => {
      if (!valorAtual()) return;
      pend.disabled = true;
      try { await tentar(() => db.update('agendamentos', ag.id, { status: 'feito', valor: ag.valor })); }
      catch { pend.disabled = false; return; }
      fechar();
      toast('Ficou para receber depois');
      render();
    };
  }, jaPendente ? '' : '<button type="button" class="botao pq sec" id="b-pend">Receber depois</button>');
}

function subLanc(l) {
  const extra = l.estorno ? ' · estorno' : (l.antecipado ? ' · pagou antes' : (l.total_parcelas > 1 ? ` · parcela ${l.parcela}/${l.total_parcelas}` : ''));
  return `${esc(nomeDia(l.data))} · ${esc(formaNome(l.forma))}${extra}`;
}

async function telaCaixa(seq) {
  const pacote = await dadosDoMes(st.mes);
  if (seq !== renderSeq) return;
  const tot = contaMes(pacote, st.mes);
  const { entradas, saidas, caixa, itens, calculado, reg, plano, saiFatura, destePlano, cartao } = tot;
  const movimentos = [...caixa];
  movimentos.sort((a, b) => dia(b.data).localeCompare(dia(a.data)) || (b.criado_em || '').localeCompare(a.criado_em || ''));
  const querEnt = st.filtro === 'entrada';
  const querSai = st.filtro === 'saida';
  const vis = movimentos.filter(l => st.filtro === 'todos' || (querEnt ? l.tipo === 'entrada' && !l.antecipado : (l.tipo === 'saida' || l.antecipado)));
  const porCat = {};
  const paraBarras = tot.ok
    ? [
      ...pacote.doMes.filter(l => l.tipo === 'saida' && !l.estorno && !l.antecipado && (l.forma !== 'cartao' || !l.fatura_mes)),
      ...pacote.doMes.filter(l => l.antecipado),
      ...(plano.length ? [] : itens.filter(l => !l.estorno && !l.antecipado))
    ]
    : pacote.doMes.filter(l => l.tipo === 'saida');
  for (const l of paraBarras) porCat[l.categoria_id || ''] = (porCat[l.categoria_id || ''] || 0) + Number(l.valor);
  if (tot.ok && plano.length && saiFatura > 0) porCat.fatura = (porCat.fatura || 0) + saiFatura;
  if (tot.ok && tot.parc > 0) porCat.parcela = (porCat.parcela || 0) + tot.parc;
  const max = Math.max(0, ...Object.values(porCat));
  const nomeBarra = id => id === 'fatura' ? 'Fatura, o que pagou agora' : (id === 'parcela' ? 'Parcela da fatura' : (cat(id)?.nome || 'Sem categoria'));
  const corBarra = id => id === 'fatura' || id === 'parcela' ? '#7c3aed' : (cat(id)?.cor || '#94a3b8');
  const barras = Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([id, v]) =>
    `<div style="margin-bottom:8px"><div class="sec-tit"><span>${esc(nomeBarra(id))}</span><b>${dinheiro(v)}</b></div>
      <div class="barra"><div style="width:${max ? Math.max(4, v / max * 100) : 0}%;background:${corBarra(id)}"></div></div></div>`).join('');
  const linhaMov = l => `<div class="linha clicavel" data-l="${l.id}">
    <span class="bolinha" style="background:${cat(l.categoria_id)?.cor || '#94a3b8'}"></span>
    <div class="info"><div class="tit">${esc(l.descricao)}</div><div class="sub">${subLanc(l)}</div></div>
    <div class="valor ${l.tipo === 'entrada' && !l.antecipado ? 'pos' : 'neg'}">${l.tipo === 'entrada' && !l.antecipado ? '' : '−'}${dinheiro(l.valor)}</div>
  </div>`;
  const extras = [];
  if (tot.ok && !querEnt && saiFatura > 0) {
    extras.push(`<div class="linha"><span class="bolinha" style="background:#7c3aed"></span>
      <div class="info"><div class="tit">${plano.length ? 'Paguei agora da fatura' : 'Fatura do cartão'}</div>
        <div class="sub">${esc(nomeMes(st.mes))}${plano.length ? ` · restam ${plano.length} vezes` : ''}</div></div>
      <div class="valor neg">−${dinheiro(saiFatura)}</div></div>`);
  }
  if (tot.ok && !querSai && saiFatura < 0) {
    extras.push(`<div class="linha"><span class="bolinha" style="background:#16a34a"></span>
      <div class="info"><div class="tit">Estorno maior que a fatura</div><div class="sub">${esc(nomeMes(st.mes))}</div></div>
      <div class="valor pos">${dinheiro(Math.abs(saiFatura))}</div></div>`);
  }
  if (tot.ok && !querEnt) {
    for (const p of destePlano) {
      extras.push(`<div class="linha"><span class="bolinha" style="background:#7c3aed"></span>
        <div class="info"><div class="tit">Parcela da fatura</div><div class="sub">${p.i}/${p.n}</div></div>
        <div class="valor neg">−${dinheiro(p.valor)}</div></div>`);
    }
  }
  const listaHtml = [...vis.map(linhaMov), ...extras].join('') || '<div class="vazio">Nada neste mês.</div>';
  const faturaHtml = tot.ok ? cartaoFaturaHtml(cartao, itens, calculado, reg, plano) : '';
  casca('Caixa', `
    <div class="kpis">
      <div class="kpi"><div class="rot">Entrou</div><div class="val pos">${dinheiro(entradas)}</div></div>
      <div class="kpi"><div class="rot">Saiu</div><div class="val neg">${dinheiro(saidas)}</div></div>
      <div class="kpi saldo"><div class="rot">Saldo</div><div class="val ${entradas - saidas >= 0 ? 'pos' : 'neg'}">${dinheiro(entradas - saidas)}</div></div>
    </div>
    ${tot.ok ? '<p class="dica">Compra no cartão conta no mês em que a fatura vence. Estorno e pagamento adiantado diminuem essa fatura.</p>' : '<p class="dica">Para estorno, adiantamento e parcelas, cole o SQL do cartão no banco do lava-jato.</p>'}
    <div class="chips" style="margin-bottom:12px">
      ${[['todos', 'Tudo'], ['entrada', 'Entrou'], ['saida', 'Saiu']].map(([id, rot]) =>
        `<button type="button" class="chip ${st.filtro === id ? 'on' : ''}" data-filtro="${id}">${rot}</button>`).join('')}
    </div>
    <div class="card">${listaHtml}</div>
    ${faturaHtml}
    ${barras ? `<div class="card"><h2>Para onde saiu</h2>${barras}</div>` : ''}
    <div class="acoes">
      <button type="button" class="botao" id="b-ent">Entrou</button>
      <button type="button" class="botao sec" id="b-sai">Saiu</button>
    </div>`, true);
  $$('[data-filtro]').forEach(b => b.onclick = () => { st.filtro = b.dataset.filtro; render(); });
  $$('[data-l]').forEach(el => el.onclick = () => abrirLancamento([...caixa, ...itens].find(l => l.id === el.dataset.l)));
  $('#b-ent').onclick = () => abrirLancamento(null, 'entrada');
  $('#b-sai').onclick = () => abrirLancamento(null, 'saida');
  ligarFatura(cartao, reg, plano);
}

function cartaoFaturaHtml(cartao, itens, calculado, reg, plano) {
  if (!cartao) {
    return `<div class="card"><h2>Cartão</h2>
      <p class="dica">Para parcelar, estornar ou pagar antes, cadastre o dia que o cartão fecha e o dia que vence.</p>
      <button type="button" class="botao bloco" id="b-cartao">Cadastrar cartão</button></div>`;
  }
  const itensHtml = itens.map(l => `<div class="linha clicavel" data-l="${l.id}">
    <div class="info"><div class="tit">${esc(l.descricao)}</div>
      <div class="sub">${l.estorno ? 'Estorno · ' : (l.antecipado ? 'Pagou antes · ' : '')}${esc(nomeDia(l.data))}${l.total_parcelas > 1 ? ` · parcela ${l.parcela}/${l.total_parcelas}` : ''}</div></div>
    <div class="valor ${l.estorno || l.antecipado ? 'pos' : 'neg'}">${l.estorno || l.antecipado ? '−' : ''}${dinheiro(l.valor)}</div>
  </div>`).join('');
  const planoHtml = plano.length ? `
    <p class="dica">Pagou ${dinheiro(reg.valor_pago)} agora. ${plano.length} vezes de ${dinheiro(plano[0].valor)}, a primeira em ${esc(nomeMes(plano[0].mes))}.</p>
    <button type="button" class="botao sec bloco" id="b-desfazer">Desfazer parcelamento</button>` : `
    <p class="dica">Pagou só uma parte da fatura? O valor de cada parcela se repete. A primeira pode ser no mês que vem.</p>
    <label class="campo"><span>Paguei agora</span><input id="f-pago" inputmode="decimal" placeholder="0,00"></label>
    <label class="campo"><span>Quantas vezes o resto</span><input id="f-vezes" inputmode="numeric" placeholder="Ex.: 6"></label>
    <label class="campo"><span>Mês da primeira parcela</span><input id="f-inicio" type="month" value="${addMeses(st.mes, 1).slice(0, 7)}"></label>
    <label class="campo"><span>Valor de cada parcela</span><input id="f-cada" inputmode="decimal" placeholder="com juros, se tiver"></label>
    <button type="button" class="botao bloco" id="b-parcelar">Lançar parcelas da fatura</button>`;
  return `<div class="card"><h2>Fatura · ${esc(nomeMes(st.mes))}</h2>
    <p class="dica">${esc(cartao.nome)} fecha dia ${cartao.dia_fechamento} e vence dia ${cartao.dia_vencimento}. Total lançado: <b>${dinheiro(calculado)}</b>. Esse total entra uma vez no Saiu. A lista só mostra o que compõe a fatura.</p>
    ${itensHtml || '<div class="vazio">Nenhuma compra nesta fatura.</div>'}
    ${planoHtml}
    <button type="button" class="botao sec bloco" id="b-cartao" style="margin-top:8px">Dias do cartão</button></div>`;
}

function ligarFatura(cartao, reg) {
  const bc = $('#b-cartao');
  if (bc) bc.onclick = () => pedirCartao(cartao, () => render());
  const des = $('#b-desfazer');
  if (des && reg) des.onclick = async () => {
    if (!await confirmar('Desfazer o parcelamento desta fatura?')) return;
    await tentar(() => db.update('faturas', reg.id, {
      valor_pago: null, parcelado_vezes: null, parcelado_inicio: null, parcelado_resto: null, parcelado_valores: null
    }));
    toast('Parcelamento desfeito');
    render();
  };
  const bp = $('#b-parcelar');
  if (!bp || !cartao) return;
  bp.onclick = async () => {
    const pago = lerValor($('#f-pago').value);
    const vezes = Math.round(Number(String($('#f-vezes').value || '').replace(/\D/g, '')) || 0);
    const inicio = $('#f-inicio').value;
    const cada = lerValor($('#f-cada').value);
    if (!(pago > 0)) return toast('Escreva quanto pagou agora.');
    if (vezes < 2 || vezes > 24) return toast('As parcelas vão de 2 a 24.');
    if (!inicio) return toast('Escolha o mês da primeira parcela.');
    if (!(cada > 0)) return toast('Escreva o valor de cada parcela.');
    const resto = Math.round(cada * vezes * 100) / 100;
    const vals = Array.from({ length: vezes }, () => cada);
    try {
      await tentar(() => salvarFatura(cartao.id, st.mes, {
        valor_pago: pago, parcelado_vezes: vezes, parcelado_inicio: inicio + '-01',
        parcelado_resto: resto, parcelado_valores: vals
      }));
    } catch { return; }
    toast('Parcelas da fatura lançadas');
    render();
  };
}

async function salvarFatura(cartaoId, mes, patch) {
  const [existente] = await db.list('faturas', { eq: { cartao_id: cartaoId, mes } });
  if (existente) return db.update('faturas', existente.id, patch);
  return (await db.insert('faturas', [{ cartao_id: cartaoId, mes, ...patch }]))[0];
}

function pedirCartao(atual, aoSalvar) {
  abrirModal(atual ? 'Dias do cartão' : 'Cartão', `
    <form id="mf">
      <label class="campo"><span>Nome</span><input name="nome" required value="${esc(atual?.nome || 'Cartão')}"></label>
      <label class="campo"><span>Dia que fecha</span><input name="fech" inputmode="numeric" required value="${atual?.dia_fechamento || ''}" placeholder="Ex.: 1"></label>
      <label class="campo"><span>Dia que vence</span><input name="venc" inputmode="numeric" required value="${atual?.dia_vencimento || ''}" placeholder="Ex.: 10"></label>
      <p class="dica">Compra no dia do fechamento ou depois entra na fatura seguinte.</p>
      <button class="botao bloco">Salvar</button>
    </form>`, (m, fechar) => {
    $('#mf', m).onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const nome = String(fd.get('nome') || '').trim();
      const fech = Number(fd.get('fech'));
      const venc = Number(fd.get('venc'));
      if (!nome || !(fech >= 1 && fech <= 31) || !(venc >= 1 && venc <= 31)) return toast('Preencha o nome e os dias, de 1 a 31.');
      const dados = { nome, dia_fechamento: fech, dia_vencimento: venc, cor: '#7c3aed', ativo: true };
      try {
        await tentar(() => atual ? db.update('cartoes', atual.id, dados) : db.insert('cartoes', [dados]));
      } catch { return; }
      await carregarCartoes();
      fechar();
      toast('Cartão salvo');
      aoSalvar();
    };
  });
}

function linhasCartao(o, cartao) {
  const base = {
    tipo: 'saida', data: o.data, descricao: o.descricao, categoria_id: o.categoria_id || null,
    forma: 'cartao', cartao_id: cartao.id
  };
  if (o.antecipado) {
    const fatura = o.fatura_mes ? mesDe(o.fatura_mes) : mesFatura(o.data, cartao);
    return [{ ...base, valor: o.valor, fatura_mes: fatura, compra_id: null, parcela: 1, total_parcelas: 1, estorno: false, antecipado: true }];
  }
  if (o.estorno) {
    const fatura = o.fatura_mes ? mesDe(o.fatura_mes) : mesFatura(o.data, cartao);
    return [{ ...base, valor: o.valor, fatura_mes: fatura, compra_id: null, parcela: 1, total_parcelas: 1, estorno: true, antecipado: false }];
  }
  const m0 = mesFatura(o.data, cartao);
  const n = Math.max(1, Math.min(24, Number(o.parcelas) || 1));
  const compra_id = crypto.randomUUID();
  return dividir(o.valor, n).map((v, i) => ({
    ...base, valor: v, fatura_mes: addMeses(m0, i), compra_id, parcela: i + 1, total_parcelas: n, estorno: false, antecipado: false
  }));
}

function textoCartao(o, cartao) {
  if (!cartao || !o.data) return '';
  if (o.estorno) return `Diminui a fatura de <b>${esc(nomeMes(o.fatura_mes || mesFatura(o.data, cartao)))}</b>. Não entra como dinheiro que entrou.`;
  if (o.antecipado) return `Sai do caixa neste dia e diminui a fatura de <b>${esc(nomeMes(o.fatura_mes || mesFatura(o.data, cartao)))}</b>.`;
  const m0 = mesFatura(o.data, cartao);
  const n = Math.max(1, Number(o.parcelas) || 1);
  const vals = !isNaN(Number(o.valor)) && Number(o.valor) > 0 ? dividir(Number(o.valor), n) : null;
  const ultima = addMeses(m0, n - 1);
  return `Cai na fatura de <b>${esc(nomeMes(m0))}</b>${n > 1 ? `, última em <b>${esc(nomeMes(ultima))}</b>` : ''}${vals && n > 1 ? ` · ${n}x de <b>${dinheiro(vals[n - 1])}</b>` : ''}. O valor é o total da compra.`;
}

async function abrirLancamento(atual, tipoInicial, rascunho) {
  if (atual?.compra_id && !rascunho) {
    try {
      const grupo = await db.list('lancamentos', { eq: { compra_id: atual.compra_id } });
      if (grupo.length) atual = { ...atual, valor: soma(grupo), parcelas: atual.total_parcelas || grupo.length };
    } catch { /* compra antiga, sem o campo */ }
  }
  const cartao = cartaoAtivo();
  const o = rascunho || {
    tipo: atual?.tipo || tipoInicial || 'saida',
    descricao: atual?.descricao || '',
    valor: atual?.valor ?? '',
    data: dia(atual?.data) || hojeISO(),
    forma: atual?.forma || 'pix',
    categoria_id: atual?.categoria_id || null,
    parcelas: atual?.total_parcelas || atual?.parcelas || 1,
    estorno: !!atual?.estorno,
    antecipado: !!atual?.antecipado,
    fatura_mes: atual?.fatura_mes ? mesDe(String(atual.fatura_mes)) : (cartao && atual?.data ? mesFatura(dia(atual.data), cartao) : null)
  };
  const ehCartao = o.tipo === 'saida' && o.forma === 'cartao';
  const especial = ehCartao && (o.estorno || o.antecipado);
  const desenharCats = m => {
    const cats = st.cats.filter(c => c.tipo === o.tipo);
    if (!cats.some(c => c.id === o.categoria_id)) o.categoria_id = cats[0]?.id || null;
    $('#cats', m).innerHTML = chips(cats.map(c => [c.id, c.nome]), o.categoria_id, 'cat');
    $$('[data-cat]', m).forEach(b => b.onclick = () => {
      o.categoria_id = b.dataset.cat;
      desenharCats(m);
    });
  };
  const opcoesParc = Array.from({ length: 24 }, (_, i) => i + 1)
    .map(n => `<option value="${n}" ${Number(o.parcelas) === n ? 'selected' : ''}>${n === 1 ? 'À vista (1x)' : n + 'x'}</option>`).join('');
  abrirModal(atual ? 'Lançamento' : (o.tipo === 'entrada' ? 'Entrou' : 'Saiu'), `
    <form id="mf">
      <div class="chips" style="margin-bottom:14px" id="tipos">
        <button type="button" class="chip ${o.tipo === 'entrada' ? 'on' : ''}" data-tipo="entrada">Entrou</button>
        <button type="button" class="chip ${o.tipo === 'saida' ? 'on' : ''}" data-tipo="saida">Saiu</button>
      </div>
      <label class="campo"><span>${ehCartao && !especial && Number(o.parcelas) > 1 ? 'Valor total da compra' : 'Valor'}</span>
        <input name="valor" inputmode="decimal" required value="${esc(valorParaCampo(o.valor))}" placeholder="0,00"></label>
      <label class="campo"><span>Descrição</span><input name="descricao" maxlength="80" value="${esc(o.descricao)}" placeholder="${o.estorno ? 'Ex.: estorno da loja' : (o.antecipado ? 'Ex.: paguei antes de fechar' : 'Ex.: shampoo')}"></label>
      <label class="campo"><span>${o.estorno ? 'Data do estorno' : (o.antecipado ? 'Data do pagamento' : (ehCartao ? 'Data da compra' : 'Data'))}</span>
        <input name="data" type="date" required value="${esc(o.data)}"></label>
      ${especial ? `<label class="campo"><span>Fatura que diminui</span><input name="fatura" type="month" value="${esc((o.fatura_mes || (cartao ? mesFatura(o.data, cartao) : st.mes)).slice(0, 7))}"></label>` : ''}
      <div class="campo"><span class="rotulo">Categoria</span><div class="chips" id="cats"></div></div>
      <div class="campo"><span class="rotulo">Pagamento</span>
        <div class="chips" id="formas">${chips(FORMAS, o.forma, 'forma')}${ehCartao ? `<button type="button" class="chip ${o.estorno ? 'on' : ''}" id="b-estorno">Estorno</button><button type="button" class="chip ${o.antecipado ? 'on' : ''}" id="b-antes">Paguei antes</button>` : ''}</div>
      </div>
      ${ehCartao && !especial ? `<label class="campo"><span>Parcelas</span><select name="parcelas">${opcoesParc}</select></label>` : ''}
      ${ehCartao && cartao ? `<p class="dica" id="info-cartao">${textoCartao(o, cartao)}</p>` : ''}
      ${ehCartao && !cartao ? '<p class="dica">Falta cadastrar o dia que o cartão fecha e o dia que vence. Ao salvar, isso abre.</p>' : ''}
      <button class="botao bloco">Salvar</button>
    </form>
    ${atual ? '<button type="button" class="botao perigo bloco" id="b-exc" style="margin-top:8px">Excluir</button>' : ''}`, (m, fechar) => {
    desenharCats(m);
    const ler = () => {
      const fd = new FormData($('#mf', m));
      o.valor = lerValor(fd.get('valor'));
      o.descricao = String(fd.get('descricao') || '').trim();
      o.data = fd.get('data');
      if (fd.get('parcelas')) o.parcelas = Number(fd.get('parcelas'));
      if (fd.get('fatura')) o.fatura_mes = fd.get('fatura') ? fd.get('fatura') + '-01' : null;
    };
    const reabrir = () => { fechar(); abrirLancamento(atual, tipoInicial, o); };
    $$('[data-tipo]', m).forEach(b => b.onclick = () => {
      ler();
      o.tipo = b.dataset.tipo;
      if (o.tipo === 'entrada') { o.estorno = false; o.antecipado = false; o.parcelas = 1; if (o.forma === 'cartao') o.forma = 'pix'; }
      reabrir();
    });
    $$('[data-cat]', m).forEach(() => {});
    $$('[data-forma]', m).forEach(b => b.onclick = () => {
      ler();
      o.forma = b.dataset.forma;
      if (o.forma !== 'cartao') { o.estorno = false; o.antecipado = false; o.parcelas = 1; }
      else if (!cartaoAtivo()) { fechar(); pedirCartao(null, () => abrirLancamento(atual, tipoInicial, o)); return; }
      reabrir();
    });
    const be = $('#b-estorno', m);
    if (be) be.onclick = () => {
      ler();
      o.estorno = !o.estorno;
      if (o.estorno) { o.antecipado = false; o.parcelas = 1; if (cartao && o.data) o.fatura_mes = mesFatura(o.data, cartao); }
      reabrir();
    };
    const ba = $('#b-antes', m);
    if (ba) ba.onclick = () => {
      ler();
      o.antecipado = !o.antecipado;
      if (o.antecipado) { o.estorno = false; o.parcelas = 1; if (cartao && o.data) o.fatura_mes = mesFatura(o.data, cartao); }
      reabrir();
    };
    const sel = $('[name=parcelas]', m);
    if (sel) sel.onchange = () => { ler(); reabrir(); };
    const dataInp = $('[name=data]', m);
    if (dataInp && ehCartao) dataInp.onchange = () => { ler(); if ((o.estorno || o.antecipado) && cartao) o.fatura_mes = mesFatura(o.data, cartao); reabrir(); };
    $('#mf', m).onsubmit = async e => {
      e.preventDefault();
      ler();
      if (!o.valor || o.valor <= 0) return toast('Escreva um valor.');
      if (!o.data) return toast('Escolha a data.');
      if (!o.descricao) o.descricao = cat(o.categoria_id)?.nome || (o.estorno ? 'Estorno' : (o.antecipado ? 'Paguei antes' : (o.tipo === 'entrada' ? 'Entrada' : 'Saída')));
      const card = cartaoAtivo();
      if (o.tipo === 'saida' && o.forma === 'cartao' && !card) {
        fechar();
        pedirCartao(null, () => abrirLancamento(atual, tipoInicial, o));
        return;
      }
      if ((o.estorno || o.antecipado) && !o.fatura_mes) return toast('Escolha a fatura que diminui.');
      const btn = $('button.botao.bloco', e.target);
      btn.disabled = true;
      try {
        await tentar(async () => {
          if (o.tipo === 'saida' && o.forma === 'cartao') {
            const linhas = linhasCartao(o, card);
            await db.insert('lancamentos', linhas);
            if (atual?.compra_id) await db.remove('lancamentos', { eq: { compra_id: atual.compra_id } });
            else if (atual) await db.remove('lancamentos', { eq: { id: atual.id } });
            return;
          }
          const dados = { tipo: o.tipo, data: o.data, descricao: o.descricao, categoria_id: o.categoria_id, valor: o.valor, forma: o.forma };
          if (atual?.compra_id) {
            await db.insert('lancamentos', [dados]);
            await db.remove('lancamentos', { eq: { compra_id: atual.compra_id } });
            return;
          }
          return atual ? db.update('lancamentos', atual.id, dados) : db.insert('lancamentos', [dados]);
        });
      } catch { btn.disabled = false; return; }
      fechar();
      toast('Salvo no caixa');
      render();
    };
    const exc = $('#b-exc', m);
    if (exc) exc.onclick = async () => {
      const n = atual.total_parcelas || atual.parcelas || 1;
      const msg = atual.compra_id && n > 1 ? `Excluir a compra e as ${n} parcelas?` : 'Excluir este lançamento?';
      if (!await confirmar(msg)) return;
      await tentar(() => atual.compra_id
        ? db.remove('lancamentos', { eq: { compra_id: atual.compra_id } })
        : db.remove('lancamentos', { eq: { id: atual.id } }), 'Não foi possível excluir');
      fechar();
      render();
    };
  });
}

function rankingAno(clientes, ags, ano, tipo) {
  const doAno = ags.filter(a => String(a.data).slice(0, 4) === String(ano));
  const mapa = new Map();
  for (const a of doAno) {
    const chave = a.cliente_id || ('nome:' + String(a.nome || '').toLocaleLowerCase('pt-BR'));
    let item = mapa.get(chave);
    if (!item) {
      const c = clientes.find(x => x.id === a.cliente_id);
      item = { id: c?.id || null, nome: c?.nome || a.nome, carro: c?.carro || a.carro || '', feito: 0, cancelado: 0, faltou: 0, manteve: 0, valor: 0 };
      mapa.set(chave, item);
    }
    if (a.status === 'feito') { item.feito += 1; item.valor += Number(a.valor) || 0; item.manteve += 1; }
    else if (a.status === 'cancelado') item.cancelado += 1;
    else if (a.status === 'faltou') { item.faltou += 1; item.manteve += 1; }
    else item.manteve += 1;
  }
  const chaveOrdem = tipo === 'manteve' ? 'manteve' : tipo;
  const lista = [...mapa.values()].filter(p => p[chaveOrdem] > 0)
    .sort((a, b) => b[chaveOrdem] - a[chaveOrdem] || a.nome.localeCompare(b.nome, 'pt-BR'));
  let lugar = 0, visto = 0, anterior = null;
  for (const p of lista) {
    visto += 1;
    if (anterior !== p[chaveOrdem]) lugar = visto;
    anterior = p[chaveOrdem];
    p.lugar = lugar;
    p.n = p[chaveOrdem];
  }
  return lista;
}

async function telaClientes(seq) {
  const [clientes, ags] = await Promise.all([db.list('clientes'), db.list('agendamentos')]);
  if (seq !== renderSeq) return;
  clientes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const ranking = rankingAno(clientes, ags, st.ano, st.rankTipo);
  const tipos = [['feito', 'Lavou'], ['manteve', 'Não desmarcou'], ['cancelado', 'Desmarcou'], ['faltou', 'Faltou']];
  const lista = `
    <div class="card">
      ${clientes.map(c => `<div class="linha clicavel" data-c="${c.id}">
        <div class="info"><div class="tit">${esc(c.nome)}</div>
          <div class="sub">${esc([c.telefone, c.carro].filter(Boolean).join(' · ') || 'Sem telefone')}</div></div>
      </div>`).join('') || '<div class="vazio">Nenhum cliente ainda. Ao marcar um horário, o nome entra aqui.</div>'}
    </div>
    <button type="button" class="botao bloco" id="b-novo">Novo cliente</button>`;
  const rank = `
    <div class="mes-sel" style="margin-bottom:12px">
      <button type="button" class="icone-btn" data-ano="-1" aria-label="Ano anterior">${IC.esq}</button>
      <span>${st.ano}</span>
      <button type="button" class="icone-btn" data-ano="1" aria-label="Próximo ano">${IC.dir}</button>
    </div>
    <p class="dica">Por cliente, neste ano. Não desmarcou é quem marcou e o horário seguiu.</p>
    <div class="chips" style="margin-bottom:12px">
      ${tipos.map(([id, rot]) => `<button type="button" class="chip ${st.rankTipo === id ? 'on' : ''}" data-rank="${id}">${rot}</button>`).join('')}
    </div>
    <div class="card">
      ${ranking.map(p => `<div class="linha ${p.id ? 'clicavel' : ''}" ${p.id ? `data-c="${p.id}"` : ''}>
        <div class="hora">${p.lugar}</div>
        <div class="info"><div class="tit">${esc(p.nome)}</div>
          <div class="sub">${p.feito} lavou · ${p.cancelado} desmarcou · ${p.faltou} faltou</div></div>
        <div class="valor">${p.n} ${p.n === 1 ? 'vez' : 'vezes'}</div>
      </div>`).join('') || '<div class="vazio">Ninguém nesta lista neste ano.</div>'}
    </div>`;
  casca('Clientes', `
    <div class="chips" style="margin-bottom:12px">
      <button type="button" class="chip ${st.vistaClientes === 'lista' ? 'on' : ''}" data-vista="lista">Lista</button>
      <button type="button" class="chip ${st.vistaClientes === 'ranking' ? 'on' : ''}" data-vista="ranking">Ranking</button>
    </div>
    ${st.vistaClientes === 'ranking' ? rank : lista}`);
  $$('[data-vista]').forEach(b => b.onclick = () => { st.vistaClientes = b.dataset.vista; render(); });
  $$('[data-ano]').forEach(b => b.onclick = () => { st.ano += Number(b.dataset.ano); render(); });
  $$('[data-rank]').forEach(b => b.onclick = () => { st.rankTipo = b.dataset.rank; render(); });
  const novo = $('#b-novo');
  if (novo) novo.onclick = () => abrirCliente(null);
  $$('[data-c]').forEach(el => el.onclick = () => abrirCliente(clientes.find(c => c.id === el.dataset.c)));
}

function abrirCliente(atual) {
  abrirModal(atual ? 'Cliente' : 'Novo cliente', `
    <form id="mf" autocomplete="off">
      <label class="campo"><span>Nome</span><input name="nome" required maxlength="80" value="${esc(atual?.nome || '')}"></label>
      <label class="campo"><span>Telefone com DDD</span><input name="telefone" type="tel" value="${esc(atual?.telefone || '')}" placeholder="11999998888"></label>
      <label class="campo"><span>Carro</span><input name="carro" maxlength="60" value="${esc(atual?.carro || '')}"></label>
      <button class="botao bloco">Salvar</button>
    </form>
    ${atual ? '<button type="button" class="botao bloco" id="b-hora" style="margin-top:8px">Marcar horário</button><button type="button" class="botao perigo bloco" id="b-exc" style="margin-top:8px">Excluir cliente</button>' : ''}`,
  (m, fechar) => {
    $('#mf', m).onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const dados = { nome: String(fd.get('nome')).trim(), telefone: String(fd.get('telefone') || '').trim(), carro: String(fd.get('carro') || '').trim() };
      if (!dados.nome) return;
      try { await tentar(() => atual ? db.update('clientes', atual.id, dados) : db.insert('clientes', [dados])); }
      catch { return; }
      fechar();
      toast('Cliente salvo');
      render();
    };
    const hora = $('#b-hora', m);
    if (hora) hora.onclick = () => { fechar(); abrirAgendamento({ nome: atual.nome, telefone: atual.telefone, carro: atual.carro, status: 'marcado' }); };
    const exc = $('#b-exc', m);
    if (exc) exc.onclick = async () => {
      if (!await confirmar('Excluir este cliente?')) return;
      await tentar(() => db.remove('clientes', { eq: { id: atual.id } }), 'Não foi possível excluir');
      fechar();
      render();
    };
  });
}

iniciar();
