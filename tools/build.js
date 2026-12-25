// Gera docs/index.html (o site servido pelo GitHub Pages) a partir da fonte em app/umero-proximal-rx.html,
// e servidor/src/nucleo.js (as mesmas perguntas que o app faz à IA, para o servidor do site).
// Uso: node tools/build.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app', 'umero-proximal-rx.html'), 'utf8');

// A fonte começa com <title>, <meta>, <link> e <style>; o resto é o corpo da página.
const end = src.indexOf('</style>');
if (end < 0) throw new Error('A fonte não tem <style>.');
const cut = end + '</style>'.length;
const head = src.slice(0, cut).trim();
const body = src.slice(cut).trim();

// site.config.json: { "iaUrl": "https://...workers.dev" } liga a sugestão da IA do site ao servidor. Vazio = site sem IA.
let iaUrl = '';
const cfgPath = path.join(root, 'site.config.json');
if (fs.existsSync(cfgPath)) {
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  if (typeof cfg.iaUrl === 'string' && cfg.iaUrl) {
    if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._~\/-]*)?$/.test(cfg.iaUrl)) throw new Error('site.config.json: iaUrl precisa ser um endereço https.');
    iaUrl = cfg.iaUrl.replace(/\/+$/, '');
  }
}

const html = [
  '<!doctype html>',
  '<html lang="pt-BR">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<meta name="theme-color" content="#0a0d11">',
  '<meta name="description" content="Protótipo de pesquisa: medidas em foto de radiografia do úmero proximal e rascunho de conduta com a evidência.">',
  '<meta name="robots" content="noindex">',
  '<link rel="manifest" href="manifest.webmanifest">',
  '<link rel="icon" href="icon.svg" type="image/svg+xml">',
  '<link rel="apple-touch-icon" href="icon-180.png">',
  '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>',
  head,
  '</head>',
  '<body>',
  '<script>window.UPRX_SITE = true; window.UPRX_IA_URL = ' + JSON.stringify(iaUrl) + ';</script>',
  body,
  "<script>if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }</script>",
  '</body>',
  '</html>',
  ''
].join('\n');

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'index.html'), html);
console.log('docs/index.html gerado (' + html.length + ' caracteres)' + (iaUrl ? ', servidor do projeto em ' + iaUrl : ', o site procura o servidor do projeto no próprio endereço'));

const core = src.match(/<script id="core">([\s\S]*?)<\/script>/);
if (!core) throw new Error('A fonte não tem o núcleo.');
fs.mkdirSync(path.join(root, 'servidor', 'src'), { recursive: true });
fs.writeFileSync(path.join(root, 'servidor', 'src', 'nucleo.js'),
  '// Gerado por tools/build.js a partir de app/umero-proximal-rx.html. Não edite à mão.\n' +
  'const m = { exports: {} };\n(function (module) {\n' + core[1] + '\n})(m);\n' +
  'export const iaPergunta1 = m.exports.iaPergunta1;\nexport const iaPergunta2 = m.exports.iaPergunta2;\n' +
  'export const VERSAO = m.exports.VERSAO;\n' +
  'export const treinoLeitura = m.exports.treinoLeitura;\nexport const treinoFalta = m.exports.treinoFalta;\nexport const treinoOrdem = m.exports.treinoOrdem;\nexport const treinoBlocos = m.exports.treinoBlocos;\nexport const TREINO_BLOCO = m.exports.TREINO_BLOCO;\nexport const treinoResumo = m.exports.treinoResumo;\nexport const planilhaTreino = m.exports.planilhaTreino;\n' +
  'export const ANOS_RES = m.exports.ANOS_RES;\nexport const desfechoLimpo = m.exports.desfechoLimpo;\nexport const estudoCompacto = m.exports.estudoCompacto;\nexport const versaoAntes = m.exports.versaoAntes;\n');
console.log('servidor/src/nucleo.js gerado');
