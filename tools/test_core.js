// Confere as medidas, as regras e a checagem de foto com casos de resultado conhecido.
// Uso: node tools/test_core.js
const fs = require('fs');
const path = require('path');

const file = process.argv[2] || path.join(__dirname, '..', 'app', 'umero-proximal-rx.html');
const html = fs.readFileSync(file, 'utf8');
const m0 = { exports: {} };
new Function('module', html.match(/<script id="core">([\s\S]*?)<\/script>/)[1])(m0);
const C = m0.exports;

try { new Function(html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1]); console.log('ok   script da interface: sintaxe'); }
catch (e) { console.log('FAIL script da interface: ' + e.message); process.exitCode = 1; }

let fail = 0;
const near = (a, b, t) => Math.abs(a - b) <= t;
const chk = (name, ok, got) => { if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + ' -> ' + got); };

// --- medidas no desenho de exemplo
const ms = C.computeMeasures(C.SAMPLE_PTS, { headDiameterMm: 46 });
chk('AP ângulo ~108', near(ms.nsa, 108, 0.3), ms.nsa.toFixed(2));
chk('AP DTI ~1,32', near(ms.dti, 1.3208, 0.002), ms.dti.toFixed(4));
chk('AP calcar ~10,9 mm', near(ms.calcarMm, 10.93, 0.1), ms.calcarMm.toFixed(2));
chk('AP dobradiça ~4,0 mm', near(ms.hingeMm, 4.0, 0.05), ms.hingeMm.toFixed(2));
chk('AP translação ~14,8% medial', near(ms.translPct, 14.8, 0.2) && ms.translDir === 'medial', ms.translPct.toFixed(2) + ' ' + ms.translDir);
chk('AP tuberosidade ~6,0 mm', near(ms.gtMm, 5.96, 0.05), ms.gtMm.toFixed(2));
chk('perfil angulação ~30, ápice anterior', near(ms.pfAng, 30, 0.2) && ms.pfApex === 'anterior', ms.pfAng.toFixed(2) + ' ' + ms.pfApex);
chk('perfil translação ~17,7%', near(ms.pfTranslPct, 17.7, 0.3), ms.pfTranslPct.toFixed(2));

// --- AP construído, direito e esquerdo
function buildAP(theta, mirror) {
  const t = theta * Math.PI / 180, sx = mirror ? -1 : 1;
  const h = { x: Math.sin(t) * sx, y: Math.cos(t) }, n = { x: -h.y * sx, y: h.x * sx };
  const N = { x: 500 + 20 * sx, y: 400 }, a = 140;
  return { H1: { x: N.x - n.x * a * sx, y: N.y - n.y * a * sx }, H2: { x: N.x + n.x * a * sx, y: N.y + n.y * a * sx }, H3: { x: N.x + h.x * 100, y: N.y + h.y * 100 },
    P1: { x: 500 - 70 * sx, y: 700 }, P2: { x: 500 + 70 * sx, y: 700 }, X1: { x: 500 - 68 * sx, y: 1000 }, X2: { x: 500 - 48 * sx, y: 1000 }, X3: { x: 500 + 48 * sx, y: 1000 }, X4: { x: 500 + 68 * sx, y: 1000 } };
}
for (const [th, mir] of [[135, false], [135, true], [95, false], [160, true], [80, false]]) {
  const r = C.computeMeasures(buildAP(th, mir), {});
  chk('AP construído ' + th + '°' + (mir ? ' espelhado' : ''), near(r.nsa, th, 0.01), r.nsa.toFixed(3));
}

// --- perfil construído: cabeça inclinada "ang" graus para posterior (+x) ou anterior (-x), eixo vertical
function buildPF(ang, toPosterior, shift) {
  const t = ang * Math.PI / 180, sx = toPosterior ? 1 : -1;
  const h = { x: Math.sin(t) * sx, y: -Math.cos(t) }, b = { x: -h.y, y: h.x };   // b: da borda anterior (-x) para a posterior (+x)
  const Mb = { x: 500 + (shift || 0), y: 600 }, half = 90;
  return { L1: { x: Mb.x - b.x * half, y: Mb.y - b.y * half }, L2: { x: Mb.x + b.x * half, y: Mb.y + b.y * half },
    Q1: { x: 430, y: 800 }, Q2: { x: 570, y: 800 }, Q3: { x: 430, y: 1150 }, Q4: { x: 570, y: 1150 } };
}
let r = C.computeMeasures(buildPF(50, true, 0), {});
chk('perfil 50° para posterior -> ápice anterior', near(r.pfAng, 50, 0.01) && r.pfApex === 'anterior' && near(r.pfTranslPct, 0, 0.01), r.pfAng.toFixed(2) + ' ' + r.pfApex + ' ' + r.pfTranslPct.toFixed(2));
r = C.computeMeasures(buildPF(20, false, 0), {});
chk('perfil 20° para anterior -> ápice posterior', near(r.pfAng, 20, 0.01) && r.pfApex === 'posterior', r.pfAng.toFixed(2) + ' ' + r.pfApex);
r = C.computeMeasures(buildPF(0, true, 160), {});
chk('perfil alinhado, deslocado 160 px -> 100%', near(r.pfAng, 0, 0.01) && r.pfApex === undefined && near(r.pfTranslPct, 100, 0.01), r.pfAng.toFixed(2) + ' ' + r.pfTranslPct.toFixed(2));
chk('pontos colineares -> sem cabeça', C.computeMeasures({ H1: { x: 0, y: 0 }, H2: { x: 1, y: 1 }, H3: { x: 2, y: 2 } }, {}).head === undefined, 'ok');

