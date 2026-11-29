// Gera docs/index.html (o site servido pelo GitHub Pages) a partir da fonte em app/umero-proximal-rx.html.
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
  '<script>window.UPRX_SITE = true;</script>',
  body,
  "<script>if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }</script>",
  '</body>',
  '</html>',
  ''
].join('\n');

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'index.html'), html);
console.log('docs/index.html gerado (' + html.length + ' caracteres)');
