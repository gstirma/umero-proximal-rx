// Deixa o app abrir sem internet depois da primeira visita.
// Abrir o app (navegação): tenta a rede por até 3 s, para a versão nova aparecer assim que for publicada; se a rede demora
// ou falha, o app abre do cache e a resposta da rede, quando chegar, atualiza o cache para a próxima abertura.
// Demais arquivos (ícones, fontes): cache primeiro, com atualização em segundo plano. O servidor do projeto (/api/) nunca passa pelo cache.
// O nome do cache leva a versão do app: ao publicar versão nova, troque aqui, e o cache antigo é apagado na ativação.
const CACHE = 'uprx-0.27';  // 0.27: estratificação do tratamento (cinco grupos por osso e paciente, com o papel de cada opção), TC e head-split confirmado, comorbidade e tabagismo como sim/não. 0.26: residente com nome e senha, resultado confirmado de cada caso e painel do responsável com acertos, erros e a planilha. 0.25: campos do estudo com residentes (nível, tempos, leitura e certeza antes e depois da caixa) e marcação dupla. 0.24: aviso de brilho e enquadramento antes da foto; AP inclinado não sai verde. 0.23b: guia sem os cantos do filme no perfil e no axilar. 0.23: travas clínicas (fratura-luxação, alerta vascular, dados mínimos) e passo 2 refeito
const LIMITE_MS = 3000;
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // só os caches deste app (uprx-): outro app publicado no mesmo github.io divide o mesmo armazenamento e guarda os seus
      .then((keys) => Promise.all(keys.filter((k) => k.indexOf('uprx-') === 0 && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function guarda(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

// a página guardada; index.html é reserva só para a navegação
function paginaDoCache(req) {
  return caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'));
}

function navega(req, rede) {
  return new Promise((ok, no) => {
    let feito = false;
    const usa = (r) => { if (feito || !r) return false; feito = true; clearTimeout(relogio); ok(r); return true; };
    const relogio = setTimeout(() => { paginaDoCache(req).then(usa, () => {}); }, LIMITE_MS);   // sem cache (primeira visita), segue esperando a rede
    rede.then(
      (res) => { if (res && res.ok) usa(res); else paginaDoCache(req).then((hit) => usa(hit || res), () => usa(res)); },
      (err) => paginaDoCache(req).then((hit) => { if (!usa(hit) && !feito) { feito = true; clearTimeout(relogio); no(err); } }, () => no(err))
    );
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).pathname.indexOf('/api/') >= 0) return;   // o servidor do projeto: nunca do cache
  const rede = fetch(req).then((res) => guarda(req, res));
  if (req.mode === 'navigate') {
    e.respondWith(navega(req, rede));
    e.waitUntil(rede.then(() => {}, () => {}));   // a rede que chegou depois do limite ainda atualiza o cache
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    if (!hit) return rede;                        // sem cópia: vale a rede, e a falha aparece como falha (não vira index.html)
    e.waitUntil(rede.then(() => {}, () => {}));   // atualização em segundo plano
    return hit;
  }));
});