// --- regras
const F0 = { v_ap: true, v_y: true, v_ax: false, lux: 'nao', headsplit: 'nao', fx_tm: true };
const ev = (m, f, c) => C.evaluate({ m, f: Object.assign({}, F0, f), c: Object.assign({ idade: null }, c) });
r = ev(ms, {}, { idade: 72 });
chk('72 anos, exemplo -> não operatório', r.level === 'ok' && ['R08', 'R09', 'R04c', 'R14', 'R15b', 'R07'].every(x => r.fired.includes(x)) && !r.fired.includes('R04'), r.level + ' ' + r.fired.join(','));
r = ev(ms, {}, { idade: 40 });
chk('40 anos, exemplo -> discutir cirurgia', r.level === 'warn' && r.fired.includes('R13b'), r.title + ' | ' + r.desvio.join(','));
r = ev(ms, { lux: 'posterior' }, { idade: 72 });
chk('luxação -> urgente', r.level === 'crit' && r.fired.includes('R02'), r.level);
r = ev(ms, {}, {});
chk('sem idade -> faltam dados', r.level === 'na', r.title);
r = ev({}, {}, { idade: 35 });
chk('35 anos sem medidas -> faltam dados', r.level === 'na', r.title);
r = ev(Object.assign({}, ms, { pfTranslPct: 120 }), {}, { idade: 70 });
chk('70 anos, sem contato só no perfil -> exceção', r.level === 'warn' && r.fired.includes('R05') && r.fired.includes('R19'), r.title);
r = ev({ nsa: 134, translPct: 5, pfAng: 52 }, { fx_tm: false }, { idade: 45 });
chk('45 anos, só angulação no perfil 52° -> discutir cirurgia', r.level === 'warn' && r.desvio.join() === 'angulação no perfil' && r.fired.includes('R23'), r.title + ' | ' + r.desvio.join(','));
r = ev({ nsa: 134, translPct: 5, pfAng: 20 }, { fx_tm: false }, { idade: 45 });
chk('45 anos sem desvio -> não operatório', r.level === 'ok' && r.fired.includes('R13c') && r.fired.includes('R20'), r.level);
r = ev(ms, { v_y: false }, { idade: 72 });
chk('só AP -> pede perfil ou axilar', r.fired.includes('R04') && !r.fired.includes('R04c'), r.fired.filter(x => x.startsWith('R04')).join(','));

// --- checagem da foto
function img(w, h, fn) { const a = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = fn(x, y); return a; }
const sharp = img(200, 200, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 180 : 60);
const blurry = img(200, 200, (x, y) => 110 + 20 * Math.sin(x / 40) + 20 * Math.cos(y / 40));
const glare = img(200, 200, (x, y) => (x > 150 ? 255 : (((x >> 3) + (y >> 3)) % 2 ? 180 : 60)));
const dark = img(200, 200, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 30 : 5);
let q = C.photoQuality(sharp, 200, 200, 2000);
chk('foto nítida -> sem avisos', q.nivel === 'ok', 'nitidez ' + q.nitidez.toFixed(0));
q = C.photoQuality(blurry, 200, 200, 2000);
chk('foto borrada -> avisa', q.avisos.length === 1 && q.avisos[0].startsWith('parece borrada'), 'nitidez ' + q.nitidez.toFixed(2));
q = C.photoQuality(glare, 200, 200, 2000);
chk('reflexo -> avisa', q.avisos.some(a => a.startsWith('tem área estourada')), 'estouro ' + q.estouro.toFixed(2));
q = C.photoQuality(dark, 200, 200, 2000);
chk('foto escura -> avisa', q.avisos.some(a => a.startsWith('está escura')), 'média ' + q.media.toFixed(1));
q = C.photoQuality(sharp, 200, 200, 600);
chk('baixa resolução -> avisa', q.avisos.some(a => a.startsWith('tem baixa resolução')), 'lado ' + q.ladoMenorPx);

