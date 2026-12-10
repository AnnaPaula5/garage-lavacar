const CACHE = 'lava-jato-v23';
const CONTATO = 'lj-contato';
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'config.js', 'app.js', 'db.js', 'util.js',
  'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k !== CACHE && k !== CONTATO).map(k => caches.delete(k)));
    await self.clients.claim();
    const abertos = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abertos) {
      try { await c.navigate(c.url); } catch { /* a página nova já abre com este arquivo */ }
    }
  })());
});
function telLimpoSw(bruto) {
  let tel = String(bruto || '').replace(/\D/g, '');
  if (tel.startsWith('55') && tel.length > 11) tel = tel.slice(2);
  return tel;
}
function lerContatoSw(bruto) {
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
      const tel = telLimpoSw(achou[1]);
      if (tel.length >= 8 && tel.length <= 13) tels.push(tel);
    }
  }
  if (!tels.length) {
    for (const linha of texto.split('\n').map(s => s.trim()).filter(Boolean)) {
      const tel = telLimpoSw(linha);
      if (tel.length >= 8 && tel.length <= 13) tels.push(tel);
      else if (!nome && linha.length > 1 && !/^https?:/i.test(linha) && !/BEGIN:|END:/i.test(linha)) nome = linha.slice(0, 80);
    }
  }
  return { nome: nome.replace(/\\,/g, ',').slice(0, 80), telefone: tels[0] || '' };
}
async function receberContato(request) {
  let nome = '';
  let telefone = '';
  try {
    const fd = await request.formData();
    const partes = [fd.get('titulo'), fd.get('texto'), fd.get('url')].map(v => String(v || ''));
    for (const item of fd.getAll('arquivos')) {
      if (item && typeof item.text === 'function') partes.push(await item.text());
      else if (item) partes.push(String(item));
    }
    const lido = lerContatoSw(partes.filter(Boolean).join('\n'));
    nome = lido.nome;
    telefone = lido.telefone;
  } catch { /* o compartilhamento veio vazio */ }
  const cache = await caches.open(CONTATO);
  const chave = new URL('contato-pendente', self.registration.scope).href;
  await cache.put(chave, new Response(JSON.stringify({ nome, telefone }), { headers: { 'Content-Type': 'application/json' } }));
  return Response.redirect(new URL('./?contato=1', self.registration.scope).href, 303);
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST') {
    e.respondWith(receberContato(e.request));
    return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request, { cache: 'no-store' });
      if (r && r.ok) {
        const copia = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia)).catch(() => {});
      }
      return r;
    } catch {
      const salvo = await caches.match(e.request);
      if (salvo) return salvo;
      return new Response('', { status: 503 });
    }
  })());
});