// --- inclinação da foto
r = C.computeMeasures({ E1: { x: 0, y: 0 }, E2: { x: 1000, y: 0 }, E3: { x: 1000, y: 1400 }, E4: { x: 0, y: 1400 } }, {});
chk('quadro reto -> inclinação 0%', near(r.tiltAP.max, 1, 1e-9) && C.interpret(r, C.T).find(x => x.key === 'tiltap').status === 'ok', r.tiltAP.max.toFixed(3));
r = C.computeMeasures({ F1: { x: 100, y: 0 }, F2: { x: 900, y: 0 }, F3: { x: 1000, y: 1400 }, F4: { x: 0, y: 1400 } }, {});
chk('trapézio 800 por 1000 -> 25%, aviso', near(r.tiltPF.h, 1.25, 1e-9) && C.interpret(r, C.T).find(x => x.key === 'tiltpf').status === 'warn', r.tiltPF.max.toFixed(3));
chk('foto inclinada entra nas regras', ev(Object.assign({}, ms, { tiltAP: { h: 1.25, v: 1.02, max: 1.25 } }), {}, { idade: 72 }).fired.includes('R28AP'), 'ok');

// --- regras novas
r = ev(ms, { rot: 'interna' }, { idade: 72 });
chk('AP em rotação interna -> aviso de valgo aparente', r.fired.includes('R24') && C.interpret(ms, C.T, { rot: 'interna' })[0].note.includes('rotação interna'), r.fired.filter(x => x.startsWith('R24')).join(','));
r = ev(ms, {}, { idade: 72 });
chk('posição do braço não informada -> pede', r.fired.includes('R24b'), r.fired.filter(x => x.startsWith('R24')).join(','));
r = ev(ms, { lux: null }, { idade: 72 });
chk('luxação sem resposta -> não sugere', r.level === 'na' && r.title.startsWith('Responda'), r.title);
r = ev(ms, { headsplit: null }, { idade: 72 });
chk('head-split sem resposta -> não sugere', r.level === 'na', r.title);
const prog = (m, c) => (ev(m, {}, c).items.find(i => i.id === 'R30') || { text: '' }).text;
chk('ângulo 85° e translação 60% -> 83,7%', prog({ nsa: 85, translPct: 60 }, { idade: 70 }).includes('83,7%'), 'ok');
chk('ângulo 150° -> 0,8%', prog({ nsa: 150 }, { idade: 70 }).includes('0,8%'), 'ok');
chk('ângulo 130° sem translação medida -> 12,4%', prog({ nsa: 130 }, { idade: 70 }).includes('12,4%'), 'ok');
chk('exemplo (108°, 18%) -> em torno de 1%', prog(ms, { idade: 70 }).includes('em torno de 1%'), 'ok');
r = ev(ms, { partes: '3' }, { idade: 72 });
chk('três ou quatro partes -> considere TC', r.fired.includes('R26'), 'ok');
r = ev(ms, { mec: true }, { idade: 30 });
chk('mecanismo de risco sem axilar -> pede incidência', r.fired.includes('R25'), 'ok');

// --- algoritmo de St. Gallen 2019
const AT = { demanda: 'alta', indep: 'independente' };
const sg = (m, f, c) => C.sga2019(m, Object.assign({}, F0, f), c);
let g = sg(ms, { partes: '2', impac: 'varo' }, { idade: 72, demanda: 'moderada', indep: 'independente' });
chk('SGA: 72 anos ativo, DTI baixo, 2 partes impactada -> via 8', g.via === '8' && g.conduta === 'Não operatório', g.via + ' ' + g.conduta);
g = sg({}, { partes: '3', impac: 'valgo' }, { idade: 50 });
chk('SGA: 50 anos, impactada em valgo -> via 3', g.via === '3', g.via);
g = sg({}, {}, { idade: 80, demanda: 'baixa', indep: 'dependente' });
chk('SGA: 80 anos dependente sem luxação -> via 16', g.via === '16', g.via);
g = sg({}, { lux: 'anterior' }, { idade: 80, demanda: 'baixa', indep: 'dependente' });
chk('SGA: 80 anos dependente com luxação -> via 17', g.via === '17', g.via);
g = sg({ dti: 1.2 }, { partes: '3', impac: 'nao' }, Object.assign({ idade: 75 }, AT));
chk('SGA: 75 anos, DTI baixo, 3-4 partes não impactada -> via 14, reversa', g.via === '14' && g.conduta === 'Artroplastia reversa', g.via + ' ' + g.conduta);
g = sg({ dti: 1.2, gtMm: 12 }, { partes: '3', impac: 'valgo' }, Object.assign({ idade: 68 }, AT));
chk('SGA: 68 anos, valgo, tuberosidade 12 mm -> via 12 ou 13', g.via === '12 ou 13', g.via);
g = sg({ dti: 1.2, gtMm: 6 }, { partes: '3', impac: 'valgo' }, Object.assign({ idade: 68 }, AT));
chk('SGA: mesma fratura com tuberosidade 6 mm -> via 10', g.via === '10', g.via);
g = sg({ dti: 1.5, gtMm: 7 }, { partes: '1' }, Object.assign({ idade: 66 }, AT));
chk('SGA: 66 anos, osso bom, uma parte, tuberosidade 7 mm -> árvore jovem, via 1', g.via.startsWith('6') && g.via.includes('via 1') && g.conduta.startsWith('Redução'), g.via);
g = sg({ dti: 1.2 }, { lux: 'posterior' }, Object.assign({ idade: 72 }, AT));
chk('SGA: 72 anos, DTI baixo, fratura-luxação -> via 15, reversa', g.via === '15' && g.conduta === 'Artroplastia reversa', g.via + ' ' + g.conduta);
g = sg({}, {}, { idade: 72 });
chk('SGA: sem demanda nem independência -> pede o dado', !!g.falta, (g.falta || []).join(','));

// --- incidência axilar
chk('axilar: cabeça centrada ~50%', near(ms.axCentro, 50, 0.1), ms.axCentro.toFixed(2));
chk('axilar: tuberosidade menor ~4,0 mm', near(ms.ltMm, 4.02, 0.05), ms.ltMm.toFixed(2));
chk('axilar: quadro reto', near(ms.tiltAX.max, 1, 1e-9), ms.tiltAX.max.toFixed(3));
const linhaAx = (m) => C.interpret(m, C.T).find(x => x.key === 'axcentro');
chk('axilar: exemplo sai como centrada', linhaAx(ms).status === 'ok', linhaAx(ms).note);
const axil = (dy) => C.computeMeasures({ A1: { x: 500, y: 450 + dy }, A2: { x: 670, y: 620 + dy }, A3: { x: 500, y: 790 + dy }, G1: { x: 735, y: 480 }, G2: { x: 735, y: 760 } }, {});
let ax = axil(220);
chk('axilar: cabeça além do rebordo posterior -> luxação posterior', ax.axCentro > 100 && linhaAx(ax).status === 'crit' && linhaAx(ax).note.includes('posterior'), ax.axCentro.toFixed(1) + '% ' + linhaAx(ax).note);
ax = axil(-200);
chk('axilar: cabeça antes do rebordo anterior -> luxação anterior', ax.axCentro < 0 && linhaAx(ax).status === 'crit' && linhaAx(ax).note.includes('anterior'), ax.axCentro.toFixed(1) + '% ' + linhaAx(ax).note);
ax = axil(84);
chk('axilar: 80% -> descentrada para posterior, aviso', near(ax.axCentro, 80, 0.1) && linhaAx(ax).status === 'warn', ax.axCentro.toFixed(1) + '% ' + linhaAx(ax).note);
// glenoide marcada em qualquer direção dá o mesmo resultado
const gira = (p, a) => { const o = {}; for (const k in p) o[k] = { x: 500 + (p[k].x - 500) * Math.cos(a) - (p[k].y - 600) * Math.sin(a), y: 600 + (p[k].x - 500) * Math.sin(a) + (p[k].y - 600) * Math.cos(a) }; return o; };
ax = C.computeMeasures(gira({ A1: { x: 500, y: 534 }, A2: { x: 670, y: 704 }, A3: { x: 500, y: 874 }, G1: { x: 735, y: 480 }, G2: { x: 735, y: 760 } }, 1.1), {});
chk('axilar: foto girada mantém 80%', near(ax.axCentro, 80, 0.1), ax.axCentro.toFixed(2));
r = ev(axil(220), { v_ax: true, lux: 'nao' }, { idade: 60 });
chk('axilar fora da glenoide com luxação negada -> pede conferência', r.fired.includes('R40'), r.fired.filter(x => /R4[012]/.test(x)).join(','));
r = ev(ms, { v_ax: true, lux: 'nao' }, { idade: 60 });
chk('axilar centrado -> reforça exclusão de luxação', r.fired.includes('R41') && !r.fired.includes('R40'), r.fired.filter(x => /R4[012]/.test(x)).join(','));
r = ev(axil(84), { v_ax: true, lux: 'nao' }, { idade: 60 });
chk('axilar descentrado -> avalie subluxação', r.fired.includes('R42'), r.fired.filter(x => /R4[012]/.test(x)).join(','));
r = ev(axil(220), { v_ax: true, lux: 'posterior' }, { idade: 60 });
chk('axilar fora com luxação informada -> sem pedido de conferência', !r.fired.includes('R40') && r.fired.includes('R02'), r.fired.filter(x => /R4[012]|R02/.test(x)).join(','));

// --- quatro partes
r = ev({}, { partes: '4' }, { idade: 70 });
chk('quatro partes -> lembra head-split e TC', r.fired.includes('R26'), 'ok');
g = sg({ dti: 1.2 }, { partes: '4', impac: 'nao' }, Object.assign({ idade: 75 }, AT));
chk('SGA: quatro partes segue o ramo de 3-4 partes, via 14', g.via === '14' && g.conduta === 'Artroplastia reversa', g.via + ' ' + g.conduta);
const g3 = sg({ dti: 1.2, gtMm: 6 }, { partes: '3', impac: 'valgo' }, Object.assign({ idade: 68 }, AT)), g4 = sg({ dti: 1.2, gtMm: 6 }, { partes: '4', impac: 'valgo' }, Object.assign({ idade: 68 }, AT));
chk('SGA: três e quatro partes dão a mesma via', g3.via === g4.via, g3.via + ' / ' + g4.via);
chk('incidências: AP, perfil e axilar', Object.keys(C.VIEWS).join(',') === 'ap,pf,ax', Object.keys(C.VIEWS).join(','));

// --- moiré de foto de tela
{
  let semente = 12345; const rnd = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ruido = new Uint8Array(65536), ondas = new Uint8Array(65536), liso = new Uint8Array(65536).fill(120);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const v = 110 + 40 * Math.sin(x / 37) * Math.cos(y / 29) + 30 * (rnd() - 0.5);
    ruido[y * 256 + x] = v; ondas[y * 256 + x] = Math.max(0, Math.min(255, v + 18 * Math.sin(2 * Math.PI * (x * 0.19 + y * 0.07))));
  }
  const a = C.moirePico(liso), b = C.moirePico(ruido), c = C.moirePico(ondas);
  chk('moiré: recorte liso -> 0', a === 0, a);
  chk('moiré: textura com ruído, sem padrão periódico -> abaixo do limiar', b > 0 && b < C.QT.moire, b.toFixed(1));
  chk('moiré: mesma textura com ondas periódicas -> acima do limiar', c >= C.QT.moire, c.toFixed(1));
  chk('moiré: nota é o terceiro maior recorte', C.moireNota([3, 90, 7, 200, 55]) === 55 && C.moireNota([1, 2]) === null, String(C.moireNota([3, 90, 7, 200, 55])));
  const g = new Uint8Array(64 * 64); for (let i = 0; i < g.length; i++) g[i] = 60 + 120 * rnd();
  const q1 = C.photoQuality(g, 64, 64, 1200, 184), q2 = C.photoQuality(g, 64, 64, 1200, 20), q3 = C.photoQuality(g, 64, 64, 1200);
  chk('foto com moiré forte -> aviso', q1.nivel === 'warn' && q1.avisos.some(t => t.includes('moiré')), q1.avisos.join(' | '));
  chk('foto com nota de moiré baixa -> sem aviso', q2.nivel === 'ok' && q2.moire === 20, q2.avisos.join(' | ') || 'nenhum aviso');
  chk('foto sem medida de moiré -> checagem antiga intacta', q3.nivel === 'ok' && q3.moire === undefined, q3.avisos.join(' | ') || 'nenhum aviso');
}

// --- caixas em volta da fratura
{
  const n = C.normRegiao({ x: 300, y: 50 }, { x: 100, y: 400 }, 1000, 300);
  chk('caixa: cantos em qualquer ordem, presa à imagem', !!n && n.x1 === 100 && n.x2 === 300 && n.y1 === 50 && n.y2 === 300, JSON.stringify(n));
  chk('caixa: menor que 8 px não vale', C.normRegiao({ x: 10, y: 10 }, { x: 15, y: 200 }, 1000, 1000) === null, 'null');
  const reg = [{ v: 'ap', t: 'cc', x1: 10.04, y1: 20, x2: 110, y2: 220.26 }, { v: 'pf', t: 'tm', x1: 5, y1: 6, x2: 50, y2: 60 }, { v: 'ap', t: 'zz', x1: 0, y1: 0, x2: 50, y2: 50 }];
  const s = C.regioesSaida(reg);
  chk('caixa: saída com o nome da incidência e do traço', s.length === 2 && s[0].incidencia === 'ap' && s[0].traco === 'colo_cirurgico' && s[0].x1 === 10 && s[0].y2 === 220.3 && s[1].incidencia === 'perfil' && s[1].traco === 'tuberosidade_maior', JSON.stringify(s));
  const e = C.regioesEntrada(s.concat([{ incidencia: 'ap', traco: 'colo_cirurgico', x1: 1, y1: 1, x2: 99, y2: 99 }, { incidencia: 'lua', traco: 'colo_cirurgico', x1: 1, y1: 1, x2: 99, y2: 99 }, { incidencia: 'ap', traco: 'head_split', x1: 'a', y1: 1, x2: 99, y2: 99 }, null, 'x']));
  chk('caixa: leitura ignora repetida, incidência desconhecida e número inválido', e.length === 2 && e[0].v === 'ap' && e[0].t === 'cc' && e[0].x2 === 110 && e[1].v === 'pf' && e[1].t === 'tm', JSON.stringify(e));
  chk('caixa: leitura de lixo -> lista vazia', C.regioesEntrada('abc').length === 0 && C.regioesEntrada(null).length === 0, '0');
  const falta = C.regioesFaltando({ fx_cc: true, fx_tm: true, fx_tme: false, headsplit: 'suspeita' }, [{ v: 'pf', t: 'cc' }]);
  chk('caixa: traço assinalado sem caixa é apontado', falta.length === 2 && falta[0] === 'Tuberosidade maior' && falta[1] === 'Head-split', falta.join(', '));
  chk('caixa: nada assinalado -> nada falta', C.regioesFaltando({}, []).length === 0 && C.regioesFaltando(null, null).length === 0, '0');
  chk('caixa: cinco traços, cada um com campo dos achados ou head-split', C.REGIOES.length === 5 && C.REGIOES.every(r => r.campo || r.id === 'hs'), C.REGIOES.map(r => r.id).join(','));
}
// --- sugestão da IA: perguntas e leitura das respostas
{
  const p1 = C.iaPergunta1('ap'), p2 = C.iaPergunta2('ap'), p2pf = C.iaPergunta2('pf');
  chk('IA: a pergunta dos pontos cita os pontos da incidência, menos os cantos', ['H1', 'H2', 'H3', 'S1', 'S2', 'P1', 'P2', 'X1', 'X4', 'T1', 'T2'].every(i => p2.includes('- ' + i + ':')) && !p2.includes('- E1:') && p2pf.includes('- L1:') && !p2pf.includes('contorno_cabeca'), p2.length + ' caracteres');
  chk('IA: a primeira pergunta pede JSON e as caixas', p1.includes('umero_proximal') && p1.includes('colo_cirurgico') && p1.includes('JSON'), p1.length + ' caracteres');
  const l1 = C.iaLe1({ radiografia_de_ombro: true, fratura_umero_proximal: 'sim', lado: 'direito', umero_proximal: [100, 200, 600, 800], tracos: [{ traco: 'colo_cirurgico', caixa: [200, 400, 500, 600], confianca: 0.8 }, { traco: 'colo_cirurgico', caixa: [0, 0, 900, 900], confianca: 1 }, { traco: 'inventado', caixa: [1, 1, 99, 99] }, { traco: 'head_split', caixa: [10, 10, 'x', 40] }], partes_neer: 2, impaccao: 'varo', luxacao: 'talvez', cominuicao_medial: null, comentario: 'ok' }, 2000, 1000);
  chk('IA: leitura dos achados e das caixas em pixels', l1.fratura === 'sim' && l1.lado === 'direito' && l1.partes === '2' && l1.impac === 'varo' && l1.lux === null && l1.tracos.length === 1 && l1.tracos[0].t === 'cc' && l1.tracos[0].x1 === 400 && l1.tracos[0].y2 === 600 && l1.recorte.x2 === 1200, JSON.stringify(l1.tracos));
  const rec = C.iaRecorte(l1.recorte, 2000, 1000), tudo = C.iaRecorte(null, 2000, 1000), mini = C.iaRecorte({ x1: 0, y1: 0, x2: 50, y2: 50 }, 2000, 1000);
  chk('IA: recorte com folga, e a imagem inteira quando a caixa não presta', near(rec.x, 80, 0.01) && near(rec.w, 1240, 0.01) && near(rec.y, 128, 0.01) && tudo.w === 2000 && mini.h === 1000, JSON.stringify(rec));
  const lixo = C.iaLe1('texto', 100, 100);
  chk('IA: resposta fora do formato não quebra', lixo.tracos.length === 0 && lixo.recorte === null && lixo.fratura === null, 'sem caixas');
  const cont = [-60, -40, -20, 0, 20, 40, 60].map(a => a * Math.PI / 180).map(a => [500 + 200 * Math.cos(a), 500 + 200 * Math.sin(a)]);
  const l2 = C.iaLe2({ pontos: { H1: [500 + 210 * Math.cos(-1.4), 500 + 210 * Math.sin(-1.4)], H2: [500 + 190 * Math.cos(1.4), 500 + 190 * Math.sin(1.4)], S1: [480, 720], E1: [1, 1], ZZ: [5, 5], P1: ['a', 3] }, contorno_cabeca: cont, nao_visiveis: ['T1', 'T2', 'S1', 'E2'] }, 'ap', { x: 0, y: 0, w: 1000, h: 1000 });
  const mh = C.computeMeasures(Object.assign({}, l2.pts), { headDiameterMm: 46 });
  chk('IA: cabeça ajustada ao contorno, com H3 no ápice', l2.ajuste === 'circulo' && near(l2.pts.H3.x, 700, 6) && near(l2.pts.H3.y, 500, 6) && near(mh.head.r, 200, 6), JSON.stringify(l2.pts.H3) + ' raio ' + mh.head.r.toFixed(1));
  chk('IA: só entram pontos da incidência; ponto não visível não vira ponto', !l2.pts.E1 && !l2.pts.ZZ && !l2.pts.P1 && !!l2.pts.S1 && l2.pulados.join(',') === 'T1,T2', Object.keys(l2.pts).join(',') + ' | ' + l2.pulados.join(','));
  const l2r = C.iaLe2({ pontos: { L1: [100, 100], L2: [900, 900] } }, 'pf', { x: 50, y: 20, w: 400, h: 200 });
  chk('IA: ponto do recorte volta para a imagem inteira', near(l2r.pts.L1.x, 90, 0.01) && near(l2r.pts.L1.y, 40, 0.01) && near(l2r.pts.L2.x, 410, 0.01) && near(l2r.pts.L2.y, 200, 0.01), JSON.stringify(l2r.pts));
  const rg = C.regioesSaida([{ v: 'ap', t: 'cc', x1: 1, y1: 2, x2: 30, y2: 40, sug: true }, { v: 'ap', t: 'tm', x1: 1, y1: 2, x2: 30, y2: 40 }]), volta = C.regioesEntrada(rg);
  chk('caixa: a sugerida pela IA leva a marca de origem, ida e volta', rg[0].origem === 'ia' && rg[1].origem === undefined && volta[0].sug === true && volta[1].sug === false, JSON.stringify(rg.map(r => r.origem || '-')));
}
// --- tela "Tem fratura?"
{
  const p = C.iaPerguntaTriagem('punho', 'crianca'), q = C.iaPerguntaTriagem('xx', 'yy');
  chk('Tem fratura?: a pergunta leva a região, a idade e o que passa despercebido', p.includes('Região informada: Punho') && p.includes('Escafoide') && p.includes('Fise') && p.includes('"fratura": "sim" | "nao" | "duvida"'), p.length + ' caracteres');
  chk('Tem fratura?: região ou idade desconhecida vira "outra região" e adulto', q.includes('Região informada: Outra região') && q.includes('Paciente: adulto'), 'ok');
  chk('Tem fratura?: toda região tem nome e lista', C.TRIAGEM_REGIOES.length === 16 && C.TRIAGEM_REGIOES.every(r => r.id && r.nome && Array.isArray(r.conferir)) && C.TRIAGEM_REGRAS.length === 5, C.TRIAGEM_REGIOES.map(r => r.id).join(','));
  const l = C.iaLeTriagem({ fratura: 'sim', qualidade: 'otima', achados: [{ tipo: 'fratura', descricao: ' traço  no escafoide ', caixa: [100, 100, 300, 300], confianca: 1.7 }, { tipo: 'x', descricao: '', caixa: [1, 2] }, { descricao: 'derrame' }, 'lixo'], conferir: ['a', '', 3, 'b', 'c', 'd', 'e'], incidencias_a_mais: 'x' }, 1000, 2000);
  chk('Tem fratura?: leitura da resposta em pixels, com limpeza', l.fratura === 'sim' && l.qualidade === null && l.achados.length === 2 && l.achados[0].descricao === 'traço no escafoide' && l.achados[0].caixa.y2 === 600 && l.achados[0].conf === 1 && l.achados[1].tipo === 'outro' && l.achados[1].caixa === null && l.conferir.length === 4 && l.incidencias.length === 0, JSON.stringify(l.achados[0]));
  chk('Tem fratura?: resposta que não é radiografia', C.iaLeTriagem({ radiografia: false }, 10, 10).radiografia === false && C.iaLeTriagem(null, 10, 10).radiografia === true, 'ok');
}
// --- tela Treino: base externa separada do banco do serviço
{
  const img = 'data:image/jpeg;base64,/9j/AAAA';
  const arq = { app: 'umero-proximal-rx', casos: [
    { id: 'rbf-0001', codigo: 'RBF-0001', dados: { versao: 'base-externa', caso: 'RBF-0001', treino: { base: 'Roboflow', classeBase: '3', obs: 'orientação incerta' } }, imagens: { ap: img } },
    { id: 'rbf-0002', codigo: 'RBF-0002', dados: { treino: { classeBase: 'conflito:1/2' } }, imagens: { ap: img } },
    { id: 'rbf-0002', codigo: 'RBF-0002', dados: { treino: {} }, imagens: { ap: img } },
    { id: 'rbf-0003', codigo: 'RBF-0003', dados: { treino: {} }, imagens: { ap: 'data:text/html;base64,AAAA' } },
    { id: 'fup-0001', codigo: 'FUP-0001', dados: { caso: 'FUP-0001' }, imagens: { ap: img } }] };
  const it = C.treinoEntrada(arq);
  chk('Treino: entra só caso de base externa com imagem válida, sem repetir', it.length === 2 && it[0].codigo === 'RBF-0001' && it[0].classeBase === '3' && it[0].base === 'Roboflow' && it[1].classeBase === null, it.map(i => i.codigo + ':' + i.classeBase).join(','));
  chk('Treino: arquivo que não é do app', C.treinoEntrada({ casos: [] }) === null && C.treinoEntrada(null) === null, 'null');
  chk('Treino: caso do serviço não é de treino; RBF e base-externa são', !C.ehTreino(arq.casos[4]) && C.ehTreino({ codigo: 'rbf-0009' }) && C.ehTreino({ dados: { versao: 'base-externa' } }) && !C.ehTreino({ codigo: 'RBF-12' }), 'ok');
  const p3 = C.treinoPreenche('3'), pn = C.treinoPreenche('NORMAL'), px = C.treinoPreenche('conflito:1/2');
  chk('Treino: ponto de partida vem da classe da base, sem luxação', p3.fratura === 'sim' && p3.partes === '3' && p3.lux === null && pn.fratura === 'nao' && px.fratura === null, JSON.stringify(p3));
  chk('Treino: falta traço e luxação na classe pré-marcada', C.treinoFalta(p3).join('|') === 'quais partes estão fraturadas|a luxação', C.treinoFalta(p3).join(' | '));
  chk('Treino: completa com traço, partes e luxação; sem fratura só pede luxação; descartar basta', C.treinoFalta({ fratura: 'sim', partes: '2', tracos: ['cc', 'zz'], lux: 'nao' }).length === 0 && C.treinoFalta({ fratura: 'nao', lux: 'anterior' }).length === 0 && C.treinoFalta({ descartar: true }).length === 0 && C.treinoFalta({}).length === 2, 'ok');
  const l = C.treinoLeitura({ fratura: 'nao', partes: '3', tracos: ['cc'], lux: 'x' });
  chk('Treino: sem fratura não guarda partes nem traços; valor estranho vira nulo', l.partes === null && l.tracos.length === 0 && l.lux === null, JSON.stringify(l));
  const s = C.treinoSaida([{ codigo: 'RBF-0001', classeBase: '3', conferido: true, leitura: { fratura: 'sim', partes: '4', tracos: ['tm', 'cc'], lux: 'anterior' }, img: 'x' }], '2026-11-30T00:00:00Z', '  Dra.   A  ');
  chk('Treino: exportação leva a classificação e quem leu, e não leva imagem', s.tipo === 'treino' && s.leitor === 'Dra. A' && s.itens[0].leitor === 'Dra. A' && s.itens[0].leitura.partes === '4' && s.itens[0].leitura.tracos.join(',') === 'cc,tm' && !('img' in s.itens[0]) && !JSON.stringify(s).includes('base64'), JSON.stringify(s.itens[0]));
  const semClasse = C.treinoEntrada({ app: 'umero-proximal-rx', casos: [{ codigo: 'RBF-0005', dados: { treino: { classeBase: null } }, imagens: { ap: img } }] });
  chk('Treino: lote sem classe da base chega sem pré-marcação', semClasse[0].classeBase === null && C.treinoPreenche(semClasse[0].classeBase).fratura === null, JSON.stringify(C.treinoPreenche(null)));
}
chk('Treino: código MUR (MURA) também é caso de treino', C.ehTreino({ codigo: 'MUR-0001' }) && !C.ehTreino({ codigo: 'MURA-1' }), 'ok');
chk('versão do app',C.VERSAO === '0.20', C.VERSAO);

chk('todo ponto tem exemplo',C.LANDMARKS.every(l => C.SAMPLE_PTS[l.id]), C.LANDMARKS.length + ' pontos');
console.log(fail ? fail + ' FALHAS' : 'TUDO OK');
if (fail) process.exitCode = 1;
