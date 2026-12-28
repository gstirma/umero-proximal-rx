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
// O espelhado é o mesmo desenho refletido em x = 500 (ombro esquerdo). Até a 0.20 este construtor trocava H1 e H2 no espelhado,
// o que o ângulo sem sinal não percebia; a 0.21 recusa essa troca (teste mais abaixo).
function buildAP(theta, mirror, flecha) {
  const t = theta * Math.PI / 180;
  const h = { x: Math.sin(t), y: Math.cos(t) }, n = { x: -h.y, y: h.x };   // h: da corda H1-H2 para o ápice; n: de H1 (superior) para H2 (inferior)
  const N = { x: 520, y: 400 }, a = 140;
  const p = { H1: { x: N.x - n.x * a, y: N.y - n.y * a }, H2: { x: N.x + n.x * a, y: N.y + n.y * a }, H3: { x: N.x + h.x * (flecha || 100), y: N.y + h.y * (flecha || 100) },
    P1: { x: 430, y: 700 }, P2: { x: 570, y: 700 }, X1: { x: 432, y: 1000 }, X2: { x: 452, y: 1000 }, X3: { x: 548, y: 1000 }, X4: { x: 568, y: 1000 } };
  if (mirror) for (const k in p) p[k] = { x: 1000 - p[k].x, y: p[k].y };
  return p;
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
const ev = (m, f, c) => C.evaluate({ m, f: Object.assign({ partes: '1' }, F0, f), c: Object.assign({ idade: null }, c) });   // 0.23: o verde exige as partes de Neer; estes testes são de outras regras
r = ev(ms, {}, { idade: 72 });
// 0.22: o exemplo (108°) com a posição do braço em branco cai em 89 a 95° em neutro, abaixo do corte de 105° do DelPhi aos 72 anos: varo não excluído
chk('72 anos, exemplo, posição do braço em branco -> varo não excluído (0.22: a trava vale a partir de 60 anos)', r.estado === 'varo_nao_excluido' && r.level === 'warn' && ['R04c', 'R14', 'R15b', 'R07', 'R24b'].every(x => r.fired.includes(x)) && !r.fired.includes('R04') && !r.fired.includes('R08') && !r.fired.includes('R09'), r.estado + ' ' + r.fired.join(','));
r = ev(Object.assign({}, ms, { nsa: 125 }), { rot: 'neutra' }, { idade: 72 });
chk('72 anos, exemplo com 125° em neutro -> não operatório', r.level === 'ok' && ['R04c', 'R14', 'R15b', 'R07'].every(x => r.fired.includes(x)) && !r.fired.includes('R04') && !r.fired.includes('R08') && !r.fired.includes('R09'), r.level + ' ' + r.fired.join(','));
r = ev(ms, {}, { idade: 40 });
chk('40 anos, exemplo -> discutir cirurgia', r.level === 'warn' && r.fired.includes('R13b'), r.title + ' | ' + r.desvio.join(','));
r = ev(ms, { lux: 'posterior', fx_cc: true }, { idade: 72 });   // 0.23: com traço no colo (sem ele, só a TM marcada, vira a R02b)
chk('luxação -> urgente', r.level === 'crit' && r.fired.includes('R02'), r.level);
r = ev(ms, {}, {});
chk('sem idade -> faltam dados', r.level === 'na', r.title);
r = ev({}, {}, { idade: 35 });
chk('35 anos sem medidas -> faltam dados', r.level === 'na', r.title);
r = ev(Object.assign({}, ms, { pfTranslPct: 120 }), {}, { idade: 70 });
chk('70 anos, sem contato só no perfil -> exceção', r.level === 'warn' && r.fired.includes('R05') && r.fired.includes('R19'), r.title);
r = ev({ nsa: 134, translPct: 5, pfAng: 52 }, { fx_tm: false }, { idade: 45 });
chk('45 anos, só angulação no perfil 52° -> discutir cirurgia', r.level === 'warn' && r.desvio.join() === 'angulação no perfil' && r.fired.includes('R23'), r.title + ' | ' + r.desvio.join(','));
r = ev({ nsa: 134, translPct: 5, pfAng: 20 }, { fx_tm: false, rot: 'neutra' }, { idade: 45 });   // AP em neutro: sem a posição informada, 134° não exclui varo (WP3)
chk('45 anos sem desvio -> não operatório', r.level === 'ok' && r.fired.includes('R13c') && !r.fired.includes('R20'), r.level);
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
r = ev(axil(220), { v_ax: true, lux: 'posterior', fx_cc: true }, { idade: 60 });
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
  const recF = C.iaRecorte(l1.recorte, 2000, 1000, 0.3);
  chk('0.29 IA: o recorte da leitura leva 30% do maior lado em folga', near(recF.x, 0, 0.01) && near(recF.w, 1500, 0.01) && near(recF.y, 0, 0.01) && near(recF.h, 1000, 0.01), JSON.stringify(recF));
  for (const v of ['ap', 'pf', 'ax']) { const q = C.iaPergunta2(v); chk('0.29 IA: a pergunta do recorte (' + v + ') também lê a fratura, com o que conferir antes do não', q.includes('"fratura_umero_proximal"') && q.includes('"partes_neer"') && q.includes('Antes de responder "nao"') && /1\) .+5\) /.test(q) && !q.includes('undefined'), q.length + ' caracteres'); }
  {
    const rc = { x: 500, y: 100, w: 1000, h: 800 }, base = o => C.iaLe1(Object.assign({ radiografia_de_ombro: true, umero_proximal: [250, 100, 750, 900], lado: 'direito' }, o), 2000, 1000);
    const cc = { traco: 'colo_cirurgico', caixa: [200, 500, 600, 750], confianca: 0.9 }, tm = { traco: 'tuberosidade_maior', caixa: [100, 100, 300, 300], confianca: 0.8 };
    let j = C.iaJunta(base({ fratura_umero_proximal: 'nao', luxacao: 'nao' }), { fratura_umero_proximal: 'sim', tracos: [cc], partes_neer: '2', comentario: 'no recorte' }, rc, 2000, 1000);
    chk('0.29 IA: fratura vista só no recorte vale, com a caixa na foto inteira', j.fratura === 'sim' && j.partes === '2' && j.tracos.length === 1 && near(j.tracos[0].x1, 700, 0.01) && near(j.tracos[0].y1, 500, 0.01) && near(j.tracos[0].x2, 1100, 0.01) && near(j.tracos[0].y2, 700, 0.01) && j.lux === 'nao' && j.comentario === 'no recorte' && !!j.recorte && j.lado === 'direito', JSON.stringify(j.tracos));
    j = C.iaJunta(base({ fratura_umero_proximal: 'sim', tracos: [tm], partes_neer: '3', comentario: 'inteira' }), { fratura_umero_proximal: 'nao', tracos: [], partes_neer: '1', comentario: 'nada' }, rc, 2000, 1000);
    chk('0.29 IA: fratura vista só na foto inteira não some com o "não" do recorte', j.fratura === 'sim' && j.partes === '3' && j.tracos.length === 1 && j.tracos[0].t === 'tm' && j.comentario === 'inteira', JSON.stringify(j));
    j = C.iaJunta(base({ fratura_umero_proximal: 'sim', tracos: [tm], partes_neer: '3' }), { fratura_umero_proximal: 'sim', tracos: [cc], partes_neer: null }, rc, 2000, 1000);
    chk('0.29 IA: as duas veem: valem os traços do recorte, e as partes da outra se faltarem', j.tracos.length === 1 && j.tracos[0].t === 'cc' && j.partes === '3', JSON.stringify(j));
    j = C.iaJunta(base({ fratura_umero_proximal: 'nao', luxacao: 'posterior' }), { fratura_umero_proximal: 'nao', luxacao: 'nao' }, rc, 2000, 1000);
    chk('0.29 IA: luxação vista por uma das leituras não some', j.fratura === 'nao' && j.lux === 'posterior', j.lux);
    j = C.iaJunta(base({ fratura_umero_proximal: 'sim', luxacao: 'posterior' }), { fratura_umero_proximal: 'sim', luxacao: 'anterior' }, rc, 2000, 1000);
    chk('0.29 IA: direções de luxação diferentes ficam sem valor', j.lux === null, String(j.lux));
    const so1 = base({ fratura_umero_proximal: 'sim', tracos: [tm], partes_neer: '2' });
    chk('0.29 IA: sem leitura no recorte, fica a da foto inteira', C.iaJunta(so1, { pontos: {} }, rc, 2000, 1000) === so1 && C.iaJunta(so1, 'texto', rc, 2000, 1000) === so1, 'igual');
  }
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
// --- a triagem "Tem fratura?" virou app separado: nada dela fica neste app
{
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const core = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
  chk('sem "Tem fratura?": nem a seção, nem o botão, nem o código de acesso próprio, nem a lista por região',
    !/id="p-triagem"/.test(html) && !/id="mdTriagem"/.test(html) && !/id="trCod"/.test(html) && !/id="trCheck"/.test(html) && !/data-tab="triagem"/.test(html) && !/O que mais passa despercebido/.test(html), 'seção removida');
  chk('0.30 leitor no aparelho: o programa vem do jsDelivr com a versão e a assinatura fixas, e o modelo só do servidor do projeto',
    /onnxruntime-web@\d+\.\d+\.\d+\/dist/.test(html) && (html.match(/sha384: '[A-Za-z0-9+\/]{64}'/g) || []).length === 3 && ui.includes("digest('SHA-384', b)") && ui.includes("digest('SHA-256'") && !/jsdelivr\.net\/npm\/onnxruntime-web@latest/i.test(html) && !/indexedDB\.open\('uprx-modelos'|modelo_aberto|modeloAberto/.test(html) && !/huggingface|storage\.googleapis/i.test(html), 'leitor');
  chk('sem "Tem fratura?": nenhuma função tr*, nenhum TR/MOD e nenhum pedido "triagem" à IA',
    !/\bfunction tr[A-Z]|\bvar (TR|MOD|TR_COR|TR_TIPO)\b|\$\('tr[A-Z]|tipo: 'triagem'|go\('triagem'\)/.test(ui) && !/TRIAGEM|iaPerguntaTriagem|iaLeTriagem|regiaoTriagem/.test(core) && C.iaPerguntaTriagem === undefined && C.TRIAGEM_REGIOES === undefined, 'sem tr*');
  chk('#fratura não é mais tela: cai na Imagem do úmero proximal, com a linha avisando que virou app separado (sem endereço)',
    C.abaDoEndereco('#fratura', null) === 'pontos' && C.abaEndereco('triagem') === '' && /<p class="hint" id="avisoFratura" role="status" hidden>A triagem "Tem fratura\?" virou um app separado\.<\/p>/.test(html) &&
    !/avisoFratura"[^>]*>[^<]*(https?:|www\.|\.io|\.dev)/.test(html) && ui.includes("function avisoFratura() { $('avisoFratura').hidden = false; go('pontos', true); }") && ui.includes("if (location.hash === '#fratura') avisoFratura();"), C.abaDoEndereco('#fratura', null));
  chk('sem "Tem fratura?": o que ela guardava no aparelho é apagado', ui.includes("localStorage.removeItem('uprx-triagem')") && ui.includes("indexedDB.deleteDatabase('uprx-modelos')"), 'limpeza');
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
{ /* 0.32: blocos de 20 e resumo do treino */
  const cs = (n, de, criado) => Array.from({ length: n }, (_, i) => ({ codigo: 'RBF-' + String(de + i).padStart(4, '0'), criado })), blo = (l, q, k) => C.treinoBlocos(l, q).slice(20 * k, 20 * k + 20).map(x => x.codigo).sort().join();
  const v = cs(239, 1, '2026-12-06'), dois = v.concat(cs(239, 240, '2026-12-28'));
  chk('0.32 Treino: um lote novo entra depois dos antigos, e o bloco já respondido não muda', [0, 5, 10].every(k => blo(v, 'r:1', k) === blo(dois, 'r:2', k)) && C.treinoBlocos(dois, 'r:1').slice(0, 220).every(x => x.criado === '2026-12-06') && C.treinoBlocos(dois, 'r:1').slice(240).every(x => x.criado === '2026-12-28'), '');
  const it = (codigo, leitor, l, r) => ({ codigo, leitor, conferido: true, restrito: r, leitura: Object.assign({ esquema: 2, lux: 'nao' }, l) });
  const s = C.treinoResumo([it('MUR-0001', 'chefe', { fratura: 'nao' }, true), it('MUR-0002', 'chefe', { fratura: 'nao' }, true), it('RBF-0001', 'chefe', { fratura: 'nao' }), it('RBF-0001', 'r:3', { fratura: 'sim', tracos: ['cc'] })], 'chefe');
  chk('0.32 Treino: "Você leu" só conta as radiografias que os residentes também leem', s.minhas === 1 && s.residentes[0].comRef === 1 && s.residentes[0].fratura.certo === 0, JSON.stringify(s.residentes[0]));
  const ref = [it('RBF-0001', 'chefe', { fratura: 'sim', tracos: ['cc'], partes: '2' }), it('RBF-0002', 'chefe', { fratura: 'sim', tracos: ['cc', 'tm'], partes: '3' }), it('RBF-0003', 'chefe', { fratura: 'nao' })];
  const q = C.treinoResumo(ref.concat([it('RBF-0001', 'r:3', { fratura: 'duvida', lux: 'nao_avaliavel' }), it('RBF-0002', 'r:3', { fratura: 'sim', tracos: ['cc'], partesNaoSabe: true }), it('RBF-0003', 'r:3', { fratura: 'nao' }), it('RBF-0009', 'r:3', { fratura: 'nao' })]), 'chefe').residentes[0], n4 = o => [o.certo, o.parcial, o.naoSabe, o.total].join('/');
  chk('0.32 Treino: "não sei", em parte e luxação contam à parte, com o total de cada pergunta', [q.fratura, q.onde, q.partes, q.luxacao].map(n4).join(' ') === '2/0/1/3 0/1/1/2 0/0/2/2 2/0/1/3' && q.n === 4 && q.comRef === 3, [q.fratura, q.onde, q.partes, q.luxacao].map(n4).join(' '));
  chk('0.32 Treino: o painel sabe em qual radiografia e em que pergunta ele divergiu', q.lista.length === 3 && q.lista.map(r => r.cod + ':' + r.difere.join('+')).join(' ') === 'RBF-0001:fratura+onde+partes+luxacao RBF-0002:onde+partes RBF-0003:', q.lista.map(r => r.cod + ':' + r.difere.join('+')).join(' '));
  chk('0.32 Treino: a leitura em uma linha', C.treinoTexto({ esquema: 2, fratura: 'sim', tracos: ['cc', 'tm'], partes: '3', lux: 'nao' }) === 'há fratura, colo cirúrgico + tuberosidade maior, 3 partes, sem luxação' && C.treinoTexto({ esquema: 2, fratura: 'sim', ondeNaoSabe: true, partesNaoSabe: true, lux: 'nao_avaliavel' }) === 'há fratura, não sabe onde, não sabe as partes, luxação não avaliável', C.treinoTexto({ esquema: 2, fratura: 'duvida', lux: 'nao' }));
  chk('0.32 Treino: a leitura do responsável pede as partes quando há fratura, e "Não sei" vale; a do especialista continua opcional', C.treinoFalta({ esquema: 2, fratura: 'sim', tracos: ['cc'], lux: 'nao' }, 'chefe').join() === 'as partes de Neer' && !C.treinoFalta({ esquema: 2, fratura: 'sim', tracos: ['cc'], partesNaoSabe: true, lux: 'nao' }, 'chefe').length && !C.treinoFalta({ esquema: 2, fratura: 'sim', tracos: ['cc'], lux: 'nao' }).length && !C.treinoFalta({ esquema: 2, motivo: 'ilegivel' }, 'chefe').length, '');
  const cs2 = C.planilhaTreino([Object.assign(it('RBF-0002', 'r:3', { fratura: 'sim', tracos: ['cc', 'tm'], partes: '3' }), { historico: [{ leitura: { esquema: 2, fratura: 'sim', tracos: ['cc'], partes: '2', lux: 'nao' }, alterado: null }] }), ref[1]], 'chefe').trim().split('\r\n').map(l => l.split(';'));
  const col = (l, n) => l[cs2[0].indexOf(n)];
  chk('0.32 Treino: a planilha diz se ele mudou, qual foi a primeira resposta e a luxação do responsável', cs2.every(l => l.length === cs2[0].length) && col(cs2[1], 'mudou a resposta') === 'sim' && col(cs2[1], 'primeira: onde') === 'colo cirúrgico' && col(cs2[1], 'primeira: partes') === '2' && col(cs2[1], 'luxacao (responsavel)') === 'não' && col(cs2[2], 'mudou a resposta') === 'não', cs2[1].join(';'));
}
chk('Treino: código MUR (MURA) também é caso de treino', C.ehTreino({ codigo: 'MUR-0001' }) && !C.ehTreino({ codigo: 'MURA-1' }), 'ok');

// --- 0.21 (WP5): formulário da tela Treino no esquema 2, ordem sorteada por leitor, lote cego, releitura e histórico
try {
  const cods = [];
  for (let i = 1; i <= 239; i++) cods.push({ codigo: 'RBF-' + String(i).padStart(4, '0') });
  for (let i = 1; i <= 20; i++) cods.push({ codigo: 'MUR-' + String(i).padStart(4, '0') });
  const o1 = C.treinoOrdem(cods, 'leitor01').map(x => x.codigo), o1b = C.treinoOrdem(cods.slice().reverse(), 'leitor01').map(x => x.codigo), o2 = C.treinoOrdem(cods, 'leitor02').map(x => x.codigo);
  const rbf = o1.filter(c => c.startsWith('RBF')), nosPrimeiros = rbf.slice(0, 104).filter(c => +c.slice(4) <= 104).length;
  chk('Treino 0.21: a ordem é sorteada (os 104 primeiros códigos não ficam juntos no começo da fila)', o1.length === 259 && rbf.join() !== rbf.slice().sort().join() && nosPrimeiros > 25 && nosPrimeiros < 65, nosPrimeiros + ' dos 104 primeiros códigos nas 104 primeiras posições');
  chk('Treino 0.21: a ordem é a mesma para o mesmo leitor (releitura comparável) e outra para outro leitor', o1.join() === o1b.join() && o1.join() !== o2.join() && o1.slice().sort().join() === o2.slice().sort().join(), o1.slice(20, 24).join(',') + ' | ' + o2.slice(20, 24).join(','));
  chk('Treino 0.21: MURA e RBF em filas separadas', o1.slice(0, 20).every(c => c.startsWith('MUR')) && o1.slice(20).every(c => c.startsWith('RBF')), o1.slice(18, 22).join(','));
  const comLote = C.treinoOrdem(cods.map(c => ({ codigo: c.codigo, lote: 'RBF-lote2' })), 'leitor01').map(x => x.codigo);
  chk('Treino 0.21: o lote entra na semente da ordem', comLote.join() !== o1.join() && comLote.slice().sort().join() === o1.slice().sort().join(), comLote.slice(20, 23).join(','));
  chk('Treino 0.21: semente estável (o mesmo número em qualquer aparelho)', C.treinoHash('leitor01|RBF|RBF-0001') === C.treinoHash('leitor01|RBF|RBF-0001') && C.treinoHash('a') !== C.treinoHash('b') && C.treinoHash('') === (C.treinoHash('') >>> 0), C.treinoHash('leitor01|RBF|RBF-0001'));

  const E = C.TREINO_ESQUEMA;
  const a = C.treinoLeitura({ esquema: E, fratura: 'sim', tracos: ['tm', 'zz'], cominuicao: true, lux: 'nao_avaliavel', antiga: true, foraUP: 'sim', incid: ['ap', 'xx', 'axilar'], segundos: 41.4, rodada: 2 });
  chk('Treino 0.21: leitura no esquema 2, com a versão do esquema gravada', E === 2 && a.esquema === 2 && a.fratura === 'sim' && a.tracos.join() === 'tm' && a.cominuicao === true && a.lux === 'nao_avaliavel' && a.antiga === true && a.foraUP === false && a.sintese === false && a.incid.join('|') === 'ap||axilar' && a.segundos === 41 && a.rodada === 2 && a.partes === null && a.descartar === false, JSON.stringify(a));
  chk('Treino 0.21: luxação "não avaliável" existe e completa a leitura; Neer é opcional', C.TREINO_LUX.some(x => x.id === 'nao_avaliavel' && /Não avaliável nestas incidências/.test(x.nome)) && C.treinoFalta({ esquema: E, fratura: 'sim', tracos: ['cc'], lux: 'nao_avaliavel' }).length === 0 && C.treinoFalta({ esquema: E, fratura: 'nao', lux: 'nao' }).length === 0, C.treinoFalta({ esquema: E, fratura: 'sim', tracos: ['cc'], lux: 'nao_avaliavel' }).join('|') || 'completa');
  chk('Treino 0.21: "dúvida" na fratura é aceita, com ou sem traço', C.treinoLeitura({ esquema: E, fratura: 'duvida', tracos: ['cc'], partes: '2' }).tracos.join() === 'cc' && C.treinoLeitura({ esquema: E, fratura: 'duvida', partes: '2' }).partes === null && C.treinoFalta({ esquema: E, fratura: 'duvida', lux: 'nao' }).length === 0, 'duvida');
  chk('Treino 0.21: sem fratura, sem traço e sem luxação continuam faltando', C.treinoFalta({ esquema: E }).join('|') === 'se há fratura|a luxação' && C.treinoFalta({ esquema: E, fratura: 'sim', lux: 'nao' }).join('|') === 'quais partes estão fraturadas', C.treinoFalta({ esquema: E }).join(' | '));
  const m = C.treinoLeitura({ esquema: E, motivo: 'sintese', fratura: 'sim', tracos: ['cc'], lux: 'nao' });
  chk('Treino 0.21: o motivo que exclui não apaga o resto da leitura e guarda o material de síntese', m.descartar === true && m.motivo === 'sintese' && m.sintese === true && m.fratura === 'sim' && m.tracos.join() === 'cc' && C.treinoFalta({ esquema: E, motivo: 'ilegivel' }).length === 0, JSON.stringify(m));
  chk('Treino 0.21: cinco motivos; quatro excluem e "outra doença" é negativo que vale', C.TREINO_MOTIVOS.map(x => x.id).join() === 'sintese,crianca,nao_ombro,ilegivel,outra_doenca' && C.TREINO_MOTIVOS.filter(x => x.exclui).length === 4 && !C.treinoExclui('outra_doenca') && C.treinoExclui('crianca') && C.treinoLeitura({ esquema: E, motivo: 'outra_doenca', fratura: 'nao', lux: 'nao' }).descartar === false && C.treinoFalta({ esquema: E, motivo: 'outra_doenca', fratura: 'nao', lux: 'nao' }).length === 0, C.TREINO_MOTIVOS.map(x => x.nome).join(' | '));
  chk('Treino 0.21: "outra doença, sem fratura" com fratura marcada pede revisão', C.treinoFalta({ esquema: E, motivo: 'outra_doenca', fratura: 'sim', tracos: ['cc'], lux: 'nao' }).length === 1, C.treinoFalta({ esquema: E, motivo: 'outra_doenca', fratura: 'sim', tracos: ['cc'], lux: 'nao' }).join('|'));
  const v1 = C.treinoLeitura({ fratura: 'sim', partes: '3', tracos: ['cc'], lux: 'nao', descartar: false });
  const f1 = C.treinoForm(v1), fd = C.treinoForm({ descartar: true });
  chk('Treino 0.21: resposta do esquema 1 continua legível e fica como foi gravada', v1.esquema === 1 && v1.partes === '3' && !('motivo' in v1) && C.treinoFalta(v1).length === 0 && C.treinoFalta({ fratura: 'sim', tracos: ['cc'], lux: 'nao' }).join() === 'as partes de Neer', JSON.stringify(v1));
  chk('Treino 0.21: resposta antiga abre no formulário novo; o "não serve" antigo pede o motivo', f1.esquema === 2 && f1.antigo === true && f1.fratura === 'sim' && f1.partes === '3' && f1.tracos.join() === 'cc' && f1.lux === 'nao' && fd.antigoDescartar === true && fd.motivo === null, JSON.stringify(fd));
  chk('Treino 0.21: ponto de partida já sai no esquema 2', C.treinoPreenche('2').esquema === 2 && C.treinoPreenche(null).fratura === null && C.treinoPreenche(null).rodada === 1, JSON.stringify(C.treinoPreenche(null)));
  chk('Treino 0.21: leituras iguais, sem contar o tempo', C.treinoIgual({ esquema: E, fratura: 'nao', lux: 'nao', segundos: 10 }, { esquema: E, fratura: 'nao', lux: 'nao', segundos: 90 }) && !C.treinoIgual({ esquema: E, fratura: 'nao', lux: 'nao' }, { esquema: E, fratura: 'nao', lux: 'anterior' }) && !C.treinoIgual({ fratura: 'nao', lux: 'nao' }, { esquema: E, fratura: 'nao', lux: 'nao' }), 'ok');
  const h = C.treinoHistorico([{ leitura: { fratura: 'nao', lux: 'nao' }, alterado: '2026-11-01T00:00:00Z' }, null, { x: 1 }, { leitura: { esquema: E, fratura: 'sim', tracos: ['cc'], lux: 'nao' }, alterado: 5 }]);
  chk('Treino 0.21: histórico guarda as respostas anteriores, limpas', h.length === 2 && h[0].leitura.esquema === 1 && h[0].alterado === '2026-11-01T00:00:00Z' && h[1].leitura.esquema === 2 && h[1].alterado === null && C.treinoHistorico(null).length === 0, JSON.stringify(h[0]));
  const s2 = C.treinoSaida([{ codigo: 'RBF-0001', lote: 'RBF-lote1', conferido: true, alterado: '2026-12-20T00:00:00Z', leitura: { esquema: E, fratura: 'nao', lux: 'nao', rodada: 2 }, historico: [{ leitura: { esquema: E, fratura: 'sim', tracos: ['cc'], lux: 'nao' }, alterado: '2026-12-01T00:00:00Z' }], reler: false, rascunho: {}, img: 'x' }], '2026-12-20T00:00:00Z', 'leitor03');
  chk('Treino 0.21: a exportação leva a versão do esquema, a rodada, o lote e as respostas anteriores', s2.esquema === 2 && s2.itens[0].leitura.esquema === 2 && s2.itens[0].leitura.rodada === 2 && s2.itens[0].lote === 'RBF-lote1' && s2.itens[0].historico.length === 1 && s2.itens[0].historico[0].leitura.fratura === 'sim' && !('rascunho' in s2.itens[0]) && !('img' in s2.itens[0]), JSON.stringify(s2.itens[0]).slice(0, 160));

  const dia = 864e5, agora = Date.parse('2026-12-31T12:00:00Z');
  const lidos = cods.slice(0, 239).map(c => ({ codigo: c.codigo, conferido: true, alterado: new Date(agora - 20 * dia).toISOString(), leitura: { esquema: E, fratura: 'nao', lux: 'nao' } }));
  const rel = C.treinoReler(lidos, 'leitor01', agora), relB = C.treinoReler(lidos, 'leitor01', agora), relOutro = C.treinoReler(lidos, 'leitor02', agora);
  chk('Treino 0.21: releitura cega de cerca de 1 em cada 10 casos, sorteada pela semente do leitor', C.TREINO_RELER.dias === 14 && C.TREINO_RELER.umEm === 10 && rel.length >= 12 && rel.length <= 38 && rel.join() === relB.join() && rel.join() !== relOutro.join(), rel.length + ' de 239');
  const cedo = lidos.map(x => Object.assign({}, x, { alterado: new Date(agora - 13 * dia).toISOString() }));
  const segunda = lidos.map(x => Object.assign({}, x, { leitura: { esquema: E, fratura: 'nao', lux: 'nao', rodada: 2 } }));
  const naoConf = lidos.map(x => Object.assign({}, x, { conferido: false }));
  chk('Treino 0.21: releitura só depois de 14 dias, só do que já foi classificado, e uma vez só', C.treinoReler(cedo, 'leitor01', agora).length === 0 && C.treinoReler(segunda, 'leitor01', agora).length === 0 && C.treinoReler(naoConf, 'leitor01', agora).length === 0 && C.treinoReler(lidos.map(x => Object.assign({}, x, { leitura: { fratura: 'nao', lux: 'nao' } })), 'leitor01', agora).join() === rel.join(), '0, 0, 0');

  const img = 'data:image/jpeg;base64,/9j/AAAA';
  const ce = C.treinoEntrada({ app: 'umero-proximal-rx', casos: [
    { codigo: 'MUR-0001', dados: { treino: { base: 'MURA', classeBase: '2', obs: 'MURA, exame de ombro marcado como anormal por Stanford; nota 0,93', cego: true, lote: 'MUR-lote1' } }, imagens: { ap: img } },
    { codigo: 'MUR-0002', dados: { treino: { base: 'MURA', classeBase: '2', obs: 'marcado como anormal', lote: 'MUR-lote1' } }, imagens: { ap: img } }] });
  chk('Treino 0.21: lote cego não traz classe, observação nem base; o lote comum continua trazendo', ce[0].cego === true && ce[0].nota === '' && ce[0].classeBase === null && ce[0].base === '' && ce[0].lote === 'MUR-lote1' && !JSON.stringify(Object.assign({}, ce[0], { img: '' })).includes('Stanford') && ce[1].cego === false && ce[1].nota === 'marcado como anormal' && ce[1].classeBase === '2', JSON.stringify(Object.assign({}, ce[0], { img: '' })));
  chk('Treino 0.21: leitores do modo arquivo em lista fechada, a mesma do servidor', C.TREINO_LEITORES.length === 10 && C.TREINO_LEITORES[0] === 'leitor01' && C.TREINO_LEITORES[9] === 'leitor10', C.TREINO_LEITORES.join(','));

  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const tela = html.slice(html.indexOf('<div id="p-treino"'), html.indexOf('</section>', html.indexOf('<div id="p-treino"')));
  chk('tela Treino: leitor em lista fechada; sem a caixa única "não serve"', /<select id="tnLeitor" class="toque">/.test(tela) && !/id="tnDescarta"/.test(html) && !ui.includes('tnDescarta') && ui.includes("C.TREINO_LEITORES.forEach(function (n) { $('tnLeitor').appendChild(el('option', { value: n, text: n })); });") && ui.includes("C.TREINO_LEITORES.indexOf($('tnLeitor').value) >= 0"), 'select');
  chk('tela Treino: motivo, dúvida, luxação não avaliável, Neer opcional, campos novos e incidência', /name="tnMotivo" id="tnm_serve" value="serve" checked/.test(tela) && /id="tnfx_d" value="duvida"/.test(tela) && /Partes de Neer \(opcional\)/.test(tela) && /id="tnp_0" value=""/.test(tela) && /id="tnSintese"/.test(tela) && /id="tnAntiga"/.test(tela) && /id="tnFora"/.test(tela) && /Incidência desta imagem \(opcional\)/.test(tela) && ui.includes("'tnCom'") && ui.includes('C.TREINO_MOTIVOS.forEach') && ui.includes('C.TREINO_LUX.forEach') && ui.includes('C.TREINO_INCID.forEach'), 'formulário');
  chk('tela Treino: controles do formulário com toque de 44 px', (tela.match(/class="seg toque"/g) || []).length === 5 && (tela.match(/class="checks toque"/g) || []).length === 2 && !/class="seg"/.test(tela) && html.includes('.checks.toque label{min-height:44px;align-items:center}') && html.includes('input.toque,select.toque{min-height:44px}'), (tela.match(/class="seg toque"/g) || []).length + ' grupos');
  chk('tela Treino: a fila segue a ordem sorteada do leitor e não abre sem leitor escolhido', ui.includes('l = C.treinoOrdem(l, quem);') && ui.includes("if (l.length && !quem) {") && ui.includes("'Escolha quem está lendo para abrir os casos: a ordem é sorteada para cada leitor.'"), 'treinoOrdem');
  chk('tela Treino: lote cego não mostra nada da origem do caso', ui.includes("(it.cego ? 'Lote cego: a leitura é sua, sem informação da origem do caso.'") && ui.includes("cego = c.cego === true || /^\\[cego\\]/.test(String(c.obs || ''))") && ui.includes("base: cego ? '' : String(c.base || '').slice(0, 80), nota: cego ? '' : String(c.obs || '').slice(0, 160)"), 'cego');
  chk('tela Treino: a releitura abre em branco, e a resposta nova não apaga a antiga', ui.includes('var parte = it.reler ? (it.rascunho || C.treinoPreenche(null)) : it.leitura') && ui.includes('rel = RES.on ? [] : C.treinoReler(l, quem, Date.now());') && ui.includes("it.historico = C.treinoHistorico((it.historico || []).concat([{ leitura: it.leitura, alterado: it.alterado }]))") && ui.includes('tnGuardaAntiga(it);\n    it.leitura = tnLe();'), 'releitura');
  chk('tela Treino: grava os segundos por caso e a incidência de cada imagem', ui.includes('l.segundos = Math.min(7200, TN.seg0 + tnTempo());') && ui.includes("if (e.target && e.target.name === 'tnInc') TN.inc[TN.v] = radio('tnInc');") && ui.includes("TN.v = v; setRadio('tnInc', TN.inc[v] || null);"), 'segundos e incidência');
  chk('tela Treino: continua sem innerHTML', !/innerHTML/.test(html), 'sem innerHTML');
} catch (e) { chk('Treino 0.21: os testes do formulário novo rodam', false, e && e.message); }
// --- 0.21: travas da caixa de conduta (auditoria de 06/12/2026, AC-1)
{
  const FX = { v_ap: true, v_y: true, v_ax: false, lux: 'nao', headsplit: 'nao', fx_tm: false, rot: 'neutra', partes: '1' };   // 0.22: AP em neutro, para a trava da posição do braço não entrar nestes testes; 0.23: Neer informado
  const cx = (m, f, c) => C.evaluate({ m, f: Object.assign({}, FX, f), c: Object.assign({ idade: null }, c) });
  const diz = (x) => x.estado + ' / ' + x.level + ' / ' + x.title;
  let x = cx({ nsa: 130, translPct: 10 }, { lux: 'nao_avaliavel' }, { idade: 70 });
  chk('caixa: 70 anos, luxação não avaliável -> falta excluir luxação, sem sugestão', x.estado === 'falta_luxacao' && x.level !== 'ok' && x.faltaLux.some(t => t.includes('axilar, Velpeau ou TC')), diz(x));
  x = cx({ nsa: 130, translPct: 10 }, { v_y: false }, { idade: 70 });
  chk('caixa: 70 anos, só o AP e "luxação: não" -> falta excluir luxação', x.estado === 'falta_luxacao' && x.level !== 'ok' && x.faltaLux.some(t => t.startsWith('Só com o AP')), diz(x));
  x = cx({ nsa: 130, translPct: 10 }, { mec: true }, { idade: 70 });
  chk('caixa: 70 anos, convulsão sem axilar -> falta excluir luxação', x.estado === 'falta_luxacao' && x.faltaLux.some(t => t.startsWith('Convulsão')), diz(x));
  x = cx({ nsa: 130 }, { mec: true, v_y: false }, { idade: 30 });
  chk('caixa: 30 anos, convulsão, só o AP -> falta excluir luxação, com os dois motivos', x.estado === 'falta_luxacao' && x.faltaLux.length === 2, diz(x) + ' | ' + x.faltaLux.length);
  x = cx({ nsa: 130, translPct: 10, pfAng: 20 }, { mec: true, v_ax: true }, { idade: 70 });   // 0.23: perfil informado precisa estar medido em qualquer idade
  chk('caixa: convulsão com axilar feito -> a trava sai', x.estado === 'padrao' && x.level === 'ok', diz(x));
  x = cx({ nsa: 130, translPct: 10, axCentro: 128 }, { v_ax: true }, { idade: 70 });
  chk('caixa: axilar com o centro a 128% e "luxação: não" -> falta excluir luxação', x.estado === 'falta_luxacao' && x.fired.includes('R40') && x.faltaLux.some(t => t.includes('128%')), diz(x));
  x = cx({ nsa: 130, translPct: 10, axCentro: -12 }, { v_ax: true }, { idade: 45 });
  chk('caixa: axilar com o centro antes do rebordo anterior -> falta excluir luxação', x.estado === 'falta_luxacao', diz(x));
  x = cx({ nsa: 88, translPct: 60 }, {}, { idade: 62 });
  chk('caixa: 62 anos, 88° e 60% (pseudartrose de 83,7%) -> âmbar, não verde', x.estado === 'alerta' && x.level === 'warn' && x.title === 'Padrão não operatório, com alerta' && x.alertas.length === 1 && x.alertas[0].includes('83,7%'), diz(x));
  x = cx({ nsa: 88, translPct: 60 }, {}, { idade: 59 });
  chk('caixa: mesmo caso aos 59 anos -> discutir cirurgia (regra dos consensos, não o alerta)', x.estado === 'discutir_cirurgia', diz(x));
  x = cx({ nsa: 132 }, { partes: '3' }, { idade: 45 });
  chk('caixa: 45 anos, 3 partes, só o ângulo medido -> faltam medidas, sem R13c', x.estado === 'sem_medidas' && x.level === 'na' && x.lead.includes('translação no AP') && !x.fired.includes('R13c'), diz(x));
  x = cx({ nsa: 132, translPct: 8, pfAng: 20 }, { partes: '3' }, { idade: 45 });   // 0.22: com o perfil informado, a angulação no perfil entra no conjunto mínimo
  chk('caixa: 45 anos, 3 partes, medidas sem desvio -> achados e medidas não batem', x.estado === 'nao_bate' && x.level === 'warn' && x.title.startsWith('Achados e medidas não batem') && !x.fired.includes('R13c'), diz(x));
  x = cx({ nsa: 132, translPct: 8 }, { fx_tm: true }, { idade: 45 });
  chk('caixa: 45 anos, tuberosidade maior marcada e não medida -> faltam medidas', x.estado === 'sem_medidas' && x.lead.includes('tuberosidade maior'), diz(x));
  x = cx({ nsa: 135, translPct: 8, gtMm: 2, pfAng: 20 }, { fx_tm: true, partes: '1', rot: 'neutra' }, { idade: 45 });   // AP em neutro (WP3); 0.22: perfil medido e ângulo fora da banda de ±12° de 120°
  chk('caixa: 45 anos, conjunto mínimo medido, uma parte, sem desvio -> verde', x.estado === 'padrao' && x.level === 'ok' && x.fired.includes('R13c'), diz(x));
  const m7 = { nsa: 100, translPct: 60, pfAng: 50, dti: 1.2 }, f7 = Object.assign({}, FX, { partes: '3', impac: 'nao' }), c7 = { idade: 70, demanda: 'alta', indep: 'independente' };
  x = cx(m7, f7, c7);
  const s7 = C.sga2019(m7, f7, c7), l7 = C.sgaLinha(x, s7);
  chk('caixa: 70 anos ativa, desvio grave do DelPhi -> âmbar com o texto do ensaio', x.estado === 'alerta' && x.alertas.some(t => t.includes('DelPhi') && t.includes('8,5 pontos')), diz(x));
  chk('St. Gallen: linha fixa com a conduta e a via', l7.linha === 'St. Gallen 2019 indicaria: artroplastia reversa (via 14).', l7.linha);
  chk('0.27 St. Gallen: aos 70 anos com 3 partes o algoritmo indica reversa, que é opção da caixa -> sem a frase "operar não deu melhor função"', l7.diverge === false && l7.frase === '' && x.title.indexOf('Decisão compartilhada, com alerta') === 0, l7.frase + ' | ' + x.title);
  x = cx({ nsa: 104, translPct: 60, pfAng: 20 }, {}, { idade: 90 });   // 0.22: 104° (a 14° de 90°, fora da banda de erro); com 100° a caixa seria limítrofe
  chk('caixa: desvio do DelPhi fora de 65 a 85 anos não acende o alerta', x.estado === 'padrao', diz(x));
  let a = cx({ nsa: 112, translPct: 55, pfAng: 20 }, {}, { idade: 59 }), b = cx({ nsa: 112, translPct: 55, pfAng: 20 }, {}, { idade: 60 }), c0 = cx({ nsa: 112, translPct: 55 }, {}, { idade: 54 }), d0 = cx({ nsa: 112, translPct: 8 }, {}, { idade: 66 });
  chk('idade no limite: 59 e 60 anos mantêm a regra dos 60 e ganham o aviso (0.23: aos 60, 112° em neutro é varo relevante pelo corte de 115° de Matheron)', a.estado === 'discutir_cirurgia' && b.estado === 'varo_relevante' && a.avisoIdade.startsWith('Idade no limite das populações dos ensaios') && b.avisoIdade === a.avisoIdade && a.fired.includes('R43') && b.fired.includes('R43'), a.estado + ' / ' + b.estado);
  chk('idade no limite: fora de 55 a 65 anos não há aviso', c0.avisoIdade === '' && d0.avisoIdade === '' && !c0.fired.includes('R43') && !d0.fired.includes('R43'), 'ok');
  x = cx({ nsa: 130, translPct: 120 }, { v_y: false }, { idade: 70 });
  chk('precedência: falta excluir luxação vem antes do critério de cirurgia', x.estado === 'falta_luxacao' && x.fired.includes('R05'), diz(x));
  x = cx({ nsa: 130, translPct: 10 }, { v_y: false, lux: 'posterior' }, { idade: 70 });
  chk('precedência: urgência vem antes de tudo', x.estado === 'urgente' && x.level === 'crit', diz(x));
  x = cx({ nsa: 85, translPct: 120 }, {}, { idade: 70 });
  chk('precedência: critério de cirurgia vem antes do alerta', x.estado === 'excecao_cirurgia' && x.alertas.length === 0, diz(x));
  x = cx({ nsa: 130, translPct: 10 }, { v_ap: false, v_y: false }, { idade: 70 });
  chk('caixa: sem incidência informada -> pede as incidências, sem sugestão', x.estado === 'sem_incidencias' && x.level === 'na', diz(x));
  x = cx({ nsa: 130, translPct: 10 }, { confirmar: ['lux'] }, { idade: 70 });
  chk('caixa: luxação de caso antigo ainda não confirmada pelo médico -> não sugere', x.estado === 'sem_resposta' && x.level === 'na' && x.title.startsWith('Confirme'), diz(x));
  x = cx({ nsa: 130, translPct: 10, pfAng: 20 }, { confirmar: [] }, { idade: 70 });
  chk('caixa: depois da confirmação, a sugestão volta', x.estado === 'padrao', diz(x));
  const verde = cx({ nsa: 130, translPct: 10 }, {}, { idade: 70 }), cir = cx({ nsa: 130, translPct: 120 }, {}, { idade: 70 });
  const naoOp = { via: '8', conduta: 'Não operatório' }, opera = { via: '9', conduta: 'Osteossíntese com placa bloqueada' };
  chk('St. Gallen: caixa e algoritmo do mesmo lado -> sem frase', C.sgaLinha(verde, naoOp).diverge === false && C.sgaLinha(verde, naoOp).frase === '' && C.sgaLinha(cir, opera).diverge === false, C.sgaLinha(verde, naoOp).linha);
  chk('St. Gallen: caixa de cirurgia com o algoritmo indicando não operar -> frase de divergência', C.sgaLinha(cir, naoOp).diverge === true && C.sgaLinha(cir, naoOp).frase.includes('43%'), C.sgaLinha(cir, naoOp).frase);
  chk('St. Gallen: sem dados para a árvore, a linha diz o que falta', C.sgaLinha(verde, { falta: ['DTI'] }).linha.includes('faltam dados') && C.sgaLinha(verde, { falta: ['DTI'] }).linha.includes('DTI') && C.sgaLinha(verde, { falta: ['DTI'] }).diverge === false, C.sgaLinha(verde, { falta: ['DTI'] }).linha);
  const j45 = cx({ nsa: 135, translPct: 8, pfAng: 20 }, { partes: '1', rot: 'neutra' }, { idade: 45 });   // AP em neutro (WP3); 0.22: perfil medido, ângulo fora da banda
  chk('St. Gallen: verde abaixo de 60 anos com o algoritmo indicando operar -> frase própria, sem citar ensaio', C.sgaLinha(j45, opera).diverge === true && C.sgaLinha(j45, opera).frase.includes('sem ensaio randomizado') && !C.sgaLinha(j45, opera).frase.includes('nesta idade;'), C.sgaLinha(j45, opera).frase);
}
// --- 0.21: a IA não responde luxação nem head-split (AC-faltou-1)
{
  const l1 = C.iaLe1({ radiografia_de_ombro: true, fratura_umero_proximal: 'sim', lado: 'direito', partes_neer: '3', impaccao: 'varo', luxacao: 'nao', cominuicao_medial: true,
    tracos: [{ traco: 'colo_cirurgico', caixa: [200, 400, 500, 600], confianca: 0.8 }, { traco: 'head_split', caixa: [300, 300, 500, 500], confianca: 0.9 }, { traco: 'tuberosidade_maior', caixa: [100, 100, 300, 300], confianca: 0.4 }] }, 1000, 1000);
  let p = C.iaPreenche({}, l1);
  chk('IA: nunca preenche luxação nem head-split, só sugere', !('lux' in p.preenche) && !('headsplit' in p.preenche) && !('hs' in p.preenche) && p.sugere.lux === 'nao' && p.sugere.headsplit === 'suspeita', JSON.stringify(p));
  chk('IA: preenche os achados vazios e os traços com confiança de 0,5 ou mais', p.preenche.lado === 'direito' && p.preenche.partes === '3' && p.preenche.impac === 'varo' && p.preenche.com_med === true && p.preenche.fx_cc === true && !('fx_tm' in p.preenche), Object.keys(p.preenche).join(','));
  p = C.iaPreenche({ lado: 'esquerdo', partes: '2', impac: 'nao', com_med: true, fx_cc: true, lux: null, headsplit: null }, l1);
  chk('IA: campo que o médico já respondeu fica como está', Object.keys(p.preenche).length === 0 && p.sugere.lux === 'nao', JSON.stringify(p.preenche));
  p = C.iaPreenche({}, C.iaLe1({ luxacao: 'posterior', tracos: [] }, 100, 100));
  chk('IA: luxação posterior vista pela IA vira sugestão, não resposta', p.sugere.lux === 'posterior' && p.sugere.headsplit === null && Object.keys(p.preenche).length === 0, JSON.stringify(p));
  chk('IA: resposta vazia ou fora do formato não preenche nada', Object.keys(C.iaPreenche(null, null).preenche).length === 0 && C.iaPreenche({}, { lux: 'talvez' }).sugere.lux === null, 'ok');
  chk('IA: os campos que podem levar a marca de origem não incluem luxação nem head-split', C.IA_CAMPOS.length === 8 && !C.IA_CAMPOS.includes('lux') && !C.IA_CAMPOS.includes('headsplit') && Object.keys(C.iaPreenche({}, l1).preenche).every(k => C.IA_CAMPOS.includes(k)), C.IA_CAMPOS.join(','));
  const ia = { ap: { luxacao: 'nao', regioes: [{ traco: 'hs', confianca: 0.7 }, { traco: 'cc', confianca: 0.9 }] }, pf: { luxacao: 'posterior', regioes: [{ traco: 'hs', confianca: 0.2 }] }, ax: null };
  const sg = C.iaSugere(ia);
  chk('IA: sugestões guardadas no caso, por incidência', sg.lux.map(q => q.v + ':' + q.valor).join(',') === 'ap:nao,pf:posterior' && sg.headsplit.length === 1 && sg.headsplit[0].v === 'ap' && C.iaSugere(null).lux.length === 0, JSON.stringify(sg));
  chk('versões: 0.20 e 0.9 são anteriores à 0.21; 0.21 e 1.0 não; ilegível conta como antiga', C.versaoAntes('0.20', '0.21') && C.versaoAntes('0.9', '0.21') && !C.versaoAntes('0.21', '0.21') && !C.versaoAntes('1.0', '0.21') && C.versaoAntes(undefined, '0.21'), 'ok');
  const antigo = { versao: '0.20', achados: { lux: 'nao', headsplit: 'suspeita' }, sugestaoIA: ia };
  chk('caso da 0.20 com luxação e head-split iguais à sugestão da IA -> pede confirmação dos dois', C.iaConfirmar(antigo).join(',') === 'lux,headsplit', C.iaConfirmar(antigo).join(','));
  chk('caso da 0.20 sem IA, ou com resposta diferente da IA -> não pede', C.iaConfirmar({ versao: '0.20', achados: { lux: 'nao', headsplit: 'nao' } }).length === 0 && C.iaConfirmar({ versao: '0.20', achados: { lux: 'anterior', headsplit: 'nao' }, sugestaoIA: ia }).length === 0, 'ok');
  chk('caso da 0.21 não pede por coincidência, mas guarda a pendência que veio no arquivo', C.iaConfirmar(Object.assign({}, antigo, { versao: '0.21' })).length === 0 && C.iaConfirmar({ versao: '0.21', achados: { lux: 'nao', confirmar: ['lux', 'lux', 'xx'] } }).join(',') === 'lux', 'ok');
}
// --- 0.21: interface, só o que dá para conferir no texto (SRV-1 no app e AC-faltou-1)
{
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  chk('tela: a declaração e "Cobrir nome" vêm antes do botão da IA', html.indexOf('id="btnTarja"') > 0 && html.indexOf('id="btnTarja"') < html.indexOf('id="btnIA"') && html.indexOf('id="semId"') < html.indexOf('id="btnIA"') && html.split('id="semId"').length === 2 && html.split('id="btnTarja"').length === 2, 'ordem no HTML');
  chk('tela: sem o leitor do aparelho, o botão da leitura fica desabilitado até a declaração', /\$\('btnIA'\)\.disabled = [^;]*!podeLerSemDeclarar\(\)/.test(ui) && ui.includes("function podeLerSemDeclarar() { return leitorTem() || $('semId').checked; }"), 'btnIA.disabled');
  chk('tela: a única função que manda a foto para fora confere a declaração, nos dois caminhos', /function iaPede\(v, etapa, blob, opt\) \{\s*if \(!\$\('semId'\)\.checked\) return Promise\.reject\(\{ code: 'sem_declaracao' \}\);/.test(ui) && /function sugere\(\) \{[^}]*!podeLerSemDeclarar\(\)\) return;/.test(ui) && ui.includes('semIdentificacao: $(\'semId\').checked === true') && (ui.match(/\/api\/sugestao/g) || []).length === 1, 'iaPede e sugere');
  chk('tela: a IA não escreve nos campos de luxação e head-split', !ui.includes("setSel('lux', l1") && !ui.includes("setRadio('hs', 'suspeita'); });\n    if (l1.lado") && ui.includes('C.iaPreenche(fParaIA(), l1)') && C.IA_CAMPOS.indexOf('lux') < 0 && C.IA_CAMPOS.indexOf('headsplit') < 0, 'aplicaIA');
  chk('tela: o arquivo do caso leva a origem dos achados e o estado da caixa', ui.includes('achadosIA: Object.keys(S.iaCampos).sort()') && ui.includes('estadoCaixa: res.estado'), 'exportData');
  chk('tela: nada de innerHTML', !html.includes('innerHTML'), 'ok');
}
// --- 0.21: varredura de coerência entre a caixa, a tabela de medidas e o St. Gallen (AC-faltou-3)
{
  const t0 = Date.now();
  const IDADES = [30, 59, 60, 62, 70, 90], NSA = [undefined, 135, 112, 100, 85, 160, 185], TR = [undefined, 10, 55, 110], PF = [undefined, 20, 50], GT = [undefined, 3, 7, 12];
  const AX = [{}, { axCentro: 50 }, { axCentro: 128 }, { axCentro: 50, ltMm: 8 }], LUX = ['nao', 'nao_avaliavel'], VISTAS = [[false, false], [true, false], [true, true]], MEC = [false, true], PARTES = [null, '1', '3'], FXTM = [false, true], IMPAC = ['nao', 'valgo'], ROTS = ['neutra', 'interna'];   // posição do braço no AP (WP3)
  const DIM = [IDADES, NSA, TR, PF, GT, AX, LUX, VISTAS, MEC, PARTES, FXTM, IMPAC, ROTS].map(l => l.length), TOTAL = DIM.reduce((p, q) => p * q, 1);
  const PASSO = []; { let k = 1; for (let d = DIM.length - 1; d >= 0; d--) { PASSO[d] = k; k *= DIM[d]; } }
  const ORDEM = { urgente: 4, falta_luxacao: 3, excecao_cirurgia: 2, discutir_cirurgia: 2, alerta: 1, nao_bate: 1, varo_nao_excluido: 1, limitrofe: 1, decisao_compartilhada: 1, varo_relevante: 1, padrao: 0 };   // 0.23: decisão compartilhada e varo relevante são âmbar   // 0.22: limítrofe é âmbar; falta_translacao fica sem sugestão   // sem_*: sem sugestão, fora da comparação
  const nota = new Int8Array(TOTAL).fill(-2);   // -2: combinação fora da grade; -1: sem sugestão por falta de dado
  const viol = { lux: 0, soAP: 0, mec: 0, fora: 0, r30: 0, sga: 0, mono: 0, varo: 0, r33: 0, valgo: 0, varo60: 0, semTr60: 0, perfil: 0, banda: 0, neer: 0, minimo: 0, matheron: 0, partes60: 0 }, pend = { verdes: 0, vermelha: 0, tubMenor: 0, semMedida60: 0, amarela: 0 }, estados = {};
  let primeiro = '', feitos = 0;
  const falha = (qual, txt) => { viol[qual]++; if (!primeiro) primeiro = qual + ': ' + txt; };
  const ix = new Array(DIM.length).fill(0);
  for (let n = 0; n < TOTAL; n++) {
    let r = n; for (let d = 0; d < DIM.length; d++) { ix[d] = Math.floor(r / PASSO[d]); r %= PASSO[d]; }
    const idade = IDADES[ix[0]], ax = AX[ix[5]], vs = VISTAS[ix[7]];
    if (ax.axCentro !== undefined && !vs[1]) continue;   // medida do axilar só com axilar disponível
    const m = Object.assign({ nsa: NSA[ix[1]], translPct: TR[ix[2]], pfAng: PF[ix[3]], gtMm: GT[ix[4]], dti: 1.2 }, ax);
    const f = { v_ap: true, v_y: vs[0], v_ax: vs[1], lux: LUX[ix[6]], headsplit: 'nao', mec: MEC[ix[8]], partes: PARTES[ix[9]], fx_tm: FXTM[ix[10]], impac: IMPAC[ix[11]], rot: ROTS[ix[12]] };
    const c = { idade, demanda: 'alta', indep: 'independente' };
    const res = C.evaluate({ m, f, c }); feitos++;
    estados[res.estado] = (estados[res.estado] || 0) + 1;
    nota[n] = res.estado in ORDEM ? ORDEM[res.estado] : -1;
    if ((res.level === 'ok') !== (res.estado === 'padrao')) falha('mono', 'nível e estado da caixa não batem: ' + res.estado + ' ' + res.level);
    if (res.fired.includes('R33') && f.rot !== 'interna') falha('r33', JSON.stringify({ idade, m, f }));
    if (f.rot !== 'neutra' && m.nsa > 150 && m.nsa - 19 <= 150 && res.desvio.includes('valgo')) falha('valgo', JSON.stringify({ idade, m, f }));
    if (res.level !== 'ok') continue;
    const onde = JSON.stringify({ idade, m, f });
    if (idade < 60 && f.rot !== 'neutra' && m.nsa >= 120 && m.nsa - 19 < 120) falha('varo', onde);
    /* 0.22: travas 1 a 4, conferidas aqui por uma conta independente da do núcleo */
    const trv = Math.max(m.translPct === undefined ? -1 : m.translPct, -1);   // a grade só tem translação no AP
    if (idade >= 60 && f.rot !== 'neutra' && (m.nsa === undefined || (idade >= 65 && idade <= 85 && m.nsa > 105 && m.nsa - 19 <= 105) || (trv >= 50 && m.nsa > 90 && m.nsa - 19 <= 90))) falha('varo60', onde);
    if (idade >= 60 && m.nsa !== undefined && m.nsa <= 120 && m.translPct === undefined) falha('semTr60', onde);
    if (idade < 60 && f.v_y && m.pfAng === undefined) falha('perfil', onde);
    /* 0.23: verde só com Neer e o conjunto mínimo, em qualquer idade; varo de 60 a 64 anos; 3 ou 4 partes a partir de 60 anos */
    if (!f.partes) falha('neer', onde);
    if (m.nsa === undefined || m.translPct === undefined || (f.v_y && m.pfAng === undefined) || (f.fx_tm && m.gtMm === undefined)) falha('minimo', onde);
    if (idade >= 60 && idade <= 64 && (f.rot === 'neutra' ? m.nsa : m.nsa - 19) <= 127) falha('matheron', onde);
    if (idade >= 60 && (f.partes === '3' || f.partes === '4')) falha('partes60', onde);
    { const ang = m.nsa === undefined ? undefined : (f.rot === 'neutra' ? m.nsa : m.nsa - 19), perto = (v, k, b) => v !== undefined && Math.abs(v - k) <= b;
      const nl = idade < 60 ? (perto(ang, 120, 12) || perto(m.nsa, f.rot === 'neutra' ? 150 : 169, 12) || perto(m.translPct, 50, 10) || perto(m.translPct, 100, 10) || perto(m.gtMm, 5, 2.5) || perto(m.gtMm, 10, 2.5) || perto(m.pfAng, 45, 12))
        : (perto(m.gtMm, 10, 2.5) || perto(m.translPct, 100, 10) || (idade >= 65 && idade <= 85 && (perto(ang, 105, 12) || perto(m.nsa, 180, 12) || perto(m.pfAng, 45, 12) || perto(m.translPct, 50, 10))) || (trv >= 40 && perto(ang, 90, 12)) || (ang !== undefined && ang <= 102 && perto(m.translPct, 50, 10)));
      if (nl) falha('banda', onde); }
    pend.verdes++;
    if (f.lux === 'nao_avaliavel') falha('lux', onde);
    if (!f.v_y && !f.v_ax) falha('soAP', onde);
    if (f.mec && !f.v_ax) falha('mec', onde);
    if (m.axCentro !== undefined && (m.axCentro < 0 || m.axCentro > 100)) falha('fora', onde);
    if (idade >= 60 && res.items.some(i => i.id === 'R30' && i.text.includes('83,7%'))) falha('r30', onde);
    const sg = C.sga2019(m, f, c), ls = C.sgaLinha(res, sg);
    if (!sg.falta && !/^Não operatório/.test(sg.conduta) && !(ls.diverge && ls.frase.length > 40)) falha('sga', onde);
    const linhas = C.interpret(Object.assign({ mmLo: 42 / 46, mmHi: 50 / 46 }, m), C.T, f);
    if (linhas.some(l => l.status === 'crit')) pend.vermelha++;
    if (linhas.some(l => l.status === 'warn' && l.key !== 'dti')) pend.amarela++;   // o DTI da grade é sempre 1,2
    if (m.ltMm >= 5) pend.tubMenor++;
    if (idade >= 60 && m.nsa === undefined && m.translPct === undefined && m.pfAng === undefined && m.gtMm === undefined) pend.semMedida60++;
  }
  // piorar uma medida, com todo o resto igual, nunca melhora a caixa
  const PIORA = [[1, [[1, 2], [2, 3], [3, 4], [1, 5], [5, 6]]], [2, [[1, 2], [2, 3]]], [3, [[1, 2]]], [4, [[1, 2], [2, 3]]], [5, [[1, 2]]]];   // [dimensão, pares (melhor, pior)]
  let comparados = 0;
  for (let n = 0; n < TOTAL; n++) {
    if (nota[n] < 0) continue;
    for (const [d, pares] of PIORA) {
      const i = Math.floor(n / PASSO[d]) % DIM[d];
      for (const [de, para] of pares) {
        if (i !== de) continue;
        // em tipoia ou sem a posição informada, 135° medidos não excluem varo e 160° medidos não são valgo: 135 -> 160 não é "piorar" nesse filme
        if (d === 1 && de === 1 && para === 5 && ROTS[Math.floor(n / PASSO[12]) % DIM[12]] !== 'neutra') continue;
        const outro = nota[n + (para - de) * PASSO[d]];
        if (outro < 0) continue;
        comparados++;
        if (outro < nota[n]) falha('mono', 'dimensão ' + d + ', de ' + de + ' para ' + para + ', combinação ' + n);
      }
    }
  }
  const seg = (Date.now() - t0) / 1000;
  chk('varredura: ' + feitos + ' combinações em menos de 10 s', feitos > 300000 && seg < 10, seg.toFixed(1) + ' s; estados ' + JSON.stringify(estados));
  chk('varredura: nenhuma caixa verde com luxação não avaliável', viol.lux === 0, viol.lux + (viol.lux ? ' | ' + primeiro : ''));
  chk('varredura: nenhuma caixa verde só com o AP', viol.soAP === 0, viol.soAP + (viol.soAP ? ' | ' + primeiro : ''));
  chk('varredura: nenhuma caixa verde com mecanismo de risco sem axilar', viol.mec === 0, viol.mec + (viol.mec ? ' | ' + primeiro : ''));
  chk('varredura: nenhuma caixa verde com o centro da cabeça fora da glenoide', viol.fora === 0, viol.fora + (viol.fora ? ' | ' + primeiro : ''));
  chk('varredura: nenhuma caixa verde a partir de 60 anos com pseudartrose de 83,7%', viol.r30 === 0, viol.r30 + (viol.r30 ? ' | ' + primeiro : ''));
  chk('varredura: caixa verde com St. Gallen indicando operar sempre traz a frase de divergência', viol.sga === 0, viol.sga + (viol.sga ? ' | ' + primeiro : ''));
  chk('varredura: abaixo de 60 anos, nenhuma caixa verde com a faixa em neutro cruzando 120° (tipoia ou posição não informada)', viol.varo === 0 && estados.varo_nao_excluido > 0, viol.varo + ' | varo_nao_excluido: ' + estados.varo_nao_excluido + (viol.varo ? ' | ' + primeiro : ''));
  chk('varredura: R33 só dispara no AP em rotação interna', viol.r33 === 0, viol.r33 + (viol.r33 ? ' | ' + primeiro : ''));
  chk('varredura: valgo que some na faixa em neutro nunca conta como desvio', viol.valgo === 0, viol.valgo + (viol.valgo ? ' | ' + primeiro : ''));
  chk('trava 1 (varredura): a partir de 60 anos, nenhuma caixa verde em AP de tipoia com o ângulo sem medir ou com a faixa em neutro cruzando 105° (65 a 85 anos) ou 90° (com translação de 50% ou mais)', viol.varo60 === 0, viol.varo60 + (viol.varo60 ? ' | ' + primeiro : ''));
  chk('trava 2 (varredura): a partir de 60 anos, nenhuma caixa verde com ângulo de 120° ou menos e translação não medida', viol.semTr60 === 0 && estados.falta_translacao > 0, viol.semTr60 + ' | falta_translacao: ' + estados.falta_translacao + (viol.semTr60 ? ' | ' + primeiro : ''));
  chk('trava 3 (varredura): abaixo de 60 anos, nenhuma caixa verde com o perfil informado e não marcado', viol.perfil === 0, viol.perfil + (viol.perfil ? ' | ' + primeiro : ''));
  chk('trava 4 (varredura): nenhuma caixa verde com medida dentro da banda de erro (12°, 2,5 mm, 10%) de um corte que muda a caixa', viol.banda === 0 && estados.limitrofe > 0, viol.banda + ' | limitrofe: ' + estados.limitrofe + (viol.banda ? ' | ' + primeiro : ''));
  chk('0.23 A3 (varredura): nenhuma caixa verde sem as partes de Neer', viol.neer === 0, viol.neer + (viol.neer ? ' | ' + primeiro : ''));
  chk('0.23 A3 (varredura): nenhuma caixa verde, em qualquer idade, sem ângulo, translação, perfil informado medido ou TM marcada medida', viol.minimo === 0, viol.minimo + (viol.minimo ? ' | ' + primeiro : ''));
  chk('0.23 A4 (varredura): de 60 a 64 anos, nenhuma caixa verde com o ângulo em neutro (ou a faixa da tipoia) abaixo de 115° ou a 12° dele', viol.matheron === 0 && estados.varo_relevante > 0, viol.matheron + ' | varo_relevante: ' + estados.varo_relevante + (viol.matheron ? ' | ' + primeiro : ''));
  chk('0.23 B5 (varredura): a partir de 60 anos, nenhuma caixa verde com 3 ou 4 partes', viol.partes60 === 0 && estados.decisao_compartilhada > 0, viol.partes60 + ' | decisao_compartilhada: ' + estados.decisao_compartilhada + (viol.partes60 ? ' | ' + primeiro : ''));
  chk('varredura: piorar uma medida nunca melhora a caixa (' + comparados + ' comparações)', viol.mono === 0 && comparados > 100000, viol.mono + (viol.mono ? ' | ' + primeiro : ''));
  console.log('     pendências para o consenso (não falham o teste), em ' + pend.verdes + ' caixas verdes de ' + feitos + ' combinações:');
  console.log('     - verde com linha vermelha na tabela de medidas: ' + pend.vermelha);
  console.log('     - verde com linha amarela na tabela de medidas, fora o DTI: ' + pend.amarela);
  console.log('     - verde com tuberosidade menor de 5 mm ou mais (medida colorida que nenhuma regra usa): ' + pend.tubMenor);
  console.log('     - verde a partir de 60 anos sem nenhuma medida de desvio: ' + pend.semMedida60);
}
// --- 0.22: travas novas da caixa (achados de segurança da auditoria) e a lista de conduta da tela de resultado
{
  const FX = { v_ap: true, v_y: true, v_ax: false, lux: 'nao', headsplit: 'nao', fx_tm: false, partes: '1' };   // 0.23: Neer informado
  const cx = (m, f, c) => C.evaluate({ m, f: Object.assign({}, FX, f), c: Object.assign({ idade: null }, c) });
  const diz = (x) => x.estado + ' / ' + x.level + ' / ' + x.title;
  const r30 = (x) => (x.items.find(i => i.id === 'R30') || { text: '' }).text;
  let x;
  // trava 1: varo não excluído em qualquer idade
  for (const idade of [62, 70, 88]) for (const rot of ['interna', null, 'nao_sei']) {
    x = cx({ translPct: 10, pfAng: 20 }, { rot }, { idade });
    chk('trava 1: ' + idade + ' anos, AP ' + (rot || 'sem posição') + ', ângulo não medido -> não verde (0.23: faltam dados, com o ângulo na lista)', x.estado === 'sem_medidas' && x.level === 'na' && x.minFalta.includes('ângulo cervicodiafisário'), diz(x));
  }
  x = cx({ translPct: 10, pfAng: 20 }, { rot: 'neutra' }, { idade: 70 });
  chk('trava 1: 70 anos, AP em neutro, ângulo não medido -> faltam dados (0.23 revoga a decisão A da 0.21)', x.estado === 'sem_medidas' && x.level === 'na' && x.lead.includes('ângulo cervicodiafisário'), diz(x));
  x = cx({ nsa: 112, translPct: 10, pfAng: 20 }, { rot: 'interna' }, { idade: 70 });
  chk('trava 1: 70 anos, 112° em tipoia (93 a 99° em neutro) cruza 105° do DelPhi -> varo não excluído', x.estado === 'varo_nao_excluido' && x.lead.includes('105° do desvio grave do ensaio DelPhi'), diz(x) + ' | ' + x.lead);
  x = cx({ nsa: 100, translPct: 55, pfAng: 20 }, { rot: 'interna' }, { idade: 88 });   // 0.23: aos 62 anos, 100° já é varo relevante (Matheron); aos 88, fora do DelPhi, vale o corte de 90°
  chk('trava 1: 88 anos, 100° em tipoia (81 a 87°) com translação de 55% cruza 90° -> varo não excluído', x.estado === 'varo_nao_excluido' && x.lead.includes('83,7%'), diz(x) + ' | ' + x.lead);
  x = cx({ nsa: 128, translPct: 10, pfAng: 20 }, { rot: 'interna' }, { idade: 45 });
  chk('trava 1: abaixo de 60 anos continua igual (128° em tipoia -> varo não excluído pelo corte de 120°)', x.estado === 'varo_nao_excluido' && x.lead.includes('corte de varo de 120°'), diz(x));
  // trava 2: ângulo no corte de varo ou abaixo, sem translação medida
  for (const idade of [62, 88]) {
    x = cx({ nsa: 85, pfAng: 20 }, { rot: 'neutra' }, { idade });
    chk('trava 2: ' + idade + ' anos, 85° sem translação medida -> falta medir a translação, não verde', x.estado === 'falta_translacao' && x.level === 'warn' && x.faltaTranslacao === true && x.lead.includes('83,7%') && x.lead.includes('S1, S2'), diz(x));
    chk('trava 2: ' + idade + ' anos, 85° sem translação -> a R30 diz que o grupo de 83,7% não foi excluído e não mostra 12,4%', r30(x).includes('83,7%') && r30(x).includes('não foi excluído') && !r30(x).includes('12,4%'), r30(x));
  }
  x = cx({ nsa: 118, pfAng: 20 }, { rot: 'neutra' }, { idade: 70 });
  chk('trava 2: 70 anos, 118° sem translação -> falta medir a translação', x.estado === 'falta_translacao', diz(x));
  x = cx({ nsa: 85, translPct: 20, pfAng: 20 }, { rot: 'neutra' }, { idade: 62 });
  chk('trava 2: com a translação medida (20%) a trava sai e a R30 volta ao grupo do estudo', x.estado !== 'falta_translacao' && !r30(x).includes('não foi excluído'), diz(x) + ' | ' + r30(x));
  x = cx({ nsa: 85, pfTranslPct: 20, pfAng: 20 }, { rot: 'neutra' }, { idade: 62 });
  chk('trava 2: a translação medida só no perfil também conta', x.estado !== 'falta_translacao', diz(x));
  x = cx({ nsa: 125, pfAng: 20 }, { rot: 'neutra' }, { idade: 70 });
  chk('trava 2: acima do corte de varo (125°) sem translação -> faltam dados (0.23), e a R30 avisa que a translação não foi medida', x.estado === 'sem_medidas' && x.lead.includes('translação') && r30(x).includes('12,4%') && r30(x).includes('translação não foi medida'), diz(x) + ' | ' + r30(x));
  // trava 3: perfil informado e não marcado
  x = cx({ nsa: 135, translPct: 10 }, { rot: 'neutra' }, { idade: 45 });
  chk('trava 3: 45 anos, perfil informado e não marcado -> faltam medidas, não verde', x.estado === 'sem_medidas' && x.level === 'na' && x.lead.includes('perfil foi informado e não foi marcado') && !x.fired.includes('R13c'), diz(x) + ' | ' + x.lead);
  x = cx({ nsa: 135, translPct: 10, pfAng: 20 }, { rot: 'neutra' }, { idade: 45 });
  chk('trava 3: com o perfil marcado -> verde', x.estado === 'padrao' && x.fired.includes('R13c'), diz(x));
  x = cx({ nsa: 135, translPct: 10 }, { rot: 'neutra', v_y: false, v_ax: true }, { idade: 45 });
  chk('trava 3: sem perfil informado (axilar feito) -> a trava do perfil não se aplica', x.estado === 'padrao', diz(x));
  // trava 4: medida dentro do erro de medida de um corte
  chk('trava 4: a banda é a declarada (12°, 12° no perfil, 2,5 mm e 10%)', C.ERRO_MED && C.ERRO_MED.anguloGraus === 12 && C.ERRO_MED.perfilGraus === 12 && C.ERRO_MED.distanciaMm === 2.5 && C.ERRO_MED.translacaoPct === 10, JSON.stringify(C.ERRO_MED));
  const base45 = { nsa: 135, translPct: 10, pfAng: 20 }, f45 = { rot: 'neutra', fx_tm: true };
  const casos4 = [
    ['45 anos, tuberosidade maior de 4,0 mm (corte de 5 mm)', Object.assign({}, base45, { gtMm: 4.0 }), 45, 'limitrofe'],
    ['45 anos, tuberosidade maior de 2,4 mm', Object.assign({}, base45, { gtMm: 2.4 }), 45, 'padrao'],
    ['45 anos, translação de 42% (corte de 50%)', Object.assign({}, base45, { translPct: 42, gtMm: 1 }), 45, 'limitrofe'],
    ['45 anos, translação de 39%', Object.assign({}, base45, { translPct: 39, gtMm: 1 }), 45, 'padrao'],
    ['45 anos, angulação no perfil de 40° (corte de 45°)', Object.assign({}, base45, { pfAng: 40, gtMm: 1 }), 45, 'limitrofe'],
    ['70 anos, tuberosidade maior de 7,6 mm (corte de 10 mm)', Object.assign({}, base45, { gtMm: 7.6 }), 70, 'limitrofe'],
    ['70 anos, tuberosidade maior de 7,4 mm', Object.assign({}, base45, { gtMm: 7.4 }), 70, 'padrao'],
    ['62 anos, translação de 92% (corte de 100%)', Object.assign({}, base45, { translPct: 92, gtMm: 1 }), 62, 'limitrofe'],
    ['70 anos, 115° em neutro (corte de 105° do DelPhi)', Object.assign({}, base45, { nsa: 115, gtMm: 1 }), 70, 'limitrofe'],
    ['90 anos, 115° em neutro (o DelPhi não vale nesta idade)', Object.assign({}, base45, { nsa: 115, gtMm: 1 }), 90, 'falta_translacao'.replace('falta_translacao', 'padrao')]
  ];
  for (const [nome, m, idade, esperado] of casos4) {
    x = cx(m, f45, { idade });
    chk('trava 4: ' + nome + ' -> ' + esperado, x.estado === esperado && (esperado !== 'limitrofe' || (x.level === 'warn' && x.limite.length > 0 && x.limite[0].texto.includes('erro de medida'))), diz(x) + ' | ' + x.limite.map(l => l.texto).join(' '));
  }
  x = cx(Object.assign({}, base45, { gtMm: 11 }), f45, { idade: 45 });
  chk('trava 4: medida perto do corte num caso que já é de cirurgia -> a caixa não muda, mas a lista de limítrofes vem junto', x.estado === 'discutir_cirurgia' && x.limite.some(l => l.medida === 'gt' && l.corte === 10), diz(x));
  // lista de conduta da tela de resultado
  const op = (x) => C.opcoesConduta(x).map(o => o.id).join(',');
  x = cx({ nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 }, { rot: 'neutra', partes: '2' }, { idade: 72 });
  chk('0.27 conduta: 72 anos, 2 partes, verde -> só o não operatório (as linhas da reversa e da placa são de 3 e 4 partes)', x.estado === 'padrao' && op(x) === 'naoop', op(x));
  chk('conduta: cada linha tem fonte (autor e ano) e tipo de evidência', C.opcoesConduta(x).every(o => o.linhas.length && o.linhas.every(l => l.texto && l.ev && l.fontes.length && l.fontes.every(f => /\d{4}|Calculadora/.test(f.n)))), JSON.stringify(C.opcoesConduta(x).map(o => o.linhas.map(l => l.fontes.map(f => f.n)))));
  {
    let novos = [];
    const varre = (res) => C.opcoesConduta(res).forEach(o => o.linhas.forEach(l => {
      const regra = res.items.find(i => i.id === l.id), nums = (l.texto.match(/\d+(?:[.,]\d+)?/g) || []);
      nums.forEach(n => { if (!regra.text.includes(n)) novos.push(l.id + ': ' + n); });
    }));
    for (const idade of [30, 45, 59, 62, 70, 82, 90]) for (const m of [{ nsa: 135, translPct: 10, pfAng: 20, gtMm: 3, dti: 1.2 }, { nsa: 85, translPct: 120, pfAng: 50, gtMm: 12, dti: 1.5 }, { nsa: 108, translPct: 60, pfAng: 20, gtMm: 7 }])
      for (const f of [{ rot: 'neutra', partes: '3', fx_tm: true }, { rot: 'neutra', headsplit: 'suspeita' }]) varre(cx(m, f, { idade, tabaco: true, comorb: true }));
    chk('conduta: nenhum número novo (todo número da frase curta está no texto da regra)', novos.length === 0, novos.slice(0, 5).join('; ') || 'nenhum');
  }
  x = cx({ nsa: 112, translPct: 55, pfAng: 20 }, { rot: 'neutra' }, { idade: 45 });
  chk('conduta: 45 anos com desvio -> redução e fixação primeiro', x.estado === 'discutir_cirurgia' && op(x).startsWith('fix'), op(x));
  x = cx({ nsa: 135, translPct: 120, pfAng: 20 }, { rot: 'neutra' }, { idade: 75 });
  chk('conduta: 75 anos com critério de exceção -> não operatório e "discutir cirurgia" logo depois', x.estado === 'excecao_cirurgia' && op(x).startsWith('naoop,cir'), op(x));
  chk('conduta: sem sugestão (urgência, falta excluir luxação, falta translação, varo não excluído) -> lista vazia',
    C.opcoesConduta(cx(base45, { lux: 'posterior' }, { idade: 70 })).length === 0 && C.opcoesConduta(cx(base45, { v_y: false }, { idade: 70 })).length === 0 &&
    C.opcoesConduta(cx({ nsa: 85, pfAng: 20 }, { rot: 'neutra' }, { idade: 70 })).length === 0 && C.opcoesConduta(cx({ translPct: 10, pfAng: 20 }, { rot: 'interna' }, { idade: 70 })).length === 0 && C.opcoesConduta(cx(base45, {}, {})).length === 0, 'ok');
}
// --- 0.23: riscos clínicos (fratura-luxação, alerta vascular, dados mínimos, varo de 60 a 64 anos) e lógica (decisão compartilhada, opções equivalentes, head-split)
{
  const FB = { v_ap: true, v_y: true, v_ax: true, lux: 'nao', headsplit: 'nao', fx_tm: false, rot: 'neutra' };
  const cx = (m, f, c) => C.evaluate({ m, f: Object.assign({}, FB, f), c: Object.assign({ idade: null }, c) });
  const diz = (x) => x.estado + ' / ' + x.level + ' / ' + x.title;
  const txt = (x, id) => (x.items.find(i => i.id === id) || { text: '' }).text;
  const fontes = (x, id) => ((x.items.find(i => i.id === id) || { src: [] }).src).map(s => s.n).join(',');
  const BASE = { nsa: 130, translPct: 20, pfAng: 15, pfTranslPct: 15, dti: 1.5, calcarMm: 12, hingeMm: 1 };   // base das vinhetas do revisor
  const op = (x) => C.opcoesConduta(x).map(o => o.id).join(',');
  let x;
  // A1. fratura-luxação
  x = cx(BASE, { lux: 'anterior', fx_cc: true, partes: '2' }, { idade: 66 });   // V07a
  chk('0.23 A1 (V07a): 66 anos, fratura-luxação anterior com traço no colo -> urgente, não reduzir no PS, TC antes de qualquer redução, ombrista', x.estado === 'urgente' && x.fired.includes('R02') && !x.fired.includes('R02b') && txt(x, 'R02').includes('não reduza no PS') && txt(x, 'R02').includes('TC antes de qualquer redução') && txt(x, 'R02').includes('ombrista') && !/redução e avaliação/.test(txt(x, 'R02')), diz(x) + ' | ' + txt(x, 'R02'));
  chk('0.23 A1: na urgência, a caixa traz o texto da fratura-luxação (não reduzir no PS)', x.lead.includes('não reduza no PS') && x.lead.includes('TC antes de qualquer redução'), x.lead);
  chk('0.23 A1: a R02 cita Green 2022 e Robinson 2019', fontes(x, 'R02').includes('Green 2022') && fontes(x, 'R02').includes('Robinson 2019') && C.SRC.green22.u.includes('34648967') && C.SRC.robinson19.u.includes('31800426'), fontes(x, 'R02'));
  x = cx(BASE, { lux: 'posterior', fx_cc: true, mec: true }, { idade: 58 });   // X5
  chk('0.23 A1 (X5): 58 anos, luxação posterior depois de convulsão, traço no colo -> R02 sem redução no PS', x.estado === 'urgente' && x.fired.includes('R02') && txt(x, 'R02').includes('não reduza no PS'), diz(x));
  x = cx(BASE, { lux: 'anterior' }, { idade: 50 });
  chk('0.23 A1: fratura-luxação sem traço marcado (sem certeza de que é só a TM) -> R02, não a redução no PS', x.fired.includes('R02') && !x.fired.includes('R02b'), x.fired.filter(i => /^R02/.test(i)).join(','));
  x = cx(BASE, { lux: 'anterior', fx_tm: true, partes: '2', semColo: 'sim' }, { idade: 45 });   // V07b; 0.30: só depois de a pessoa responder que não há traço no colo
  chk('0.23 A1 (V07b): 45 anos, luxação com fratura isolada da tuberosidade maior -> redução no PS aceitável, com raio-X depois (Mackenzie 2021)', x.estado === 'urgente' && x.fired.includes('R02b') && !x.fired.includes('R02') && txt(x, 'R02b').includes('redução fechada no PS') && txt(x, 'R02b').includes('raio-X depois da redução') && fontes(x, 'R02b').includes('Mackenzie 2021') && C.SRC.mackenzie21.u.includes('33755550'), diz(x) + ' | ' + x.fired.join(','));
  for (const extra of [{ fx_cc: true }, { fx_ca: true }, { fx_tme: true }, { partes: '3' }, { headsplit: 'suspeita' }]) {
    x = cx(BASE, Object.assign({ lux: 'anterior', fx_tm: true, semColo: 'sim' }, extra), { idade: 45 });
    chk('0.23 A1: luxação com TM e ' + JSON.stringify(extra) + ' -> não é TM isolada: R02', x.fired.includes('R02') && !x.fired.includes('R02b'), x.fired.filter(i => /^R02/.test(i)).join(','));
  }
  // A2. alerta vascular
  x = cx(Object.assign({}, BASE, { translPct: 110, translDir: 'medial' }), { partes: '2', fx_cc: true }, { idade: 58 });   // V07c
  chk('0.23 A2 (V07c): 58 anos, diáfise medializada com 110% -> alerta vascular (pulsos, perfusão, colateral, angio-TC), Kriechling 2024', x.fired.includes('R48') && x.vascular.includes('pulsos') && x.vascular.includes('perfusão distal') && x.vascular.includes('circulação colateral') && x.vascular.includes('angio-TC') && fontes(x, 'R48').includes('Kriechling 2024') && C.SRC.kriechling24.u.includes('39084641'), x.vascular);
  chk('0.23 A2: o alerta vascular não muda a caixa (continua discutir cirurgia)', x.estado === 'discutir_cirurgia', diz(x));
  x = cx(Object.assign({}, BASE, { translPct: 100, translDir: 'medial' }), { partes: '2' }, { idade: 70 });
  chk('0.23 A2: 100% medial também acende', x.fired.includes('R48'), x.fired.join(','));
  x = cx(Object.assign({}, BASE, { translPct: 110, translDir: 'lateral' }), { partes: '2' }, { idade: 58 });
  chk('0.23 A2: 110% para lateral não acende o alerta vascular', !x.fired.includes('R48') && x.vascular === '', x.fired.join(','));
  x = cx(Object.assign({}, BASE, { translPct: 90, translDir: 'medial' }), { partes: '2' }, { idade: 58 });
  chk('0.23 A2: 90% medial não acende', !x.fired.includes('R48'), x.fired.join(','));
  for (const f of [{ lux: 'anterior', fx_cc: true }, { lux: 'posterior', fx_tm: true }]) {
    x = cx(BASE, f, { idade: 70 });
    chk('0.23 A2: toda fratura-luxação acende o alerta vascular ' + JSON.stringify(f), x.fired.includes('R48') && x.vascular.includes('fratura-luxação'), x.fired.join(','));
  }
  // A3. nunca verde sem dados mínimos
  x = cx({}, { partes: null }, { idade: 70 });   // V12a
  chk('0.23 A3 (V12a): 70 anos, neutro, perfil e axilar sem marcar, nenhuma medida, Neer em branco -> faltam dados, não verde', x.estado === 'sem_medidas' && x.level === 'na' && x.minFalta.includes('partes de Neer') && x.minFalta.includes('ângulo cervicodiafisário'), diz(x) + ' | ' + x.lead);
  x = cx({ nsa: 130, translPct: 20 }, { partes: '2' }, { idade: 70 });   // V09b
  chk('0.23 A3 (V09b): 70 anos, perfil informado e não marcado -> faltam dados', x.estado === 'sem_medidas' && x.lead.includes('perfil'), diz(x));
  x = cx({ nsa: 130 }, { partes: '3', v_y: false }, { idade: 70 });   // X6
  chk('0.23 A3 (X6): 70 anos, 3 partes, 130°, sem translação nem perfil -> faltam dados', x.estado === 'sem_medidas' && x.lead.includes('translação'), diz(x));
  x = cx({ nsa: 135, translPct: 10, pfAng: 20 }, { partes: null }, { idade: 45 });   // X2
  chk('0.23 A3 (X2): 45 anos, Neer em branco, medidas normais -> faltam dados (Neer)', x.estado === 'sem_medidas' && x.lead.includes('partes de Neer'), diz(x));
  x = cx({ nsa: 135, pfAng: 20, pfTranslPct: 10 }, { partes: '1' }, { idade: 70 });
  chk('0.23 A3: a partir de 60 anos a translação medida só no perfil conta para o conjunto mínimo', x.estado === 'padrao', diz(x));
  {
    let ruins = [], bons = [];
    for (const idade of [30, 45, 59, 60, 62, 64, 66, 70, 82, 90]) {
      const m = { nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 };
      const sem = cx(m, { partes: null }, { idade }), com = cx(m, { partes: '1' }, { idade });
      if (sem.level === 'ok') ruins.push(idade); if (com.estado !== 'padrao') bons.push(idade + ':' + com.estado);
      for (const tira of ['nsa', 'translPct', 'pfAng']) { const m2 = Object.assign({}, m); delete m2[tira]; const y = cx(m2, { partes: '1' }, { idade }); if (y.level === 'ok') ruins.push(idade + ' sem ' + tira); }
    }
    chk('0.23 A3: em qualquer idade, sem Neer ou sem ângulo, translação ou perfil (informado) a caixa nunca sai verde', ruins.length === 0, ruins.join(', ') || 'nenhuma');
    chk('0.23 A3: com Neer e as medidas essenciais, 135° em neutro sai verde em toda idade', bons.length === 0, bons.join(', ') || 'todas verdes');
  }
  // A4. varo de 60 a 64 anos (Matheron 2024)
  x = cx({ nsa: 118, translPct: 30, pfAng: 15 }, { rot: 'interna', partes: '2' }, { idade: 62 });   // V04d
  chk('0.23 A4 (V04d): 62 anos, 118° em tipoia (99 a 105° em neutro), 30% -> não verde: varo não excluído pelo corte de 115°', x.estado === 'varo_nao_excluido' && x.level === 'warn' && x.lead.includes('115° de Matheron'), diz(x) + ' | ' + x.lead);
  x = cx({ nsa: 112, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 62 });
  chk('0.23 A4: 62 anos, 112° em neutro -> âmbar "varo relevante", com Matheron 2024', x.estado === 'varo_relevante' && x.level === 'warn' && x.title.startsWith('Varo relevante') && fontes(x, 'R50').includes('Matheron 2024') && C.SRC.matheron24.u.includes('38517527'), diz(x));
  x = cx({ nsa: 125, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 63 });
  chk('0.23 A4: 63 anos, 125° em neutro (a 10° de 115°) -> limítrofe, não verde', x.estado === 'limitrofe' && x.limite.some(l => l.corte === 115), diz(x));
  x = cx({ nsa: 135, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 64 });
  chk('0.23 A4: 64 anos, 135° em neutro -> verde', x.estado === 'padrao', diz(x));
  x = cx({ nsa: 112, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 66 });
  chk('0.23 A4: aos 66 anos o corte de 115° não se aplica (vale o DelPhi: 112° fica limítrofe pelos 105°)', x.estado === 'limitrofe' && !x.fired.includes('R50') && x.limite.some(l => l.corte === 105), diz(x));
  x = cx({ nsa: 112, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 50 });
  chk('0.23 A4: abaixo de 60 anos a trava de varo de 120° continua (112° -> discutir cirurgia)', x.estado === 'discutir_cirurgia' && x.desvio.includes('varo'), diz(x));
  // B5. idoso com 3 ou 4 partes: decisão compartilhada
  x = cx({ nsa: 125, translPct: 30, pfAng: 15, dti: 1.5 }, { partes: '4' }, { idade: 74, demanda: 'alta', indep: 'independente' });   // V05a sem a TM
  chk('0.23 B5 (V05a): 74 anos, 4 partes, ativa -> decisão compartilhada (âmbar), não verde', x.estado === 'decisao_compartilhada' && x.level === 'warn' && x.title.includes('artroplastia reversa'), diz(x));
  chk('0.23 B5: a reversa aparece ao lado do não operatório, com Miquel 2024 e Hanisch 2026', op(x).startsWith('naoop,reversa') && C.opcoesConduta(x).find(o => o.id === 'reversa').linhas[0].id === 'R49' && fontes(x, 'R49').includes('Miquel 2024') && fontes(x, 'R49').includes('Hanisch 2026') && C.SRC.miquel24.u.includes('38548095') && C.SRC.hanisch26.u.includes('41768092'), op(x));
  x = cx({ nsa: 160, translPct: 10, pfAng: 15, gtMm: 6, dti: 1.5 }, { partes: '3', fx_tm: true }, { idade: 74 });   // V05b
  chk('0.23 B5 (V05b): 74 anos, 3 partes, valgo de 160°, TM de 6 mm -> decisão compartilhada', x.estado === 'decisao_compartilhada', diz(x));
  x = cx({ nsa: 130, translPct: 20, pfAng: 15 }, { partes: '3' }, { idade: 82, demanda: 'baixa', indep: 'dependente' });
  chk('0.23 B5: 82 anos, baixa demanda e dependente, 3 partes -> decisão compartilhada, com a ressalva a favor do não operatório', x.estado === 'decisao_compartilhada' && x.lead.includes('pesam a favor do não operatório'), diz(x));
  x = cx({ nsa: 130, translPct: 20, pfAng: 15 }, { partes: '3' }, { idade: 45 });
  chk('0.23 B5: abaixo de 60 anos, 3 partes sem desvio medido -> continua "não batem" (sem decisão compartilhada)', x.estado === 'nao_bate' && !x.fired.includes('R49'), diz(x));
  x = cx({ nsa: 130, translPct: 20, pfAng: 15 }, { partes: '2' }, { idade: 74 });
  chk('0.23 B5: 74 anos, 2 partes -> não operatório como padrão (verde)', x.estado === 'padrao' && !x.fired.includes('R49'), diz(x));
  // 0.24: AP inclinado com o ângulo medido não sai verde
  { const inc = { h: 1.18, v: 1.02, max: 1.18 };
    x = cx({ nsa: 130, translPct: 20, pfAng: 15, tiltAP: inc }, { partes: '2' }, { idade: 74 });
    chk('0.24: 74 anos, 2 partes, AP inclinado 18% -> limítrofe pela foto, não verde', x.estado === 'limitrofe' && x.level === 'warn' && x.limite.some(l => l.medida === 'foto') && x.lead.includes('foto do AP está inclinada') && x.fired.includes('R28AP'), diz(x));
    x = cx({ nsa: 130, translPct: 20, pfAng: 15, tiltAP: { h: 1.05, v: 1.02, max: 1.05 } }, { partes: '2' }, { idade: 74 });
    chk('0.24: AP com 5% de diferença (abaixo de 10%) continua verde', x.estado === 'padrao', diz(x));
    x = cx({ translPct: 20, pfAng: 15, tiltAP: inc }, { partes: '2' }, { idade: 74 });
    chk('0.24: AP inclinado sem o ângulo medido não cria a ressalva da foto', !(x.limite || []).some(l => l.medida === 'foto'), diz(x));
    x = cx({ nsa: 128, translPct: 20, pfAng: 15, gtMm: 1, tiltAP: inc }, { partes: '1' }, { idade: 45 });
    chk('0.24: com medida na banda e foto inclinada, o texto geral do limítrofe continua', x.estado === 'limitrofe' && x.lead.includes('erro de medida') && x.limite.length >= 2, diz(x));
    chk('0.24: R28 traz os números da simulação na BLAB', /3,6° \(até 8,5°\)/.test(x.items.find(i => i.id === 'R28AP').text), ''); }
  // 0.25: marcação dupla, tempos e campos do estudo
{ const p1 = JSON.parse(JSON.stringify(C.SAMPLE_PTS)), p2 = JSON.parse(JSON.stringify(C.SAMPLE_PTS));
  p2.H3 = { x: p2.H3.x + 6, y: p2.H3.y - 4 }; p2.P1 = { x: p2.P1.x + 3, y: p2.P1.y };
  const r = C.marcacaoDupla(p1, p2), mp = C.mediaPontos(p1, p2);
  chk('0.25: média dos pontos é o ponto médio de cada par', Math.abs(mp.H3.x - (p1.H3.x + 3)) < 1e-9 && Math.abs(mp.H3.y - (p1.H3.y - 2)) < 1e-9 && C.DUPLA_IDS.every(id => mp[id]), JSON.stringify(mp.H3));
  chk('0.25: marcação dupla dá os dois ângulos e o da média entre eles', C.has(r.nsa1) && C.has(r.nsa2) && r.nsaMedia >= Math.min(r.nsa1, r.nsa2) - 0.5 && r.nsaMedia <= Math.max(r.nsa1, r.nsa2) + 0.5 && Math.abs(r.diferenca - Math.abs(r.nsa1 - r.nsa2)) < 1e-9, JSON.stringify([r.nsa1, r.nsa2, r.nsaMedia]));
  chk('0.25: diferença pequena não passa do erro entre especialistas', r.acimaDoErro === (r.diferenca > 12), r.diferenca);
  const p3 = JSON.parse(JSON.stringify(C.SAMPLE_PTS)); p3.H3 = { x: p3.H3.x - 60, y: p3.H3.y + 40 };
  const r3 = C.marcacaoDupla(p1, p3);
  chk('0.25: diferença acima de 12° é sinalizada', !C.has(r3.diferenca) || r3.diferenca <= 12 || r3.acimaDoErro === true, r3.diferenca);
  chk('0.25: sem um dos pontos, não há ângulo nem diferença', C.marcacaoDupla(p1, Object.assign({}, p2, { H1: undefined })).diferenca === null, '');
  chk('0.25: segundos entre carimbos', C.segundosEntre('2026-12-23T10:00:00.000Z', '2026-12-23T10:02:05.000Z') === 125 && C.segundosEntre(null, '2026-12-23T10:00:00Z') === null && C.segundosEntre('2026-12-23T10:05:00Z', '2026-12-23T10:00:00Z') === null, '');
  chk('0.25: a faixa de ±12° cita a base BLAB na lista de evidências', C.EVID[0].u === 'https://zenodo.org/records/25039697' && /ICC 0,97/.test(C.EVID[0].achado) && /−12,3° a \+4,2°/.test(C.EVID[0].achado) && /−5,6° a \+5,2°/.test(C.EVID[0].achado) && /±12°/.test(C.EVID[0].achado), C.EVID[0].n);
  chk('0.25: tela tem nível, leitura e certeza antes, certeza depois e o botão da marcação dupla', ['id="nivel"', 'name="antesCond"', 'id="antesCert_5"', 'id="depCert_1"', 'id="gDupla"', 'id="antesNota"'].every(x => html.includes(x)), '');
  chk('0.25: o caso exportado leva o bloco do estudo', html.includes('estudo: estudoSaida()') && html.includes('segundosAteResultado') && html.includes('leituraAntes'), '');
  chk('0.25: níveis e condutas de antes', C.NIVEIS.includes('R2') && C.NIVEIS.includes('ombro') && C.CONDUTA_ANTES.length === 5, ''); }

{ // 0.26: residente com cadastro, resultado confirmado, acertos e erros, planilha do responsável
  chk('0.26: anos do residente entram na lista de níveis do estudo', C.ANOS_RES.every(a => C.NIVEIS.includes(a)), C.ANOS_RES.join());
  chk('0.26: três grupos de conduta: não operatório, fixação e artroplastia; "outra" fica fora', ['placa', 'haste', 'percutanea', 'fixacao_tuberosidade', 'fixacao'].every(v => C.grupoConduta(v) === 'fixacao') && ['hemiartroplastia', 'reversa'].every(v => C.grupoConduta(v) === 'artroplastia') && C.grupoConduta('nao_operatorio') === 'nao_operatorio' && C.grupoConduta('outra') === null && C.grupoConduta('nao_sei') === null && C.grupoConduta('') === null, '');
  { const ac = (antes, feita) => C.acertoCaso({ antes: { conduta: antes } }, { conduta: feita, fonte: 'cirurgia' }).conduta;
    chk('0.31: reversa no lugar da hemiartroplastia (e o contrário) é "em parte"', ac('reversa', 'hemiartroplastia') === 'parcial' && ac('hemiartroplastia', 'reversa') === 'parcial' && ac('reversa', 'reversa') === true, JSON.stringify([ac('reversa', 'hemiartroplastia'), ac('hemiartroplastia', 'reversa')]));
    chk('0.26: fixação contra artroplastia e não operatório contra fixação são erro', ac('fixacao', 'reversa') === false && ac('reversa', 'placa') === false && ac('nao_operatorio', 'haste') === false && ac('fixacao', 'placa') === true && ac('nao_operatorio', 'nao_operatorio') === true, '');
    chk('0.26: "não sei", em branco e conduta feita "outra" continuam fora da conta de acerto', ac('nao_sei', 'reversa') === 'nao_sabia' && ac(null, 'reversa') === 'em_branco' && ac('reversa', 'outra') === null, ''); }
  chk('0.26: as condutas feitas são as mesmas da lista do banco do app', C.CONDUTAS_FEITAS.every(v => html.includes('<option value="' + v + '"')), C.CONDUTAS_FEITAS.join());
  const dl = C.desfechoLimpo({ partes: 3, luxacao: 'anterior', conduta: 'haste', fonte: 'cirurgia', viuApp: 'nao', extra: 'x' });
  chk('0.26: resultado limpo aceita partes em número e descarta o que não conhece', dl.partes === '3' && dl.luxacao === 'anterior' && dl.conduta === 'haste' && dl.fonte === 'cirurgia' && !('extra' in dl), JSON.stringify(dl));
  chk('0.26: resultado sem partes, luxação nem conduta não existe; "não avaliável" não é resultado', C.desfechoLimpo({ fonte: 'tc' }) === null && C.desfechoLimpo({ luxacao: 'nao_avaliavel', fonte: 'tc' }) === null && C.desfechoLimpo(null) === null && C.desfechoLimpo([1]) === null, '');
  const dados = { achados: { partes: '3', lux: 'nao' }, banco: { conduta: 'placa' }, paciente: { idade: 71 }, sugestao: 'x'.repeat(300), estadoCaixa: 'limitrofe',
    estudo: { nivelLeitor: 'R2', segundosAteResultado: 95, certezaDepois: 4, legado: false, leituraAntes: { conduta: 'fixacao', certeza: 3, partes: '3', luxacao: 'nao', headSplit: 'nao', iaUsada: true, hora: '2026-12-24T10:01:00Z' }, marcacaoDupla: { diferenca: 4.26 } } };
  const ec = C.estudoCompacto(dados);
  chk('0.26: o resumo do estudo leva a leitura de antes, o nível, o tempo, a conduta do serviço e a diferença da marcação dupla', ec.antes.partes === '3' && ec.antes.conduta === 'fixacao' && ec.antes.iaUsada === true && ec.nivel === 'R2' && ec.segundos === 95 && ec.condutaServico === 'placa' && ec.idade === 71 && ec.dupla === 4.3 && ec.sugestao.length === 160 && ec.antes.hora === '2026-12-24T10:01:00Z' && ec.antes.versao === null && ec.fotoTrocada === null, JSON.stringify(ec).slice(0, 160));
  chk('0.26: caso sem a leitura de antes fica sem "antes"; valores estranhos viram nada', C.estudoCompacto({ paciente: { idade: 300 }, estudo: { nivelLeitor: 'chefe', certezaDepois: 9 } }).antes === null && C.estudoCompacto({ paciente: { idade: 300 } }).idade === null && C.estudoCompacto({ estudo: { nivelLeitor: 'chefe' } }).nivel === null && C.estudoCompacto(null).antes === null, '');
  const ac = C.acertoCaso(ec, { partes: '3', luxacao: 'nao', conduta: 'placa', fonte: 'tc' });
  chk('0.26: leitura igual ao resultado = certo nos três (fixação marcada, placa feita)', ac.partes === true && ac.luxacao === true && ac.conduta === true, JSON.stringify(ac));
  const ae = C.acertoCaso(ec, { partes: '4', luxacao: 'posterior', conduta: 'reversa', fonte: 'cirurgia' });
  chk('0.26: leitura diferente = errado nos três', ae.partes === false && ae.luxacao === false && ae.conduta === false, JSON.stringify(ae));
  const an = C.acertoCaso({ antes: { partes: null, luxacao: 'nao_avaliavel', conduta: 'nao_sei' } }, { partes: '2', luxacao: 'nao', conduta: 'hemiartroplastia', fonte: 'staff' });
  chk('0.26b: partes em branco, luxação "não avaliável" e conduta "não sei" ficam marcadas à parte (nem certo nem errado)', an.partes === 'em_branco' && an.luxacao === 'nao_avaliavel' && an.conduta === 'nao_sabia', JSON.stringify(an));
  chk('0.26: conduta feita "outra" não entra na conta', C.acertoCaso(ec, { conduta: 'outra', fonte: 'tc' }).conduta === null, '');
  chk('0.26: sem leitura de antes ou sem resultado, nada é comparado', JSON.stringify(C.acertoCaso({ antes: null }, { partes: '3', fonte: 'tc' })) === '{"fratura":null,"onde":null,"partes":null,"luxacao":null,"conduta":null}' && C.acertoCaso(ec, null).partes === null, '');
  const casos = [
    { estudo: ec, desfecho: { partes: '3', luxacao: 'nao', conduta: 'placa', fonte: 'tc' } },           // 3 certos
    { estudo: ec, desfecho: { partes: '4', luxacao: 'nao', conduta: 'reversa', fonte: 'cirurgia' } },   // 1 certo, 2 errados
    { estudo: { antes: { conduta: 'nao_sei', partes: '2', luxacao: 'nao_avaliavel' } }, desfecho: { partes: '2', conduta: 'nao_operatorio', fonte: 'staff' } },   // 1 certo, 1 não sabia
    { estudo: { antes: null, legado: true }, desfecho: { partes: '2', fonte: 'tc' } },                    // sem leitura: fora da conta
    { estudo: ec, desfecho: null },                                                                       // sem resultado
  ];
  casos.forEach(c => { if (c.desfecho && c.desfecho.conduta) c.desfecho.condutaDe = 'especialista'; });
  chk('0.31: a conduta do primeiro atendimento, marcada pelo residente, não é referência', C.resumoAcertos([{ estudo: ec, desfecho: { partes: '3', conduta: 'placa', fonte: 'tc' }, desfecho_quem: 'responsavel' }]).conduta.certo === 0, '');
  { const g = C.resumoAcertos([{ estudo: ec, desfecho: { partes: '3', fonte: 'tc' }, desfecho_quem: 'residente' }, { estudo: ec, desfecho: { partes: '3', fonte: 'tc' }, desfecho_quem: 'responsavel', repete_de: 'x' }, { estudo: Object.assign({}, ec, { fotoTrocada: '2026-12-24T11:00:00Z' }), desfecho: { partes: '3', fonte: 'tc' }, desfecho_quem: 'responsavel' }, { estudo: ec, desfecho: { partes: '3', fonte: 'tc' }, desfecho_quem: 'responsavel' }]);
    chk('0.31: fora da conta: marcado só pelo residente, imagem repetida e foto trocada, com o motivo escrito', g.comResultado === 1 && g.partes.certo === 1 && g.fora.doResidente === 1 && g.fora.repetidas === 1 && g.fora.fotoTrocada === 1 && /^Fora da conta: 1 caso marcado só pelo residente; 1 com a mesma radiografia/.test(C.textoAcertos(g)[1]), C.textoAcertos(g)[1]); }
  const rs = C.resumoAcertos(casos);
  chk('0.26: soma do residente: casos, com resultado, acertos e erros por item', rs.casos === 5 && rs.comResultado === 4 && rs.semLeitura === 1 && rs.acertos === 5 && rs.erros === 2 && rs.partes.certo === 2 && rs.partes.errado === 1 && rs.luxacao.certo === 2 && rs.luxacao.errado === 0 && rs.conduta.certo === 1 && rs.conduta.errado === 1 && rs.conduta.naoSabia === 1 && rs.comIA === 2, JSON.stringify(rs));
  const tx = C.textoAcertos(rs);
  chk('0.26b: o texto do resumo dá cada item com o seu denominador, sem somar, e o que ficou fora', tx[0] === '5 casos, 4 com o resultado marcado por você.' && tx[1] === 'Há fratura? Certo em 3 de 3.' && tx[2] === 'Partes de Neer: certas em 2 de 3.' && !tx.some(l => /somad|Acertos \d/.test(l)) && tx.some(l => l === 'Conduta igual à do especialista: 1 de 3; "não sei": 1.') && tx.some(l => /sem a leitura de antes/.test(l)), tx.join(' | '));
  chk('0.26: sem caso ou sem resultado, o texto explica o que falta', C.textoAcertos(C.resumoAcertos([]))[0] === 'Nenhum caso guardado ainda.' && /quando você marcar o resultado/.test(C.textoAcertos(C.resumoAcertos([{ estudo: ec }]))[1]), '');
  const pl = C.planilhaResidentes([{ id: 7, nome: 'Ana; "Souza"', ano: 'R3', criado: '2026-12-01T12:00:00Z' }], [{ id: 'c1', codigo: '=HYPERLINK("x")', residente_id: 7, ano_no_caso: 'R2', criado: '2026-12-24T10:00:00Z', vistas: ['ap', 'pf'], estudo: ec, desfecho: casos[0].desfecho, desfecho_quem: 'residente', desfecho_em: '2026-12-25T10:00:00Z', desfecho_trocas: 1, antes_em: '2026-12-24T10:01:05Z' }]);
  const linhas = pl.split('\r\n'), cab = linhas[0].split(';'), lin = linhas[1];
  chk('0.26: planilha com cabeçalho, uma linha por caso, ponto e vírgula e vírgula decimal', cab.length === C.PLANILHA_COLUNAS.length && cab[0] === 'caso_id' && linhas.length === 3 && linhas[2] === '' && lin.includes(';4,3;') && lin.includes(';certo;certo;certo;;') && lin.includes(';R2;R2;') && lin.includes(';sim;ap+pf;3;nao;') && lin.startsWith('c1;7;')
    && lin.includes(';' + C.horaLocal('2026-12-24T10:00:00Z') + ';2026-12-24T10:00:00Z;2026-12-24T10:01:00Z;2026-12-24T10:01:05Z;') && lin.includes(';2026-12-01T12:00:00Z;R2;'), lin.slice(0, 200));
  chk('0.26: texto com ponto e vírgula vai entre aspas; nada vira fórmula no Excel', lin.includes('"Ana; ""Souza"""') && lin.includes(";\"'=HYPERLINK(\"\"x\"\")\";"), lin.slice(0, 80));
  chk('0.26: tela do residente: entrar, primeiro acesso, sair, resultado e painel do responsável', ['id="resBar"', 'id="resNome"', 'id="resSenha"', 'id="resAno"', 'id="resTroca"', 'id="resSair"', 'id="painel"', 'id="pnCsv"'].every(x => html.includes(x)), '');
  const fn0 = (nome, n) => { const i = html.indexOf('  function ' + nome + '('); return i < 0 ? '' : html.slice(i, i + n); };
  chk('0.26: a trava da leitura é gravada na hora em que o resultado abre (antes ia só com a mudança seguinte)', fn0('go', 2600).includes('if (duplaFecha() || estudoTick()) { refresh(); } else { if (congelaEstrato())') && /renderEstudo\(\); scheduleSave\(\); \}\s*renderGuia\(\);/.test(fn0('go', 2600)), '');
  chk('0.26: a leitura de antes ainda não travada vai no caso e volta ao reabrir', html.includes('antesRascunho: (!E.antes && (rc || rt))') && html.includes("setRadio('antesCond', ar.conduta)"), '');
  chk('0.26: o residente vai ao banco com a sessão, nunca com código; no Treino também (0.32)', html.includes('Object.assign(RES.on ? { token: RES.token } : { codigo: IA.codigo }, corpo)') && html.includes("function tnCred() { return RES.on ? { token: RES.token } : { codigo: IA.codigo }; }") && (html.match(/api\/treino\/(lista|imagem|responder)', (Object\.assign\()?tnCred\(\)/g) || []).length === 3, '');
}

{ // 0.26b: correções da revisão (conta por item, indeterminados, planilha, fila do residente sem rede, Sair, painel)
  chk('0.26b: percutânea entra no grupo "fixação" e existe nas duas listas de conduta', C.grupoConduta('percutanea') === 'fixacao' && C.CONDUTAS_FEITAS.includes('percutanea') && html.includes("['percutanea', 'Osteossíntese percutânea (fios ou parafusos)']"), '');
  chk('0.26b: a opção de fixação da leitura cobre a tuberosidade', html.includes('<label for="antesCond_fx">Fixação (placa, haste, parafusos ou âncoras)</label>') && !html.includes('>Placa ou haste<'), '');
  const A0 = { antes: { partes: '2', luxacao: 'nao', conduta: 'nao_sei' } }, A1 = { antes: { partes: null, luxacao: null, conduta: null } };
  chk('0.31: conduta "outra" fica fora da comparação, também para quem respondeu "não sei"', C.acertoCaso(A0, { conduta: 'outra', fonte: 'tc' }).conduta === null && C.acertoCaso({ antes: { conduta: 'fixacao' } }, { conduta: 'outra', fonte: 'tc' }).conduta === null, '');
  const ab = C.acertoCaso(A1, { partes: '3', luxacao: 'posterior', conduta: 'reversa', fonte: 'tc' });
  chk('0.26b: leitura em branco com resultado marcado = "em branco" em cada item', ab.partes === 'em_branco' && ab.luxacao === 'em_branco' && ab.conduta === 'em_branco', JSON.stringify(ab));
  const cl = [
    { estudo: { antes: { partes: '2', luxacao: 'nao_avaliavel', conduta: 'fixacao' } }, desfecho: { partes: '2', luxacao: 'posterior', conduta: 'placa', fonte: 'tc' } },   // luxação passou como "não avaliável"
    { estudo: { antes: { partes: '3', luxacao: 'anterior', conduta: 'reversa' } }, desfecho: { partes: '3', luxacao: 'posterior', conduta: 'reversa', fonte: 'cirurgia' } },   // viu a luxação, lado errado
    { estudo: { antes: { partes: '2', luxacao: 'posterior', conduta: null } }, desfecho: { partes: '2', luxacao: 'nao', conduta: 'nao_operatorio', fonte: 'staff' } },   // luxação a mais; conduta não respondida
    { estudo: { antes: { partes: null, luxacao: 'nao', conduta: 'nao_sei' } }, desfecho: { partes: '4', luxacao: 'nao', conduta: 'outra', fonte: 'tc' } },   // partes em branco; "não sei" com "outra"
    { estudo: { antes: { partes: '2', luxacao: 'nao', conduta: 'fixacao' } }, desfecho: { partes: '2', luxacao: 'nao', conduta: 'outra', fonte: 'tc' }, retirado_em: '2026-12-26T10:00:00Z' },   // "outra" fora; retirado
  ];
  cl.forEach(c => { c.desfecho.condutaDe = 'especialista'; c.desfecho_quem = 'responsavel'; });
  const rl = C.resumoAcertos(cl);
  chk('0.26b: conta de luxação: não avaliável, em branco, luxações confirmadas reconhecidas e luxação a mais',
    rl.luxacao.certo === 2 && rl.luxacao.errado === 2 && rl.luxacao.naoAvaliavel === 1 && rl.luxacao.emBranco === 0 && rl.luxacao.luxadas === 2 && rl.luxacao.luxadasVistas === 1 && rl.luxacao.luxadasNaoAvaliavel === 1 && rl.luxacao.aMais === 1, JSON.stringify(rl.luxacao));
  chk('0.26b: conta de partes e de conduta com em branco, "não sei", "outra" e retirados', rl.partes.certo === 4 && rl.partes.errado === 0 && rl.partes.emBranco === 1 && rl.conduta.certo === 2 && rl.conduta.errado === 0 && rl.conduta.naoSabia === 0 && rl.conduta.emBranco === 1 && rl.conduta.outra === 2 && rl.retirados === 1, JSON.stringify([rl.partes, rl.conduta, rl.retirados]));
  const tl = C.textoAcertos(rl);
  chk('0.26b: o texto mostra os indeterminados e as luxações que passaram', tl[0] === '5 casos (1 retirado da lista do residente, que continua na conta), 5 com o resultado marcado por você.' && tl.includes('Partes de Neer: certas em 4 de 4; em branco: 1.') && tl.includes('Luxação: certa em 2 de 5; "não avaliável": 1.')
    && tl.includes('Luxações confirmadas: reconhecidas antes em 1 de 2 (1 marcadas como "não avaliável").') && tl.includes('Luxação marcada antes, sem luxação no resultado: 1 caso.') && tl.includes('Conduta igual à do especialista: 2 de 2; não respondida: 1; conduta "outra", fora da comparação: 2.'), tl.join(' | '));
  const pl2 = C.planilhaResidentes([{ id: 3, nome: 'Bruno', ano: 'R1' }], cl.map((c, i) => Object.assign({ id: 'k' + i, residente_id: 3, criado: '2026-12-24T10:00:00Z' }, c)));
  const ln2 = pl2.split('\r\n');
  chk('0.26b: planilha marca "nao_avaliavel" e "em_branco" e leva quem retirou', ln2[1].includes(';certo;nao_avaliavel;certo;;') && ln2[3].includes(';certo;errado;em_branco;;') && ln2[4].includes(';em_branco;certo;;;') && ln2[5].includes(';2026-12-26T10:00:00Z;;'), ln2.slice(1, 6).map(l => l.slice(-60)).join(' | '));
  chk('0.26b: todas as linhas da planilha têm o número de colunas do cabeçalho', ln2.filter(Boolean).every(l => l.split(';').length === C.PLANILHA_COLUNAS.length), String(C.PLANILHA_COLUNAS.length));
  chk('0.26b: hora local no formato da planilha; texto que não é data vira nada', /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(C.horaLocal('2026-12-24T10:00:00Z')) && C.horaLocal('ontem') === null && C.horaLocal(null) === null, C.horaLocal('2026-12-24T10:00:00Z'));
  const ec2 = C.estudoCompacto({ estudo: { leituraAntes: { conduta: 'fixacao', hora: 'xx', versao: '0.26', partesSugeridas: 3 }, fotoTrocada: '2026-12-24T11:00:00Z' } });
  chk('0.26b: o resumo do estudo guarda a versão da trava, a sugestão de partes e a troca de foto; hora inválida vira nada', ec2.antes.versao === '0.26' && ec2.antes.partesSugeridas === '3' && ec2.antes.hora === null && ec2.fotoTrocada === '2026-12-24T11:00:00Z', JSON.stringify(ec2.antes));
  const ctxR = { destino: 'central', dono: 'r:5' }, agora = Date.parse('2026-12-24T10:00:40Z');
  const recs = [
    { id: 'a', fila: { destino: 'central', dono: 'r:5', pendente: true, desde: '2026-12-24T10:00:30Z' }, dados: { semIdentificacao: true } },   // espera normal do envio (10 s)
    { id: 'b', fila: { destino: 'central', dono: 'r:5', pendente: true, desde: '2026-12-24T09:59:00Z' }, dados: { semIdentificacao: true } },   // pendente há 100 s
    { id: 'c', fila: { destino: 'central', dono: 'r:5', pendente: true, desde: '2026-12-24T10:00:35Z', erro: 'rede' }, dados: { semIdentificacao: true } },   // falhou agora
    { id: 'd', fila: { destino: 'central', dono: 'r:8', pendente: true, desde: '2026-12-24T09:00:00Z' }, dados: { semIdentificacao: true } },   // de outro residente
  ];
  const sq = C.soAqui(recs, 'central', ctxR, agora);
  chk('0.26b: a faixa "só neste aparelho" ignora a espera normal do envio e o rascunho de outro residente', sq.n === 2 && sq.esperando === 1 && sq.outros === 0 && C.soAqui(recs, 'central', ctxR).n === 3, JSON.stringify(sq));
  chk('0.26b: no modo local, o rascunho de residente fica fora da conta (e da lista) de quem abre sem a sessão dele', C.soAqui(recs, 'local', null).n === 0 && C.rascunhoDeOutroResidente(recs[3], ctxR) && !C.rascunhoDeOutroResidente(recs[0], ctxR) && C.rascunhoDeOutroResidente(recs[0], null) && !C.rascunhoDeOutroResidente({ fila: { dono: 'Fulano' } }, null), '');
  chk('0.26b: o aviso dos casos fora do banco não manda o residente "sair do código de acesso"', /toque em Sair/.test(C.soAquiTexto({ n: 0, outros: 1 }, 'central', true, true)) && /código de acesso/.test(C.soAquiTexto({ n: 0, outros: 1 }, 'central', true, false)), '');
  chk('0.26b: caso retirado não sobe mais (recusa definitiva); limite de imagens tenta de novo', C.filaErro('retirado').definitivo && !C.filaErro('limite_fotos').definitivo && /limite de imagens/.test(C.filaErro('limite_fotos').texto) && !C.filaErro('aguarde').definitivo, '');
  const tem = (x, nome) => chk('0.26b tela: ' + nome, html.includes(x), x.slice(0, 90));
  tem("if ((RES.on || RES.token) && S.estudo && !S.estudo.antes && !S.estudo.legado && (!radio('antesCond') || !radio('antesCert'))) {", 'o residente não abre o resultado sem a conduta e a certeza de antes');
  tem("return readC().idade === null ? 2 : ((S.estudo && !S.estudo.antes && !S.estudo.legado && !S.estudoAlheio) ? 4 : 5);", 'caso reaberto sem a trava volta ao passo 4');
  tem("$('gCompleto').hidden = dentro;", 'o residente não vê o "Modo completo"');
  tem("if (!S.estudo || S.estudoPausa || S.estudoAlheio || S.estudo.legado || S.sample || !S.im.ap) return false;", 'o caso de outra pessoa aberto pelo responsável não trava a leitura');
  tem("((MODO === 'local' && RES.token && RES.id) ? { destino: 'central', dono: 'r:' + RES.id } : null)", 'sem rede, o caso do residente leva a marca da fila');
  tem("localStorage.setItem('uprx-res', JSON.stringify({ token: r.token, id: r.id }))", 'a sessão guardada leva o id do residente');
  tem("if (!remoto()) return idbList().then(function (l) { var ctx = filaCtx(); return l.filter(function (r) { return !C.rascunhoDeOutroResidente(r, ctx); }); });", 'no modo local, a lista esconde o rascunho de residente');
  tem("var ops = [{ acao: 'exportar', rotulo: 'Exportar e sair', principal: true }];", 'o Sair avisa dos casos que não subiram');
  tem("if (!trv) ops.push({ acao: 'apagar', rotulo: 'Apagar deste aparelho e sair' });", 'o Sair não oferece apagar o caso com a leitura travada');
  tem("if (acao === 'apagar' && !trv) {", 'o Sair não apaga o caso com a leitura travada');
  tem("limite(filaRoda().then(null, nada), 20000)", 'o Sair espera o envio por 20 s, no máximo');
  tem("$('resQuem').textContent = 'Enviando os seus casos antes de sair", 'o Sair diz na barra que está enviando');

  // revisão da 0.26: correções confirmadas
  { const rr = (dono, estudo, pend) => ({ id: 'a', fila: { destino: 'central', dono, pendente: pend !== false }, dados: { estudo } });
    chk('0.26c: rascunho de residente com a leitura travada é reconhecido', C.travadoDeResidente(rr('r:3', { leituraAntes: { conduta: 'fixacao' } })) === true, '');
    chk('0.26c: sem a leitura travada, de outra pessoa ou sem a marca, não é', C.travadoDeResidente(rr('r:3', { leituraAntes: null })) === false && C.travadoDeResidente(rr('r:3', null)) === false && C.travadoDeResidente(rr('ana', { leituraAntes: { conduta: 'fixacao' } })) === false
      && C.travadoDeResidente({ id: 'a', dados: { estudo: { leituraAntes: {} } } }) === false && C.travadoDeResidente(null) === false, ''); }
  { // o responsável abre um caso de outra pessoa sem a leitura travada: a tela do estudo tem de desenhar (era um TypeError)
    const extrai = (nome) => { const i = html.indexOf('  function ' + nome + '('); let k = html.indexOf('{', i), d = 0; for (; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}') { d--; if (d === 0) break; } } return html.slice(i, k + 1); };
    const roda = (estado, res, extra) => {
      const nos = {}, marcados = {}, desab = [], ex = extra || {};
      const $ = (id) => (nos[id] = nos[id] || { value: '', disabled: false, textContent: '', querySelector: () => (nos[id + '>legend'] = nos[id + '>legend'] || { textContent: '' }) });
      const doc = { querySelectorAll: (sel) => { const l = [{ disabled: null }, { disabled: null }]; desab.push([sel, l]); return l; } };
      new Function('S', 'RES', '$', 'setRadio', 'document', 'DADO', 'MARCADO', extrai('renderEstudo') + '\nfunction txCondutaApp() { return ""; } function guiaAtivo() { return false; } function radio(n) { return DADO[n] || null; } function casoMarcado() { return MARCADO; }\nreturn renderEstudo();')(estado, res, $, (n, v) => { marcados[n] = v; }, doc, ex.dado || {}, ex.marcado === true);
      return { nos, marcados, desab };
    };
    let r1 = null, e1 = '';
    try { r1 = roda({ estudo: { tempos: {}, antes: null, legado: false }, estudoAlheio: true }, { on: false, token: '' }); } catch (e) { e1 = e.message; }
    chk('0.26c: caso de outra pessoa sem leitura travada abre sem erro', !!r1, e1);
    chk('0.26c: nele, os campos da leitura ficam só para leitura e nada é marcado por cima', !!r1 && r1.desab.every(([, l]) => l.every(n => n.disabled === true)) && !('antesCond' in r1.marcados)
      && r1.nos.antesNota.textContent === 'Ainda não travada por quem fez o caso.' && /ainda não abriu o resultado/.test(r1.nos.antesResumo.textContent), r1 ? JSON.stringify([r1.marcados, r1.nos.antesNota.textContent]) : e1);
    let r2 = null; try { r2 = roda({ estudo: { tempos: {}, antes: null, legado: true }, estudoAlheio: true }, { on: false, token: '' }); } catch (e) { e1 = e.message; }
    chk('0.26c: caso antigo de outra pessoa (sem estudo) também abre', !!r2, e1);
    const r3 = roda({ estudo: { tempos: {}, antes: { conduta: 'fixacao', certeza: 3, hora: '2026-12-01T12:34:00.000Z' }, nivel: 'R2' }, estudoAlheio: true }, { on: false, token: '' });
    chk('0.26c: com a leitura travada, o responsável lê "de quem fez o caso", não "sua leitura"', r3.marcados.antesCond === 'fixacao' && /quem fez o caso abriu o resultado\. Não muda\.$/.test(r3.nos.antesNota.textContent) && /^Leitura de quem fez o caso, antes da sugestão: fixação, certeza 3\.$/.test(r3.nos.antesResumo.textContent), r3.nos.antesNota.textContent + ' | ' + r3.nos.antesResumo.textContent);
    const r4 = roda({ estudo: { tempos: {}, antes: null }, estudoAlheio: false }, { on: true, token: 'x', ano: 'R2' });
    chk('0.26c: no caso do próprio residente, sem trava, os campos seguem abertos', r4.desab[0][1].every(n => n.disabled === false) && r4.nos.nivel.value === 'R2' && r4.nos.nivel.disabled === true, JSON.stringify(r4.desab[0][1]));
    { const E5 = () => ({ estudo: { tempos: {}, antes: { conduta: 'fixacao', certeza: 3, hora: '2026-12-25T12:00:00.000Z' }, nivel: 'R2' }, estudoAlheio: false }), RR = { on: true, token: 'x', ano: 'R2' }, dado = { depCond: 'fixacao', depCert: '4' };
      const dep = (r) => { const l = r.desab.filter(([s]) => /depCond|depCert/.test(s)); return l.length ? l.every(([, x]) => x.every(n => n.disabled === true)) : null; };
      const a = dep(roda(E5(), RR, { dado, marcado: true })), b = dep(roda(E5(), RR, { dado, marcado: false })), c = dep(roda(E5(), RR, { dado: {}, marcado: true })), F5 = () => Object.assign(E5(), { depFechado: true });
      const r5 = roda(F5(), RR, { dado, marcado: true }), r6 = roda(F5(), RR, { dado: {}, marcado: true });
      chk('0.31: a conduta de depois só trava quando já está fechada no banco; o que acabou de ser tocado ainda pode ser corrigido', a === false && b === false && c === false && dep(r5) === true && r5.nos.depTrava.hidden === false && /não mudam mais/.test(r5.nos.depTrava.textContent), JSON.stringify([a, b, c, dep(r5), r5.nos.depTrava.textContent]));
      chk('0.31: quem marcou o próprio resultado sem ter respondido não responde mais, e lê por quê', dep(r6) === true && /só vale respondida antes/.test(r6.nos.depTrava.textContent), r6.nos.depTrava.textContent); }
  }
  tem("if (S.estudoAlheio) return S.estudoBruto || null;", 'o responsável não muda o estudo do caso de outra pessoa');
  tem("if (mexeu) { clearTimeout(saveTimer); try { localStorage.removeItem('uprx-aberto'); } catch (x) {} try { loadSample(); } catch (x) {} }", 'caso que falha ao abrir não fica pela metade na tela');
  tem("S.im[v].salva = fl ? !(fl.pendente === true && Array.isArray(fl.imgs) && fl.imgs.indexOf(v) >= 0) : meta.local !== true;", 'caso do aparelho sem a marca da fila sobe com as imagens quando é assumido');
  tem("if (!remoto()) return idbGet(id).then(function (r) { return (r && r.rec && C.rascunhoDeOutroResidente(r.rec, filaCtx())) ? { rec: null, imgs: {} } : r; });", 'no modo local, o rascunho de outro residente não abre');
  tem("else if (r && r.erro === 'sessao') return resSessaoCaiu();", 'sessão que cai na abertura do app');
  tem("if (meu) { clearTimeout(saveTimer); loadSample(); }", 'sessão que cai tira da tela o rascunho do residente');
  tem("if (!S.sample && C.rascunhoDeOutroResidente({ fila: S.fila }, { dono: 'r:' + r.id })) {", 'quem entra não leva o rascunho de outro residente');
  tem("var recusa = function () { throw { name: 'travado_sem_banco' }; };", 'caso com a leitura travada não é apagado antes de chegar ao banco');
  tem("if (!remoto()) return idbGet(id).then(null, semRec).then(function (loc) { if (preso(loc)) recusa(); return idbDel(id); });", 'sem rede, o caso travado do residente não é apagado');
  tem("(j && j.soAparelho) ? 'Caso apagado deste aparelho: ele ainda não tinha chegado ao banco.'", 'o rascunho que nunca subiu não é dito apagado do banco');
  tem("if ((IA.modo === 'servidor' && IA.banco) || dentro) $('mdTreino').hidden = false;", 'a aba Treino aparece para todos no site (0.32)');
  tem("if (RES.on && (e === 'sem_treino' || e === 'treino_tirado'))", 'sem o código do treino, o residente vê o campo do código, e não a lista (0.32)');
  tem("'/api/treino/liberar', { token: RES.token, codigo_treino: c }", 'o código do treino vai com a sessão do residente (0.32)');
  tem("return 'uprx-treino-pendentes' + (RES.on ? '-r' + RES.id : '-c-' + (IA.nome || ''));", 'a resposta do treino que não subiu fica separada por pessoa, também entre os códigos (0.32)');
  tem("window.addEventListener('online', function () { leitorTenta(); tnReenvia();", 'a resposta do treino que ficou no aparelho vai quando a internet volta (0.32)');
  tem("if (!it || TN.salvando) return Promise.resolve(false);", 'toque duplo em "Salvar e próximo" não pula radiografia (0.32)');
  tem("((/^tnt_/.test(qual) && e.target.checked) || /^tnp_[1-4]$/.test(qual))) setRadio('tnFx', 'sim');", 'no treino, "Não sei" não marca que há fratura (0.32)');
  tem("if (PN.pedido && !forca) { if (!ptFresco()) ptAbre(); return; }", 'de volta ao painel, as respostas do treino são buscadas de novo (0.32)');
  tem("function tnQuem() { return RES.on ? true : (TN.chefe ? 'chefe' : false); }", 'no treino, o residente responde onde e quantas partes, com "Não sei", e o responsável também (0.32)');
  tem("if (!l.length || !l[0].remoto) l = C.treinoOrdem(l, quem);", 'a ordem dos casos do servidor é a do servidor: blocos comuns de 20 (0.32)');
  chk('0.32 Treino: a tela do residente não diz se ele acertou', !/tn(Estado|Base|Msg|Conta)'\)\.textContent = [^;]*(acert|errou|errad)/i.test(html.slice(html.indexOf('function tnModo()'), html.indexOf("$('mdUmero').addEventListener"))), '');
  tem("'/api/painel/treino_codigo', { acao: act }", 'o responsável cria, troca e fecha o código do treino no painel (0.32)');
  tem("'/api/painel/treino_acesso', { residente:", 'o responsável libera e retira o acesso de cada residente (0.32)');
  tem("C.planilhaTreino(PT.itens.itens, IA.nome)", 'o painel baixa as respostas do treino em planilha (0.32)');
  tem("JSON.stringify(PT.itens)", 'o painel baixa as respostas no formato que o treino da IA lê (0.32)');
  tem("if (ft.v === 'ap' && 'trocada' in ft && S.estudo) S.estudo.fotoTrocada = ft.trocada;", 'desfazer a troca do AP desfaz a marca de foto trocada');
  tem("(typeof r.desfechoEm === 'string' && r.exportado < r.desfechoEm)", 'resultado marcado depois da exportação volta a pedir exportação');
  tem("if (S.doBanco) rec.doBanco = S.doBanco;", 'a cópia do aparelho guarda de quem é o caso de residente');
  tem("delete caso.imagensNuvem; delete caso.fila; delete caso.doBanco;", 'essa nota não vai para o servidor');
  tem("if (!ctx || !DB || !remoto() || FILA_RECUSADA) return Promise.resolve(0);", 'código recusado: o aparelho para de reenviar sozinho');
  tem("if (MODO === 'central' && IA.admin) pnAbre(true);", 'apagar na lista atualiza o painel');
  tem("if (S.donoBanco === 'r:' + rid) {", 'apagar o residente fecha o caso dele que estava aberto');
  tem("r.erro === 'senha_zerada' || (r.erro === 'codigo_troca' && !RES.troca)", 'código de troca pedido no primeiro acesso abre o campo do código');
  tem('id="pnAviso" role="status"', 'o aviso do código curto não interrompe o leitor de tela');
  tem('autocomplete="username"', 'o nome do residente é o usuário para o gerenciador de senhas');
  tem("'Senha errada. Se esqueceu, peça ao responsável pelo projeto para zerar a sua senha.", 'a senha errada diz o que fazer');
  tem("if (e === 'senha_fraca')", 'senha fraca tem texto');
  tem("Já existe cadastro com este nome. Se é você, toque em", 'homônimo tem saída');
  tem("Vão ao banco do projeto o seu nome, o seu ano e os casos que você salvar", 'o cadastro diz o que vai ao banco');
  tem("'/api/painel/apagar_residente', { codigo: IA.codigo, residente: rid, confirmar: true }", 'o painel apaga o residente com confirmação');
  tem("'/api/painel/ano', { codigo: IA.codigo, residente: rid, ano: ano }", 'o painel troca o ano');
  tem("D.avisos.codigoAdminCurto === true", 'o painel avisa o código de administrador curto');
  tem("'data-pn': 'resultado', 'aria-expanded': 'false'", 'o botão Resultado diz se o formulário está aberto');
  tem("['', 'Ainda não sei']", 'o resultado pode voltar a branco');
  tem("Parte = segmento desviado mais de 1 cm ou 45° (Neer)", 'o resultado define parte');
  tem("frSel('conduta', resp ? 'Conduta definitiva, na sua opinião de especialista' : 'Conduta decidida no primeiro atendimento'", 'a conduta do resultado tem momento, e a do responsável é a opinião definitiva (0.31)');
  tem("resp && atual.conduta && atual.condutaDe !== 'especialista' ? null : atual.conduta || cs", 'a conduta do especialista não vem preenchida com a do primeiro atendimento (0.31)');
  tem("cego = pode && !meu && !c.respostas_vistas_em", 'as respostas ficam fechadas até o responsável marcar a dele (0.31)');
  tem("pnMarcaViu(c).then(function (ok) { if (ok) {", 'a comparação só abre depois de o servidor anotar que as respostas foram vistas (0.31)');
  tem("abreResultado(row, b, pnMeu(c) ? c.desfecho : null, c.estudo", 'o formulário do responsável abre em branco quando só o residente marcou (0.31)');
  tem("C.planilhaComparacao(PN.dados.residentes, casos)", 'o painel baixa a comparação residente, app e especialista (0.31)');
  tem("exporta === true ? { id: id, exportar: true } : { id: id }", 'a cópia para o HD não conta como o responsável ter visto as respostas (0.31)');
  tem("var cs = (!resp && est && C.CONDUTAS_FEITAS.indexOf(est.condutaServico) >= 0) ? est.condutaServico : null", 'a conduta do caso preenche a do resultado');
  tem("podeRes = !r.soAqui && travado && !doResp;", 'Resultado só depois da trava e sem a marca do responsável');
  tem("['dono', 'residente', 'anoNoCaso', 'estudo', 'desfecho', 'desfechoQuem', 'desfechoEm', 'desfechoTrocas']", 'a exportação leva o residente e o resultado');
  tem("p === 4 ? (volta2 ? 'Conferir com o app' : 'Ver resultado')", 'o botão do passo 4 cabe numa linha');
  tem("if (location.hash === '#treino') go('treino');", '#treino abre para todos; sem entrar, a tela explica como (0.32)');
  tem("if (saveAgain) { saveAgain = false; soAquiAtualiza(); return saveNow(); }", 'a faixa "só neste aparelho" se atualiza também quando a gravação seguinte não acha mudança');
  tem("pode ? el('button', { 'class': 'btn small toque', type: 'button', 'data-pn': 'resultado'", 'no painel, o Resultado só aparece depois da resposta do residente travada');
}

// B6. opções equivalentes fora do verde
  const NOTA_VERDE = 'a primeira é a que a evidência apoia';
  const vinh = [['V03a 72 anos, 85° e 60% (alerta)', cx({ nsa: 85, translPct: 60, pfAng: 15 }, { partes: '2' }, { idade: 72 }), 'alerta'],
    ['70 anos, TM de 7,6 mm (limítrofe)', cx({ nsa: 135, translPct: 10, pfAng: 15, gtMm: 7.6 }, { partes: '2', fx_tm: true }, { idade: 70 }), 'limitrofe'],
    ['74 anos, 4 partes (decisão compartilhada)', cx({ nsa: 125, translPct: 30, pfAng: 15 }, { partes: '4' }, { idade: 74 }), 'decisao_compartilhada'],
    ['62 anos, 112° (varo relevante)', cx({ nsa: 112, translPct: 30, pfAng: 15 }, { partes: '2' }, { idade: 62 }), 'varo_relevante'],
    ['75 anos, translação de 120% (exceção)', cx({ nsa: 135, translPct: 120, pfAng: 15 }, { partes: '2' }, { idade: 75 }), 'excecao_cirurgia'],
    ['45 anos com desvio (discutir cirurgia)', cx({ nsa: 112, translPct: 55, pfAng: 15 }, { partes: '2' }, { idade: 45 }), 'discutir_cirurgia']];
  for (const [nome, r, est] of vinh) {
    const nota = C.opcoesNota(r);
    chk('0.23 B6: ' + nome + ' -> opções equivalentes, sem "a primeira é a que a evidência apoia"', r.estado === est && C.opcoesConduta(r).length > 0 && !nota.includes(NOTA_VERDE) && nota.includes('equivalentes'), r.estado + ' | ' + nota);
  }
  chk('0.27 (V03a): no alerta de 83,7% a reversa aparece na lista em 3 partes, e não em 2 partes (não foi testada em 2 partes)', !op(vinh[0][1]).includes('reversa') && op(cx({ nsa: 85, translPct: 60, pfAng: 15 }, { partes: '3' }, { idade: 72 })).includes('reversa'), op(vinh[0][1]));
  x = cx({ nsa: 130, translPct: 20, pfAng: 15 }, { partes: '2' }, { idade: 74 });
  chk('0.23 B6: na caixa verde, a frase "a primeira é a que a evidência apoia" continua', C.opcoesNota(x).includes(NOTA_VERDE), C.opcoesNota(x));
  chk('0.23 B6: sem lista (urgência ou dado faltando) a nota explica', C.opcoesNota(cx(BASE, { lux: 'anterior' }, { idade: 70 })).startsWith('Urgência') && C.opcoesNota(cx({}, {}, { idade: 70 })).includes('faltar'), 'ok');
  // B7. head-split: TC antes de decidir
  x = cx(BASE, { headsplit: 'suspeita', partes: '3' }, { idade: 55 });   // V08a
  chk('0.23 B7 (V08a): 55 anos, head-split suspeito -> "Peça TC antes de decidir", sem lista de opções', x.estado === 'tc_antes' && x.level === 'warn' && x.fired.includes('R03') && C.opcoesConduta(x).length === 0 && C.SEM_SUGESTAO.includes('tc_antes'), diz(x));
  x = cx(BASE, { headsplit: 'suspeita', partes: '4' }, { idade: 78, demanda: 'baixa' });   // V08b
  chk('0.23 B7 (V08b): 78 anos, head-split -> TC antes de decidir', x.estado === 'tc_antes', diz(x));
  { let verde = 0; for (const idade of [30, 59, 60, 62, 70, 90]) for (const m of [BASE, { nsa: 135, translPct: 5, pfAng: 10 }, {}]) for (const partes of [null, '1', '4']) { if (cx(m, { headsplit: 'suspeita', partes }, { idade }).level === 'ok') verde++; }
    chk('0.23 B7: head-split suspeito nunca sai verde', verde === 0, verde); }
  x = cx(BASE, { headsplit: 'suspeita', lux: 'posterior' }, { idade: 60 });
  chk('0.23 B7: com fratura-luxação, a urgência vem antes da TC', x.estado === 'urgente', diz(x));
}
// --- 0.22: passo a passo (texto da interface; o comportamento foi conferido no navegador)
{
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const fn = (nome, n) => { const i = ui.indexOf('function ' + nome + '('); return i < 0 ? '' : ui.slice(i, i + (n || 3000)); };
  chk('guia: quatro passos (0.29), com "Passo N de 4", Voltar e Continuar de 52 px', html.includes('id="gPasso"') && ui.includes("'Passo ' + G_NUM[p] + ' de 4'") && ui.includes('G_NUM = { 1: 1, 2: 2, 4: 3, 5: 4 }') && html.includes('id="gVoltar"') && html.includes('id="gContinuar"') && /\.btn\.g-grande\{min-height:52px/.test(html), '');
  chk('guia: é o padrão, e "Modo completo" volta às abas (guardado em uprx-modo)', ui.includes("GUIA.on = localStorage.getItem('uprx-modo') !== 'completo'") && html.includes('id="gCompleto"') && html.includes('id="gVoltaGuia"'), '');
  chk('guia: #treino e a lista de casos continuam fora do passo a passo', fn('guiaAtivo', 200).includes("t !== 'treino' && t !== 'casos'"), 'guiaAtivo');
  chk('guia: refresh e go atualizam o passo a passo', fn('refresh', 600).includes('renderGuia()') && fn('go', 2000).includes('renderGuia()'), '');
  chk('guia passo 1: abre com Fotografar AP e Escolher imagem; o exemplo virou link', html.includes('id="gCamAP"') && html.includes('id="gPickAP"') && html.includes('id="gExemplo"') && html.indexOf('id="gCamAP"') < html.indexOf('id="gExemplo"'), '');
  chk('guia passo 1: continuar exige só o AP e a declaração (0.29: a posição do braço foi para o paciente, e só é pedida se houver medida)', /if \(!fotoReal\('ap'\)\)[\s\S]{0,260}if \(!\$\('semId'\)\.checked\)/.test(fn('guiaFalta')) && fn('guiaFalta').includes("if (rotNaTela() && !radio('rot'))"), '');
  chk('privacidade: a frase falsa saiu e o texto diz quando a imagem vai para o servidor (Cloudflare)', !html.includes('não é enviada') && html.includes('servidor do projeto (Cloudflare)') && fn('renderG1').includes('servidor do projeto (Cloudflare)'), '');
  chk('guia passo 2: o app lê sozinho todas as fotos ainda não lidas, depois da declaração, uma vez por foto', fn('renderGuia').includes('if (p === 2 || (p === 1 && algum && LT.sess && LT.sess.fora)) leTudoSePuder();') && fn('leTudoSePuder', 700).includes('!podeLerSemDeclarar()') && fn('leTudoSePuder', 700).includes('GUIA.iaTentada[v] !== S.im[v]') && fn('leTudo', 500).includes('!podeLerSemDeclarar()) return Promise.resolve();'), '');
  chk('guia passo 2: sem a leitura automática o app diz por quê e a resposta é da pessoa (nada inventado)', fn('renderLeitura', 12000).includes('A leitura automática está desligada neste servidor: a resposta é sua.') && !ui.includes('Local da fratura não respondido.'), '');
  chk('guia passo 2: os pontos são opcionais ("Marcar os pontos do AP para medir (opcional)"), um por vez e sem os cantos', html.includes('id="gMarcar"') && ui.includes("' para medir (opcional)'") && !fn('faltaLeitura', 500).includes('S.pts') && fn('proxGuia', 300).includes("corKey(id) !== 'quadro'"), '');
  chk('guia passo 2: o código de acesso fica no próprio passo e o caso reabre no mesmo passo', html.includes('id="gCod"') && ui.includes("sessionStorage.setItem('uprx-guia-passo', String(GUIA.passo))"), '');
  chk('guia passo 1: tirar ou trocar a foto do perfil desmarca o perfil, e a trava de falta de perfil continua valendo', fn('esvaziaVista', 500).includes('$(G_CAIXA[v]).checked = !!S.im[v];') && C.evaluate({ m: {}, f: { partes: '2', lux: 'nao', headsplit: 'nao', fx_cc: true, fratura: 'sim', v_ap: true, v_y: false, v_ax: false }, c: { idade: 70 }, T: C.T }).estado === 'falta_luxacao', C.evaluate({ m: {}, f: { partes: '2', lux: 'nao', headsplit: 'nao', fx_cc: true, fratura: 'sim', v_ap: true, v_y: false, v_ax: false }, c: { idade: 70 }, T: C.T }).estado);
  chk('guia passo 3: luxação e head-split no passo, gravados nos campos originais (lux e hs)', html.includes('name="gLux"') && html.includes('name="gHs"') && ui.includes("espelhoRadio('gLux', 'lux'); espelhoRadio('gHs', 'hs');"), '');
  chk('0.28, guia passo 4: a cognição saiu de "Mais dados" e fica na tela, depois da comorbidade (sem ela a lista não tem papéis)', html.indexOf('name="comorb"') > 0 && html.indexOf('name="comorb"') < html.indexOf('name="cog"') && html.indexOf('name="cog"') < html.indexOf('id="gMais"') && html.includes('id="reservaNota"') && ui.includes("rv.faltam.join(', ')"), '');
  chk('guia passo 5: onde está, Neer, conduta da literatura (opcoesConduta), alertas, detalhes recolhidos e "A decisão é sua."', html.includes('id="gOnde"') && html.includes('id="gNeer"') && fn('renderG5', 18000).includes('C.opcoesConduta(res)') && html.includes('id="gAlertas"') && html.includes('id="gDetalhes"') && html.includes('A decisão é sua.</p>'), '');
  chk('rótulo velho "Rascunho 0.9" saiu', !html.includes('Rascunho 0.9'), '');
  chk('caixa: falta da translação e varo não excluído aparecem como "Sem sugestão"; limítrofe como "Sugestão com ressalva"', (ui.match(/res\.estado === 'falta_translacao'/g) || []).length === 1 && ui.includes('/^(falta_|nao_bate|varo_nao|tc_antes|sem_|suspeita_)/') && ui.includes("'Sugestão com ressalva'"), '');
  chk('fila: a recusa do servidor sem a declaração é definitiva e tem texto', /definitivos: \[[^\]]*'sem_declaracao'/.test(html) && html.includes("sem_declaracao: 'o servidor só aceita o caso com a declaração") && C.filaErro('sem_declaracao').definitivo === true, JSON.stringify(C.filaErro('sem_declaracao')));
  chk('acessibilidade: botões do passo a passo com 44 px ou mais', /\.g-link\{[^}]*min-height:44px/.test(html) && /\.btn\.g-grande\{min-height:52px/.test(html), '');
  // 0.23: passo 2 refeito (pontos -> caixa do traço -> Neer), um só avanço na marcação manual, "Responder Neer" no resultado
  chk('0.30 passo 2: a única resposta obrigatória é se há fratura, e "Não sei" vale; 0.32: onde e partes pedem resposta de todos antes da correção, e nas duas "Não sei" vale', fn('faltaLeitura', 120).includes("return readF().fratura ? [] : ['se há fratura'];") && ['gfx_sim', 'gfx_nao', 'gfx_ns'].every(k => html.includes('id="' + k + '"')) && /Onde está o traço\?/.test(html) && /Quantas partes, pela classificação de Neer\?/.test(html) && /Há luxação\? \(se souber\)/.test(html) && html.includes('id="gfx_on"') && html.includes('id="gpt_x"')
    && fn('faltaAntes', 600).includes("if (!iaCalada() || f.fratura !== 'sim') return o;") && fn('faltaAntes', 600).includes('!GUIA.semOnde') && fn('faltaAntes', 600).includes('!GUIA.semPartes') && !html.includes('>Onde está a fratura? Marque todos os traços<'), '');
  chk('0.30 passo 2: sem a resposta (ou a leitura do app para confirmar), o Continuar fica bloqueado', fn('guiaFalta', 2000).includes("if (!faltaLeitura().length || paraConfirmar()) return '';"), '');
  /* 0.31: responder antes, comparar, decidir */
  chk('0.31 passo 2: no passo a passo a leitura do app fica calada para todos até a resposta travar, e a trava não preenche mais o caso de quem respondeu', fn('iaCalada', 200).includes('GUIA.on)') && fn('travaPrevia', 1800).includes('preencheIA(C.iaL1Guardado(S.ia[v]), true)') && !fn('travaPrevia', 1800).includes("setRadio('fxr', null)"), '');
  chk('0.31 passo 2: a comparação mostra sempre a resposta travada, e nunca diz "certo", "errado" ou "correção"', fn('renderCompara', 3500).includes('C.comparaLeitura(P, L)') && !/certo|errad|corre[cç]/i.test(ui.slice(ui.indexOf('var CMP_ITEM = {'), ui.indexOf('function renderCompara('))), '');
  chk('0.31 passo 2: a decisão é um toque só, com dois botões iguais, e só enquanto o caso ainda está com a resposta travada', html.includes('g-meio" type="button" id="gMantem"') && html.includes('g-meio" type="button" id="gAceita"') && fn('pendente', 300).includes('E.antes || E.escolha || S.estudoAlheio || IA.rodando') && fn('pendente', 300).includes('casoEhPrevia()'), '');
  chk('0.31 passo 2: mudar para a do app só acrescenta região, e contra "fratura" o máximo é a dúvida', fn('alvoDoApp', 700).includes("L.fratura === 'nao' ? 'duvida' : 'sim'") && fn('alvoDoApp', 700).includes('semHs(P.tracos).concat('), '');
  chk('0.32 passo 2: ninguém vê a leitura do app sem responder antes (a saída da 0.31 não existe mais); onde e partes na tela desde o começo', !html.includes('gPula') && !ui.includes('pulou: true, vistas') && ui.includes("$('gOndeBox').hidden = cal ? fx === 'nao' || fx === 'duvida'") && ui.includes("cal ? fx !== 'nao' && fx !== 'duvida'"), '');
  { /* 0.32: a sugestão de Neer pelas regiões: nunca preenche o caso nem pede decisão */
    const s = (tracos, fratura, partes) => { const f = C.neerSugerido({ fratura: fratura || 'sim', tracos, partes: partes || null }); return f ? f.join('-') : null; };
    chk('0.32 Neer: um traço dá 1 ou 2 partes; colo e uma tuberosidade, 2 ou 3; colo e as duas, 3 ou 4; sem região, em dúvida ou com as partes lidas, nada', s(['cc']) === '1-2' && s(['tm']) === '1-2' && s(['cc', 'tm']) === '2-3' && s(['ca', 'tme']) === '2-3' && s(['cc', 'tm', 'tme']) === '3-4' && s([]) === null && s(['cc'], 'duvida') === null && s(['cc'], 'nao') === null && s(['cc'], 'sim', '2') === null, '');
    const ia = { ap: { motor: 'aparelho', fratura: 'sim', nota: 0.97, regioes: [{ traco: 'cc', x1: 1, y1: 1, x2: 90, y2: 90, confianca: 0.9 }, { traco: 'tm', x1: 1, y1: 1, x2: 90, y2: 90, confianca: 0.9 }] } }, L = C.iaLeitura(ia);
    const P = p => Object.assign({ fratura: 'sim', tracos: ['cc', 'tm'], vistas: ['ap'], hora: '2026-12-25T10:00:00.000Z' }, p), sel = p => { const c = C.comparaLeitura(P(p), L); return c && c.itens.filter(x => x.id === 'partes').map(x => x.selo + ':' + x.pede)[0]; };
    chk('0.32 Neer: a sugestão entra na comparação com o selo dela, sem pedir decisão', L.partes === null && String(L.partesFaixa) === '2,3' && sel({ partes: '3' }) === 'na_faixa:false' && sel({ partes: '1' }) === 'fora_da_faixa:false' && sel({ partesNaoSabe: true }) === 'nao_sabia:false', [String(L.partesFaixa), sel({ partes: '3' }), sel({ partes: '1' })].join(' | '));
    { const N = P({ fratura: 'nao', tracos: [], partes: null }), M = Object.assign({}, L, { fratura: 'nao', tracos: [], partes: null, partesFaixa: null }), t = C.notasComparacao(C.comparaLeitura(N, M), N, M, { sens: 0.91 }).join(' ');
      chk('0.32 os dois não viram fratura: a frase diz que isso não a exclui e quanto o app deixa passar', /não a exclui: o app deixa passar 9 de cada 100/.test(t) && /nova incidência ou TC/.test(t), t); }
    chk('0.32 Neer: a frase diz que é sugestão e que o desvio decide', C.notasComparacao(C.comparaLeitura(P({ partes: '1' }), L), P({ partes: '1' }), L, null).some(x => /só sugere/.test(x) && /1 cm ou 45°/.test(x)), '');
    chk('0.32 Neer: quem não viu, ou não sabia, também vê a sugestão do app, sem ter de decidir por ela', sel({ fratura: 'nao', tracos: [] }) === 'diferente:false' && sel({ fratura: 'duvida', tracos: [] }) === 'nao_sabia:false', [sel({ fratura: 'nao', tracos: [] }), sel({ fratura: 'duvida', tracos: [] })].join());
    { /* o crédito do app nas partes */
      const h = '2026-12-25T10:0', dd = (antes, depois, versao) => ({ estudo: { leituraAntes: Object.assign({ iaOculta: true, versao: versao || '0.32', hora: h + '2:00.000Z' }, antes), leituraDepois: Object.assign({ viu: true, hora: h + '2:00.000Z' }, depois) }, achados: {}, sugestaoIA: { ap: Object.assign({ quando: h + '0:00.000Z' }, ia.ap) } });
      const des = p => ({ fratura: 'sim', tracos: ['cc', 'tm'], partes: p, fonte: 'tc' }), k = (d, p) => { const e = C.estudoCompacto(d), c = C.comparaCaso(e, des(p)).itens.partes, l = C.linhasComparacao(e, des(p)).filter(x => x.item === 'partes')[0]; return [c.acertoApp, c.efeito, l && l.decisao].join('|'); };
      const nsei = { fratura: 'sim', tracos: ['cc', 'tm'], partesNaoSabe: true };
      const r1 = k(dd(nsei, { fratura: 'sim', tracos: ['cc', 'tm'], partes: '2' }), '3'), r2 = k(dd(nsei, { fratura: 'sim', tracos: ['cc', 'tm'], partes: '3' }), '3'), r3 = k(dd(nsei, nsei), '3'), r4 = k(dd(nsei, { fratura: 'sim', tracos: ['cc', 'tm'], partes: '3' }, '0.31'), '3');
      chk('0.32 estudo: com a resposta certa dentro da sugestão, quem escolheu a outra foi a pessoa: o app não "induziu ao erro"', r1.startsWith('sugestao_certa|errou_sozinho|') && r2.startsWith('sugestao_certa|ajudou|'), r1 + ' ; ' + r2);
      chk('0.32 estudo: sem nada a decidir, a planilha não diz "manteve a sua" nas partes', /nada a decidir$/.test(r3), r3);
      chk('0.32 estudo: caso respondido antes da 0.32 não recebe a sugestão que a tela não mostrou', r4.startsWith('nao_le|acertou_sozinho|'), r4);
    }
    const a = C.acertoApp({ fratura: 'sim', motor: 'aparelho', tracos: ['cc', 'tm'], partesFaixa: ['2', '3'] }, null, { fratura: 'sim', partes: '3', fonte: 'tc' }), b = C.acertoApp({ fratura: 'sim', motor: 'aparelho', tracos: ['cc', 'tm'], partesFaixa: ['2', '3'] }, null, { fratura: 'sim', partes: '4', fonte: 'tc' }), v = C.acertoApp({ fratura: 'sim', motor: 'aparelho', tracos: ['cc'] }, null, { fratura: 'sim', partes: '3', fonte: 'tc' });
    chk('0.32 Neer: contra o resultado, a sugestão não vira acerto nem erro do app; caso antigo, sem sugestão, continua "não lê"', a.partes === 'sugestao_certa' && b.partes === 'sugestao_errada' && v.partes === 'nao_le', [a.partes, b.partes, v.partes].join());
  }
  chk('0.31 estudo: a resposta de depois do app é gravada junto com a trava, e a conduta do app quando a lista aparece', fn('travaAntes', 5000).includes('S.estudo.depois = {') && ui.includes('leituraDepois: E.depois || undefined') && ui.includes('congelaEstrato(est); congelaConduta(res);') && html.includes('name="depCond"'), '');
  { const ac = { sens: .906, espec: .7, cc: .681, tm: .44 }, L = (o) => Object.assign({ fratura: 'sim', tracos: [], partes: null, lux: null, headsplit: null, motor: 'aparelho', vistas: ['ap'] }, o), P = (o) => Object.assign({ fratura: 'sim', tracos: [], partes: null, luxacao: null, headSplit: null, vistas: ['ap'] }, o);
    const nt = (p, l) => C.notasComparacao(C.comparaLeitura(p, l), p, l, ac).join(' ');
    chk('0.31 notas: o app não viu e a pessoa viu: diz quanto ele deixa passar e que a fratura fica', /deixa passar 9 de cada 100/.test(nt(P({ tracos: ['cc'] }), L({ fratura: 'nao' }))) && /a fratura fica/.test(nt(P({ tracos: ['cc'] }), L({ fratura: 'nao' }))), nt(P({ tracos: ['cc'] }), L({ fratura: 'nao' })));
    chk('0.31 notas: a pessoa não viu e o app viu: diz o alarme falso', /30 de cada 100 ombros sem fratura/.test(nt(P({ fratura: 'nao' }), L({ tracos: ['cc'] }))), nt(P({ fratura: 'nao' }), L({ tracos: ['cc'] })));
    chk('0.31 notas: região que só a pessoa marcou: o silêncio do app não tira', /tuberosidade maior, e isso não quer dizer que não haja: ele deixa passar 56 de cada 100\. A sua resposta fica/.test(nt(P({ tracos: ['cc', 'tm'] }), L({ tracos: ['cc'] }))), nt(P({ tracos: ['cc', 'tm'] }), L({ tracos: ['cc'] })));
    chk('0.31 notas: iguais não é confirmação', /^Igual não é confirmação/.test(nt(P({ tracos: ['cc'], partes: '2' }), L({ tracos: ['cc'] }))), nt(P({ tracos: ['cc'], partes: '2' }), L({ tracos: ['cc'] })));
    const g = (l) => C.degrausDe(l.map(([id, papel, depende]) => ({ id, papel, depende }))).join(' | ');
    chk('0.31 degraus: uma mais apoiada, alternativa, caso escolhido e evitar', g([['naoop', 'P'], ['fix', 'A'], ['reversa', 'D'], ['hemi', 'E']]) === 'Mais apoiada | Alternativa | Só em caso escolhido | Evitar', g([['naoop', 'P'], ['fix', 'A'], ['reversa', 'D'], ['hemi', 'E']]));
    chk('0.31 degraus: duas alternativas sem padrão aparecem empatadas; sem P nem A nenhuma é a mais apoiada', g([['naoop', 'A'], ['reversa', 'A'], ['fix', 'D', true]]) === 'Mais apoiada, empatada | Mais apoiada, empatada | Depende de medir' && g([['naoop', 'D'], ['fix', 'E']]) === 'Só em caso escolhido | Evitar', g([['naoop', 'A'], ['reversa', 'A'], ['fix', 'D', true]]));
    chk('0.31 literatura: a fixação do tubérculo no paciente frágil não é mais dita "evitada por consenso" (o Neer Circle só teve consenso na fratura-luxação de 4 partes)', !html.includes('evitada por consenso') && html.includes('só houve consenso na fratura-luxação de 4 partes'), ''); }
  chk('0.23 C8: no passo a passo, os cantos do filme (AP, perfil e axilar) saem da sequência de pontos', fn('nextPending', 600).includes("corKey(q) !== 'quadro'"), '');
  chk('0.30 passo 2: "Concordo, continuar" só preenche o que está em branco, luxação e head-split só entram com esse toque, e "não vejo" exige todas as fotos lidas', fn('paraConfirmar', 1500).includes('if (!f.lux && L.lux) p.lux = L.lux;') && fn('paraConfirmar', 1500).includes('iaCalada()') && fn('paraConfirmar', 1500).includes("L.fratura === 'nao' && porLer().length") && ui.includes('var pc = paraConfirmar(); if (pc) poeLeitura(pc);') && (ui.match(/poeLeitura\(/g) || []).length === 7, (ui.match(/poeLeitura\(/g) || []).length);
  chk('0.32 Treino com internet lenta: a radiografia tem altura fixa e o que foi salvo durante a recarga continua contado', /\.tnvisor:not\(\.amplo\)\{position:sticky;[^}]*height:42svh/.test(html) && ui.includes('x.salvoEm >= pediu') && ui.includes('pend[c.codigo] || salvas[c.codigo] || resp[c.codigo]'), '');
  chk('0.23 C9: no resultado, "Mudar a leitura" volta ao passo 2 e de lá direto ao resultado', html.includes('id="gNeerIr"') && ui.includes("$('gNeerIr').addEventListener('click', function () { GUIA.voltaRes = true; GUIA.muda = !!previaViva(); guiaVai(2); vaiPerguntas(); });") && ui.includes('guiaVai(GUIA.voltaRes || GUIA.depoisVai === 5 ? 5 : 4);') && ui.includes("'Voltar ao resultado'"), '');
  chk('0.29 residente: a leitura do app fica calada até a leitura dele travar, em qualquer tela: o app só guarda, sem pôr caixa, ponto, linha ou texto no caso',
    /!S\.estudo\.antes/.test(fn('iaCalada', 400)) && !fn('iaCalada', 260).split('\n')[0].includes('guiaAtivo') && /iaCalada\(\)/.test(fn('soGuardaIA', 500)) && fn('aplicaIA', 2500).includes('soGuardaIA()') && ui.includes('if (cal && Object.keys(S.ia).length) { revelaIA(); return true; }'), '');
  chk('0.23 B6 (tela): a nota da lista vem de C.opcoesNota', fn('renderG5', 18000).includes('C.opcoesNota(res, ops, est)') && !fn('renderG5', 18000).includes("'Em ordem: a primeira"), '');
  chk('0.23 D: alerta vascular e "Por que o alerta" dentro da caixa-resumo, antes das opções', fn('renderG5', 18000).includes("el('span', { 'class': 'g-vasc', text: res.vascular })") && fn('renderG5', 18000).includes("'Por que o alerta:'") && ui.includes("['vasc', 'Alerta vascular']"), '');
  chk('0.23 D: bandeiras vermelhas na tela do paciente (0.29), antes do resultado; sem o rótulo falso "Opcionais"', html.indexOf('id="gBandeiras"') > html.indexOf('id="gpPac"') && html.indexOf('id="gBandeiras"') < html.indexOf('id="p-resultado"') && !ui.includes("'Opcionais."), '');
  chk('caixas: uma cor por traço; no passo a passo, sem texto em cima da radiografia (0.29: o nome fica na legenda)', ui.includes("REGCORES = { cc: '#ff6b5e', tm: '#ffc857'") && fn('paintReg', 1100).includes("gu ? null : regNome(r.t)") && fn('legenda', 500).includes('regNome(r.t)') && fn('label', 300).includes('guiaAtivo() && !S.sample'), '');
}
// --- 0.21: ângulo com sinal, checagem do círculo, escala, dobradiça em dois componentes e resolução no osso (AC-2, PT-1, PT-faltou-1 e 2, FOTO-faltou-2)
{
  const linha = (m, k, f) => C.interpret(m, C.T, f || {}).find(x => x.key === k);
  const troca = (p, a, b) => { const o = Object.assign({}, p); o[a] = p[b]; o[b] = p[a]; return o; };
  const inverte = (p) => troca(troca(troca(troca(p, 'P1', 'X1'), 'P2', 'X4'), 'X2', 'X2'), 'X3', 'X3');   // diáfise marcada de cabeça para baixo: X1 e X4 acima de P1 e P2
  const cx = (m, f, c) => C.evaluate({ m, f: Object.assign({ v_ap: true, v_y: true, v_ax: false, lux: 'nao', headsplit: 'nao', fx_tm: false, partes: '1' }, f), c: Object.assign({ idade: null }, c) });
  for (const mir of [false, true]) {
    const lado = mir ? ' (esquerdo)' : ' (direito)';
    for (const th of [185, 190, 200]) {
      const v = C.computeMeasures(buildAP(th, mir), {});
      chk('ângulo com sinal: valgo construído de ' + th + '°' + lado, near(v.nsa, th, 0.01) && !v.nsaAviso, C.has(v.nsa) ? v.nsa.toFixed(2) : String(v.nsaAviso));
    }
    const v185 = C.computeMeasures(buildAP(185, mir), {}), e185 = cx(v185, { partes: '3' }, { idade: 70 });
    chk('valgo de 185° aos 70 anos atinge o desvio grave do DelPhi' + lado, e185.estado === 'alerta' && e185.items.find(i => i.id === 'R09').text.includes('atingem esse desvio') && !e185.items.find(i => i.id === 'R09').text.includes('não atingem'), e185.estado);
    chk('valgo de 185°: a linha diz 50° de valgo em relação a 135° e explica a mudança' + lado, linha(v185, 'nsa').note.includes('50° de valgo em relação a 135°') && linha(v185, 'nsa').note.includes('aparecia como 175°'), linha(v185, 'nsa').note);
    const v95 = C.computeMeasures(buildAP(95, mir), {});
    chk('varo de 95°: 40° de varo em relação a 135°' + lado, linha(v95, 'nsa').note.includes('40° de varo em relação a 135°') && !linha(v95, 'nsa').note.includes('aparecia'), linha(v95, 'nsa').note);
    const base = buildAP(135, mir), tp = C.computeMeasures(troca(base, 'P1', 'P2'), {});
    chk('P1 e P2 trocados não viram valgo falso: sem ângulo, "confira os pontos"' + lado, tp.nsa === undefined && tp.nsaAviso === 'trocados' && linha(tp, 'nsa').value === '—' && linha(tp, 'nsa').status === 'warn' && linha(tp, 'nsa').note.startsWith('confira os pontos') && cx(tp, {}, { idade: 70 }).fired.includes('R46'), String(tp.nsa) + ' ' + tp.nsaAviso);
    const th1 = C.computeMeasures(troca(base, 'H1', 'H2'), {});
    chk('H1 e H2 trocados: sem ângulo, "confira os pontos"' + lado, th1.nsa === undefined && th1.nsaAviso === 'trocados', String(th1.nsa) + ' ' + th1.nsaAviso);
    const ti = C.computeMeasures(inverte(base), {});
    chk('eixo invertido (X acima de P) não vira varo falso de 45°' + lado, ti.nsa === undefined && ti.nsaAviso === 'eixo' && linha(ti, 'nsa').note.includes('eixo da diáfise parece invertido'), String(ti.nsa) + ' ' + ti.nsaAviso);
    const t2 = C.computeMeasures(inverte(troca(base, 'P1', 'P2')), {}), t60 = C.computeMeasures(inverte(troca(buildAP(60, mir), 'P1', 'P2')), {});
    chk('os dois erros juntos (trocados e invertido) também não medem, nem em varo de 60°' + lado, t2.nsa === undefined && !!t2.nsaAviso && t60.nsa === undefined && !!t60.nsaAviso, t2.nsaAviso + ' / ' + t60.nsaAviso);
    // círculo da cabeça: H3 raso estica o raio e encolhe os milímetros
    const raso = Object.assign(buildAP(135, mir, 20), { T1: { x: 300, y: 300 }, T2: { x: 300, y: 380 } }), bom = Object.assign(buildAP(135, mir, 100), { T1: { x: 300, y: 300 }, T2: { x: 300, y: 380 } });
    const mr = C.computeMeasures(raso, { headDiameterMm: 46 }), mb = C.computeMeasures(bom, { headDiameterMm: 46 });
    chk('círculo: H3 com flecha de 100 px passa na checagem' + lado, !mb.escalaAviso && near(mb.escalaRazao, 2.11, 0.01) && near(mb.gtMm, 12.4, 0.1) && linha(mb, 'escala').status === 'ok', mb.escalaRazao.toFixed(2) + ' ' + mb.gtMm.toFixed(1) + ' mm');
    chk('círculo: H3 raso (flecha de 20 px) acende "confira H1 a H3"' + lado, mr.escalaAviso === true && near(mr.escalaRazao, 7.14, 0.01) && near(mr.gtMm, 3.7, 0.1) && linha(mr, 'escala').note.startsWith('confira H1 a H3: a escala parece errada') && linha(mr, 'gt').status === 'warn' && linha(mr, 'gt').note.includes('milímetros não confiáveis'), mr.escalaRazao.toFixed(2) + ' | ' + linha(mr, 'gt').note);
    const er = cx(mr, { fx_tm: true }, { idade: 70 }), eb = cx(mb, { fx_tm: true }, { idade: 70 });
    chk('círculo em dúvida: a tuberosidade de 3,7 mm não tranquiliza nem entra nas regras' + lado, er.estado === 'sem_escala' && er.level === 'na' && er.fired.includes('R44') && !er.fired.includes('R07c') && !er.fired.includes('R06') && eb.fired.includes('R06') && !eb.fired.includes('R44'), er.estado + ' / ' + eb.estado);
  }
  const semEixo = C.computeMeasures({ H1: { x: 400, y: 400 }, H2: { x: 440, y: 400 }, H3: { x: 420, y: 398 } }, {});
  chk('círculo: sem a diáfise, a corda H1-H2 curta já acende o aviso', semEixo.escalaAviso === true && semEixo.escalaCorda < 0.75 && semEixo.escalaRazao === undefined, semEixo.escalaCorda.toFixed(2));
  const exemplo = C.computeMeasures(C.SAMPLE_PTS, { headDiameterMm: 46 });
  chk('círculo: o desenho de exemplo passa (razão ~2,02)', !exemplo.escalaAviso && near(exemplo.escalaRazao, 2.02, 0.02) && !exemplo.nsaAviso, exemplo.escalaRazao.toFixed(2));
  chk('St. Gallen: com a escala em dúvida, o desvio da tuberosidade conta como não medido', (C.sga2019({ dti: 1.2, gtMm: 6, escalaAviso: true }, { lux: 'nao', headsplit: 'nao', partes: '3', impac: 'valgo' }, { idade: 68, demanda: 'alta', indep: 'independente' }).falta || []).join() === 'desvio da tuberosidade', 'ok');

  // escala: medida no visor > presumida pelo sexo > 46 mm dos casos antigos
  const eF = C.escala({ origem: 'sexo', sexo: 'F' }), eM = C.escala({ origem: 'sexo', sexo: 'M' }), e0 = C.escala({ origem: 'sexo', sexo: null });
  chk('escala: 45 mm (feminino) e 52 mm (masculino), faixa de ±5', eF.diametroMm === 45 && eF.tolMm === 5 && eM.diametroMm === 52 && eM.tolMm === 5 && eF.origem === 'presumido_sexo', eF.diametroMm + ' / ' + eM.diametroMm);
  chk('escala: sem sexo, 48 mm com faixa de ±7', e0.diametroMm === 48 && e0.tolMm === 7 && e0.sexo === null && e0.rotulo.includes('sem o sexo'), e0.diametroMm + ' ±' + e0.tolMm);
  const eV = C.escala({ origem: 'visor', sexo: 'M', visorMm: '50,5' }), eV62 = C.escala({ origem: 'visor', sexo: 'M', visorMm: 62 });
  chk('escala: medido no visor vale o digitado, com faixa de ±1 e os dois valores guardados', eV.origem === 'medido_visor' && eV.diametroMm === 50.5 && eV.tolMm === 1 && eV.medidoMm === 50.5 && eV.presumidoMm === 52 && !eV.aviso, JSON.stringify(eV));
  chk('escala: 62 mm (acima do limite antigo de 60) é aceito', eV62.origem === 'medido_visor' && eV62.diametroMm === 62, eV62.diametroMm);
  for (const ruim of [70, 35.9, '66.1', 'abc', -5]) {
    const e = C.escala({ origem: 'visor', sexo: 'F', visorMm: ruim });
    chk('escala: valor ' + ruim + ' no visor é recusado com aviso, e não volta a 46 em silêncio', e.recusado === true && e.aviso.includes('entre 36 e 66 mm') && e.origem === 'presumido_sexo' && e.diametroMm === 45 && e.medidoMm === null, e.aviso.slice(0, 40));
  }
  const eVazio = C.escala({ origem: 'visor', sexo: null, visorMm: '' });
  chk('escala: "medi no visor" sem número pede o valor e usa o presumido', !eVazio.recusado && eVazio.aviso.startsWith('Digite o diâmetro') && eVazio.diametroMm === 48, eVazio.aviso.slice(0, 40));
  const eA = C.escala({ origem: 'antigo', sexo: 'M', antigoMm: 46 }), eA50 = C.escala({ origem: 'antigo', antigoMm: 50 }), eAx = C.escala({ origem: 'antigo', antigoMm: undefined });
  chk('escala: caso antigo mantém 46 mm ±4, mesmo com o sexo informado', eA.origem === 'presumido_antigo' && eA.diametroMm === 46 && eA.tolMm === 4 && eA.rotulo === 'escala da versão anterior (46 mm fixo)' && eA50.diametroMm === 50 && eA50.rotulo.includes('50 mm, digitado') && eAx.diametroMm === 46, eA.rotulo + ' | ' + eA50.rotulo);
  const mA = C.computeMeasures(C.SAMPLE_PTS, { headDiameterMm: eA.diametroMm, tolMm: eA.tolMm }), mN = C.computeMeasures(C.SAMPLE_PTS, { headDiameterMm: eM.diametroMm, tolMm: eM.tolMm });
  chk('escala: caso antigo com 46 dá os mesmos milímetros e a mesma faixa da 0.20', mA.gtMm === ms.gtMm && mA.calcarMm === ms.calcarMm && mA.hingeMm === ms.hingeMm && mA.mmLo === ms.mmLo && mA.mmHi === ms.mmHi && near(mA.gtMm, 5.96, 0.05), mA.gtMm.toFixed(2));
  chk('escala: adotar a escala nova (masculino, 52 mm) muda os milímetros na proporção', near(mN.gtMm / mA.gtMm, 52 / 46, 1e-9) && near(mN.mmHi, 57 / 52, 1e-9), mN.gtMm.toFixed(2));
  chk('escala: limites e origem dos números no núcleo', C.ESCALA.min === 36 && C.ESCALA.max === 66 && C.ESCALA.tolVisor === 1 && C.ESCALA.tolSemSexo === 7, JSON.stringify(C.ESCALA));

  // dobradiça: desvio transversal e cavalgamento (FUP-0001, impactada em varo)
  const FUP = { S1: { x: 452, y: 838 }, S2: { x: 452, y: 782 }, P1: { x: 259, y: 950 }, P2: { x: 402, y: 950 }, X1: { x: 216, y: 1100 }, X2: { x: 233, y: 1100 }, X3: { x: 340, y: 1100 }, X4: { x: 360, y: 1100 }, H1: { x: 490.2, y: 592.7 }, H2: { x: 470.4, y: 892.3 }, H3: { x: 644.9, y: 753.4 } };
  const mf = C.computeMeasures(FUP, { headDiameterMm: 46 });
  chk('FUP-0001: mesmos números da 0.20 (102°, dobradiça 8,5 mm, translação 11%, razão 2,11)', near(mf.nsa, 102, 0.6) && near(mf.hingeMm, 8.54, 0.02) && near(mf.translPct, 10.7, 0.1) && near(mf.escalaRazao, 2.11, 0.01) && !mf.escalaAviso && !mf.nsaAviso, mf.nsa.toFixed(1) + '° ' + mf.hingeMm.toFixed(2) + ' mm ' + mf.translPct.toFixed(1) + '%');
  chk('FUP-0001: dobradiça de 8,5 mm = 2,3 mm transversais + 8,2 mm de cavalgamento', near(mf.hingeTransMm, 2.33, 0.02) && near(mf.hingeAxialMm, 8.22, 0.02) && linha(mf, 'hinge').note.includes('desvio transversal de 2,3 mm e cavalgamento de 8,2 mm'), mf.hingeTransMm.toFixed(2) + ' + ' + mf.hingeAxialMm.toFixed(2));
  chk('exemplo: dobradiça de 4,0 mm com os dois componentes', near(exemplo.hingeMm, 4.0, 0.05) && near(Math.hypot(exemplo.hingeTransMm, exemplo.hingeAxialMm), exemplo.hingeMm, 1e-9) && near(exemplo.hingeTransMm, 3.37, 0.05), exemplo.hingeTransMm.toFixed(2) + ' + ' + exemplo.hingeAxialMm.toFixed(2));
  const imp = Object.assign(buildAP(135, false), { S1: { x: 560, y: 600 }, S2: { x: 563, y: 560 } }), mi = C.computeMeasures(imp, { headDiameterMm: 46 }), ei = cx(mi, {}, { idade: 70 });
  chk('dobradiça só por cavalgamento: a regra de Hertel não muda (total), e a tela avisa do transversal', mi.hingeMm > 2 && mi.hingeTransMm <= 2 && linha(mi, 'hinge').note.includes('rompida (mais de 2 mm)') && linha(mi, 'hinge').note.includes('o desvio transversal é de 0,5 mm: confira (critério em definição)') && ei.fired.includes('R15b') && ei.items.find(i => i.id === 'R15b').text.includes('confira (critério em definição)'), mi.hingeMm.toFixed(2) + ' = ' + mi.hingeTransMm.toFixed(2) + ' + ' + mi.hingeAxialMm.toFixed(2));
  chk('dobradiça com desvio transversal acima de 2 mm: sem o aviso', !linha(exemplo, 'hinge').note.includes('critério em definição') && !ev(exemplo, {}, { idade: 72 }).items.find(i => i.id === 'R15b').text.includes('critério em definição'), 'ok');
  chk('arquivo: a definição da translação nas duas incidências vai escrita', C.DEFINICOES.translacaoAP.includes('P1-P2') && C.DEFINICOES.translacaoPerfil.includes('Q1-Q2') && C.DEFINICOES.translacaoPerfil.includes('L1-L2'), 'ok');

  // resolução no osso
  const peq = {}; for (const k in FUP) peq[k] = { x: FUP[k].x * 0.4, y: FUP[k].y * 0.4 };
  const mp = C.computeMeasures(peq, { headDiameterMm: 46 });
  chk('resolução: FUP-0001 em 0,15 mm/px sem aviso; com a radiografia a 40% do tamanho, aviso', near(mf.mmPerPx, 0.1525, 0.001) && linha(mf, 'escala').status === 'ok' && !cx(mf, {}, { idade: 70 }).fired.includes('R45') && mp.mmPerPx > 0.25 && linha(mp, 'escala').status === 'warn' && linha(mp, 'escala').note.startsWith('radiografia pequena na foto') && cx(mp, {}, { idade: 70 }).fired.includes('R45'), mf.mmPerPx.toFixed(3) + ' / ' + mp.mmPerPx.toFixed(3));
  chk('resolução: é só aviso, a caixa não muda', cx(mp, {}, { idade: 70 }).estado === cx(mf, {}, { idade: 70 }).estado && near(mp.nsa, mf.nsa, 1e-6), cx(mp, {}, { idade: 70 }).estado);
  chk('resolução: a tabela mostra quanto valem 2 px', linha(mf, 'calcar').extra.includes('2 px de erro de marcação valem 0,3 mm') && linha(mp, 'calcar').extra.includes('valem 0,8 mm'), linha(mf, 'calcar').extra);
  chk('limiares novos na tabela, como limiar de trabalho', ['Diâmetro presumido da cabeça', 'Checagem do círculo da cabeça', 'Resolução no osso'].every(n => C.LIMIARES.some(l => l[0] === n && l[2].startsWith('Limiar de trabalho'))) && cx(mr0(), { fx_tm: true }, { idade: 70 }).items.find(i => i.id === 'R44').ev === 'Limiar de trabalho', 'ok');
  function mr0() { return C.computeMeasures(Object.assign(buildAP(135, false, 20), { T1: { x: 300, y: 300 }, T2: { x: 300, y: 380 } }), {}); }

  // interface, só o que dá para conferir no texto
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const iPac = html.indexOf('id="fPaciente"'), iRes = html.indexOf('id="p-resultado"'), iSexo = html.indexOf('name="sexo"');
  chk('tela: o sexo está na aba Paciente, uma vez só', iSexo > iPac && iSexo < iRes && html.split('id="sx_f"').length === 2 && html.split('id="sx_m"').length === 2, 'ordem no HTML');
  chk('tela: o sexo salvo em casos antigos continua sendo lido (banco.sexo e paciente.sexo)', ui.includes("if (typeof b.sexo === 'string') setRadio('sexo', b.sexo);") && ui.includes("setRadio('sexo', d.paciente.sexo)") && ui.includes("sexo: radio('sexo')"), 'writeB e loadData');
  chk('tela: campo do visor de 36 a 66 mm, com aviso', /id="headD" min="36" max="66"/.test(html) && html.includes('id="escMsg"') && !/function headD\(\)/.test(ui) && !ui.includes(': 46; }'), 'headD');
  chk('tela: caso sem a escala gravada abre como "antigo", com botão para adotar a nova', ui.includes("poeEscala('antigo', es && num(es.diametroMm) ? es.diametroMm : d.diametroCabecaMm)") && html.includes('id="btnEscNova"') && ui.includes("$('btnEscNova').addEventListener('click', function () { poeEscala('sexo'); refresh(); });"), 'loadData');
  chk('tela: o arquivo leva a origem da escala, os dois componentes da dobradiça e as definições', ui.includes('escala: { origem: e.origem') && ui.includes('presumidoPorSexoMm: e.presumidoMm, medidoNoVisorMm: e.medidoMm') && ui.includes("'hingeTransMm', 'hingeAxialMm'") && ui.includes('definicoes: C.DEFINICOES'), 'exportData');
  chk('tela: diz qual milímetro é mostrado', html.includes('o medido no visor inclui a ampliação radiográfica') && ui.includes('que incluem a ampliação radiográfica'), 'ok');
}
// --- 0.21 (WP3): posição do braço no AP e intervalo de marcação (AC-faltou-2, AC-5 item 3, AC-6 / PT-4 item 1)
{
  const FX = { v_ap: true, v_y: false, v_ax: true, lux: 'nao', headsplit: 'nao', fx_tm: false, partes: '1' };   // 0.22: axilar em vez do perfil, para o perfil não marcado não entrar nestes testes
  const cx = (m, f, c) => C.evaluate({ m, f: Object.assign({}, FX, f), c: Object.assign({ idade: null }, c) });
  const diz = (x) => x.estado + ' / ' + x.level + ' / ' + x.title + ' / ' + x.desvio.join(',');
  const txt = (x, id) => (x.items.find(i => i.id === id) || { text: '' }).text;
  const linha = (m, f) => C.interpret(Object.assign({ mmLo: 41 / 46, mmHi: 51 / 46 }, m), C.T, f).find(l => l.key === 'nsa');
  const an = C.anguloNeutro || (() => undefined);
  let a = an(128, 'interna');
  chk('faixa em neutro: 128° em tipoia -> 109 a 115°', !!a && a.lo === 109 && a.hi === 115 && a.tipoia === true, JSON.stringify(a));
  chk('faixa em neutro: vale também sem a posição informada e em "não sei"; não vale em neutro nem em rotação externa',
    !!an(128, null) && !!an(128, 'nao_sei') && an(128, null).tipoia === false && an(128, 'neutra') === null && an(128, 'externa') === null && an(undefined, 'interna') === null, JSON.stringify([an(128, null), an(128, 'neutra')]));
  // varo escondido pela tipoia
  let x = cx({ nsa: 128, translPct: 10 }, { rot: 'interna' }, { idade: 45 });
  chk('varo escondido: 45 anos, 128° em tipoia, translação de 10% -> não dá verde', x.estado === 'varo_nao_excluido' && x.level === 'warn' && !x.fired.includes('R13c') && x.fired.includes('R24'), diz(x));
  chk('varo escondido: a caixa mostra a faixa e manda repetir em neutro ou medir no controle', x.title === 'Varo não excluído neste filme' && x.lead.includes('109 a 115°') && x.lead.includes('13 a 19° a menos') && x.lead.includes('Repita o AP em neutro ou meça no controle'), x.lead);
  chk('varo escondido: não cria recomendação de operar', !x.items.some(i => i.kind === 'cir') && !x.fired.includes('R13b'), x.fired.join(','));
  for (const rot of [null, 'nao_sei']) {
    x = cx({ nsa: 128, translPct: 10 }, { rot }, { idade: 45 });
    chk('varo escondido: posição ' + (rot || 'em branco') + ' -> também não dá verde, e pede a posição', x.estado === 'varo_nao_excluido' && x.fired.includes('R24b') && x.lead.includes('não foi informada'), diz(x));
  }
  x = cx({ nsa: 135, translPct: 10 }, { rot: 'neutra' }, { idade: 45 });
  chk('135° em neutro, translação de 10% -> verde, como antes', x.estado === 'padrao' && x.fired.includes('R13c') && !x.fired.includes('R24') && !x.fired.includes('R24b'), diz(x));
  x = cx({ nsa: 128, translPct: 10 }, { rot: 'neutra' }, { idade: 45 });
  chk('128° em neutro -> limítrofe (0.22: a 8° do corte de 120°, dentro de ±12°), sem a faixa da tipoia', x.estado === 'limitrofe' && x.level === 'warn' && !x.fired.includes('R24') && x.limite.some(l => l.medida === 'nsa' && l.corte === 120), diz(x));
  x = cx({ nsa: 135, translPct: 10 }, { rot: 'externa' }, { idade: 45 });
  chk('135° em rotação externa -> verde (a faixa só vale para tipoia ou posição não informada)', x.estado === 'padrao', diz(x));
  x = cx({ nsa: 138, translPct: 10 }, { rot: 'interna' }, { idade: 45 });
  const x139 = cx({ nsa: 139, translPct: 10 }, { rot: 'interna' }, { idade: 45 });
  const x152 = cx({ nsa: 152, translPct: 10 }, { rot: 'interna' }, { idade: 45 });
  chk('limite: 138° em tipoia (119 a 125°) cruza 120°; 139° (120 a 126°) não cruza, mas fica limítrofe; 152° (133 a 139°) é verde', x.estado === 'varo_nao_excluido' && x139.estado === 'limitrofe' && x152.estado === 'padrao', diz(x) + ' | ' + diz(x139) + ' | ' + diz(x152));
  x = cx({ nsa: 118, translPct: 10 }, { rot: 'interna' }, { idade: 45 });
  chk('varo medido em tipoia continua valendo: 118° -> discutir cirurgia', x.estado === 'discutir_cirurgia' && x.desvio.includes('varo'), diz(x));
  x = cx({ nsa: 145, translPct: 10 }, { rot: 'interna' }, { idade: 70 });
  chk('a partir de 60 anos, 145° em tipoia (126 a 132°) fica longe dos cortes da idade -> verde, e a faixa aparece no aviso', x.estado === 'padrao' && txt(x, 'R24').includes('126 a 132°'), diz(x) + ' | ' + txt(x, 'R24'));
  x = cx({ nsa: 128, translPct: 60 }, { rot: 'interna' }, { idade: 45 });
  chk('precedência: critério de cirurgia vem antes de "varo não excluído"', x.estado === 'discutir_cirurgia', diz(x));
  x = cx({ nsa: 128, translPct: 10 }, { rot: 'interna', lux: 'nao_avaliavel' }, { idade: 45 });
  chk('precedência: "falta excluir luxação" vem antes de "varo não excluído"', x.estado === 'falta_luxacao', diz(x));
  x = cx({ nsa: 128 }, { rot: 'interna' }, { idade: 45 });
  chk('0.29 precedência: sem a translação medida, o varo não excluído continua travando a lista, e a caixa diz o que mais falta', x.estado === 'varo_nao_excluido' && /Falta também: [^.]*translação/.test(x.lead), diz(x) + ' ' + x.lead.slice(-120));
  chk('St. Gallen: "varo não excluído" não leva frase de divergência (a caixa não sugere conduta)', C.sgaLinha(cx({ nsa: 128, translPct: 10 }, { rot: 'interna' }, { idade: 45 }), { via: '3', conduta: 'Osteossíntese com placa terço de tubo' }).diverge === false, 'ok');
  // valgo falso
  x = cx({ nsa: 151, translPct: 5 }, { rot: 'interna' }, { idade: 45 });
  chk('valgo falso: 45 anos, 151° em tipoia, translação de 5% -> não vira "discutir cirurgia" (0.22: fica limítrofe, 132° em neutro a 12° de 120°)', x.estado === 'limitrofe' && !x.desvio.includes('valgo') && !x.fired.includes('R13b') && x.fired.includes('R47'), diz(x));
  chk('valgo falso: a regra diz "em neutro seria cerca de 13° a menos"', txt(x, 'R47').includes('em neutro seria cerca de 13° a menos') && txt(x, 'R47').includes('132 a 138°'), txt(x, 'R47'));
  x = cx({ nsa: 155, translPct: 10 }, { rot: null }, { idade: 45 });
  chk('valgo sem a posição informada: 155° continua contando (dado ausente não tranquiliza)', x.estado === 'discutir_cirurgia' && x.desvio.includes('valgo') && !x.fired.includes('R47') && x.fired.includes('R24b'), diz(x));
  const l155 = linha({ nsa: 155 }, { rot: null });
  chk('tabela: 155° sem a posição informada -> valgo', l155.status === 'warn' && l155.note.startsWith('valgo'), l155.note);
  chk('escala: o texto diz "vezes a largura da diáfise"', html.includes(' vezes a largura da diáfise') && !html.includes(' vez a largura da diáfise'), '');
  const trecho = (nome, n) => { const i = html.indexOf('function ' + nome); return i < 0 ? '' : html.slice(i, i + n); };
  chk('Desfazer a foto ou a tarja desmarca a declaração', trecho('desfazFoto', 700).includes("$('semId').checked = false") && trecho('desfazTarja', 700).includes("$('semId').checked = false"), '');
  x = cx({ nsa: 151, translPct: 5 }, { rot: 'neutra' }, { idade: 45 });
  chk('valgo em neutro: 151° continua contando como desvio', x.estado === 'discutir_cirurgia' && x.desvio.join() === 'valgo' && !x.fired.includes('R47'), diz(x));
  x = cx({ nsa: 151, translPct: 60 }, { rot: 'interna' }, { idade: 45 });
  chk('valgo em tipoia com outro desvio: a cirurgia é discutida pelo outro desvio', x.estado === 'discutir_cirurgia' && x.desvio.join() === 'translação', diz(x));
  x = cx({ nsa: 170, translPct: 5 }, { rot: 'interna' }, { idade: 45 });
  const x169 = cx({ nsa: 169, translPct: 5 }, { rot: 'interna' }, { idade: 45 });
  chk('valgo em tipoia: 170° (151 a 157° em neutro) conta; 169° (150 a 156°) não', x.desvio.includes('valgo') && !x169.desvio.includes('valgo'), diz(x) + ' | ' + diz(x169));
  // R33: só no filme em rotação interna
  x = cx({ nsa: 118, translPct: 10 }, { rot: 'neutra' }, { idade: 70 });
  chk('R33 não dispara em neutro (118°)', !x.fired.includes('R33'), x.fired.join(','));
  chk('R33 não dispara sem a posição informada nem em rotação externa', !cx({ nsa: 118, translPct: 10 }, { rot: null }, { idade: 70 }).fired.includes('R33') && !cx({ nsa: 118, translPct: 10 }, { rot: 'nao_sei' }, { idade: 70 }).fired.includes('R33') && !cx({ nsa: 118, translPct: 10 }, { rot: 'externa' }, { idade: 70 }).fired.includes('R33'), 'ok');
  x = cx({ nsa: 118, translPct: 10 }, { rot: 'interna' }, { idade: 70 });
  chk('R33 dispara em rotação interna, e a frase diz que o corte só vale nesse filme', x.fired.includes('R33') && txt(x, 'R33').includes('só o aplica a esse filme'), txt(x, 'R33'));
  // R30: o grupo não muda; a frase ganha a ressalva quando a faixa em neutro cruza 90° ou 140°
  x = cx({ nsa: 142 }, { rot: 'interna' }, { idade: 70 });
  chk('R30: 142° em tipoia -> mesmo grupo (0,8%), com a ressalva e a faixa', txt(x, 'R30').includes('0,8%') && txt(x, 'R30').includes('Ressalva') && txt(x, 'R30').includes('123 a 129°') && txt(x, 'R30').includes('corte de 140°') && txt(x, 'R30').includes('não se sabe em que posição'), txt(x, 'R30'));
  x = cx({ nsa: 142 }, { rot: 'neutra' }, { idade: 70 });
  chk('R30: 142° em neutro -> sem ressalva', txt(x, 'R30').includes('0,8%') && !txt(x, 'R30').includes('Ressalva'), txt(x, 'R30'));
  x = cx({ nsa: 95, translPct: 60 }, { rot: null }, { idade: 70 });
  chk('R30: 95° com translação de 60%, posição não informada -> grupo de 12,4% mantido, ressalva pelo corte de 90°', txt(x, 'R30').includes('12,4%') && txt(x, 'R30').includes('corte de 90°') && txt(x, 'R30').includes('76 a 82°'), diz(x) + ' | ' + txt(x, 'R30'));
  x = cx({ nsa: 130, translPct: 10 }, { rot: 'interna' }, { idade: 70 });
  chk('R30: 130° em tipoia (111 a 117°) não cruza corte -> sem ressalva', !txt(x, 'R30').includes('Ressalva'), txt(x, 'R30'));
  x = cx({ nsa: 85, translPct: 60 }, { rot: 'interna' }, { idade: 70 });
  chk('R30: 85° com translação de 60% em tipoia -> 83,7% e alerta, sem ressalva', txt(x, 'R30').includes('83,7%') && !txt(x, 'R30').includes('Ressalva') && x.estado === 'alerta', diz(x));
  // tabela de medidas
  let l = linha({ nsa: 128 }, { rot: 'interna' });
  chk('tabela: 128° em tipoia -> linha amarela "varo não excluído", com a faixa em neutro', !!l && l.status === 'warn' && l.note.includes('varo não excluído neste filme') && l.note.includes('em neutro seria cerca de 13 a 19° a menos (109 a 115°)'), l.status + ' | ' + l.note);
  l = linha({ nsa: 128 }, { rot: 'neutra' });
  chk('tabela: 128° em neutro -> habitual, sem faixa', l.status === 'ok' && l.note.startsWith('habitual') && !l.note.includes('em neutro seria'), l.note);
  l = linha({ nsa: 151 }, { rot: 'interna' });
  chk('tabela: 151° em tipoia -> não marca valgo; mostra a faixa', l.status === 'ok' && l.note.includes('não conta como valgo') && l.note.includes('132 a 138°'), l.status + ' | ' + l.note);
  l = linha({ nsa: 151 }, { rot: 'neutra' });
  chk('tabela: 151° em neutro -> valgo', l.status === 'warn' && l.note.startsWith('valgo'), l.note);
  l = linha({ nsa: 128 }, {});
  chk('tabela: posição não informada -> a linha diz isso e mostra a faixa', l.status === 'warn' && l.note.includes('posição do braço no AP não informada') && l.note.includes('109 a 115°'), l.note);
  // tabela de limiares: posição em que cada corte foi medido na fonte
  const lim = n => C.LIMIARES.find(q => q[0] === n) || [];
  chk('limiares: cortes de ângulo trazem a posição do braço na fonte; "não conferido" onde a auditoria não conferiu',
    lim('Ângulo e pseudartrose')[3] === 'não conferido' && /rotação interna/.test(lim('Varo com pior função')[3] || '') && lim('Varo e perda de redução com placa')[3] === 'não conferido' && lim('Desvio grave do ensaio DelPhi')[3] === 'não conferido' &&
    lim('Varo acentuado')[3] === 'não conferido' && lim('Valgo do ensaio DelPhi')[3] === 'não conferido' && /limiar de trabalho/.test(lim('Varo')[3] || '') && /limiar de trabalho/.test(lim('Valgo')[3] || ''), JSON.stringify(C.LIMIARES.filter(q => q[3]).map(q => q[0] + ': ' + q[3])));
  chk('limiares: a regra de 13 a 19° e o erro de marcação presumido estão na tabela como limiar de trabalho', (lim('Ângulo em tipoia ou rotação interna')[2] || '').startsWith('Limiar de trabalho') && (lim('Erro de marcação presumido')[2] || '').startsWith('Limiar de trabalho') && (lim('Valgo em tipoia ou posição não informada')[2] || '').startsWith('Limiar de trabalho'), 'ok');

  // intervalo de marcação
  const inc = C.incerteza || (() => null), opt = { headDiameterMm: 46, tolMm: 4 };
  const t0 = Date.now(), ic = inc(C.SAMPLE_PTS, opt), ms1 = Date.now() - t0, ic2 = inc(C.SAMPLE_PTS, opt);
  chk('marcação: 500 sorteios com 1 mm por ponto, semente fixa (duas chamadas dão o mesmo intervalo)', !!ic && ic.sorteios === 500 && ic.erroMm === 1 && JSON.stringify(ic) === JSON.stringify(ic2), JSON.stringify(ic && { n: ic.sorteios, erro: ic.erroMm }));
  chk('marcação: rápido (menos de 300 ms nesta máquina)', !!ic && ms1 < 300, ms1 + ' ms');
  const perto = (q, lo, hi, t) => !!q && near(q[0], lo, t) && near(q[1], hi, t), mostra = q => q ? q.map(v => v.toFixed(2)).join(' a ') : 'sem intervalo';
  chk('marcação: exemplo, ângulo 108° -> cerca de 104 a 112° (auditoria: 103,8 a 112,2)', !!ic && perto(ic.nsa, 103.8, 112.2, 1), mostra(ic && ic.nsa));
  chk('marcação: exemplo, DTI 1,32 -> cerca de 1,07 a 1,65', !!ic && perto(ic.dti, 1.07, 1.65, 0.07), mostra(ic && ic.dti));
  chk('marcação: exemplo, tuberosidade maior 6,0 mm -> cerca de 3,3 a 8,9 mm', !!ic && perto(ic.gtMm, 3.3, 8.9, 0.6), mostra(ic && ic.gtMm));
  chk('marcação: exemplo, calcar, dobradiça, translação, centralização e tuberosidade menor também têm intervalo que contém a medida', !!ic && ['calcarMm', 'hingeMm', 'translPct', 'axCentro', 'ltMm'].every(k => ic[k] && ic[k][0] <= ms[k] && ic[k][1] >= ms[k]), ic ? ['calcarMm', 'hingeMm', 'translPct', 'axCentro', 'ltMm'].map(k => k + ' ' + mostra(ic[k])).join('; ') : '');
  chk('marcação: sem a cabeça marcada não há escala nem intervalo', inc({ P1: { x: 430, y: 700 }, P2: { x: 570, y: 700 }, X1: { x: 432, y: 1000 }, X4: { x: 568, y: 1000 } }, opt) === null && !!C.incerteza, 'null');
  const fup = { H1: { x: 500.8, y: 384 }, H2: { x: 589.2, y: 656 }, H3: { x: 644, y: 487.8 } };
  const soCab = inc(fup, opt);
  chk('marcação: medida que não existe não ganha intervalo', !!soCab && soCab.nsa === undefined && soCab.dti === undefined, JSON.stringify(soCab));
  const mIc = Object.assign({}, ms, { ic }), rowsIc = C.interpret(mIc, C.T, { rot: 'interna' }), rows0 = C.interpret(ms, C.T, { rot: 'interna' });
  const nota = k => rowsIc.find(q => q.key === k).note;
  chk('tabela: cada medida mostra o intervalo rotulado "só marcação"', ['nsa', 'dti', 'gt', 'calcar', 'hinge', 'transl', 'axcentro', 'lt'].every(k => /só marcação: [\d,]+ a [\d,]+/.test(nota(k))), nota('dti'));
  chk('tabela: DTI e tuberosidade maior do exemplo cruzam o corte -> "limítrofe (marcação)"; o ângulo de 108° não cruza', nota('dti').includes('limítrofe (marcação)') && nota('gt').includes('limítrofe (marcação)') && !nota('nsa').includes('limítrofe (marcação)'), nota('gt'));
  chk('tabela: no ângulo, a faixa pela posição do braço vem antes do intervalo de marcação e soma os dois', nota('nsa').indexOf('em neutro seria') > 0 && nota('nsa').indexOf('em neutro seria') < nota('nsa').indexOf('só marcação') && nota('nsa').includes('com o erro de marcação'), nota('nsa'));
  chk('tabela: o intervalo de marcação não muda a cor de nenhuma linha', rowsIc.every((q, i) => q.status === rows0[i].status), rowsIc.map(q => q.status).join(','));
  const semIc = cx(ms, { rot: 'interna', fx_tm: true }, { idade: 45 }), comIc = cx(mIc, { rot: 'interna', fx_tm: true }, { idade: 45 });
  chk('regras: nenhuma regra depende do intervalo de marcação (mesmo resultado com e sem ele)', !!ic && JSON.stringify(semIc) === JSON.stringify(comIc), comIc.estado);
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  chk('tela: a posição do braço é perguntada junto da foto do AP, com toque de 44 px, e continua na etapa Achados', /id="rotFotoBox">[\s\S]{0,120}<div class="seg toque">\s*<input type="radio" name="rotFoto"/.test(html) && html.indexOf('id="rotFotoBox"') < html.indexOf('id="p-pontos"') && html.indexOf('id="p-achados"') < html.indexOf('name="rot" id="rot_i"') && (html.match(/type="radio" name="rotFoto"/g) || []).length === 4, 'rotFoto');
  chk('tela: a resposta dada junto da foto vai para o campo dos achados, e o campo aparece só no AP', ui.includes("setRadio('rot', r.value); refresh();") && ui.includes("setRadio('rotFoto', radio('rot'))") && ui.includes("$('rotFotoBox').hidden = S.cur !== 'ap'"), 'renderRot');
  chk('tela: "varo não excluído" aparece como "Sem sugestão", na caixa e no resumo', (ui.match(/res\.estado === 'varo_nao_excluido'/g) || []).length === 1 && ui.includes('/^(falta_|nao_bate|varo_nao|tc_antes|sem_|suspeita_)/'), 'renderResult e summaryText');
  chk('tela: o sorteio roda no refresh, não durante o arraste, e o arquivo leva os intervalos e a faixa em neutro', ui.includes('S.m.ic = C.incerteza(S.pts') && !/function medir\(\)[^\n]*incerteza/.test(ui) && ui.includes('incertezaMarcacao: icOut') && ui.includes('anguloEmNeutro: neu'), 'refresh e exportData');
  chk('tela: a tabela de limiares tem a coluna da posição do braço e a nota do "só marcação"', html.includes('<th>Posição do braço na fonte</th>') && ui.includes("el('td', { text: r[3] || '—' })") && html.includes('id="icNote"') && html.includes('Nenhuma regra do rascunho usa esse intervalo'), 'tTable e icNote');
}

// --- 0.21 (WP4): foto nova sem perder a antiga, rascunho no aparelho, fila de envio, aviso "só neste aparelho", botão voltar, service worker
try {
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const rot = d => d.opcoes.map(o => o.rotulo).join(' | ');
  // foto nova
  let fd = C.fotoDestino({ ap: true }, 'ap', false);
  chk('foto: AP já tem imagem e o seletor está no AP -> pergunta, com Substituir o AP, Guardar como Perfil, Guardar como Axilar e Cancelar', fd.perguntar === true && rot(fd) === 'Substituir o AP | Guardar como Perfil | Guardar como Axilar | Cancelar', rot(fd));
  chk('foto: a opção destacada é a primeira que não apaga nada (Guardar como Perfil), e Cancelar não tem destino', fd.opcoes.filter(o => o.principal).map(o => o.rotulo).join() === 'Guardar como Perfil' && fd.opcoes[3].v === null && fd.opcoes[0].acao === 'substituir' && fd.opcoes[1].v === 'pf' && fd.opcoes[2].v === 'ax', JSON.stringify(fd.opcoes[1]));
  fd = C.fotoDestino({ ap: true, pf: true }, 'pf', false);
  chk('foto: AP e perfil com imagem, seletor no perfil -> Substituir o Perfil, Substituir o AP, Guardar como Axilar (destacada)', rot(fd) === 'Substituir o Perfil | Substituir o AP | Guardar como Axilar | Cancelar' && fd.opcoes[2].principal === true && !fd.opcoes[0].principal, rot(fd));
  fd = C.fotoDestino({ ap: true, pf: true, ax: true }, 'ax', false);
  chk('foto: três incidências com imagem -> só substituir ou cancelar, nenhuma destacada', rot(fd) === 'Substituir o Axilar | Substituir o AP | Substituir o Perfil | Cancelar' && !fd.opcoes.some(o => o.principal), rot(fd));
  chk('foto: incidência selecionada vazia -> vai direto, sem pergunta', C.fotoDestino({ ap: true }, 'pf', false).perguntar === false && C.fotoDestino({ ap: true }, 'pf', false).v === 'pf' && C.fotoDestino({}, 'ap', false).v === 'ap', 'pf');
  chk('foto: no desenho de exemplo não há o que perder -> sem pergunta', C.fotoDestino({ ap: true, pf: true, ax: true }, 'ap', true).perguntar === false, 'exemplo');
  /* 0.28: correções do teste em celular */
  {
    const g = C.fotoDestino({ ap: true }, 'ap', false, true), g2 = C.fotoDestino({ ap: true, pf: true }, 'pf', false, true);
    chk('0.28 foto: no passo a passo, "Fotografar de novo" só troca a foto daquela incidência ou mantém (nada de "Guardar como Perfil")',
      g.perguntar === true && g.opcoes.length === 2 && g.opcoes[0].acao === 'substituir' && g.opcoes[0].v === 'ap' && g.opcoes[0].principal === true && g.opcoes[1].acao === 'cancelar' && !g.opcoes.some((o) => o.acao === 'guardar')
        && g2.opcoes[0].v === 'pf' && g2.opcoes.length === 2, g.opcoes.map((o) => o.rotulo).join(' | '));
    chk('0.28 foto: incidência vazia continua sem pergunta no passo a passo, e o modo completo mantém as três saídas', C.fotoDestino({ ap: true }, 'pf', false, true).perguntar === false && C.fotoDestino({ ap: true }, 'ap', false).opcoes.length === 4, '');
    chk('0.28 foto: a tela passa ao núcleo se está no passo a passo', ui.includes("C.fotoDestino({ ap: !!S.im.ap, pf: !!S.im.pf, ax: !!S.im.ax }, cur, S.sample, guiado)") && ui.includes("'Trocar a foto do ' + nome + '?'"), '');
    chk('0.28 estrato: o registro "sem estrato" dá lugar ao primeiro estrato de fato mostrado, só com o resultado na tela e sem discordância gravada',
      ui.includes("var vazio = !!E.estrato && E.estrato.id === 'sem_estrato' && !E.estrato.discordo;") && ui.includes("if (E.estrato !== undefined && !vazio) return false;") && ui.includes("if (vazio && (!est || !resultadoNaTela())) return false;"), '');
    chk('0.28 marcação: "Corrigir os pontos" é separado da segunda marcação, e com a escala em dúvida a segunda marcação some',
      html.includes('id="gCorrigir"') && html.includes('>Segunda marcação, para o estudo<') && ui.includes("&& !Dp && !S.duplaPend && !S.m.escalaAviso && !C.DUPLA_IDS.some(function (id) { return S.sug[id]; });") && ui.includes("$('gCorrigir').addEventListener('click', function () {") && ui.includes("'Conferir os pontos' : 'Corrigir os pontos'"), '');
    chk('0.28 toque: o clique que cai em botão logo depois de um toque na radiografia é barrado (teclado e cliques do código passam)',
      ui.includes("document.addEventListener('pointerdown', function (e) { cvToque = e.target === cv ? Date.now() : 0; }, true);") && ui.includes("if (!cvToque || !e.isTrusted || e.detail === 0 || e.target === cv) return;") && ui.includes("cv.addEventListener('click', function () {});"), '');
    chk('0.28 rolagem: fora da marcação, o dedo em cima da foto rola a página, e o arrasto de um dedo não desloca a imagem',
      html.includes('.viewer canvas#cv.rola{touch-action:pan-y') && ui.includes("cv.classList.toggle('rola', on);") && ui.includes("if (gest.moved && !gest.rola) {"), '');
    chk('0.28 celular: campos de digitar com 16 px e alvos de 44 px', /@media \(pointer:coarse\),\(max-width:820px\)\{\s*input\[type="number"\],input\[type="text"\],input\[type="password"\],select,textarea\{font-size:16px\}/.test(html) && html.includes('.viewer-tools button{width:44px;height:44px}'), '');
    chk('0.28 resultado: "Guardar o caso" na barra fixa do passo 5; para o residente, o primeiro toque sem a certeza de depois leva até ela',
      html.includes('id="gGuardar"') && ui.includes("$('gGuardar').hidden = p !== 5 || S.sample;") && ui.includes("if (faltaDepois() && !GUIA.pediuDepois) {"), '');
    chk('0.28 sem rede: com a rede de volta e a sessão conferida, o envio acontece sozinho numa pausa, no máximo uma vez a cada 10 minutos',
      ui.includes("if (r && r.ok === true) { RES.volta = true; voltaAuto(); }") && ui.includes("if (Date.now() - ult < 600000) return;") && ui.includes("Date.now() - ULTIMO_GESTO < 8000"), '');
    chk('0.32: "Recomeçar" no alto de todas as telas pergunta antes; com a leitura do residente travada, não oferece apagar', /<div class="g-passo-l"><p class="g-passo" id="gPasso">[^<]*<\/p><button type="button" class="g-link" id="gNovo" hidden>Recomeçar<\/button>/.test(html) && ui.includes("pergunta('Recomeçar?'") && ui.includes("concat(preso ? [] : [{ acao: 'apaga'"), '');
    chk('0.28: caso feito sem conta com a leitura travada não passa para quem entra depois',
      ui.includes("if (!S.sample && S.im.ap && S.estudo && S.estudo.antes && !(S.fila && typeof S.fila.dono === 'string' && S.fila.dono)) {"), '');
    chk('0.28 responsável: entrada na primeira tela, com o código escondido, e o app reabre no painel',
      html.includes('id="respAbrir"') && /<input type="password" id="respCod"/.test(html) && ui.includes("sessionStorage.setItem('uprx-abre-painel', '1')") && ui.includes("sessionStorage.getItem('uprx-abre-painel')"), '');
    chk('0.28 painel: a linha do caso mostra o estrato visto e o head-split confirmado', ui.includes("function txEstrato(x, cA) {") && ui.includes("txEstrato(e.estrato, e.condutaApp) ? el('small', { text: txEstrato(e.estrato, e.condutaApp) }) : null,") && ui.includes("(d.headSplit ? ', ' + TX_HS_RES[d.headSplit] : '')"), '');
    chk('0.28 iPhone: regravar o mesmo rótulo num botão não troca o nó de texto (o primeiro toque depois de digitar não se perde)',
      ui.includes("Object.defineProperty(n, 'textContent', { configurable: true, get: function () { return d.get.call(n); }, set: function (v) { v = v == null ? '' : String(v); if (d.get.call(n) !== v) d.set.call(n, v); } });"), '');
    chk('0.28 responsável: a abertura direta no painel acontece na partida do app, depois de o modo estar definido', /refresh\(\); histPoe\('acerta'\);[^\n]*\n\s*try \{[^\n]*\n\s*if \(sessionStorage\.getItem\('uprx-abre-painel'\)\)/.test(ui), '');
    chk('0.28 passo do paciente: a barra nomeia os dados que dão o papel de cada opção antes de pedir a conduta, e avisa sem travar',
      ui.includes("return (fr ? 'Responda ' + fr + ' (dão a ordem das opções). Depois marque' : 'Marque') + ' a sua conduta e a sua certeza, no fim desta tela, antes de ver o resultado.';") &&
      ui.includes("if (!falta && p === 4 && !S.sample && !semFratura()) { nota = reservaCurta(); if (nota) nota = 'Falta responder: ' + nota + '. Sem isso, a lista sai sem a ordem de apoio.'"), '');
    chk('0.28 trocar a foto no passo a passo: o aviso não promete um botão que não está na tela', !ui.includes('O botão Desfazer traz a anterior de volta'), '');
    chk('0.28 responsável: faixa no alto diz que o aparelho está como responsável, com Painel e Sair',
      /<section class="res-bar" id="respBar"[^>]*hidden>/.test(html) && html.includes('id="respPainel">Painel</button>') && html.includes('id="respSair">Sair</button>') &&
      ui.includes("var chefe = IA.admin === true && !!IA.codigo;") && ui.includes("$('respBar').hidden = !chefe;") && ui.includes("$('respSair').addEventListener('click', function () { $('btnIaTroca').click(); });"), '');
    chk('0.28 responsável: o código comum não entra pelo "Sou o responsável" nem fica guardado',
      ui.includes("if (soResponsavel && r.admin !== true) { $(campo).value = ''; msg.textContent = 'Este código não abre o painel: não é o do responsável.'; return; }") &&
      ui.indexOf("if (soResponsavel && r.admin !== true)") < ui.indexOf("try { localStorage.setItem('uprx-ia-codigo', c); localStorage.removeItem('uprx-res'); } catch (e) {}   /* código e sessão"), '');
    chk('0.28 estrato da tela diferente do gravado: o app diz qual ficou no registro e a qual a discordância se refere',
      ui.includes("var outro = E.estrato.id !== est.id,") && ui.includes("Com os dados de agora o app não mostra grupo; o registro não muda.") && ui.includes("if (outro && RES.on) box.appendChild(el('p', { 'class': 'hint', id: 'eGravado',") && ui.includes("(outro ? 'Discordo do grupo do registro, ' + idG : 'Discordo deste grupo')"), '');
    chk('0.28 toque duplo em "Ver resultado" não guarda o caso',
      ui.includes("if (p === 5 && GUIA.passo !== 5) GUIA.t5 = Date.now();") && ui.includes("if (Date.now() - (GUIA.t5 || 0) < 900) return;"), '');
    chk('0.28 "Corrigir os pontos" abre com a radiografia na tela', ui.includes("mostra('pts'); mostra('reg'); entraLoc(); });") && /promptBox'\)\.scrollIntoView/.test(ui), '');
    chk('0.28 foto com problema: o aviso sai em destaque e sugere refazer', html.includes('.quality[data-n="aviso"]') && ui.includes("Se puder, fotografe de novo antes de continuar."), '');
  }
  chk('foto: depois da primeira foto, a próxima incidência vazia é oferecida (AP -> Perfil -> Axilar -> nenhuma)', C.fotoProxima({ ap: true }) === 'pf' && C.fotoProxima({ ap: true, pf: true }) === 'ax' && C.fotoProxima({ pf: true }) === 'ap' && C.fotoProxima({ ap: true, pf: true, ax: true }) === null, [C.fotoProxima({ ap: true }), C.fotoProxima({ ap: true, pf: true })].join());
  chk('foto: caso 0.20 abre com todas as imagens que tiver; caso 0.21 com a foto desfeita não traz de volta a imagem que sobrou no banco',
    C.vistasDoCaso({ versao: '0.20', imagens: { ap: {}, perfil: null, axilar: null } }, { ap: true, pf: true }).join() === 'ap,pf' && C.vistasDoCaso({ imagens: null }, { ap: true, ax: true }).join() === 'ap,ax' &&
    C.vistasDoCaso({ versao: '0.21', imagens: { ap: {}, perfil: null, axilar: null } }, { ap: true, pf: true }).join() === 'ap' && C.vistasDoCaso({ versao: '0.21', imagens: { ap: {}, perfil: {} } }, { ap: true, pf: true, ax: false }).join() === 'ap,pf', 'vistasDoCaso');
  chk('tela: a foto passa pela pergunta (recebeFoto), o diálogo é do app (sem confirm) e a imagem antiga fica no Desfazer', ui.includes('recebeFoto(r.c, r.info, alvo)') && !/[^.\w]confirm\(/.test(ui) && ui.includes("role: 'alertdialog'") && ui.includes('ft.foto = { v: S.cur, im: S.im[S.cur] || null') && ui.includes('if (h.foto) desfazFoto(h.foto)') && !/function setReal\(c, info, v\) \{\s*S\.hist = \[\]/.test(ui), 'recebeFoto, pergunta, desfazFoto');
  chk('tela: botões do diálogo e a oferta da próxima incidência com toque de 44 px; seletor de incidência com 44 px', ui.includes("'class': 'btn toque' + (o.principal ? ' primary' : '')") && /<button class="btn toque" id="btnProx"/.test(html) && html.includes('.views button{min-width:44px;min-height:44px}'), 'toque');

  // fila de envio
  const ana = { destino: 'central', dono: 'ana' };
  let f1 = C.filaMarca(null, 'central', 'ana', ['ap'], 't1');
  chk('fila: primeira gravação com banco -> marca pendente, seq 1, com a imagem a enviar', f1.pendente === true && f1.seq === 1 && f1.imgs.join() === 'ap' && f1.desde === 't1' && f1.enviado === null && f1.destino === 'central' && f1.dono === 'ana', JSON.stringify(f1));
  let f2 = C.filaMarca(f1, 'central', 'ana', ['pf', 'xx'], 't2');
  chk('fila: gravação seguinte soma as imagens novas, sobe o seq e mantém desde quando espera', f2.seq === 2 && f2.imgs.join() === 'ap,pf' && f2.desde === 't1', JSON.stringify(f2));
  chk('fila: no modo local não nasce marca (caso do aparelho nunca é enviado), mas a marca que o caso já tinha é mantida', C.filaMarca(null, null, null, ['ap'], 't') === null && C.filaMarca(f1, null, null, [], 't3').destino === 'central' && C.filaMarca(f1, null, null, [], 't3').seq === 2 && C.filaMarca(f1, null, null, [], 't3').dono === 'ana', 'null');
  chk('fila: rascunho de outra pessoa não herda a marca', C.filaMarca(f2, 'central', 'bruno', [], 't').seq === 1 && C.filaMarca(f2, 'central', 'bruno', [], 't').imgs.length === 0, 'bruno');
  const dOk = { semIdentificacao: true }, recFila = (fila, dados, extra) => Object.assign({ id: 'c1', alterado: 't', dados: dados, fila: fila }, extra);
  chk('fila: caso salvo pela 0.20 (sem a marca) nunca é enviado, mesmo com a declaração', C.filaPodeEnviar({ id: 'c0', dados: dOk }, ana) === false && C.filaPodeEnviar({ id: 'c0', dados: dOk, fila: null }, ana) === false, 'false');
  chk('fila: sem a declaração de que as imagens não identificam o paciente, nada sobe', C.filaPodeEnviar(recFila(f1, { semIdentificacao: false }), ana) === false && C.filaPodeEnviar(recFila(f1, {}), ana) === false && C.filaPodeEnviar(recFila(f1, { semIdentificacao: 'sim' }), ana) === false, 'false');
  chk('fila: com a marca e a declaração, sobe; para outra pessoa, outro banco ou sem banco, não', C.filaPodeEnviar(recFila(f1, dOk), ana) === true && C.filaPodeEnviar(recFila(f1, dOk), { destino: 'central', dono: 'bruno' }) === false && C.filaPodeEnviar(recFila(f1, dOk), { destino: 'nuvem', dono: 'ana' }) === false && C.filaPodeEnviar(recFila(f1, dOk), null) === false, 'true');
  chk('fila: caso de base externa (treino) nunca entra', C.filaPodeEnviar(recFila(f1, dOk, { codigo: 'RBF-0001' }), ana) === false, 'false');
  let fOk = C.filaDepois(f2, 2, true, 't9');
  chk('fila: envio aceito sem mudança no meio -> sai da fila', fOk.pendente === false && fOk.imgs.length === 0 && fOk.enviado === 't9' && C.filaPodeEnviar(recFila(fOk, dOk), ana) === false, JSON.stringify(fOk));
  let fMeio = C.filaDepois(f2, 1, true, 't9');
  chk('fila: o caso mudou enquanto era enviado (seq maior) -> continua na fila, com as imagens', fMeio.pendente === true && fMeio.imgs.join() === 'ap,pf' && fMeio.enviado === 't9', JSON.stringify(fMeio));
  let fErr = C.filaDepois(f2, 2, false, 't9', 'rede');
  chk('fila: envio falhou -> continua pendente, conta a tentativa e tenta de novo', fErr.pendente === true && fErr.tentativas === 1 && fErr.erro === 'rede' && fErr.imgs.join() === 'ap,pf' && C.filaPodeEnviar(recFila(fErr, dOk), ana) === true, JSON.stringify(fErr));
  let fRec = C.filaDepois(f2, 2, false, 't9', 'proibido');
  chk('fila: recusa definitiva do servidor não é repetida até o caso mudar', C.filaPodeEnviar(recFila(fRec, dOk), ana) === false && C.filaPodeEnviar(recFila(C.filaMarca(fRec, 'central', 'ana', [], 't10'), dOk), ana) === true && C.filaErro('proibido').definitivo === true && C.filaErro('rede').definitivo === false, fRec.erro);
  chk('fila: espera entre tentativas cresce de 15 s até 5 min', C.filaEspera(1) === 15000 && C.filaEspera(2) === 30000 && C.filaEspera(3) === 60000 && C.filaEspera(20) === 300000 && C.filaEspera(0) === 15000, [1, 2, 3, 20].map(C.filaEspera).join());
  chk('fila: mensagens de erro em português, sem código cru', ['rede', 'indisponivel', 'codigo_invalido', 'proibido', 'pedido_invalido', 'sem_imagem', 'grande_demais'].every(c => !C.filaErro(c).texto.includes(c)) && C.filaErro('xyz').texto.includes('xyz'), C.filaErro('rede').texto);
  // roteiro: sem rede, depois com rede, depois de novo -> uma linha só no servidor
  {
    const servidor = new Map(); let rede = false, envios = 0;
    let rec = recFila(C.filaMarca(null, 'central', 'ana', ['ap'], 't1'), dOk);
    const roda = () => { if (!C.filaPodeEnviar(rec, ana)) return; const seq = rec.fila.seq; envios++; if (rede) servidor.set(rec.id, { imgs: rec.fila.imgs.slice() }); rec = Object.assign({}, rec, { fila: C.filaDepois(rec.fila, seq, rede, 't', rede ? null : 'rede') }); };
    roda(); roda(); const antes = servidor.size, pend = rec.fila.pendente, tent = rec.fila.tentativas;
    rede = true; roda(); roda(); roda();
    chk('fila: duas tentativas sem rede e depois com rede -> o caso sobe uma vez só, sai da fila e não é reenviado', antes === 0 && pend === true && tent === 2 && servidor.size === 1 && envios === 3 && rec.fila.pendente === false && servidor.get('c1').imgs.join() === 'ap', envios + ' envios, ' + servidor.size + ' caso no servidor');
  }
  chk('fila: cópia do caso que já está inteiro no banco sai do aparelho quando o caso não está aberto; rascunho pendente e caso da 0.20 ficam', C.filaDescartavel(recFila(fOk, dOk), null) === true && C.filaDescartavel(recFila(fOk, dOk), 'c1') === false && C.filaDescartavel(recFila(fErr, dOk), null) === false && C.filaDescartavel({ id: 'c0', dados: dOk }, null) === false, 'descartável');
  const lista = C.filaJunta([{ id: 'a', alterado: '2026-12-01' }, { id: 'b', alterado: '2026-12-02' }], [recFila(f1, dOk, { id: 'b', alterado: '2026-12-05' }), recFila(f1, {}, { id: 'c', alterado: '2026-12-04' }), { id: 'd', alterado: '2026-12-06', dados: dOk }, recFila(C.filaMarca(null, 'central', 'bruno', [], 't'), dOk, { id: 'e', alterado: '2026-12-06' }), recFila(fOk, dOk, { id: 'a', alterado: '2026-11-01' })], ana);
  chk('lista com banco: casos do banco mais os rascunhos pendentes deste aparelho, sem repetir; caso da 0.20 e de outra pessoa ficam de fora', lista.map(r => r.id).join() === 'b,c,a' && lista[0].soAqui === true && lista[0].faltaDeclaracao === false && lista[1].faltaDeclaracao === true && !lista[2].soAqui, lista.map(r => r.id + (r.soAqui ? '*' : '')).join());
  chk('lista sem rede: aparecem os rascunhos deste aparelho', C.filaJunta(null, [recFila(f1, dOk, { id: 'b' })], ana).length === 1, '1');
  // aviso "N casos só neste aparelho"
  const recsLocal = [{ id: '1', alterado: '2026-12-02', exportado: null }, { id: '2', alterado: '2026-12-02', exportado: '2026-12-03' }, { id: '3', alterado: '2026-12-05', exportado: '2026-12-03' }];
  let sa = C.soAqui(recsLocal, 'local', null);
  chk('só neste aparelho, modo local: conta os que não foram exportados ou mudaram depois', sa.n === 2, JSON.stringify(sa));
  chk('aviso, modo local: "2 casos só neste aparelho" com o estado da proteção do navegador', C.soAquiTexto(sa, 'local', true) === '2 casos só neste aparelho, ainda sem exportar. O navegador informou que não apaga estes dados sozinho.' && C.soAquiTexto(sa, 'local', false).includes('pode apagar estes dados se faltar espaço no aparelho: exporte os casos.') && C.soAquiTexto(sa, 'local', null).includes('não informou se protege estes dados'), C.soAquiTexto(sa, 'local', false));
  sa = C.soAqui([recFila(f1, dOk), recFila(f1, {}, { id: 'c2' }), recFila(fRec, dOk, { id: 'c3' }), recFila(fOk, dOk, { id: 'c4' }), { id: 'c0', dados: dOk, alterado: 't' }, recFila(C.filaMarca(null, 'central', 'bruno', [], 't'), dOk, { id: 'c5' })], 'central', ana);
  chk('só neste aparelho, com banco: conta os rascunhos na fila; diz em quantos falta a declaração, quantos o servidor recusou e quantos estão fora do banco', sa.n === 3 && sa.semDeclaracao === 1 && sa.recusados === 1 && sa.outros === 2, JSON.stringify(sa));
  const txa = C.soAquiTexto(sa, 'central', false);
  chk('aviso, com banco: texto com o número, a declaração que falta e o que fazer', txa.startsWith('3 casos só neste aparelho: ainda não foram para o banco de casos do projeto.') && txa.includes('Em 1 deles falta marcar que as imagens não identificam o paciente; sem isso nada é enviado.') && txa.includes('Há 2 casos guardados neste aparelho fora do banco de casos do projeto: o app não envia') && txa.includes('mantenha o app aberto com internet até o envio, ou exporte os casos.'), txa);
  chk('aviso: sem caso só neste aparelho, não aparece', C.soAquiTexto(C.soAqui([], 'local', null), 'local', false) === '' && C.soAquiTexto(C.soAqui([recFila(fOk, dOk)], 'central', ana), 'central', false) === '' && C.soAquiTexto(C.soAqui([{ id: '2', alterado: 'a', exportado: 'b' }], 'local', null), 'local', null) === '', 'vazio');
  chk('aviso: quando só há casos fora do banco, não promete envio', C.soAquiTexto({ n: 0, semDeclaracao: 0, recusados: 0, outros: 1 }, 'central', false) === 'Há 1 caso guardado neste aparelho fora do banco de casos do projeto: o app não envia; saia do código de acesso para ver e exportar. O navegador pode apagar estes dados se faltar espaço no aparelho: exporte esses casos.' && C.soAquiTexto({ n: 0, semDeclaracao: 0, recusados: 0, outros: 1 }, 'nuvem', false) === '', C.soAquiTexto({ n: 0, semDeclaracao: 0, recusados: 0, outros: 1 }, 'central', false));
  chk('aviso: 1 caso no singular', C.soAquiTexto({ n: 1, semDeclaracao: 1, recusados: 0, outros: 0 }, 'central', true).startsWith('1 caso só neste aparelho: ainda não foi para o banco de casos do projeto. Em 1 falta marcar'), C.soAquiTexto({ n: 1, semDeclaracao: 1, recusados: 0, outros: 0 }, 'central', true));
  chk('tela: o aviso permanente existe, lê navigator.storage.persisted() e não aparece na tela Treino', /<p class="hint so-aqui" id="soAqui" role="status" hidden><\/p>/.test(html) && ui.includes('navigator.storage.persisted()') && ui.includes("p.hidden = !p.textContent || tab === 'treino'") && ui.includes("$('soAqui').hidden = tn || !$('soAqui').textContent"), 'soAqui');
  // rascunho no aparelho em todos os modos, salvar ao ocultar, privacidade
  chk('tela: a gravação vai primeiro para o aparelho em todos os modos; o envio ao banco é da fila', ui.includes('saving = (dir ? remotoPut(rec, imgs) : idbPut(rec, imgs))') && ui.includes('function direto() { return remoto() && (!DB || semLocal); }') && ui.includes('l.filter(function (r) { return C.filaPodeEnviar(r, ctx); })'), 'saveNow e filaRoda');
  chk('tela: a marca da fila não sai do aparelho (o que é enviado é o mesmo de antes)', ui.includes('delete limpo.fila') && ui.includes('delete caso.fila') && ui.includes('delete doc.fila'), 'delete fila');
  chk('tela: salva quando a página fica oculta (visibilitychange e pagehide) e tenta de novo quando a internet volta', ui.includes("document.addEventListener('visibilitychange'") && ui.includes("window.addEventListener('pagehide', aoOcultar)") && ui.includes("window.addEventListener('online'") && ui.includes("if (document.visibilityState === 'hidden') { aoOcultar(); return; }"), 'eventos');
  chk('tela: rascunho aberto do aparelho não ganha a declaração sozinho (só o caso que veio do banco)', ui.includes('daNuvem: remoto() && !doAparelho') && ui.includes("$('semId').checked = d.semIdentificacao === true;"), 'daNuvem');
  chk('tela: caso do aparelho fora da fila deste banco não é aberto nos modos com banco (não pode ser enviado por engano)', ui.includes('var meu = !!loc.rec && C.filaDoCtx(loc.rec, ctx)') && ui.includes('function (e) { if (meu) return loc; throw e; }'), 'dbGet');
  chk('tela: Novo caso, Abrir e importar perguntam antes de descartar um caso que não foi salvo', (ui.match(/guardaAntes\(\)/g) || []).length >= 4 && ui.includes("rotulo: 'Voltar ao caso', principal: true"), 'guardaAntes');
  // botão voltar
  chk('abas: #treino continua valendo; as abas do úmero não mudam o endereço', C.abaEndereco('treino') === '#treino' && ['pontos', 'achados', 'paciente', 'resultado', 'casos'].every(t => C.abaEndereco(t) === ''), '#treino');
  chk('abas: o voltar acha a aba pelo endereço ou pelo histórico; sem nada (ou o antigo #fratura), Imagem', C.abaDoEndereco('#fratura', null) === 'pontos' && C.abaDoEndereco('#treino', { uprx: 'casos' }) === 'treino' && C.abaDoEndereco('', { uprx: 'achados' }) === 'achados' && C.abaDoEndereco('', null) === 'pontos' && C.abaDoEndereco('', { uprx: 'xx' }) === 'pontos', 'abaDoEndereco');
  chk('tela: cada troca de aba entra no histórico (pushState) e o voltar (popstate) vai para a aba anterior', ui.includes("history.pushState(novo(s.concat(ch)), '', url)") && ui.includes("var aba = C.abaDoEndereco(location.hash, e.state);") && ui.includes("go(aba, true);") && ui.includes('guiaVai(g, true); return;') && ui.includes("if (location.hash === '#treino') go('treino');"), 'pushState e popstate');
  chk('tela: nada de innerHTML', !/innerHTML/.test(html), 'sem innerHTML');
} catch (e) { chk('WP4: as funções da foto, da fila e das abas existem no núcleo', false, e && e.message); }

// service worker (docs/sw.js): rede com limite de 3 s para abrir o app, cache primeiro para o resto, /api/ fora do cache
async function testaSw() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'docs', 'sw.js'), 'utf8');
  const monta = () => {
    const ouv = {}, loja = new Map(), relogios = [], redes = [], apagados = [];
    const cachesFalso = { open: async () => ({ put: async (req, res) => { loja.set(typeof req === 'string' ? req : req.url, res); }, addAll: async () => {} }), keys: async () => ['uprx-v3', 'uprx-0.21', 'uprx-0.21b', 'tfrx-v1', 'outro'],
      delete: async (k) => { apagados.push(k); return true; }, match: async (req, o) => { const u = typeof req === 'string' ? req : req.url; return loja.get(u) || ((o && o.ignoreSearch) ? loja.get(u.split('?')[0]) : undefined); } };
    const fetchFalso = (req) => new Promise((ok, no) => { redes.push({ req, ok, no }); });
    const selfFalso = { addEventListener: (t, fn) => { ouv[t] = fn; }, skipWaiting: () => {}, clients: { claim: () => {} } };
    new Function('self', 'caches', 'fetch', 'setTimeout', 'clearTimeout', src)(selfFalso, cachesFalso, fetchFalso, (fn, ms) => { relogios.push({ fn, ms, vivo: true }); return relogios.length; }, (i) => { if (relogios[i - 1]) relogios[i - 1].vivo = false; });
    const pede = (url, modo) => { const ev = { request: { url, method: 'GET', mode: modo || 'no-cors' }, resposta: null, respondWith(p) { this.resposta = Promise.resolve(p); }, waitUntil() {} }; ouv.fetch(ev); return ev; };
    return { loja, relogios, redes, pede, src, ouv, apagados };
  };
  const res = (nome, ok) => ({ nome, ok: ok !== false, type: 'basic', clone() { return this; } });
  const corre = (p, ms) => Promise.race([p, new Promise((r) => setImmediate(() => setImmediate(() => setImmediate(() => r('ESPERANDO'))))) ]);
  try {
    chk('sw: o nome do cache mudou e leva a versão do app', /const CACHE = 'uprx-0\.33'/.test(src) && src.includes("'uprx-" + C.VERSAO), (src.match(/const CACHE = '([^']+)'/) || [])[1]);
    chk('sw: o motor do leitor não passa pelo cache do app (o navegador e o app guardam o deles), e o modelo é rota /api/', /onnxruntime-web/.test(src) && !/wasm|modelo\//i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'sem respondWith');
    { const b = monta(); let ate = null; b.ouv.activate({ waitUntil(p) { ate = p; } }); await ate;
      chk('sw: na ativação apaga só os caches antigos deste app (uprx-), não os de outro app no mesmo endereço', b.apagados.join() === 'uprx-v3,uprx-0.21,uprx-0.21b', b.apagados.join()); }
    let a = monta(); a.loja.set('index.html', res('pagina-do-cache'));
    let ev = a.pede('https://site/app/', 'navigate');
    const antes = await corre(ev.resposta);
    const rel = a.relogios.filter(r => r.vivo)[0];
    if (rel) rel.fn();
    const depois = await corre(ev.resposta);
    chk('sw: Wi-Fi conectado sem tráfego -> depois de 3 s o app abre do cache, sem esperar a rede', antes === 'ESPERANDO' && !!rel && rel.ms === 3000 && depois && depois.nome === 'pagina-do-cache', (rel ? rel.ms + ' ms' : 'sem limite de tempo') + ' -> ' + (depois && depois.nome || depois));
    a.redes[0].ok(res('pagina-nova')); await corre(Promise.resolve());
    chk('sw: a rede que respondeu depois do limite ainda atualiza o cache para a próxima abertura', a.loja.get('https://site/app/') && a.loja.get('https://site/app/').nome === 'pagina-nova', String(a.loja.get('https://site/app/') && a.loja.get('https://site/app/').nome));
    a = monta(); a.loja.set('index.html', res('pagina-do-cache'));
    ev = a.pede('https://site/app/', 'navigate'); a.redes[0].ok(res('pagina-nova'));
    let r = await corre(ev.resposta);
    chk('sw: com rede boa, abre a versão da rede (a versão nova aparece logo) e o relógio é cancelado', r && r.nome === 'pagina-nova' && a.relogios.every(q => !q.vivo), r && r.nome);
    a = monta(); a.loja.set('index.html', res('pagina-do-cache'));
    ev = a.pede('https://site/app/?x=1', 'navigate'); a.redes[0].no(new TypeError('sem rede'));
    r = await corre(ev.resposta);
    chk('sw: sem rede, abre do cache', r && r.nome === 'pagina-do-cache', r && r.nome);
    a = monta();
    ev = a.pede('https://site/app/', 'navigate'); const rl = a.relogios[0]; if (rl) rl.fn(); a.redes[0].ok(res('primeira-visita'));
    r = await corre(ev.resposta);
    chk('sw: primeira visita (sem cache), passados os 3 s continua esperando a rede', r && r.nome === 'primeira-visita', r && r.nome);
    a = monta(); a.loja.set('index.html', res('pagina-do-cache'));
    ev = a.pede('https://cdn/arquivo.wasm'); a.redes[0].no(new TypeError('sem rede'));
    r = await corre(ev.resposta.then((x) => x, () => 'FALHOU'));
    chk('sw: arquivo que não é a página e não está no cache falha como falha (não vira index.html)', r === 'FALHOU', r && (r.nome || r));
    a = monta(); a.loja.set('https://site/app/icon.svg', res('icone-do-cache'));
    ev = a.pede('https://site/app/icon.svg');
    r = await corre(ev.resposta);
    chk('sw: ícones e fontes saem do cache sem esperar a rede', r && r.nome === 'icone-do-cache', r && (r.nome || r));
    a = monta(); ev = a.pede('https://site/api/casos/listar');
    chk('sw: o servidor do projeto (/api/) nunca passa pelo cache', ev.resposta === null && a.redes.length === 0, 'sem respondWith');
  } catch (e) { chk('sw: o service worker roda no teste', false, e && e.message); }
}


// --- 0.27: estratificação do tratamento (cinco grupos por osso e paciente, com o papel de cada opção)
{
  const F = { v_ap: true, v_y: true, v_ax: false, lux: 'nao', headsplit: 'nao', fx_tm: false, rot: 'neutra', partes: '4', impac: 'nao' };
  const P = { demanda: 'moderada', indep: 'independente', cog: 'preservada', comorb: 'nao', tabaco: 'nao' };
  const mk = (m, f, c) => ({ m: Object.assign({}, m), f: Object.assign({}, F, f), c: Object.assign({}, P, c), T: C.T });
  const roda = (m, f, c) => { const ctx = mk(m, f, c), r = C.evaluate(ctx); return { ctx, r, e: C.estratoDo(r, ctx) }; };
  const papel = (e, id) => { const o = e && e.opcoes.find(o => o.id === id); return o ? o.papel : undefined; };
  const pap = (e) => e ? e.opcoes.map(o => o.id + ':' + (o.papel || '-')).join(' ') : '(nenhum)';
  const NOTA = { E: 0, D: 1, A: 2, P: 3 };
  const cirMax = (e) => Math.max(-1, ...e.opcoes.filter(o => o.id !== 'naoop' && o.papel).map(o => NOTA[o.papel]));
  const linhasDe = (e) => e.opcoes.reduce((l, o) => l.concat(o.detalhes.map(x => ({ op: o.id, l: x }))), []);

  // 1 a 10 e 14: uma varredura só
  const ruim = { muda: [], naoNulo: [], padrao: [], hemi: [], fonte: [], pop: [], contra: [], marca: [], reserva: [], vasc: [], invar: [] };
  const anota = (k, t) => { if (ruim[k].length < 3) ruim[k].push(t); };
  let n = 0, comEstrato = 0;
  const PAC = [{}, { demanda: 'baixa' }, { indep: 'parcial' }, { indep: 'dependente' }, { cog: 'grave' }, { comorb: 'sim' }, { comorb: '' }, { cog: null }, { demanda: null, tabaco: '' }, { tabaco: 'sim' }];
  const FX = [{}, { impac: 'valgo' }, { fx_tm: true, gtMm: 3 }, { fx_tm: true, gtMm: 7 }, { fx_tm: true, gtMm: 12 }, { lux: 'anterior', v_ax: true }, { com_med: true }, { headsplit: 'suspeita' }, { headsplit: 'suspeita', tc: 'com_headsplit' }];
  for (const idade of [30, 45, 58, 60, 62, 64, 65, 69, 70, 74, 80, 84, 90])
    for (const partes of ['1', '2', '3', '4'])
      for (const nsa of [85, 100, 112, 125, 135, 150, 165])
        for (const tr of [5, 30, 60, 120])
          for (const pc of PAC) for (const fx0 of FX) {
            const fx = Object.assign({ partes }, fx0), gt = fx.gtMm; delete fx.gtMm;
            const m = { nsa, translPct: tr, pfAng: 15, dti: idade % 2 ? 1.5 : 1.2, calcarMm: 10, hingeMm: 1 }; if (gt) m.gtMm = gt;
            const ctx = mk(m, fx, Object.assign({ idade }, pc)), r = C.evaluate(ctx), antes = JSON.stringify([r, ctx.m, ctx.f, ctx.c]);
            const e = C.estratoDo(r, ctx), rot = idade + 'a ' + partes + 'p ' + nsa + '° ' + tr + '% ' + JSON.stringify(pc) + JSON.stringify(fx0) + ' -> ' + r.estado + ' | ' + pap(e);
            n++;
            if (JSON.stringify([r, ctx.m, ctx.f, ctx.c]) !== antes || JSON.stringify(C.evaluate(mk(m, fx, Object.assign({ idade }, pc)))) !== JSON.stringify(r)) anota('muda', rot);
            if ((r.estado === 'urgente' || C.SEM_SUGESTAO.includes(r.estado) || /^sem_/.test(r.estado)) && e) anota('naoNulo', rot);
            if (!e) continue;
            comEstrato++;
            if (r.level !== 'ok' && e.opcoes.some(o => o.papel === 'P')) anota('padrao', rot);
            if (r.estado === 'head_split') { if (!e.semPapeis || e.opcoes.some(o => o.papel)) anota('padrao', rot); continue; }
            if (idade >= 60 && (e.opcoes.some(o => o.id === 'hemi' && o.papel !== 'E') || e.opcoes.some(o => o.id === 'artro'))) anota('hemi', rot);
            for (const { op, l } of linhasDe(e)) {
              if (/\d/.test(l.texto) && !(l.fontes.length && l.fontes.every(q => /^\d{6,9}$/.test(String(q.pmid || '')) || /pubmed\.ncbi\.nlm\.nih\.gov\/\d+|ncbi\.nlm\.nih\.gov\/pmc|pmc\.ncbi\.nlm\.nih\.gov|doi\.org\/|surgeryreference\.aofoundation\.org\//.test(q.u)) && l.fontes.some(q => !/aofoundation/.test(q.u)) && l.pop)) anota('fonte', op + ': ' + l.texto.slice(0, 80) + ' | ' + l.fontes.map(q => q.u).join(' ') + ' | pop: ' + l.pop);
              const nomes = l.fontes.map(q => q.n).join(' ') + ' ' + l.texto;
              if ((e.osso === 'tm') && /PROFHER|NITEP/.test(nomes)) anota('pop', 'PROFHER/NITEP no tubérculo isolado: ' + rot);
              if (/13 pontos de Constant|superou a placa/.test(l.texto + ' ' + l.det) && !((idade >= 65 && idade <= 85) && (partes === '3' || partes === '4') && !r.soTM)) anota('pop', 'DelPhi fora de 65-85 em 3-4 partes: ' + l.texto.slice(0, 60) + ' | ' + rot);
              if (/placa em 3 ou 4 partes|Placa nas fraturas complexas|Placa em 3 ou 4 partes/.test(l.texto) && !(e.osso === 'p34' || e.osso === 'p34_valgo')) anota('pop', 'placa de 3-4 partes fora de 3-4 partes: ' + rot);
            }
            if (e.opcoes.some(o => o.id === 'reversa') && !(e.osso === 'p34' || e.osso === 'p34_valgo')) anota('pop', 'reversa fora de 3-4 partes: ' + rot);
            for (const o of e.opcoes) if (o.detalhes.some(l => /^Pesa contra/.test(l.texto)) && !o.linhas.some(l => /^Pesa contra/.test(l.texto))) anota('contra', rot);
            for (const k of ['alerta', 'excecao']) if (e.marcas.includes(k) && !e.marcasVisiveis.includes(k)) anota('marca', rot);
            if (e.marcasVisiveis.length > 2) anota('marca', rot);
            const emBranco = pc.comorb === '' || pc.cog === null || pc.demanda === null;
            if (idade >= 60 && emBranco && (e.paciente === 'com' || / com reserva/.test(e.nome))) anota('reserva', rot);
            if (idade >= 60 && emBranco && e.paciente === 'a_informar' && e.osso !== 'sem_desvio') {
              // a reserva a informar só mostra papéis quando nenhuma resposta possível os mudaria
              const resp = pc.comorb === '' ? [{ comorb: 'nao' }, { comorb: 'sim' }] : pc.cog === null ? [{ cog: 'preservada' }, { cog: 'grave' }] : [{ demanda: 'baixa' }, { demanda: 'moderada' }, { demanda: 'alta' }];
              const vs = resp.map(x => { const cx = mk(m, fx, Object.assign({ idade }, pc, x)); return pap(C.estratoDo(C.evaluate(cx), cx)); });
              const iguais = vs.every(v => v === vs[0]);
              if (e.semPapeis ? (iguais || e.opcoes.length) : (!iguais || pap(e) !== vs[0])) anota('invar', rot + ' || ' + vs.join(' / '));
            }
            if (e.marcas.includes('vascular') && e.opcoes.some(o => ['fix', 'placa', 'fixtm'].includes(o.id) && o.papel === 'E')) anota('vasc', rot);
          }
  chk('0.27 estrato (1): calcular o estrato não muda a caixa nem os dados do caso, em ' + n + ' combinações (' + comEstrato + ' com estrato)', ruim.muda.length === 0 && comEstrato > 5000, ruim.muda.join(' ## '));
  chk('0.27 estrato (2): sem estrato na urgência, nos estados sem sugestão e nos "sem_*"', ruim.naoNulo.length === 0, ruim.naoNulo.join(' ## '));
  chk('0.27 estrato (3): nenhum PADRÃO fora da caixa verde; head-split confirmado sem papéis', ruim.padrao.length === 0, ruim.padrao.join(' ## '));
  chk('0.27 estrato (5): a partir de 60 anos a hemiartroplastia nunca passa de EVITAR', ruim.hemi.length === 0, ruim.hemi.join(' ## '));
  chk('0.27 estrato (6): toda linha com número tem fonte com PMID ou com link do PubMed, do PMC ou doi.org (a AO Surgery Reference só acompanhada de outra) e a população', ruim.fonte.length === 0, ruim.fonte.join(' ## '));
  chk('0.27 estrato (7): cada fonte só na população dela (reversa e placa de 3-4 partes, DelPhi de 65 a 85, PROFHER e NITEP fora do tubérculo isolado)', ruim.pop.length === 0, ruim.pop.join(' ## '));
  chk('0.27 estrato (8): a linha "Pesa contra" nunca é cortada pelo limite de 3 linhas', ruim.contra.length === 0, ruim.contra.join(' ## '));
  chk('0.27 estrato (9): [alerta] e [exceção] sempre entre as duas marcações visíveis', ruim.marca.length === 0, ruim.marca.join(' ## '));
  chk('0.27 estrato (10): resposta em branco sobre o paciente nunca dá "com reserva"', ruim.reserva.length === 0, ruim.reserva.join(' ## '));
  chk('0.27 estrato (10): com a reserva a informar, os papéis só aparecem quando nenhuma resposta os mudaria', ruim.invar.length === 0, ruim.invar.join(' ## '));
  chk('0.27 estrato (14): com alerta vascular, a fixação nunca fica em EVITAR', ruim.vasc.length === 0, ruim.vasc.join(' ## '));

  // 4. monotonia: piorar a translação, o varo ou o tubérculo não baixa o papel cirúrgico mais alto nem tira [alerta] ou [exceção]
  {
    const quebra = [];
    const serie = (nome, casos) => {
      let ant = null;
      for (const [rot, x] of casos) {
        if (!x.e || x.e.semPapeis) { ant = null; continue; }
        if (ant && ant[1].e.osso === x.e.osso) {
          if (cirMax(x.e) < cirMax(ant[1].e)) quebra.push(nome + ': ' + ant[0] + ' [' + pap(ant[1].e) + '] -> ' + rot + ' [' + pap(x.e) + ']');
          for (const k of ['alerta', 'excecao']) if (ant[1].e.marcas.includes(k) && !x.e.marcas.includes(k)) quebra.push(nome + ': perde [' + k + '] de ' + ant[0] + ' para ' + rot + ' (' + ant[1].r.estado + ' -> ' + x.r.estado + ')');
        }
        ant = [rot, x];
      }
    };
    for (const idade of [45, 62, 70, 84]) for (const partes of ['2', '3', '4']) for (const pc of [{}, { demanda: 'baixa' }, { indep: 'dependente' }]) {
      const base = { nsa: 135, translPct: 5, pfAng: 15, dti: 1.5, calcarMm: 10, hingeMm: 1 }, quem = idade + 'a ' + partes + 'p ' + JSON.stringify(pc);
      for (const nsa of [135, 112, 90]) serie('translação, ' + quem + ' ' + nsa + '°', [5, 30, 60, 90, 120].map(t => [t + '%', roda(Object.assign({}, base, { nsa, translPct: t }), { partes }, Object.assign({ idade }, pc))]));
      for (const tr of [5, 60]) serie('varo, ' + quem + ' ' + tr + '%', [135, 125, 112, 100, 85].map(a => [a + '°', roda(Object.assign({}, base, { nsa: a, translPct: tr }), { partes }, Object.assign({ idade }, pc))]));
    }
    for (const idade of [45, 62, 70, 84]) for (const pc of [{}, { demanda: 'baixa' }, { indep: 'dependente' }])
      serie('tubérculo, ' + idade + 'a ' + JSON.stringify(pc), [2, 4, 6, 9, 12, 16].map(g => [g + ' mm', roda({ nsa: 135, translPct: 5, pfAng: 10, gtMm: g, dti: 1.5 }, { partes: g > 10 ? '2' : '1', fx_tm: true }, Object.assign({ idade }, pc))]));
    chk('0.27 estrato (4): piorar a translação, o varo ou o desvio do tubérculo não baixa o papel cirúrgico mais alto nem tira [alerta] ou [exceção]', quebra.length === 0, quebra.slice(0, 4).join(' ## '));
  }

  // 11. migração da comorbidade e do tabagismo (de caixa de marcar para sim/não)
  {
    const rv = (c) => C.reservaDo(Object.assign({}, P, c));
    chk('0.27 estrato (11): comorbidade "false" de caso antigo conta como não informada; "true" vira sim',
      rv({ comorb: false }).nivel === null && rv({ comorb: false }).faltam.join().includes('comorbidade') && rv({ comorb: undefined }).nivel === null && rv({ comorb: true }).nivel === 'fragil' && rv({ comorb: 'sim' }).nivel === 'fragil' && rv({ comorb: 'nao' }).nivel === 'com',
      JSON.stringify([rv({ comorb: false }), rv({ comorb: true }).nivel]));
    chk('0.27 estrato (11, tela): ao abrir caso antigo, a caixa marcada vira "sim" e a desmarcada fica em branco',
      html.includes("var sn = function (v) { return v === true ? 'sim' : ((v === 'sim' || v === 'nao') ? v : ''); };") && html.includes("setRadio('comorb', sn(c.comorb)); setRadio('tabaco', sn(c.tabaco));")
      && html.includes("comorb: radio('comorb') || '', tabaco: radio('tabaco') || ''") && !/id="comorb"|id="tabaco"/.test(html), '');
    const fumaSim = roda({ nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 }, { partes: '2' }, { idade: 72, tabaco: 'sim' }), fumaAntigo = roda({ nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 }, { partes: '2' }, { idade: 72, tabaco: true });
    const fumaBranco = roda({ nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 }, { partes: '2' }, { idade: 72, tabaco: '' }), fumaFalso = roda({ nsa: 135, translPct: 10, pfAng: 20, dti: 1.5 }, { partes: '2' }, { idade: 72, tabaco: false });
    chk('0.27 estrato (11): tabagismo "sim" (ou a caixa antiga marcada) aciona a regra do fumo; em branco ou "false" não',
      fumaSim.r.fired.includes('R31') && fumaAntigo.r.fired.includes('R31') && !fumaBranco.r.fired.includes('R31') && !fumaFalso.r.fired.includes('R31'), [fumaSim, fumaAntigo, fumaBranco, fumaFalso].map(x => x.r.fired.includes('R31')).join());
  }

  // 12. TC: confirmado, descartado, não feita
  {
    const m = { nsa: 130, translPct: 20, pfAng: 10, dti: 1.5 };
    const conf = roda(m, { partes: '3', headsplit: 'suspeita', tc: 'com_headsplit' }, { idade: 70 }), semSusp = roda(m, { partes: '3', headsplit: 'nao', tc: 'com_headsplit' }, { idade: 70 });
    const desc = roda(m, { partes: '3', headsplit: 'suspeita', tc: 'sem_headsplit' }, { idade: 70 }), ref = roda(m, { partes: '3' }, { idade: 70 });
    const pend = roda(m, { partes: '3', headsplit: 'suspeita', tc: 'nao_feita' }, { idade: 70 }), branco = roda(m, { partes: '3', headsplit: 'suspeita' }, { idade: 70 });
    chk('0.27 estrato (12): head-split confirmado na TC -> estado próprio, âmbar, R51, sem PADRÃO e sem papéis (mesmo sem a suspeita marcada)',
      conf.r.estado === 'head_split' && conf.r.level === 'warn' && conf.r.fired.includes('R51') && conf.e.semPapeis && conf.e.opcoes.length === 4 && conf.e.opcoes.every(o => !o.papel) && semSusp.r.estado === 'head_split'
      && C.opcoesConduta(conf.r).length === 0 && C.papelDe('reversa', conf.e) === null, conf.r.estado + ' | ' + pap(conf.e));
    chk('0.27 estrato (12): suspeita com TC sem head-split -> o caso volta aos estratos, igual ao caso sem suspeita',
      desc.r.estado === ref.r.estado && desc.r.title === ref.r.title && pap(desc.e) === pap(ref.e) && !desc.r.fired.includes('R03') && !desc.r.fired.includes('R51'), desc.r.estado + ' | ' + pap(desc.e));
    chk('0.27 estrato (12): suspeita com TC não feita (ou em branco) -> "TC antes de decidir", como antes, sem estrato',
      pend.r.estado === 'tc_antes' && branco.r.estado === 'tc_antes' && pend.e === null && branco.e === null && pend.r.fired.includes('R03'), pend.r.estado + ' / ' + branco.r.estado);
    const s1 = C.sga2019(m, mk(m, { partes: '3', headsplit: 'suspeita', tc: 'sem_headsplit' }, {}).f, { idade: 70 }), s2 = C.sga2019(m, mk(m, { partes: '3' }, {}).f, { idade: 70 });
    chk('0.27 estrato (12): no St. Gallen, a TC sem head-split desfaz a suspeita', JSON.stringify(s1) === JSON.stringify(s2), JSON.stringify(s1));
  }

  // 13. fratura-luxação do tubérculo maior isolado já reduzida no PS
  {
    const m = { nsa: 135, translPct: 5, pfAng: 10, gtMm: 6, dti: 1.5 }, f0 = { partes: '1', fx_tm: true, lux: 'anterior', v_ax: true };
    const naoRed = roda(m, f0, { idade: 50 }), red = roda(m, Object.assign({ reduzidaPS: 'sim' }, f0), { idade: 50 });
    const comColo = roda(m, Object.assign({ reduzidaPS: 'sim', fx_cc: true }, f0, { partes: '2' }), { idade: 50 }), comColoSem = roda(m, Object.assign({ fx_cc: true }, f0, { partes: '2' }), { idade: 50 });
    chk('0.27 estrato (13): luxação com tubérculo isolado, sem a redução informada -> urgente, sem estrato', naoRed.r.estado === 'urgente' && naoRed.e === null, naoRed.r.estado);
    chk('0.27 estrato (13): já reduzida no PS com RX sem traço no colo -> sai da urgência, a luxação continua informada e o alerta vascular continua',
      red.r.estado !== 'urgente' && red.r.luxReduzida === true && red.ctx.f.lux === 'anterior' && red.r.fired.includes('R02b') && red.r.fired.includes('R48') && !!red.r.vascular && red.e && red.e.osso === 'tm' && red.e.marcas.includes('vascular') && red.e.marcas.includes('fora_ensaios'),
      red.r.estado + ' | ' + red.r.fired.join(',') + ' | ' + (red.e ? red.e.marcas.join(',') : ''));
    const m72 = roda(m, Object.assign({ reduzidaPS: 'sim' }, f0), { idade: 72 }), sgRed = C.sgaLinha(m72.r, C.sga2019(m72.ctx.m, m72.ctx.f, m72.ctx.c, C.T), m72.e);
    chk('0.27 estrato (13): com a luxação já reduzida, a linha do St. Gallen avisa que a árvore foi lida com a luxação presente (sem frase de divergência)', sgRed.conferir === true && sgRed.diverge === false && sgRed.frase.indexOf('Conferir: a árvore foi percorrida com a luxação marcada como presente') === 0, sgRed.linha + ' || ' + sgRed.frase);
    chk('0.27 estrato (13): com traço no colo, "reduzida no PS" não muda nada', comColo.r.estado === 'urgente' && JSON.stringify(comColo.r) === JSON.stringify(comColoSem.r), comColo.r.estado);
  }

  // 15. baixa reserva: leve x fragilidade
  {
    const m120 = { nsa: 135, translPct: 120, pfAng: 15, dti: 1.5, calcarMm: 10, hingeMm: 1 }, mVaro = { nsa: 85, translPct: 60, pfAng: 15, dti: 1.5, calcarMm: 10, hingeMm: 1 }, mLeve = { nsa: 135, translPct: 20, pfAng: 15, dti: 1.5, calcarMm: 10, hingeMm: 1 };
    const l2ex = roda(m120, { partes: '2' }, { idade: 75, demanda: 'baixa' }), l2al = roda(mVaro, { partes: '2' }, { idade: 75, demanda: 'baixa' }), l2 = roda(mLeve, { partes: '2' }, { idade: 75, demanda: 'baixa' });
    const mMed = Object.assign({ translDir: 'medial' }, m120);
    const f2ex = roda(mMed, { partes: '2' }, { idade: 75, indep: 'dependente' }), f2al = roda(mVaro, { partes: '2' }, { idade: 75, indep: 'dependente' }), f2lat = roda(m120, { partes: '2' }, { idade: 75, indep: 'dependente' });
    const l4ex = roda(m120, { partes: '4' }, { idade: 75, demanda: 'baixa' }), f4ex = roda(mMed, { partes: '4' }, { idade: 75, cog: 'grave' }), f4lat = roda(m120, { partes: '4' }, { idade: 75, cog: 'grave' }), l4 = roda(mLeve, { partes: '4' }, { idade: 75, demanda: 'baixa' });
    chk('0.27 estrato (15): na baixa reserva leve, [exceção] ou [alerta] levam a fixação a DISCUTIR; sem eles, EVITAR',
      l2ex.e.id === 'baixa_leve' && l2ex.e.marcas.includes('excecao') && papel(l2ex.e, 'fix') === 'D' && l2al.e.marcas.includes('alerta') && papel(l2al.e, 'fix') === 'D' && papel(l2.e, 'fix') === 'E'
      && papel(l4ex.e, 'placa') === 'D' && papel(l4.e, 'placa') === 'E' && papel(l4.e, 'reversa') === 'D', [l2ex, l2al, l2, l4ex, l4].map(x => pap(x.e)).join(' | '));
    const vascF = f2ex.e.marcas.includes('vascular');
    chk('0.27 estrato (15): na fragilidade, a fixação continua EVITAR com [alerta] ou [exceção]; com [vascular] vira DISCUTIR, com o motivo escrito',
      f2al.e.id === 'baixa_fragil' && f2al.e.marcas.includes('alerta') && !f2al.e.marcas.includes('vascular') && papel(f2al.e, 'fix') === 'E'
      && f2lat.e.marcas.includes('excecao') && !f2lat.e.marcas.includes('vascular') && papel(f2lat.e, 'fix') === 'E' && papel(f4lat.e, 'placa') === 'E'
      && vascF && papel(f2ex.e, 'fix') === 'D' && f2ex.e.opcoes.find(o => o.id === 'fix').linhas.some(l => /arterial|vascular/i.test(l.texto)) && papel(f4ex.e, 'placa') === 'D' && papel(f4ex.e, 'reversa') === 'D' && papel(f4ex.e, 'hemi') === 'E',
      [f2al, f2lat, f2ex, f4ex, f4lat].map(x => x.e.marcas.join(',') + ' ' + pap(x.e)).join(' | '));
  }

  // 16. impactada em valgo, 3 ou 4 partes, com reserva
  {
    const out = [];
    for (const idade of [60, 64, 65, 69, 70, 74, 85]) for (const dti of [1.2, 1.4, 1.6, undefined]) for (const partes of ['3', '4']) {
      const m = { nsa: 155, translPct: 20, pfAng: 15, calcarMm: 10, hingeMm: 1 }; if (dti) m.dti = dti;
      const x = roda(m, { partes, impac: 'valgo' }, { idade });
      if (!x.e) { out.push(idade + ' ' + dti + ': sem estrato (' + x.r.estado + ')'); continue; }
      const espera = (idade <= 69 && dti >= 1.4) ? 'D' : 'E';
      if (x.e.id !== 'valgo' || papel(x.e, 'reversa') !== 'D' || papel(x.e, 'placa') !== espera || papel(x.e, 'naoop') !== 'A' || papel(x.e, 'hemi') !== 'E') out.push(idade + 'a DTI ' + dti + ' ' + partes + 'p: ' + x.e.id + ' ' + pap(x.e));
    }
    chk('0.27 estrato (16): no valgo, a reversa nunca é ALTERNATIVA; a placa é DISCUTIR só de 60 a 69 anos com DTI de 1,4 ou mais', out.length === 0, out.slice(0, 4).join(' ## '));
  }

  // 17. placa de 60 a 64 anos em 3 ou 4 partes: DISCUTIR só com as quatro condições
  {
    const bom = { nsa: 130, translPct: 20, pfAng: 10, dti: 1.5, calcarMm: 10, hingeMm: 1 };
    const ok = roda(bom, { partes: '3' }, { idade: 62 }), dtiBaixo = roda(Object.assign({}, bom, { dti: 1.2 }), { partes: '3' }, { idade: 62 }), semDti = roda({ nsa: 130, translPct: 20, pfAng: 10, calcarMm: 10, hingeMm: 1 }, { partes: '3' }, { idade: 62 });
    const comin = roda(bom, { partes: '3', com_med: true }, { idade: 62 }), hertel = roda(Object.assign({}, bom, { calcarMm: 5, hingeMm: 4 }), { partes: '3' }, { idade: 62 }), semHertel = roda({ nsa: 130, translPct: 20, pfAng: 10, dti: 1.5 }, { partes: '3' }, { idade: 62 });
    const aos65 = roda(bom, { partes: '3' }, { idade: 65 }), aos72 = roda(bom, { partes: '3' }, { idade: 72 });
    const txt = (x) => x.e.opcoes.find(o => o.id === 'placa').detalhes.map(l => l.texto).join(' ');
    chk('0.27 estrato (17): placa de 60 a 64 em 3 partes -> DISCUTIR com DTI de 1,4 ou mais, sem cominuição medial e Hertel ausente',
      papel(ok.e, 'placa') === 'D' && ok.e.marcas.includes('fronteira_idade') && papel(ok.e, 'reversa') === 'A' && papel(ok.e, 'hemi') === 'E', pap(ok.e));
    chk('0.27 estrato (17): faltando uma das condições (ou a medida), a placa fica EVITAR e a linha diz qual faltou',
      papel(dtiBaixo.e, 'placa') === 'E' && txt(dtiBaixo).includes('DTI abaixo de 1,4') && papel(semDti.e, 'placa') === 'E' && txt(semDti).includes('DTI não medido') && papel(comin.e, 'placa') === 'E' && txt(comin).includes('cominuição medial')
      && papel(hertel.e, 'placa') === 'E' && txt(hertel).includes('critério de Hertel presente') && papel(semHertel.e, 'placa') === 'E' && txt(semHertel).includes('critérios de Hertel não medidos'),
      [dtiBaixo, semDti, comin, hertel, semHertel].map(x => pap(x.e)).join(' | '));
    chk('0.27 estrato (17): a partir de 65 anos, com reserva e sem valgo, a placa é EVITAR mesmo com osso bom', papel(aos65.e, 'placa') === 'E' && papel(aos72.e, 'placa') === 'E', pap(aos65.e));
    // divergência com o St. Gallen quando ele indica a placa e o estrato diz EVITAR
    const sg = C.sga2019(aos72.ctx.m, aos72.ctx.f, aos72.ctx.c, C.T), ln = C.sgaLinha(aos72.r, sg, aos72.e), ln62 = C.sgaLinha(ok.r, C.sga2019(ok.ctx.m, ok.ctx.f, ok.ctx.c, C.T), ok.e);
    chk('0.27 estrato (17): St. Gallen indicando placa com o estrato em EVITAR -> frase de divergência com os números (11% contra 14%; 43%)',
      /placa/.test(ln.linha) && ln.diverge === true && ln.frase.indexOf('Diverge do estrato') === 0 && ln.frase.includes('EVITAR') && ln.frase.includes('43%') && ln.papelEstrato === 'E', ln.linha + ' || ' + ln.frase);
    chk('0.27 estrato (17): com a placa em DISCUTIR (62 anos, quatro condições), sem frase de divergência', /placa/.test(ln62.linha) && ln62.frase === '' && ln62.papelEstrato === 'D', ln62.linha + ' || ' + ln62.frase + ' || ' + ln62.papelEstrato);
  }

  // 18. vinhetas V1 e V2: 74 anos, 4 partes, 100° e 130°
  {
    const v1 = roda({ nsa: 100, translPct: 30, pfAng: 15, dti: 1.3 }, {}, { idade: 74 }), v2 = roda({ nsa: 130, translPct: 30, pfAng: 15, dti: 1.3 }, {}, { idade: 74 });
    chk('0.27 estrato (18): 74 anos e 4 partes com 100° e com 130° -> os dois títulos começam por "Decisão compartilhada" e os papéis são os mesmos',
      v1.r.title === 'Decisão compartilhada, com alerta: não operatório ou artroplastia reversa' && v2.r.title.indexOf('Decisão compartilhada') === 0 && v1.r.estado === 'alerta' && v2.r.estado === 'decisao_compartilhada'
      && pap(v1.e) === pap(v2.e) && pap(v1.e) === 'naoop:A reversa:A placa:E hemi:E' && v1.e.marcasVisiveis.join() === 'alerta' && v2.e.marcas.length === 0, v1.r.title + ' | ' + v2.r.title + ' | ' + pap(v1.e));
    const ex = roda({ nsa: 135, translPct: 120, pfAng: 15, dti: 1.3 }, {}, { idade: 74 });
    chk('0.27 estrato (18): 74 anos, 4 partes, translação de 120% -> "Decisão compartilhada, com critério para discutir cirurgia"', ex.r.estado === 'excecao_cirurgia' && ex.r.title.indexOf('Decisão compartilhada, com critério para discutir cirurgia') === 0 && ex.e.marcas.includes('excecao'), ex.r.title);
  }

  // 19. os três casos de referência da proposta (seção 6)
  {
    const a = roda({ nsa: 130, translPct: 80, pfAng: 20, pfTranslPct: 20, dti: 1.6, calcarMm: 12, hingeMm: 1 }, { partes: '2', fx_cc: true }, { idade: 45, demanda: 'alta' });
    const oa = a.e.opcoes, t = (o) => o.linhas.map(l => l.texto).join(' ');
    chk('0.27 estrato (19a): 45 anos, 2 partes, translação de 80% -> "Jovem desviada", fixação e não operatório como ALTERNATIVA, sem artroplastia',
      a.r.title === 'Discutir cirurgia com ombrista' && a.e.nome === 'Jovem desviada · 2 partes' && a.e.intro.includes('Abaixo de 60 anos nenhum ensaio decide') && pap(a.e) === 'fix:A naoop:A'
      && oa[0].nome === 'Redução e fixação (placa ou haste)' && oa[0].papelNome === 'ALTERNATIVA' && t(oa[0]).includes('98% operariam') && oa[0].linhas[0].ev === 'Consenso' && oa[0].linhas[0].fontes[0].n === 'Neer Circle 2025'
      && !oa[0].detalhes.some(l => /abaixo de 50 anos/i.test(l.texto)) && a.e.nota.includes('empatadas'), a.r.title + ' | ' + a.e.nome + ' | ' + pap(a.e) + ' | ' + t(oa[0]));
    const sa = C.sgaLinha(a.r, C.sga2019(a.ctx.m, a.ctx.f, a.ctx.c, C.T), a.e);
    chk('0.27 estrato (19a): St. Gallen na mesma direção -> sem frase de divergência', /placa bloqueada/.test(sa.linha) && sa.frase === '', sa.linha + ' || ' + sa.frase);

    const mb = { nsa: 155, translPct: 20, pfAng: 20, pfTranslPct: 15, gtMm: 7, dti: 1.3, calcarMm: 10, hingeMm: 1 };
    const b = roda(mb, { partes: '3', fx_cc: true, fx_tm: true, impac: 'valgo' }, { idade: 72 }), ob = b.e.opcoes;
    chk('0.27 estrato (19b): 72 anos, 3 partes em valgo -> não operatório ALTERNATIVA, reversa DISCUTIR, placa e hemi EVITAR',
      b.r.title === 'Decisão compartilhada: não operatório ou artroplastia reversa' && b.e.nome === '60+ complexa · 3 partes, impactada em valgo · com reserva' && pap(b.e) === 'naoop:A reversa:D placa:E hemi:E'
      && ob[0].linhas[0].fontes.some(q => q.n.includes('Court-Brown 2002')) && t(ob[1]).includes('não separaram a impactada em valgo') && ob[1].detalhes.some(l => l.fontes.some(q => q.n.includes('Kussad')))
      && ob[2].linhas.some(l => /valgo/.test(l.texto)) && ob[3].linhas[0].fontes.length > 0, b.r.title + ' | ' + b.e.nome + ' | ' + pap(b.e) + ' | ' + ob.map(t).join(' / ').slice(0, 300));
    const b15 = roda(Object.assign({}, mb, { dti: 1.5 }), { partes: '3', fx_cc: true, fx_tm: true, impac: 'valgo' }, { idade: 72 }), sb = C.sgaLinha(b15.r, C.sga2019(b15.ctx.m, b15.ctx.f, b15.ctx.c, C.T), b15.e);
    chk('0.27 estrato (19b): com DTI de 1,5 o St. Gallen passa a indicar a placa, que continua EVITAR aos 72 -> frase de divergência', papel(b15.e, 'placa') === 'E' && /placa/.test(sb.linha) && sb.frase.indexOf('Diverge do estrato') === 0, sb.linha + ' || ' + sb.frase);

    const mc = { nsa: 125, translPct: 30, pfAng: 25, pfTranslPct: 20, gtMm: 8, dti: 1.2, calcarMm: 6, hingeMm: 3 };
    const c = roda(mc, { partes: '4', fx_cc: true, fx_tm: true, fx_tme: true }, { idade: 84, demanda: 'baixa', indep: 'dependente', comorb: 'sim' }), oc = c.e.opcoes;
    chk('0.27 estrato (19c): 84 anos, 4 partes, dependente com comorbidade grave -> fragilidade: não operatório primeiro, reversa DISCUTIR com o "Pesa contra" à vista',
      c.r.title === 'Decisão compartilhada: não operatório ou artroplastia reversa' && c.e.nome === '60+ baixa reserva · fragilidade · 4 partes' && pap(c.e) === 'naoop:A reversa:D placa:E hemi:E'
      && oc[0].linhas[0].texto === 'Pesa a favor: dependência ou comorbidade grave. Os autores do Delphi favorecem o não operatório, sem consenso formal.' && oc[0].linhas[0].ev === 'Opinião de especialistas' && oc[1].linhas[0].texto.indexOf('Pesa contra: dependência ou comorbidade grave') === 0 && oc[1].linhas[0].fontes[0].n.includes('Lopiz 2026')
      && oc[1].linhas.length === 3 && oc[1].detalhes.length > 3 && oc[1].detalhes.some(l => /80 anos/.test(l.texto)) && c.e.atencao.some(x => /mortalidade em 1 ano/.test(x) && /não calcula nem mostra/.test(x)) && c.e.calculadora && c.e.calculadora.pmid === '41564299' && a.e.calculadora === null,
      c.e.nome + ' | ' + pap(c.e) + ' | ' + oc[0].linhas[0].texto + ' | ' + oc[1].linhas.map(l => l.texto.slice(0, 50)).join(' / '));
    const c100 = roda(Object.assign({}, mc, { nsa: 100 }), { partes: '4', fx_cc: true, fx_tm: true, fx_tme: true }, { idade: 84, demanda: 'baixa', indep: 'dependente', comorb: 'sim' });
    chk('0.27 estrato (19c): a variante com 100° ganha [alerta], muda o título para "Decisão compartilhada, com alerta" e mantém os papéis',
      c100.r.title.indexOf('Decisão compartilhada, com alerta') === 0 && c100.e.marcas.includes('alerta') && pap(c100.e) === pap(c.e), c100.r.title + ' | ' + pap(c100.e));
  }

  // 20. estudo: o que fica gravado e a planilha
  {
    const x = roda({ nsa: 100, translPct: 30, pfAng: 15, dti: 1.3 }, {}, { idade: 74 }), comp = C.estratoCompacto(x.e, '2026-12-24T12:00:00.000Z');
    chk('0.27 estrato (20): o resumo gravado leva a versão E1, o estrato, as marcações e os papéis como foram mostrados',
      C.ESTRATO_VERSAO === 'E1' && comp.versao === 'E1' && comp.id === 'complexa' && comp.marcas.join() === 'alerta' && comp.opcoes === 'naoop:A;reversa:A;placa:E;hemi:E' && comp.riscoCompleto === true && comp.hora === '2026-12-24T12:00:00.000Z', JSON.stringify(comp));
    const vazio = C.estratoCompacto(null, null);
    chk('0.27 estrato (20): sem estrato, grava "sem_estrato"', vazio.id === 'sem_estrato' && vazio.opcoes === '' && vazio.versao === 'E1', JSON.stringify(vazio));
    chk('0.27 estrato (20): papel da conduta marcada: pelo estrato vivo e pelo texto gravado',
      C.papelDe('reversa', x.e) === 'A' && C.papelDe('placa', x.e) === 'E' && C.papelDe('hemiartroplastia', x.e) === 'E' && C.papelDe('nao_operatorio', x.e) === 'A' && C.papelDe('nao_sei', x.e) === null && C.papelDe('outra', x.e) === null
      && C.papelDe('reversa', { opcoes: comp.opcoes }) === 'A' && C.papelDe('fixacao', { opcoes: comp.opcoes }) === 'E' && C.papelDe('reversa', { opcoes: 'naoop:P;fix:E' }) === 'nao_listada' && C.papelDe('reversa', { opcoes: '' }) === null && C.papelDe('reversa', null) === null,
      [C.papelDe('reversa', x.e), C.papelDe('placa', x.e), C.papelDe('reversa', { opcoes: comp.opcoes }), C.papelDe('reversa', { opcoes: 'naoop:P;fix:E' })].join());
    const lim = C.estratoLimpo({ versao: 'E1', id: 'complexa', marcas: ['alerta', 'inventada', 7], opcoes: 'naoop:A;reversa:A', riscoCompleto: true, hora: 'xx', discordo: { motivo: 'idade', hora: '2026-12-24T12:05:00.000Z', extra: 'x' }, nome: 'fora' });
    const lim2 = C.estratoLimpo({ versao: 'E1', id: 'x'.repeat(200), marcas: 'alerta', opcoes: 'y'.repeat(999), discordo: { motivo: 'inventado' } });
    chk('0.27 estrato (20): o resumo é limpo antes de guardar (marcações e motivos só da lista, textos curtos, hora válida)',
      JSON.stringify(lim) === JSON.stringify({ versao: 'E1', id: 'complexa', marcas: ['alerta'], opcoes: 'naoop:A;reversa:A', riscoCompleto: true, hora: null, discordo: { motivo: 'idade', hora: '2026-12-24T12:05:00.000Z' } })
      && lim2.id.length === 40 && lim2.opcoes.length === 120 && lim2.marcas.length === 0 && lim2.discordo.motivo === null && lim2.riscoCompleto === null && C.estratoLimpo(null) === null && C.estratoLimpo('x') === null && C.estratoLimpo([1]) === null, JSON.stringify(lim) + ' | ' + JSON.stringify(lim2));
    const ec = C.estudoCompacto({ estudo: { leituraAntes: { conduta: 'reversa', hora: '2026-12-24T12:00:00.000Z', versao: '0.27' }, estrato: Object.assign({}, comp, { discordo: { motivo: 'reserva', hora: '2026-12-24T12:06:00.000Z' } }) },
      achados: { tc: 'sem_headsplit', reduzidaPS: 'sim' } });
    chk('0.27 estrato (20): o resumo do estudo leva o estrato e a discordância', ec.estrato && ec.estrato.id === 'complexa' && ec.estrato.opcoes === comp.opcoes && ec.estrato.discordo.motivo === 'reserva', JSON.stringify(ec.estrato));
    const dl = C.desfechoLimpo({ partes: '4', luxacao: 'nao', conduta: 'reversa', fonte: 'cirurgia', headSplit: 'sim' }), dl2 = C.desfechoLimpo({ partes: '4', headSplit: 'talvez' });
    chk('0.27 estrato (20): o resultado confirmado aceita "head-split confirmado" (sim, não, não avaliado) e recusa outro valor', dl.headSplit === 'sim' && dl2.headSplit === null && C.HS_RES.join() === 'sim,nao,nao_avaliado', JSON.stringify([dl, dl2]));
    const NOVAS = ['estrato', 'estrato_versao', 'estrato_risco_completo', 'marcas_estrato', 'opcoes_estrato', 'papel_conduta_antes', 'papel_conduta_servico', 'discordo_estrato', 'discordo_motivo', 'tc_status', 'resultado_headsplit', 'reduzida_ps'];
    const caso = { id: 'k1', residente_id: 3, criado: '2026-12-24T10:00:00Z',
      estudo: { antes: { partes: '4', luxacao: 'nao', conduta: 'placa' }, condutaServico: 'reversa', estrato: Object.assign({}, comp, { discordo: { motivo: 'reserva', hora: '2026-12-24T12:06:00.000Z' } }), tc: 'sem_headsplit', reduzidaPS: null },
      desfecho: { partes: '4', luxacao: 'nao', conduta: 'reversa', fonte: 'cirurgia', headSplit: 'nao' } };
    const pl = C.planilhaResidentes([{ id: 3, nome: 'Bruno', ano: 'R1' }], [caso, { id: 'k2', residente_id: 3, criado: '2026-12-24T10:00:00Z', estudo: { antes: { partes: '2', luxacao: 'nao', conduta: 'nao_operatorio' } } }]).split('\r\n');
    const cab = pl[0].replace(/^\uFEFF/, '').split(';'), l1 = pl[1].split(';'), l2 = pl[2].split(';'), col = (l, k) => l[cab.indexOf(k)];
    const NOVAS29 = ['antes_fratura', 'antes_tracos', 'ia_oculta', 'fratura_final', 'ia_vistas', 'ia_fratura', 'ia_tracos', 'ia_partes', 'ia_luxacao', 'ia_headsplit', 'resultado_fratura', 'acerto_fratura', 'ia_motor', 'ia_nota', 'leitura_hora', 'conduta_apos_leitura', 'leitura_vistas', 'sem_traco_colo', 'fise'];
    chk('0.27 estrato (20): a planilha ganha as 12 colunas novas, seguidas das 10 da 0.29, das 9 da 0.30 e das 44 da 0.31, no fim', cab.slice(-75, -44).join() === NOVAS.concat(NOVAS29).join() && cab.slice(-44)[0] === 'resultado_tracos' && C.PLANILHA_COLUNAS.slice(-75, -44).join() === NOVAS.concat(NOVAS29).join() && l1.length === cab.length && l2.length === cab.length, cab.slice(-44).join());
    chk('0.27 estrato (20): a linha do caso leva o estrato, a versão, os papéis mostrados, o papel da conduta de antes e da feita, a discordância, a TC e o head-split do resultado',
      col(l1, 'estrato') === 'complexa' && col(l1, 'estrato_versao') === 'E1' && col(l1, 'estrato_risco_completo') === 'sim' && col(l1, 'marcas_estrato') === 'alerta' && col(l1, 'opcoes_estrato') === comp.opcoes.replace(/;/g, ' ')
      && col(l1, 'papel_conduta_antes') === 'evitar' && col(l1, 'papel_conduta_servico') === 'alternativa' && col(l1, 'discordo_estrato') === 'sim' && col(l1, 'discordo_motivo') === 'reserva' && col(l1, 'tc_status') === 'sem_headsplit' && col(l1, 'resultado_headsplit') === 'nao',
      NOVAS.map(k => k + '=' + col(l1, k)).join(' '));
    chk('0.27 estrato (20): caso de antes da 0.27 (sem estrato gravado) fica com as colunas novas em branco', NOVAS.every(k => col(l2, k) === ''), NOVAS.map(k => k + '=' + col(l2, k)).join(' '));
  }

  // tela: o bloco do estrato existe nas duas telas de resultado e a lista antiga some quando ele tem opções
  chk('0.27 estrato (tela): o bloco do estrato está nas duas telas de resultado, com TC e "reduzida no PS" no formulário e no passo a passo',
    html.includes('id="gEstrato"') && html.includes('id="fEstrato"') && html.includes('id="tcBox"') && html.includes('id="gTcBox"') && html.includes('id="redBox"') && html.includes('id="gRedBox"')
    && html.includes("espelhoRadio('gTc', 'tc'); espelhoRadio('gRed', 'redps');") && html.includes("f.tc = tcVisivel(f) ? radio('tc') : null; f.reduzidaPS = redVisivel(f) ? radio('redps') : null;")
    && html.includes('var ops = temEst ? [] : C.opcoesConduta(res)') && html.includes("if (duplaFecha() || estudoTick()) { refresh(); } else { if (congelaEstrato()) poeEstrato($('fEstrato'), S.est); if (S.res) congelaConduta(S.res);") && html.includes('    congelaEstrato(est);') && html.includes("frSeg('headSplit', 'Head-split confirmado, na TC ou na cirurgia?'"), '');
}

// --- 0.29: leitura automática de todas as fotos, proposta sem medidas, "Não vejo fratura" e fluxo de quatro telas
{
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1];
  const cx = (f, c, m) => { const ctx = { m: m || {}, f: Object.assign({ v_ap: true, v_y: true, lux: 'nao', headsplit: 'nao', fx_cc: true, fratura: 'sim', partes: '2' }, f), c: Object.assign({ idade: 72, demanda: 'moderada', indep: 'independente', cog: 'preservada', comorb: 'nao' }, c), T: C.T }; const r = C.evaluate(ctx); return { r, e: C.estratoDo(r, ctx) }; };
  let ruim = 0, n = 0, comOp = 0, semOp = 0, semOpMudo = 0;
  for (const partes of ['1', '2', '3', '4']) for (const idade of [25, 45, 62, 72, 88]) for (const headsplit of ['nao', 'suspeita']) for (const fx of [{}, { fx_tm: true }, { fx_cc: false, fx_tm: true }, { fx_ca: true }]) {
    const { r, e } = cx(Object.assign({ partes, headsplit }, fx), { idade }); n++;
    const ops = e && e.opcoes || [];
    if (r.level === 'ok' || ops.some(o => o.papel === 'P')) ruim++;
    if (headsplit === 'nao' && !(fx.fx_tm && fx.fx_cc === false)) { if (ops.length) comOp++; else semOp++; }
    if (!ops.length && /opções abaixo/.test(r.lead)) semOpMudo++;
  }
  chk('0.29 sem medidas: nenhuma caixa verde e nenhuma opção marcada PADRÃO', ruim === 0 && n === 160, ruim + ' de ' + n);
  chk('0.29 sem medidas: todo quadro sem suspeita de head-split e fora da tuberosidade maior isolada sai com a lista de opções', comOp === 60 && semOp === 0, comOp + ' com lista, ' + semOp + ' sem');
  { const p = cx({}, {}, { nsa: 134 }), q = cx({}, { idade: 30 }, { nsa: 134 });
    chk('0.29 medidas incompletas: com parte das medidas, o título e a marca não dizem "sem medidas"', p.r.title === 'Proposta pela classificação, com medidas incompletas' && q.r.title === p.r.title && p.e.marcas.includes('medidas_incompletas') && !p.e.marcas.includes('sem_medidas') && !/Sem medidas/.test(p.e.intro) && !p.e.opcoes.some(o => o.papel === 'P'), p.r.title + ' | ' + p.e.marcas.join()); }
  chk('0.29 sem medidas: a caixa nunca promete opções que não aparecem', semOpMudo === 0, semOpMudo);
  { const t = cx({ fx_cc: false, fx_tm: true }), t2 = cx({ fx_cc: false, fx_tm: true }, { idade: 30 });
    chk('0.29 tuberosidade maior isolada sem medida: pede o desvio em milímetros em vez de propor', t.r.title === 'Falta medir o desvio da tuberosidade maior' && t2.r.title === t.r.title && /5 e 10 mm/.test(t.r.lead) && !(t.e || {}).opcoes?.length, t.r.title); }
  const s2 = cx({}), s3 = cx({ partes: '3', fx_tm: true });
  chk('0.29 sem medidas: o título diz de onde vem a proposta e a caixa diz o que falta', s2.r.estado === 'sem_medidas' && s2.r.title === 'Proposta pela classificação, sem medidas' && /não aponta um padrão/.test(s2.r.lead) && /Falta: /.test(s2.r.lead) && s2.e.semMedidas === true && s2.e.marcas.includes('sem_medidas') && s3.r.estado === 'sem_medidas', s2.r.title + ' | ' + s2.e.marcas.join());
  chk('0.29 sem medidas: sem perfil nem axilar a luxação continua travando a proposta', cx({ v_y: false }).r.estado === 'falta_luxacao' && !(cx({ v_y: false }).e || {}).opcoes?.length, cx({ v_y: false }).r.estado);
  chk('0.29 sem medidas: sem as partes de Neer não há proposta', !(cx({ partes: null }).e || {}).opcoes?.length, cx({ partes: null }).r.title);
  const sf = cx({ fratura: 'nao', fx_cc: false, partes: null, headsplit: null }), sfl = cx({ fratura: 'nao', fx_cc: false, partes: null, headsplit: null, lux: 'anterior' }), fl = cx({ lux: 'anterior' });
  chk('0.29 "Não vejo fratura": nenhum tratamento de fratura; sugere completar as incidências e TC ou ressonância', sf.r.estado === 'sem_fratura' && sf.r.level === 'na' && /TC ou ressonância/.test(sf.r.lead) && !(sf.e || {}).opcoes?.length && !C.opcoesConduta(sf.r).length && C.opcoesNota(sf.r) === '', sf.r.title);
  chk('0.29 luxação sem fratura vista: urgência com texto próprio, sem a regra da fratura-luxação', sfl.r.estado === 'urgente' && sfl.r.fired.includes('R02c') && !fl.r.fired.includes('R02c') && fl.r.estado === 'urgente', sfl.r.fired.join());
  const ia = (o) => Object.assign({ fratura: 'sim', partes: '3', luxacao: 'nao', regioes: [{ traco: 'cc', confianca: 0.8 }] }, o);
  const l1 = C.iaLeitura({ ap: ia(), pf: ia({ partes: '2', regioes: [{ traco: 'tm', confianca: 0.7 }, { traco: 'ca', confianca: 0.3 }] }) });
  chk('0.29 leitura: junta as incidências; partes do AP; traço só com confiança de 0,5 ou mais', l1.fratura === 'sim' && l1.partes === '3' && l1.tracos.join() === 'cc,tm' && l1.lux === 'nao' && l1.headsplit === 'nao' && l1.vistas.join() === 'ap,pf', JSON.stringify(l1));
  const l2 = C.iaLeitura({ ap: ia({ luxacao: 'anterior' }), ax: ia({ luxacao: 'posterior', regioes: [{ traco: 'hs', confianca: 0.6 }] }) }), l3 = C.iaLeitura({ ap: ia({ luxacao: 'nao' }), ax: ia({ luxacao: 'posterior' }) }), l4 = C.iaLeitura({ ap: ia({ fratura: 'nao', partes: null, regioes: [] }), pf: ia() }), l0 = C.iaLeitura({});
  chk('0.29 leitura: direções diferentes de luxação ficam sem valor; uma incidência que vê luxação ou fratura prevalece', l2.lux === null && l2.luxConflito === true && l2.headsplit === 'suspeita' && l3.lux === 'posterior' && l4.fratura === 'sim' && l0.fratura === null && l0.lux === null && l0.headsplit === null, JSON.stringify([l2.lux, l3.lux, l4.fratura]));
  chk('0.29 leitura: entrada estragada não quebra', [null, undefined, 5, 'x', { ap: 3 }, { ap: { regioes: 'x', partes: 9 } }].every(x => { const l = C.iaLeitura(x); return l && Array.isArray(l.tracos) && l.partes === null; }), '');
  const f3 = C.fotosDestinos({}, 3), f4 = C.fotosDestinos({ ap: true }, 4), f5 = C.fotosDestinos({ ap: true, pf: true, ax: true }, 2), f6 = C.fotosDestinos({ ap: true, pf: true, ax: true }, 2, true);
  chk('0.29 várias fotos: preenchem as incidências vazias na ordem AP, perfil, axilar, e o que sobra é avisado', f3.para.join() === 'ap,pf,ax' && f3.sobra === 0 && f4.para.join() === 'pf,ax' && f4.sobra === 2 && !f5.para.length && f5.sobra === 2 && f6.para.join() === 'ap,pf', JSON.stringify([f3, f4, f5, f6]));
  chk('0.29 várias fotos: o campo aceita mais de um arquivo', /<input type="file" id="filePick" accept="image\/\*" multiple hidden>/.test(html), '');
  const pr = C.iaPreenche({ fratura: null }, { fratura: 'sim', lado: 'direito', partes: '3', impac: null, lux: 'anterior', comMed: false, tracos: [{ t: 'cc', conf: 0.8 }, { t: 'hs', conf: 0.9 }] });
  chk('0.29 a leitura preenche fratura e partes, mas nunca luxação nem head-split', pr.preenche.fx_cc === true && pr.preenche.partes === '3' && !('lux' in pr.preenche) && !('headsplit' in pr.preenche) && !('hs' in pr.preenche) && pr.sugere.lux === 'anterior', JSON.stringify(pr));
  const pn = C.iaPreenche({ fratura: 'nao', ondeRespondido: true }, { fratura: 'sim', partes: '3', tracos: [{ t: 'cc', conf: 0.8 }] });
  chk('0.29 quem respondeu "Não vejo fratura" não recebe traço nem partes por cima', !pn.preenche.fx_cc && !pn.preenche.partes, JSON.stringify(pn.preenche));
  const caso = { id: 'k', residente_id: 1, criado: '2026-12-24T10:00:00Z', estudo: C.estudoCompacto({ achados: { fratura: 'sim', partes: '2', lux: 'nao' }, sugestaoIA: { ap: ia(), pf: ia() }, estudo: { leituraAntes: { partes: '2', luxacao: 'nao', headSplit: 'nao', conduta: 'nao_operatorio', certeza: 3, fratura: 'sim', tracos: ['cc'], iaUsada: false, iaOculta: true, hora: '2026-12-24T10:00:00Z', versao: '0.29' } } }) };
  const pl = C.planilhaResidentes([{ id: 1, nome: 'Ana', ano: 'R1' }], [caso]).split('\r\n'), cab = pl[0].replace(/^\uFEFF/, '').split(';'), li = pl[1].split(';'), v = (k) => li[cab.indexOf(k)];
  chk('0.29 planilha: a leitura travada do residente e a do app saem em colunas separadas', v('antes_fratura') === 'sim' && v('antes_tracos') === 'cc' && v('ia_oculta') === 'sim' && v('ia_partes') === '3' && v('ia_fratura') === 'sim' && v('ia_luxacao') === 'nao' && v('ia_vistas') === 'ap+pf', ['antes_fratura', 'antes_tracos', 'ia_oculta', 'ia_vistas', 'ia_partes'].map(k => k + '=' + v(k)).join(' '));
  chk('0.29 tela: a nota com o acerto medido da leitura automática aparece com ela, na leitura e no resultado', /22 de 24 fraturas \(4 só como dúvida\)/.test(C.IA_NOTA) && /fora do app/.test(C.IA_NOTA) && ['gIANotaT', 'gLeitNotaT'].every(k => ui.includes("$('" + k + "').textContent = L") && /=== 'aparelho' \? C\.leitorNota\(LT\.info && LT\.info\.acerto\) : C\.IA_NOTA/.test(ui.slice(ui.indexOf("$('" + k + "').textContent"), ui.indexOf("$('" + k + "').textContent") + 200))), C.IA_NOTA);
  { const mm = { gtMm: 13.8, nsa: 135, translPct: 20 }, sug = { T1: 1, T2: 1 }, fc = { fratura: 'sim', fx_cc: true, partes: '2', lux: 'nao', headsplit: 'nao', v_ap: true, v_y: true };
    const pac = { idade: 72, demanda: 'moderada', indep: 'independente', cog: 'preservada', comorb: 'nao' }, cam = (m, f) => C.evaluate({ m: m, f: f, c: pac, T: C.T });
    const fora = C.medidasDaConduta(mm, fc, sug), so = cam(mm, fc), com = cam(fora, fc), sem = cam({ nsa: 135, translPct: 20 }, fc);
    chk('0.29 ponto do app na tuberosidade que a pessoa não marcou como fraturada: a medida sai da conduta e vira aviso', fora.gtFora === 13.8 && !C.has(fora.gtMm) && so.fired.includes('R06') && !com.fired.includes('R06') && com.title === sem.title && com.estado === sem.estado, [so.title, com.title, sem.title].join(' | '));
    chk('0.29 com a tuberosidade marcada, com ponto marcado à mão ou sem resposta de local, a medida continua valendo', C.medidasDaConduta(mm, Object.assign({}, fc, { fx_tm: true }), sug) === mm && C.medidasDaConduta(mm, fc, {}) === mm && C.medidasDaConduta(mm, {}, sug) === mm, '');
    const nf = cam(C.medidasDaConduta(Object.assign({}, mm, { gtMm: 9.5 }), { fratura: 'nao', lux: 'nao' }, sug), { fratura: 'nao', lux: 'nao', v_ap: true, v_y: true }), nm = cam({ gtMm: 9.5, nsa: 111 }, { fratura: 'nao', lux: 'nao', v_ap: true, v_y: true });
    chk('0.29 "Não vejo fratura": nenhum limítrofe na caixa, nem com ponto marcado à mão', nf.estado === 'sem_fratura' && nf.limite.length === 0 && nm.limite.length === 0, JSON.stringify(nm.limite)); }
  chk('0.29 conduta e estrato usam as medidas filtradas nas duas chamadas', (ui.match(/mConduta\(/g) || []).length === 6 && !/C\.evaluate\(\{ m: S\.m/.test(ui) && !/C\.sga2019\(S\.m/.test(ui), String((ui.match(/mConduta\(/g) || []).length));
  chk('0.29 a leitura que chega não tira a pergunta de debaixo do dedo, e marcar um traço não muda a largura do item', ui.includes('var segura = ancoraTela();') && ui.includes('refresh(); segura(); requestAnimationFrame(function () { resize(); segura(); });') && !/g-chips label\.on\{[^}]*font-weight/.test(html), '');
  chk('0.29 quem confirma vê na mesma frase que as partes são o que o app mais erra, e de novo no resultado', ui.includes('sobretudo o número de partes (é o que ele mais erra)') && ui.includes('Partes de Neer: é o que a leitura do app mais erra.'), '');
  chk('0.29 "Conferir os pontos" só conta com todas as incidências com ponto do app abertas', ui.includes("GUIA.conferiu = !porConferir().length;") && ui.includes("if (marca && GUIA.loc === 'ajuste') GUIA.confVistas[S.cur] = true;"), '');
  chk('0.29 o número de itens a conferir aparece junto da classificação e leva à lista', html.includes('id="gIrConf"') && ui.includes("qt(al.children.length, 'item a conferir', 'itens a conferir')"), '');
  chk('0.29 tela: a leitura que falhou pode ser tentada de novo no próprio passo 2 e no resultado', html.includes('id="gReler"') && ui.includes("$('gReler').addEventListener('click', function () { leTudo(porLer()); });") && html.includes('id="gLeitLer"'), '');
  // --- revisão da 0.29
  const lp = (o) => C.iaLeitura(o);
  chk('0.29 leitura: o AP sozinho nunca exclui a luxação, nem quando o perfil não é avaliável; perfil ou axilar que diz não, exclui',
    lp({ ap: ia() }).lux === 'nao_avaliavel' && lp({ ap: ia(), pf: ia({ luxacao: 'nao_avaliavel' }) }).lux === 'nao_avaliavel' && lp({ ap: ia({ luxacao: 'nao_avaliavel' }), ax: ia() }).lux === 'nao' && lp({ ap: ia({ luxacao: 'anterior' }), pf: ia() }).lux === 'anterior', lp({ ap: ia() }).lux);
  chk('0.29 leitura: head-split desenhado (confiança de 0,3 ou mais) nunca sai como "sem head-split"', lp({ ap: ia({ regioes: [{ traco: 'cc', confianca: 0.9 }, { traco: 'hs', confianca: 0.45 }] }) }).headsplit === 'suspeita' && lp({ ap: ia({ regioes: [{ traco: 'hs', confianca: 0.2 }] }) }).headsplit === 'nao', '');
  chk('0.29 leitura: impacção e cominuição medial entram na leitura, para a pessoa ver o que o app leu', lp({ ap: ia({ impaccao: 'valgo', cominuicaoMedial: true, impac: 'valgo', comMed: true }) }).impac === 'valgo', JSON.stringify(lp({ ap: ia({ impaccao: 'valgo', impac: 'valgo' }) })));
  const du = C.iaPreenche({ fratura: null }, { fratura: 'duvida', lado: 'direito', partes: '3', tracos: [{ t: 'cc', conf: 0.8 }] });
  chk('0.29 leitura em dúvida não preenche local nem partes', !du.preenche.fx_cc && !du.preenche.partes, JSON.stringify(du.preenche));
  const nv = cx({ fratura: 'nao', fx_cc: false, partes: '4', headsplit: 'suspeita' });
  chk('0.29 "Não vejo fratura" junto de partes ou head-split: valem os achados, e a TC vem antes', nv.r.estado === 'tc_antes', nv.r.estado);
  const tip = cx({ rot: 'interna' }, {}, { nsa: 122, translPct: 10 }), tip2 = cx({ rot: 'interna', partes: '1' }, { idade: 45 }, { nsa: 125 });
  chk('0.29 medida que falta não abre a lista que a medida completa trava (varo em tipoia, 72 e 45 anos)', [tip, tip2].every(q => q.r.estado === 'varo_nao_excluido' && !(q.e || {}).opcoes?.length), tip.r.estado + ' ' + tip2.r.estado);
  const inc = cx({ partes: '1' }, { idade: 70 }, { nsa: 155 });
  chk('0.29 uma parte com medida de desvio: pede para conferir e não promete lista', inc.r.title === 'Achados e medidas não batem: confira' && !/opções abaixo/.test(inc.r.lead) && !(inc.e || {}).opcoes?.length, inc.r.title);
  const papel = (q, nome) => (((q.e || {}).opcoes || []).find(o => nome.test(o.nome)) || {});
  const d1 = cx({}), d2 = cx({ partes: '3', fx_tm: true }, { idade: 62 }), cheio = { nsa: 134, translPct: 10, pfTranslPct: 5, pfAng: 5, dti: 9, gtMm: 2 };
  chk('0.29 sem medidas: a fixação não sai como EVITAR quando a medida que falta poderia mudar isso, e a linha diz qual', papel(d1, /fixação/).papel === 'D' && /Depende do que falta medir/.test(papel(d1, /fixação/).linhas[0].t || papel(d1, /fixação/).linhas[0].texto || JSON.stringify(papel(d1, /fixação/).linhas[0])) && papel(d2, /placa/).papel === 'D', JSON.stringify(papel(d1, /fixação/).linhas));
  chk('0.29 sem medidas: o DTI só é citado em 3 e 4 partes', !/DTI/.test(JSON.stringify(papel(d1, /fixação/).linhas)) && /DTI/.test(JSON.stringify(papel(d2, /placa/).linhas)), '');
  const rb = cx({ partes: '4' }, { demanda: null, indep: null, cog: null, comorb: null });
  {   /* revisão final: tuberosidade medida pelo app e não marcada por quem leu */
    const b = { partes: '2', fx_cc: true, fx_tm: false, rot: 'neutra' }, p = { idade: 70 }, md = { nsa: 135, translPct: 20, pfAng: 5, pfTranslPct: 5 };
    const a14 = cx(b, p, Object.assign({}, md, { gtFora: 14 })), a8 = cx(b, p, Object.assign({}, md, { gtFora: 8 })), a0 = cx(b, p, md);
    chk('0.29 tuberosidade não marcada com mais de 10 mm pelos pontos do app: a caixa não sai verde e diz por quê; até 10 mm, só o aviso', a0.r.level === 'ok' && a8.r.level === 'ok' && a14.r.level === 'warn' && a14.r.estado === 'limitrofe' && /14,0 mm.*não está marcada como fraturada/.test(a14.r.lead) && !/14/.test(a8.r.lead), [a0, a8, a14].map((x) => x.r.estado).join());
    const pf = (z) => (z.e.opcoes.find((o) => o.id === 'fix') || {}).papel;
    chk('0.29 e a fixação não fica em EVITAR com essa dúvida', pf(a0) === 'E' && pf(a8) === 'E' && pf(a14) === 'D' && /a conferir/.test(JSON.stringify(a14.e.opcoes)), [pf(a0), pf(a8), pf(a14)].join());
    chk('0.29 sem fratura vista, a medida da tuberosidade não abre alerta', C.evaluate({ m: { gtFora: 14 }, f: { fratura: 'nao', lux: 'nao', v_ap: true, v_y: true }, c: { idade: 70 }, T: C.T }).estado === 'sem_fratura', '');
    const tm = cx({ partes: '2', fx_cc: false, fx_tm: true }, { idade: 75, indep: 'dependente' }, { gtMm: 7 }), pt = tm.e && tm.e.opcoes.find((o) => o.id === 'fixtm');
    chk('0.29 tuberosidade isolada: a translação da diáfise, que ela não tem, não tira a fixação do EVITAR', !!pt && pt.papel === 'E', JSON.stringify(pt && pt.papel));
  }
  chk('0.29 lista sem papéis não fala em passar a EVITAR', !/passar a EVITAR/.test(JSON.stringify(rb.e.opcoes)), '');
  {   /* EVITAR com medida faltando: completa o caso com todos os valores que importam e confere que nenhum tira a opção do EVITAR */
    const V = { nsa: [85, 104, 111, 135, 185], translPct: [10, 60, 110], pfAng: [10, 60], pfTranslPct: [10, 60, 110], gtMm: [3, 12], dti: [1, 1.6], calcarMm: [4, 9], hingeMm: [1, 4] }, K = Object.keys(V);
    let nE = 0, furo = null, vazio = 0, sorte = 7; const r = (n) => (sorte = (sorte * 16807) % 2147483647) % n;
    for (let i = 0; i < 1500; i++) {
      const f = { partes: '234'[r(3)], fx_tm: r(2) === 1, com_med: r(4) === 0, impac: [null, 'valgo', 'varo'][r(3)], v_y: r(3) > 0, lux: 'nao' }, c = { idade: [60, 62, 66, 72, 80, 88][r(6)], indep: ['independente', 'dependente'][r(2)], cog: ['preservada', 'comprometida'][r(2)] }, m = {};
      K.forEach((k) => { if (r(2)) m[k] = V[k][r(V[k].length)]; }); if (m.translPct) m.translDir = r(2) ? 'medial' : 'lateral'; if (!f.v_y) { delete m.pfAng; delete m.pfTranslPct; }
      const q = cx(f, c, m); if (q.r.estado !== 'sem_medidas' || !q.e || q.e.semPapeis) continue;
      if (/falta medir \(\)/.test(JSON.stringify(q.e.opcoes))) vazio++;
      const es = q.e.opcoes.filter((o) => o.papel === 'E').map((o) => o.id); if (!es.length) continue; nE++;
      const fal = K.filter((k) => m[k] === undefined && (k !== 'gtMm' || f.fx_tm) && (f.v_y || !/^pf/.test(k)));
      for (let j = 0; j < 40 && !furo; j++) {
        const mm = Object.assign({}, m); fal.forEach((k) => { mm[k] = V[k][r(V[k].length)]; }); if (mm.translPct && !mm.translDir) mm.translDir = r(2) ? 'medial' : 'lateral';
        const z = cx(f, c, mm); if (!z.e || z.e.semPapeis || z.e.osso !== q.e.osso) continue;
        const comExc = (id) => /^Exceção: lesão arterial/.test(((q.e.opcoes.find((o) => o.id === id) || {}).detalhes || []).map((l) => l.texto).filter((t) => /^Exceção/.test(t))[0] || '');   /* 0.31: no idoso frágil a exceção arterial está escrita na opção */
        const mau = z.e.opcoes.find((o) => es.includes(o.id) && o.papel !== 'E' && !comExc(o.id)); if (mau) furo = { f, c, m, mm, op: mau.id, papel: mau.papel };
      }
    }
    chk('0.29 EVITAR sem todas as medidas: em casos sorteados, completar o que falta nunca muda o papel; e a frase do que falta nunca sai vazia', nE > 100 && !furo && !vazio, nE + ' casos com EVITAR ' + JSON.stringify(furo) + ' vazios ' + vazio);
  }
  { const nb = cx({ partes: '1', fx_cc: false, fx_tm: true }, { idade: 60, indep: 'dependente' }, { gtMm: 9.5 });
    chk('0.29 uma parte, só a tuberosidade, com desvio medido: manda conferir e não mostra lista', nb.r.title === 'Achados e medidas não batem: confira' && nb.e === null, nb.r.title + ' ' + JSON.stringify(nb.e && nb.e.id)); }
  chk('0.29 sem medidas e sem a reserva: as opções aparecem, sem papel, e a nota diz que a ordem não é preferência', rb.e.semPapeis === true && rb.e.opcoes.length === 4 && rb.e.opcoes.every(o => !o.papel) && /ordem da lista não é preferência/.test(rb.e.nota), rb.e.nota);
  chk('0.29 coerência: 3 partes sem tuberosidade, 4 partes sem as duas e 3 partes com tuberosidade de menos de 1 cm pedem conferência; o resto não',
    /Três partes/.test(C.coerencia({ partes: '3', fx_cc: true }, {})) && /Quatro partes/.test(C.coerencia({ partes: '4', fx_cc: true, fx_tm: true }, {})) && /menos que 1 cm/.test(C.coerencia({ partes: '3', fx_cc: true, fx_tm: true }, { gtMm: 6 }))
    && C.coerencia({ partes: '3', fx_cc: true, fx_tm: true }, { gtMm: 12 }) === '' && C.coerencia({ partes: '4', fx_cc: true, fx_tm: true, fx_tme: true }, null) === '' && C.coerencia({ partes: '2', fx_tm: true }, null) === '' && C.coerencia({ partes: '3' }, null) === '' && C.coerencia(null, null) === '', C.coerencia({ partes: '3', fx_cc: true }, {}));
  const nVi = C.acertoCaso({ antes: { fratura: 'nao', partes: null, luxacao: 'nao' } }, { partes: '2', luxacao: 'nao', fonte: 'tc' }), rVi = C.resumoAcertos([{ estudo: { antes: { fratura: 'nao', partes: null, luxacao: 'nao' } }, desfecho: { partes: '2', luxacao: 'nao', fonte: 'tc' } }]);
  chk('0.29 painel: "não vejo fratura" num caso com partes confirmadas conta como erro, à parte de "em branco"', nVi.partes === false && rVi.partes.errado === 1 && rVi.partes.naoViu === 1 && rVi.partes.emBranco === 0, JSON.stringify(rVi.partes));
  {
    const ordem = ['gOndeT', 'gLeitT', 'gCondT', 'gAlertT', 'gMedT'].map(k => html.indexOf('<h3 id="' + k + '"'));
    chk('0.29 resultado: fratura e classificação, leitura do app, conduta, o que falta conferir e só então as medidas', ordem.every(v => v > 0) && ordem.every((v, k) => !k || v > ordem[k - 1]), ordem.join());
    chk('0.29 resultado: as medidas do app podem ser descartadas com um toque, sem mexer nos pontos da pessoa', html.includes('id="gTiraMed"') && ui.includes("if (S.sug[l.id]) { delete S.pts[l.id]; delete S.sug[l.id]; }") && html.includes('id="gPoeMed"') && ui.includes("$('gPoeMed').hidden = semF || lendo || !pontosGuardados();"), '');
    chk('0.29 voltar do celular: anda uma tela, sai da marcação e não abre tela que o caso ainda não alcançou', ui.includes("if (g > 1 && !$('semId').checked) return 1;") && ui.includes("if (g > 2 && (faltaLeitura().length || faltaAntes().length || (iaCalada() && temLeitura()))") && ui.includes("g = ateOnde(g);"), '');
    {   /* a pilha de telas, com um histórico de mentira: o voltar nunca anda para a frente nem mostra tela de outro caso */
      const ini = ui.indexOf('  var HIST = {'), trecho = ui.slice(ini, ui.indexOf('  var abaPronta = false;', ini));
      const w = { e: [{ st: null }], i: 0 }, tela = { tab: 'pontos' }, G = { on: true, passo: 1, loc: null, voltaRes: false }; let H;
      const hist = { get state() { return w.e[w.i].st; }, replaceState: (s) => { w.e[w.i] = { st: s }; }, pushState: (s) => { w.e = w.e.slice(0, w.i + 1).concat([{ st: s }]); w.i++; }, go: (n) => { w.i = Math.max(0, Math.min(w.e.length - 1, w.i + n)); H.HIST.mudo = 0; H.histPoe('acerta'); } };
      H = new Function('history', 'location', 'window', '$', 'C', 'GUIA', 'guiaAtivo', 'setTimeout', 'clearTimeout', 'abaPronta', trecho + '; return { HIST: HIST, histPoe: histPoe, histNovoCaso: histNovoCaso };')(hist, { pathname: '/', search: '' }, { UPRX_SITE: true }, () => ({ getAttribute: () => tela.tab }), { abaEndereco: () => '' }, G, () => tela.tab !== 'casos', () => 0, () => 0, true);
      H.HIST.boot = false; H.histPoe('acerta');
      const vai = (p, x) => { tela.tab = 'pontos'; Object.assign(G, { passo: p, loc: null, voltaRes: false }, x || {}); H.histPoe('poe'); }, pilha = () => w.e.slice(0, w.i + 1).map((q) => { const s = q.st.s; return s[s.length - 1]; }).join(' ');
      vai(2); vai(4); vai(5); const p1 = pilha(); vai(4); vai(2); const p2 = pilha(); vai(4); vai(5); vai(2, { voltaRes: true }); vai(2, { voltaRes: true, loc: 'ajuste' }); const p3 = pilha(); vai(5); const p4 = pilha();
      H.histNovoCaso(); vai(1); const p5 = pilha(); vai(2); tela.tab = 'casos'; H.histPoe('poe'); const p6 = pilha(); H.histNovoCaso(); vai(5); const p7 = pilha(); vai(4); const p8 = pilha();
      chk('0.29 voltar do celular: a pilha só tem telas deste caso, em ordem, e caso novo começa do zero', p1 === 'g1 g2 g4 g5' && p2 === 'g1 g2' && p3 === 'g1 g2 g4 g5 r2 m' && p4 === 'g1 g2 g4 g5' && p5 === 'g1' && p6 === 'g1 g2 a-casos' && p7 === 'g1 g2 a-casos g5' && p8 === 'g1 g2 a-casos g4', [p1, p2, p3, p4, p5, p6, p7, p8].join(' | '));
    }
    chk('0.29 leitura que chega com a pessoa em "Meus casos": as regras valem em qualquer aba do passo a passo', ui.includes("(typeof GUIA !== 'undefined' && GUIA.on && !S.sample && GUIA.passo === 5);") && ui.includes("return typeof GUIA !== 'undefined' && GUIA.on && !!(S.estudo && S.estudo.tempos && S.estudo.tempos.passo4)"), '');
    chk('0.29 ponto novo do app volta a ficar por conferir', ui.includes("if (n.p && typeof GUIA !== 'undefined') { GUIA.conferiu = false; delete GUIA.confVistas[v]; }"), '');
    chk('0.29 guardar: a barra não lê a mensagem do caso anterior', ui.includes("$('saveMsg').textContent = '';   /* a barra não pode ler a mensagem do caso anterior */\n    $('btnSave').click();"), '');
    chk('0.29 voltar do celular: a primeira tela entra no histórico sem esperar o servidor', ui.includes("if (!history.state) histPoe('acerta');") && ui.includes("if (!abaPronta) modo = 'acerta';"), '');
    chk('0.29 voltar com pergunta aberta cancela a pergunta, sem trocar a tela de trás', ui.includes('if (HIST.dlg) { HIST.dlg(null); rebobina(1); return; }') && ui.includes('HIST.dlg = fecha;'), '');
    chk('0.29 segunda marcação interrompida: voltam os sete pontos da primeira, também os já remarcados', ui.includes('C.DUPLA_IDS.forEach(function (id) { S.pts[id] = D.primeira[id]; delete S.skipped[id]; delete S.sug[id]; });'), '');
    chk('0.29 leitura que chega depois de a pessoa responder: entram pontos e caixas, nunca impacção, cominuição, partes ou local', ui.includes("if (soLado && k !== 'lado') return;") && ui.includes('pr = preencheIA(l1, soMarca);') && ui.includes('soMarca = leituraConfirmada()'), '');
    chk('0.29 guardar: a barra acompanha o envio até o banco responder', ui.includes("if (m ? (!/Enviando/.test(m) || n > 720) : n > 40) clearInterval(t);"), '');
    chk('0.29 foto que a pessoa ainda não abriu é avisada na barra, antes de confirmar', ui.includes('GUIA.vistas[S.cur] = S.im[S.cur]') && ui.includes("'Você ainda não abriu ' + nv2"), '');
    chk('0.29 tela: o que a barra do passo a passo lê já existe na partida do app', /var GUIA = \{[^\n]*vistas: \{\}, confVistas: \{\}, chegou: false, guardado: false, muda: false, mais: false, semPartes: false, semOnde: false, depoisVai: 0, naoSabia: false \};/.test(ui), '');
    chk('0.29 imagem limpa: fora da marcação, trocar de incidência não escolhe ponto nem mostra o modelo por cima da radiografia', ui.includes("S.active = (S.sample || !I() || guiaSemPonto()) ? null : nextPending(null, v);") && ui.includes('S.active = guiaSemPonto() ? null : nextPending(null, S.cur);'), '');
    chk('0.29 marcar pontos: o Desfazer não passa do começo da marcação', ui.includes("S.hist = []; GUIA.minha = null; refresh(); histPoe('poe');"), '');
    chk('0.29 residente: a exportação antes da leitura travada omite a leitura do app, nos dados e no resumo do estudo', ui.includes('leituraDoAppOmitida: true') && ui.includes("if (omite && c.estudo && typeof c.estudo === 'object' && c.estudo.ia) c.estudo = Object.assign({}, c.estudo, { ia: null });"), '');
    chk('0.29 a declaração diz a incidência em que cada foto entrou', html.includes('id="semIdInc"') && ui.includes("', e cada foto está na incidência certa: '"), '');
  }
  chk('0.29 tela: as respostas do app para a leitura saem em textContent, sem HTML', !html.includes('innerHTML') && ui.includes("$('gLeitApp').textContent"), '');
}

// ---------- 0.30: o app julga sozinho, no aparelho ----------
{
  const info = { nome: 'x', partes: 2, arquivo: 'm.onnx', bytes: 28e6, sha256: 'a'.repeat(64), lado: 448, lote: 1, grade: 56, media: 0.485, desvio: 0.229, margem: 0.18, mapas: ['umero', 'cc', 'tm', 'tme', 'ca'],
    cortes: { duvida: 0.3, sim: 0.6, regiao: { cc: 0.5, tm: 0.5, tme: null, ca: null }, partes: false } };
  const muda = (f) => { const c = JSON.parse(JSON.stringify(info)); f(c); return C.leitorValido(c); };
  chk('0.30 leitor: a ficha do modelo só vale completa (cortes entre 0 e 1, dúvida até sim, região conhecida, tamanho com teto)', C.leitorValido(info) === true && !C.leitorValido(null) && !muda(c => { c.cortes.sim = 0.2; }) && !muda(c => { c.sha256 = 'x'; }) && !muda(c => { c.bytes = 90e6; }) && !muda(c => { c.mapas[1] = 'zz'; }) && !muda(c => { delete c.cortes.regiao.cc; }) && !muda(c => { c.lado = 512; }), '');
  const G = 56, mapa = (x1, y1, x2, y2, v) => { const m = new Float32Array(G * G); for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) m[y * G + x] = v; return m; }, zero = new Float32Array(G * G);
  const um = mapa(14, 14, 28, 35, 0.9), solta = mapa(14, 14, 28, 35, 0.9); solta[50 * G + 50] = 0.8;
  const c1 = C.caixaDoMapa(um, G, 0.5, 0.25), c2 = C.caixaDoMapa(solta, G, 0.5, 0.25);
  chk('0.30 leitor: a caixa é a mancha do ponto mais quente; mancha solta fica de fora e mapa frio não dá caixa', c1.x1 === 0.25 && c1.y1 === 0.25 && c1.x2 === 0.5 && c1.y2 === 0.625 && c2.x2 === 0.5 && c2.y2 === 0.625 && C.caixaDoMapa(zero, G, 0.5, 0.25) === null, JSON.stringify(c1));
  const rec = C.leitorRecorte(um, info, 896, 896);
  chk('0.30 leitor: o recorte do úmero leva a folga de 18% do maior lado e não sai da imagem; sem úmero, vale a foto inteira', rec.achou && rec.caixa.x1 === 224 && rec.caixa.y2 === 560 && rec.ret.x === 163 && rec.ret.w === 508 - 163 && C.leitorRecorte(zero, info, 896, 896).achou === false && C.leitorRecorte(zero, info, 896, 700).ret.h === 700, JSON.stringify(rec));
  const le = (notas, mapas, inf) => C.leitorLe({ notas, partes: [0, 3, 1, 0], mapas: mapas || [mapa(10, 20, 40, 30, 0.8), mapa(5, 5, 15, 20, 0.7), zero, zero] }, rec, inf || info, 896, 896);
  const sim = le([0.9, 0.8, 0.1, 0.9, 0.9]), duv = le([0.4, 0.8, 0.1, 0, 0]), nao = le([0.1, 0.9, 0.9, 0, 0]), semR = le([0.9, 0.3, 0.2, 0, 0]);
  chk('0.30 leitor: acima do corte há fratura, com a região e a caixa; região sem corte medido nunca é afirmada', sim.fratura === 'sim' && sim.tracos.length === 1 && sim.tracos[0].t === 'cc' && sim.tracos[0].conf >= 0.5 && sim.tracos[0].x1 >= rec.ret.x && sim.tracos[0].x2 <= rec.ret.x + rec.ret.w, JSON.stringify(sim.tracos));
  chk('0.30 leitor: na faixa do meio é suspeita, com a caixa abaixo de 0,5 (não preenche a região); abaixo da faixa, nenhuma caixa', duv.fratura === 'duvida' && duv.tracos.length === 1 && duv.tracos[0].conf < 0.5 && nao.fratura === 'nao' && nao.tracos.length === 0, JSON.stringify(duv.tracos));
  chk('0.30 leitor: vê fratura sem região certa -> mostra a caixa mais provável sem dizer a região', semR.fratura === 'sim' && semR.tracos.length === 1 && semR.tracos[0].conf >= 0.3 && semR.tracos[0].conf < 0.5, JSON.stringify(semR.tracos));
  chk('0.30 leitor: partes de Neer e luxação não são inventadas (partes só com o corte medido; luxação nunca)', sim.partes === null && sim.lux === null && le([0.9, 0.8, 0.1, 0, 0], null, Object.assign({}, info, { cortes: Object.assign({}, info.cortes, { partes: true }) })).partes === '2', '');
  const pl = C.previaLimpa({ fratura: 'duvida', tracos: ['cc', 'zz'], partes: '9', luxacao: 'nao_avaliavel', headSplit: 'x', hora: 'ontem', extra: 1 });
  chk('0.30 estudo: a resposta travada antes da leitura do app guarda só valores conhecidos', JSON.stringify(pl) === '{"fratura":"duvida","tracos":["cc"],"partes":null,"luxacao":"nao_avaliavel","headSplit":null,"partesNaoSabe":false,"ondeNaoSabe":false,"pulou":false,"vistas":[],"hora":null}' && C.previaLimpa('x') === null, JSON.stringify(pl));
  /* 0.30: contas do estudo com a pergunta "há fratura?" */
  const ac = (antes, des) => C.acertoCaso({ antes }, Object.assign({ fonte: 'tc' }, des));
  chk('0.30 estudo: resultado "havia fratura" sem as partes já conta o acerto de "há fratura?"', ac({ fratura: 'sim', versao: '0.30' }, { fratura: 'sim' }).fratura === true && ac({ fratura: 'nao', versao: '0.30' }, { fratura: 'sim' }).fratura === false && ac({ fratura: 'sim', versao: '0.30' }, { fratura: 'nao' }).fratura === false, '');
  chk('0.30 estudo: caso de antes da 0.29 vale pelas partes respondidas; sem elas, fica fora da conta (a pergunta não existia)', ac({ partes: '3', versao: '0.27' }, { partes: '3' }).fratura === true && ac({ partes: null, versao: '0.27' }, { partes: '3' }).fratura === null && ac({ versao: '0.30' }, { partes: '3' }).fratura === 'em_branco', '');
  chk('0.30 estudo: "não sei" nas partes não é resposta em branco, e não soma na conduta', ac({ fratura: 'sim', partesNaoSabe: true, versao: '0.30' }, { partes: '3' }).partes === 'nao_sabia' && ac({ fratura: 'sim', versao: '0.30' }, { partes: '3' }).partes === 'em_branco'
    && (() => { const r = C.resumoAcertos([{ estudo: { antes: { fratura: 'sim', partesNaoSabe: true, versao: '0.30' } }, desfecho: { partes: '3', fonte: 'tc' } }]); return r.partes.naoSabia === 1 && r.conduta.naoSabia === 0 && C.textoAcertos(r).some((l) => /Partes de Neer: certas em 0 de 1; "não sei": 1/.test(l)); })(), '');
  const ePre = C.estudoCompacto({ achados: { fratura: 'sim', lux: 'nao_avaliavel' }, estudo: { luxPadrao: true, leituraPrevia: { fratura: 'sim', tracos: ['cc'], vistas: ['pf', 'ap', 'zz'], hora: '2026-12-24T12:00:00.000Z' } } });
  chk('0.30 estudo: a resposta travada vai para a coluna do servidor, com as incidências que ela viu; a luxação que o app preencheu sozinho não vira resposta', ePre.antes === null && ePre.previa.fratura === 'sim' && ePre.previa.vistas.join() === 'ap,pf' && ePre.luxacao === null, JSON.stringify(ePre.previa));
  const lp = C.planilhaResidentes([{ id: 1, nome: 'R' }], [{ id: 'k1', residente_id: 1, estudo: C.estudoCompacto({ estudo: { leituraPrevia: { fratura: 'sim', vistas: ['ap'], hora: '2026-12-24T12:00:00.000Z' }, leituraAntes: { fratura: 'sim', conduta: 'fixacao', condutaAposLeitura: true, horaLeitura: '2026-12-24T12:00:00.000Z', versao: '0.30' } } }) }]).split('\r\n');
  const lpc = (k) => lp[1].split(';')[lp[0].split(';').indexOf(k)];
  chk('0.30 planilha: hora da leitura, se a conduta veio depois de ver a leitura do app e as incidências vistas', lpc('leitura_hora') === '2026-12-24T12:00:00.000Z' && lpc('conduta_apos_leitura') === 'sim' && lpc('leitura_vistas') === 'ap', lp[1].slice(-60));
  chk('0.30 estudo: "Não sei" conta como não sabia, nem acerto nem erro; "não havia fratura" confirma quem não viu', C.acertoCaso({ antes: { fratura: 'duvida' } }, { partes: '2', fonte: 'tc' }).fratura === 'nao_sabia' && C.acertoCaso({ antes: { fratura: 'nao' } }, { partes: '2', fonte: 'tc' }).fratura === false && C.acertoCaso({ antes: { fratura: 'nao' } }, { fratura: 'nao', fonte: 'tc' }).fratura === true && C.acertoCaso({ antes: { fratura: 'sim' } }, { fratura: 'nao', fonte: 'tc' }).fratura === false, '');
  const base = { c: { idade: 71, sexo: 'f', dem: 'media', ind: 'indep' }, m: {} }, semLux = (o) => Object.assign({}, base, { f: Object.assign({ fratura: 'sim', fx_cc: true, v_ap: true, v_y: true }, o) }), pr = (o) => { const x = semLux(o); return C.propostaSe(C.evaluate(x), x); };
  const se = pr({ lux: 'nao_avaliavel' });
  chk('0.30 conduta: sem partes nem luxação respondidas sai a proposta condicional, com a condição por extenso e por número de partes', !!se && se.se.join() === 'luxação,traço articular (head-split)' && se.linhas.length >= 2 && se.linhas.every(l => l.nome && l.res), se && JSON.stringify(se.linhas.map(l => l.nome)));
  chk('0.30 conduta: com luxação, head-split, fratura exposta ou lesão neurovascular não há proposta condicional: manda a trava', ['anterior', 'posterior'].every(l => pr({ lux: l }) === null) && pr({ lux: 'nao_avaliavel', headsplit: 'suspeita' }) === null && pr({ lux: 'nao_avaliavel', exposta: true }) === null && pr({ lux: 'nao_avaliavel', neurovasc: true }) === null, '');
  chk('0.30 conduta: sem fratura, ou em dúvida, não há proposta', pr({ fratura: 'nao', fx_cc: false, lux: 'nao_avaliavel' }) === null && pr({ fratura: 'duvida', fx_cc: false, lux: 'nao_avaliavel' }) === null, '');
  /* 0.30: o que a revisão independente achou nas regras */
  const av = (f, c, m) => { const x = { f: Object.assign({ v_ap: true }, f), c: Object.assign({ idade: 71, sexo: 'f' }, c), m: m || {} }; return { x, r: C.evaluate(x) }; };
  const dl = av({ fratura: 'duvida', lux: 'anterior', v_y: true }), fl = av({ fratura: 'sim', fx_cc: true, lux: 'anterior', v_y: true });
  chk('0.30 conduta: luxação com suspeita de fratura não é chamada de fratura-luxação: não reduzir antes de excluir traço no colo, TC e ombrista; o alerta vascular fica', dl.r.estado === 'urgente' && dl.r.fired.includes('R02d') && !dl.r.fired.includes('R02') && /não reduza antes de excluir traço no colo/.test(dl.r.lead) && /luxação com suspeita de fratura/.test(dl.r.vascular) && fl.r.fired.includes('R02') && !fl.r.fired.includes('R02d'), dl.r.fired.join());
  const na = (v) => av(Object.assign({ fratura: 'sim', fx_cc: true, partes: '2', lux: 'nao_avaliavel' }, v)).r.items.filter((i) => i.id === 'R04b')[0].text;
  chk('0.30 conduta: luxação sem resposta pede para conferir na incidência que já está no caso, em vez de pedir a que ele tem', /confira na axilar/.test(na({ v_y: true, v_ax: true })) && !/peça axilar/.test(na({ v_ax: true })) && /perfil escapular/.test(na({ v_y: true })) && /peça axilar, Velpeau ou TC/.test(na({})), na({ v_ax: true }));
  const dv = av({ fratura: 'duvida', v_y: true, lux: 'nao_avaliavel' }).r;
  chk('0.30 conduta: só com suspeita de fratura, o app não cobra partes de Neer nem traz regra de tratamento', dv.falta.length === 0 && dv.minFalta.length === 0 && dv.items.every((i) => ['urg', 'img', 'info'].includes(i.kind)), dv.estado);
  const mec = av({ fratura: 'sim', fx_cc: true, partes: '2', v_y: true, mec: true, lux: 'nao_avaliavel', headsplit: 'nao' }), pm = C.propostaSe(mec.r, mec.x);
  chk('0.30 conduta: com convulsão, choque ou alta energia, a condição da proposta é a luxação conferida na axilar, em Velpeau ou na TC, e a linha não repete "falta excluir luxação"', !!pm && /conferida na axilar, em Velpeau ou na TC/.test(pm.se[0]) && pm.linhas.every((l) => l.res.estado !== 'falta_luxacao'), pm && JSON.stringify(pm.linhas.map((l) => l.res.estado)));
  const fora = av({ fratura: 'sim', fx_cc: true, partes: '2', v_ax: true, lux: 'nao_avaliavel' }, {}, { axCentro: 120 });
  chk('0.30 conduta: com a cabeça marcada fora da glenoide na axilar, não há proposta que suponha a articulação no lugar', C.propostaSe(fora.r, fora.x) === null, '');
  let dif = 0, tot = 0;   /* a proposta com condição tem de ser a mesma que o app dá depois de a pessoa confirmar o que foi suposto */
  ['1', '2', '3', '4'].forEach((partes) => [45, 62, 71, 88].forEach((idade) => [{ v_y: true }, { v_ax: true }, { v_y: true, v_ax: true }].forEach((v) => [{}, { nsa: 130, translPct: 10, dti: 9 }, { nsa: 100, translPct: 60 }].forEach((m) => {
    const c = { idade, demanda: 'alta', indep: 'independente', comorb: 'poucas', cog: 'preservada' }, a = av(Object.assign({ fratura: 'sim', fx_cc: true, partes, lux: 'nao_avaliavel', headsplit: 'nao', rot: 'neutra' }, v), c, m), b = av(Object.assign({ fratura: 'sim', fx_cc: true, partes, lux: 'nao', headsplit: 'nao', rot: 'neutra' }, v), c, m), p = C.propostaSe(a.r, a.x);
    if (!p) return; tot++; if (p.linhas[0].res.estado !== b.r.estado || p.linhas[0].res.title !== b.r.title) dif++;
  }))));
  chk('0.30 conduta: a proposta com condição é a mesma que sai depois de confirmada a condição, com perfil, com axilar ou com os dois', tot > 100 && dif === 0, dif + ' diferenças em ' + tot);
  const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1], fn = (nome, n) => { const i = ui.indexOf('function ' + nome + '('); return i < 0 ? '' : ui.slice(i, i + n); };
  chk('0.30 tela: "Não sei" contra a leitura do app aparece como divergência; suspeita do app com "sim" da pessoa, não', fn('difereDe', 700).includes("!(L.fratura === 'duvida' && M.fratura === 'sim')"), '');
  chk('0.30 tela: "Não sei" só dá lugar à leitura do app enquanto a pessoa está na tela da leitura', fn('aplicaIA', 400).includes('GUIA.passo <= 2'), '');
  chk('0.30 tela: "Não concordo: mudar" grava antes a resposta que valia, para a região desmarcada não voltar sozinha', /GUIA\.muda\) \{ var pc = paraConfirmar\(\); if \(pc && pc\.fx\)/.test(ui) && ui.includes("if ($(k).checked || !radio('fxr')) setRadio('fxr', 'sim')"), '');
  chk('0.30 tarja: cobre também a foto inteira guardada para desfazer o corte, e desfazer pede a declaração de novo', fn('addTarja', 1400).includes('go.fillRect(x + o.x, y + o.y, w, h)') && fn('addTarja', 1400).includes('o.declarada = false') && fn('guiaFalta', 2200).includes("if (!S.sample && !S.estudoAlheio && !$('semId').checked) return 'Confirme, abaixo da foto"), '');
  (function () {
    var u = function (f) { return { motor: 'aparelho', nota: 0.9, l1: { fratura: f, tracos: [] }, fratura: f, tracos: [] }; }, r = C.iaVistas({ ap: u('nao'), pf: u('sim') }), d = C.iaVistas({ ap: u('duvida'), pf: u('sim'), ax: u('nao') });
    chk('0.30 incidências: separa onde o app viu e onde não viu', r.viu.join() === 'pf' && r.naoViu.join() === 'ap', JSON.stringify(r));
    chk('0.30 incidências: a certeza vem antes da suspeita', d.viu.join() === 'pf,ap' && d.naoViu.join() === 'ax', JSON.stringify(d));
    chk('0.30 incidências: sem leitura, nada', C.iaVistas(null).viu.length === 0 && C.iaVistas({}).naoViu.length === 0, '');
  })();
  chk('0.30 nota: diz quando o acerto foi medido com foto de tela simulada', /não conhecia, uma de cada vez e as fraturas quase todas em AP, com foto de tela simulada, apontou 91 de cada 100/.test(C.leitorNota({ n: 749, sens: 0.911, espec: 0.698, tela: true })) && !/simulada/.test(C.leitorNota({ n: 749, sens: 0.911, espec: 0.698 })), '');
  chk('0.30 nota: sem o acerto medido, a frase não traz número; com ele, traz os dois lados', !/\d/.test(C.leitorNota(null)) && /90 de cada 100 fraturas/.test(C.leitorNota({ n: 400, sens: 0.9, espec: 0.8 })) && /20 de cada 100 ombros sem fratura/.test(C.leitorNota({ n: 400, sens: 0.9, espec: 0.8 })), C.leitorNota({ n: 400, sens: 0.9, espec: 0.8 }));
  /* ---------- 0.30: os achados da revisão clínica e da persona ---------- */
  (function () {
    var R = function (f, c, m) { return av(Object.assign({ fratura: 'sim', v_ap: true, v_y: true, rot: 'neutra' }, f), Object.assign({ idade: 45 }, c), m || {}); };
    [undefined, null, 'nao_sei'].forEach(function (q) {
      var r = R({ lux: 'anterior', fx_tm: true, semColo: q }).r;
      chk('0.30 clínica 1: luxação com só a tuberosidade maior e colo não respondido (' + q + ') -> não reduzir no PS, TC antes, e diz o que falta', r.fired.includes('R02') && !r.fired.includes('R02b') && (q ? /não se sabe se há traço no colo/ : /falta responder se há traço no colo/).test(r.lead) && /não reduza no PS/.test(r.lead) && !/é aceitável/.test(r.lead), r.fired.join() + ' | ' + r.lead.slice(0, 200));
    });
    chk('0.30 clínica 1: com "procurei, não há", a redução no PS volta a ser aceitável', R({ lux: 'anterior', fx_tm: true, semColo: 'sim' }).r.fired.includes('R02b'), '');
    { const po = R({ lux: 'posterior', fx_tm: true, semColo: 'sim' }).r, so = R({ lux: 'anterior', fx_tm: true, semColo: 'sim', v_y: false, v_ax: false }).r;
      chk('0.31 clínica: luxação posterior com fratura da tuberosidade: não reduzir no PS sem o ortopedista, e a série de redução só aparece para dizer que não responde', po.fired.includes('R02f') && !po.fired.includes('R02b') && /não informa/.test(po.lead) && /não reduza no PS/.test(po.lead), po.fired.join() + ' | ' + po.lead.slice(0, 160));
      const sp = R({ lux: 'anterior', fx_tm: true, semColo: 'sim', v_ap: false, v_y: true }).r, s0 = R({ lux: 'anterior', fx_tm: true, semColo: 'sim', v_ap: false, v_y: false }).r;
      chk('0.31 clínica: uma incidência só, qualquer que seja, não libera a redução', sp.fired.includes('R02g') && !sp.fired.includes('R02b') && /uma incidência só/.test(sp.lead) && s0.fired.includes('R02g') && !/vista só no AP/.test(s0.lead), sp.lead.slice(0, 160));
      const L = (f) => av(Object.assign({ fratura: 'nao', v_ap: true, rot: 'neutra' }, f), { idade: 45 }, {}).r, n1 = L({ lux: 'anterior' }), n2 = L({ lux: 'posterior', v_y: true }), n3 = L({ lux: 'anterior', v_y: true });
      chk('0.31 clínica: luxação sem fratura vista: só com o AP pede a segunda incidência; a posterior não se reduz no PS sem o ortopedista', n1.fired.includes('R02c') && /Falta a segunda incidência/.test(n1.lead) && /sem o ortopedista/.test(n2.lead) && !/segunda incidência/.test(n2.lead) && !/segunda incidência|sem o ortopedista/.test(n3.lead), [n1.lead, n2.lead].join(' | ').slice(0, 300));
      chk('0.31 clínica: só com o AP não se libera a redução: falta a segunda incidência', so.fired.includes('R02g') && !so.fired.includes('R02b') && /segunda incidência/.test(so.title + so.lead), so.fired.join() + ' | ' + so.title); }
    chk('0.30 clínica 1: "procurei, não há" não vale contra traço no colo marcado', !R({ lux: 'anterior', fx_tm: true, fx_cc: true, semColo: 'sim' }).r.fired.includes('R02b'), '');

    var u = function (f, motor, tr) { return { motor: motor || 'aparelho', fratura: f, nota: f === 'nao' ? 0.02 : 0.9, regioes: (tr || []).map(function (t) { return { traco: t, x1: 1, y1: 1, x2: 9, y2: 9, confianca: 0.8 }; }) }; };
    var so = { ap: u('nao'), pf: u('sim', null, ['cc']) }, L = C.iaLeitura(so);
    chk('0.30 clínica 2: fratura só no perfil, com o AP lido sem fratura -> suspeita, com a região e a ressalva', L.fratura === 'duvida' && L.tracos.join() === 'cc' && /só no perfil; no AP, não/.test(C.iaSoForaDoAP(so)) && /não foi medido/.test(C.iaSoForaDoAP(so)), JSON.stringify(L) + C.iaSoForaDoAP(so));
    chk('0.30 clínica 2: AP em suspeita e perfil com fratura -> suspeita, com a ressalva; AP com fratura -> fratura, sem ressalva', C.iaLeitura({ ap: u('duvida'), pf: u('sim') }).fratura === 'duvida' && /No AP o app só suspeita.*no perfil.*não foi medido/.test(C.iaSoForaDoAP({ ap: u('duvida'), pf: u('sim') })) && C.iaSoForaDoAP({ ap: u('duvida'), pf: u('duvida') }) === '' && ['nao', 'duvida', 'sim'].every(function (q) { var i = { ap: u('sim'), pf: u(q) }; return C.iaLeitura(i).fratura === 'sim' && C.iaSoForaDoAP(i) === ''; }), '');
    chk('0.30 clínica 2: só o perfil lido -> suspeita, e a ressalva diz que o AP não foi lido', /sem ter lido o AP/.test(C.iaSoForaDoAP({ pf: u('sim') })) && C.iaLeitura({ pf: u('sim') }).fratura === 'duvida', '');
    chk('0.30 clínica 2: a regra é do leitor do aparelho; a IA do servidor fica como estava', C.iaLeitura({ ap: u('nao', 'ia'), pf: u('sim', 'ia') }).fratura === 'sim' && C.iaSoForaDoAP({ ap: u('nao', 'ia'), pf: u('sim', 'ia') }) === '', '');

    [16, 17].forEach(function (id) { [null, 'nao_sei', 'aberta'].forEach(function (fi) {
      var a = R({ fx_cc: true, partes: '4', lux: 'nao', headsplit: 'nao' }, { idade: id, fise: fi });
      chk('0.30 clínica 3: ' + id + ' anos, placa de crescimento ' + fi + ' -> sem proposta nem lista', a.r.estado === 'sem_fise' && !C.opcoesConduta(a.r).length && C.estratoDo(a.r, a.x) === null && C.propostaSe(a.r, a.x) === null && /placa/i.test(a.r.title), a.r.estado + ' ' + a.r.title);
    }); });
    chk('0.30 clínica 3: com a placa fechada, ou aos 18, segue como antes', R({ fx_cc: true, partes: '4', lux: 'nao', headsplit: 'nao' }, { idade: 17, fise: 'fechada' }).r.estado !== 'sem_fise' && R({ fx_cc: true, partes: '4', lux: 'nao', headsplit: 'nao' }, { idade: 18 }).r.estado !== 'sem_fise', '');
    chk('0.30 clínica 3: a proposta com condição também não sai aos 16 e 17 sem a placa fechada', [null, 'aberta', 'nao_sei'].every(function (fi) { var a = R({ fx_cc: true, lux: 'nao_avaliavel' }, { idade: 16, fise: fi }); return C.propostaSe(a.r, a.x) === null; }), '');
    var mn = R({ fx_cc: true, partes: '2', lux: 'nao', headsplit: 'nao' }, { idade: null, menor: true });
    chk('0.30 clínica 3: abaixo de 16 anos o app diz que não serve, em vez de pedir a idade', /menores de 16/.test(mn.r.title) && C.propostaSe(mn.r, mn.x) === null, mn.r.title);
    chk('0.30 clínica 3: a urgência continua na frente da idade', R({ exposta: true }, { idade: 16 }).r.estado === 'urgente', '');

    var p = (function (a) { return C.propostaSe(a.r, a.x); })(R({ lux: 'nao_avaliavel' }, { idade: 70 })), p2 = (function (a) { return C.propostaSe(a.r, a.x); })(R({ lux: 'nao_avaliavel', fx_tm: true }, { idade: 70 }));
    chk('0.30 clínica 5: a proposta por partes lembra o corte de 5 mm da tuberosidade e diz de que "duas partes" fala', /5 mm ou mais pode mudar/.test(p.nota) && p.linhas[1].nome === 'Duas partes (colo cirúrgico)' && p2.linhas[1].nome === 'Duas partes (tuberosidade maior)', JSON.stringify([p.nota, p.linhas.map(function (l) { return l.nome; }), p2.linhas.map(function (l) { return l.nome; })]));

    var n0 = C.leitorNota({ n: 749, sens: 0.906, espec: 0.7, tela: true, cc: 0.681, tm: 0.44 });
    chk('0.30 clínica 9: a nota diz que é por radiografia, quase tudo AP, a região, a criança e quem leu a referência', /uma de cada vez/.test(n0) && /quase todas em AP/.test(n0) && /colo em 68 de cada 100/.test(n0) && /tuberosidade maior, 44\./.test(n0) && /criança/.test(n0) && /lida por IA, não por cirurgiões/.test(n0) && /alerta falso aumenta/.test(n0), n0);
    var sf = R({ fratura: 'nao', lux: 'nao' }).r;
    chk('0.30 clínica 8: "nenhuma fratura" fala do úmero proximal, manda imobilizar e reavaliar com dor, e diz o que não olhou', /do úmero proximal/.test(sf.title) && /imobilize, reavalie e repita/.test(sf.lead) && /clavícula, a escápula e a glenoide/.test(sf.lead) && sf.level !== 'ok', sf.title + ' | ' + sf.lead);
    chk('0.30 clínica 4 e 6 (tela): head-split em branco entra no que falta conferir, e a ressalva da tuberosidade maior olha o traço', ui.includes("poe('Head-split não excluído:") && ui.includes("L.tracos.indexOf('tm') >= 0 ?") && !ui.includes("on.indexOf('tm')"), '');
    chk('0.30 clínica 8 (tela): a barra de "não vejo" não é verde, e a ressalva fica no lugar de destaque', /data-f="nao"\]\{border-left-color:var\(--muted\)/.test(html) && ui.includes("o.o = 'Isso não exclui fratura.'"), '');

    /* a reconferência clínica de 25/12/2026 */
    var CIR = function (r) { return r.items.some(function (i) { return ['urg', 'img', 'info'].indexOf(i.kind) < 0; }); };
    [null, 'nao_sei', 'aberta'].forEach(function (fi) { ['nao', 'nao_avaliavel'].forEach(function (lx) {
      var a = R({ fx_cc: true, partes: '2', lux: lx, headsplit: lx === 'nao' ? 'suspeita' : 'nao' }, { idade: 16, fise: fi }, { nsa: 100, translPct: 60 }), sg = C.sga2019(a.x.m, a.x.f, a.x.c, C.T), ls = C.sgaLinha(a.r, sg, null);
      chk('0.30 reconferência A: 16 anos, placa ' + fi + ', luxação ' + lx + ' -> a caixa fala da placa, e não sai regra nem St. Gallen de adulto', /placa de crescimento/i.test(a.r.title + a.r.lead) && !CIR(a.r) && !a.r.limite.length && !!sg.naoVale && !!sg.falta && /não se aplica/.test(ls.linha) && (lx !== 'nao' || a.r.items.some(function (i) { return /peça TC/.test(i.text); })), a.r.title + ' | ' + a.r.lead + ' | ' + ls.linha);
    }); });
    chk('0.30 reconferência A: placa fechada aos 17 e adulto continuam com as regras e a árvore', [{ idade: 17, fise: 'fechada' }, { idade: 45 }].every(function (c) { var a = R({ fx_cc: true, partes: '2', lux: 'nao', headsplit: 'nao' }, c, { nsa: 100, translPct: 60 }); return CIR(a.r) && !a.r.avisoFise && !C.sga2019(a.x.m, a.x.f, a.x.c, C.T).naoVale; }), '');
    [{ fratura: 'nao', lux: 'nao' }, { fratura: 'nao', lux: 'nao_avaliavel' }, { fratura: 'duvida' }].forEach(function (f) { var a = R(f, { idade: null, menor: true }).r; chk('0.30 reconferência A: abaixo de 16 anos, "' + f.fratura + '" também diz que o app não serve', /menores de 16/.test(a.title) && a.orienta === '', a.title); });
    chk('0.30 reconferência A: a urgência continua na frente da criança', R({ exposta: true }, { idade: null, menor: true }).r.estado === 'urgente', '');
    [['fx_ca', 'colo anatômico'], ['fx_tme', 'tuberosidade menor']].forEach(function (q) {
      var f = {}; f[q[0]] = true; var a = R(Object.assign({ lux: 'nao_avaliavel' }, f), { idade: 70 }), l = C.propostaSe(a.r, a.x).linhas[1], b = R(Object.assign({ lux: 'nao', headsplit: 'nao', partes: '2' }, f), { idade: 70 });
      chk('0.30 reconferência C: duas partes só com ' + q[1] + ' -> o nome certo, sem lista, discuta com ombrista (com condição e sem)', l.nome === 'Duas partes (' + q[1] + ')' && l.est === null && /ombrista/.test(l.res.title) && b.r.estado === 'sem_padrao_raro' && C.estratoDo(b.r, b.x) === null && !C.opcoesConduta(b.r).length && b.r.lead.indexOf(q[1]) > 0, l.nome + ' | ' + l.res.title + ' | ' + b.r.lead);
    });
    chk('0.30 reconferência C: com o colo cirúrgico marcado, ou uma parte, a lista segue como antes', ['1', '2'].every(function (p) { var a = R({ lux: 'nao', headsplit: 'nao', partes: p, fx_ca: true, fx_cc: p === '2' }, { idade: 70 }); return a.r.estado !== 'sem_padrao_raro' && !!C.estratoDo(a.r, a.x); }), '');
    var g1 = R({ lux: 'anterior', fx_tm: true, reduzidaPS: 'sim', semColo: 'nao_sei' }).r, g2 = R({ lux: 'anterior', fx_tm: true, reduzidaPS: 'sim' }).r;
    chk('0.30 reconferência G: já reduzida, sem saber do colo -> urgência, procurar o traço, e não "sem traço no colo"', g1.estado === 'urgente' && g1.fired.includes('R02e') && !g1.luxReduzida && /não se sabe se há traço no colo/.test(g1.lead) && !/sem traço no colo/.test(g1.lead) && g2.luxReduzida, g1.lead);
    chk('0.30 reconferência E: a orientação do "não vejo" e a da placa vão para o texto copiado, mesmo faltando excluir luxação', R({ fratura: 'nao', lux: 'nao_avaliavel' }).r.orienta === C.LEAD_SEM_FX && R({ fratura: 'duvida', lux: 'nao_avaliavel' }).r.orienta === C.LEAD_DUV_FX && /do úmero proximal vista/.test(R({ fratura: 'nao', lux: 'nao_avaliavel' }).r.title) && ui.includes('[res.orienta, res.avisoFise].forEach'), '');

    var rec = { achou: true, caixa: { x1: 100, y1: 100, x2: 200, y2: 200 }, ret: {} }, cf = C.leitorCorteFora;
    chk('0.30 corte: o corte que deixa a cabeça de fora é apontado; o que contém o úmero, não', cf(rec, { x: 0, y: 160, w: 400, h: 400 }) === true && cf(rec, { x: 300, y: 300, w: 50, h: 50 }) === true && cf(rec, { x: 90, y: 90, w: 300, h: 300 }) === false && cf(rec, { x: 110, y: 110, w: 300, h: 300 }) === false && cf({ achou: false }, { x: 0, y: 0, w: 1, h: 1 }) === false, '');
    chk('0.30 corte: "não vejo fratura" não sai de imagem sem úmero proximal', fn('leVistaAqui', 2200).includes("code: 'sem_umero'") && fn('leVistaAqui', 2200).includes("code: 'corte'"), '');
    chk('0.30 leitor: três passadas, uma para achar o úmero e duas no recorte', fn('leVistaAqui', 2200).includes('h: im.h }, false)') && fn('leVistaAqui', 2200).includes('rec.ret, true)') && !/\[2, 3, L, L\]|\[2,3,d\.L,d\.L\]/.test(ui), '');
  })();
}

/* ---------- 0.31: o residente responde, o app mostra a dele, ele mantém ou muda, e o especialista fecha ---------- */
{
  const h = '2026-12-25T10:00:00.000Z', P = (o) => Object.assign({ fratura: 'sim', tracos: ['cc'], partes: '2', luxacao: null, vistas: ['ap'], hora: h }, o), A = (o) => Object.assign({ vistas: ['ap'], fratura: 'sim', tracos: ['cc'], partes: null, luxacao: null, headSplit: null, motor: 'aparelho', nota: 0.9 }, o);
  const cmp = (p, a) => C.comparaLeitura(P(p), A(a)), it = (c, id) => (c.itens.find(x => x.id === id) || {}), txt = (c) => c.itens.map(x => x.id + ':' + x.selo).join(' ') + (c.pede ? ' PEDE' : '');
  const D = (o) => Object.assign({ fratura: 'sim', tracos: ['cc'], partes: '2', luxacao: null, viu: true, hora: h }, o);
  [
    ['tudo igual', {}, {}, 'fratura:igual onde:igual partes:app_nao_le'],
    ['a pessoa vê a tuberosidade e o app não: o silêncio dele não pede decisão', { tracos: ['cc', 'tm'], partes: '3' }, {}, 'fratura:igual onde:app_nao_viu partes:app_nao_le'],
    ['o app aponta região que a pessoa não marcou: pede decisão', {}, { tracos: ['cc', 'tm'] }, 'fratura:igual onde:diferente partes:app_nao_le PEDE'],
    ['a pessoa marca a tuberosidade menor, que o app não lê: não é diferença', { tracos: ['cc', 'tme'], partes: '3' }, {}, 'fratura:igual onde:igual_no_que_le partes:app_nao_le'],
    ['não sabia, e o app não viu: a dúvida fica, sem nada a aceitar', { fratura: 'duvida', tracos: [], partes: null }, { fratura: 'nao', tracos: [] }, 'fratura:nao_sabia'],
    ['o app conta outras partes: pede decisão', {}, { motor: 'servidor', partes: '3' }, 'fratura:igual onde:igual partes:diferente PEDE'],
    ['a pessoa não via fratura, e a IA conta as partes: a linha das partes aparece', { fratura: 'nao', tracos: [], partes: null }, { motor: 'servidor', partes: '2' }, 'fratura:diferente onde:diferente partes:diferente PEDE'],
    ['a pessoa vê fratura e o app não', {}, { fratura: 'nao', tracos: [] }, 'fratura:diferente onde:app_nao_viu partes:app_nao_le PEDE'],
    ['a pessoa não vê e o app vê', { fratura: 'nao', tracos: [], partes: null }, {}, 'fratura:diferente onde:diferente PEDE'],
    ['as duas sem fratura', { fratura: 'nao', tracos: [], partes: null }, { fratura: 'nao', tracos: [] }, 'fratura:igual'],
    ['não sabia', { fratura: 'duvida', tracos: [], partes: null }, {}, 'fratura:nao_sabia onde:nao_sabia PEDE'],
    ['suspeita do app contra "sim" não é diferença', {}, { fratura: 'duvida', tracos: [] }, 'fratura:app_duvida onde:app_nao_viu partes:app_nao_le'],
    ['três partes só com o colo: a conta não bate, e isso é da regra, não do app', { partes: '3' }, {}, 'fratura:igual onde:igual partes:nao_bate'],
    ['onde "não sei"', { tracos: [], ondeNaoSabe: true, partes: null, partesNaoSabe: true }, {}, 'fratura:igual onde:nao_sabia partes:app_nao_le PEDE'],
  ].forEach(q => { const c = cmp(q[1], q[2]), g = txt(c); chk('0.31 comparação: ' + q[0], g === q[3], g); });
  chk('0.31 comparação: sem a resposta de antes ou sem a leitura do app não há o que comparar', C.comparaLeitura(null, A()) === null && C.comparaLeitura(P(), null) === null && C.comparaLeitura(P(), A({ fratura: null })) === null, '');
  const dec = (p, a, d) => C.decisaoLeitura(P(p), A(a), D(d));
  [
    ['nada a decidir', {}, {}, {}, 'nada_a_decidir'],
    ['manteve', {}, { tracos: ['cc', 'tm'] }, { escolha: 'mantem' }, 'manteve'],
    ['não tocou em nada', {}, { tracos: ['cc', 'tm'] }, {}, 'sem_decisao'],
    ['mudou para a do app (soma a região)', {}, { tracos: ['cc', 'tm'] }, { tracos: ['cc', 'tm'], escolha: 'muda' }, 'mudou_para_app'],
    ['mudou para outra coisa', {}, { tracos: ['cc', 'tm'] }, { tracos: ['ca'] }, 'mudou_outra'],
    ['o app não viu e a pessoa ficou em dúvida', {}, { fratura: 'nao', tracos: [] }, { fratura: 'duvida', tracos: [], partes: null }, 'ficou_em_duvida'],
    ['pulou a própria leitura', { fratura: null, tracos: [], partes: null, pulou: true }, {}, {}, 'sem_resposta_antes'],
    ['a leitura do app não chegou antes do resultado', {}, { tracos: ['cc', 'tm'] }, { viu: false }, 'sem_leitura'],
  ].forEach(q => { const g = dec(q[1], q[2], q[3]); chk('0.31 decisão: ' + q[0], g === q[4], g); });
  /* o efeito do app */
  const ef = C.efeitoDe;
   chk('0.31 efeito: só é do app quando ele respondeu e a pessoa foi na direção dele', ef(false, true, 'nao_le') === 'acertou_sozinho' && ef(true, false, 'nao_le') === 'errou_sozinho' && ef('nao_sabia', false, true, false) === 'errou_sozinho' && ef(false, true, false, false) === 'acertou_sozinho' && ef(false, 'nao_sabia', false, true) === 'errado_para_duvida' && ef(true, 'nao_sabia', false, true) === 'certo_para_duvida' && ef(true, 'nao_sabia', 'nao_le') === 'duvidou_sozinho', '');
  chk('0.31 efeito: errado para certo ajudou; certo para errado atrapalhou; não sabia e errou com o app errado foi induzido', ef(false, true, true) === 'ajudou' && ef('nao_sabia', true, true) === 'ajudou' && ef(true, false, false) === 'atrapalhou' && ef('nao_sabia', false, false) === 'induziu_ao_erro' && ef(true, true, false) === 'certo_antes_e_depois' && ef(false, false, false) === 'errado_antes_e_depois' && ef('em_branco', true, true) === null && ef(true, null, true) === null && ef('parcial', true, true) === 'ajudou' && ef(true, 'parcial', false) === 'atrapalhou', '');
  const est = (p, a, d, extra) => Object.assign({ antes: Object.assign({}, P(p), { conduta: 'fixacao', certeza: 3, iaOculta: true, iaUsada: false, versao: '0.31', hora: h, horaLeitura: h }), previa: P(p), ia: A(a), depois: D(d), condutaApp: { base: 'lista', topo: ['nao_operatorio', 'reversa'], ordem: 'naoop:A;reversa:A;placa:D;hemi:E', hora: h }, condutaDepois: { conduta: 'reversa', hora: h } }, extra || {});
  const des = { fratura: 'sim', tracos: ['cc', 'tm'], partes: '3', luxacao: 'nao', conduta: 'reversa', condutaDe: 'especialista', fonte: 'tc' };
  const k = C.comparaCaso(est({}, { tracos: ['cc', 'tm'] }, { tracos: ['cc', 'tm'], partes: '3', escolha: 'muda' }), des);
  chk('0.31 caso: o app somou a tuberosidade e o residente acertou; o tratamento também mudou para o do app e bateu com o do especialista', k.efeito === 'ajudou' && k.itens.onde.efeito === 'ajudou' && k.itens.onde.acertoAntes === 'parcial' && k.itens.onde.acertoApp === true && k.itens.partes.efeito === 'acertou_sozinho' && k.itens.partes.acertoApp === 'nao_le' && k.itens.conduta.concorda === 'diferente' && k.itens.conduta.acertoAntes === false && k.itens.conduta.acertoApp === 'entre_apoiadas' && k.itens.conduta.efeito === 'ajudou' && k.decisaoConduta === 'mudou_para_app' && k.itens.fratura.efeito === 'certo_antes_e_depois', JSON.stringify(k));
  const k2 = C.comparaCaso(est({}, { tracos: ['cc', 'tm'] }, { tracos: ['cc', 'tm'], escolha: 'muda' }), Object.assign({}, des, { tracos: ['cc'], partes: '2', conduta: 'placa' }));
  chk('0.31 caso: o app apontou a tuberosidade sem haver e o residente seguiu: atrapalhou, na leitura e no tratamento', k2.efeito === 'atrapalhou' && k2.itens.onde.efeito === 'atrapalhou' && k2.itens.conduta.efeito === 'atrapalhou' && k2.itens.conduta.acertoApp === false, JSON.stringify(k2.itens.onde));
  chk('0.31 efeito: melhorar em parte é "chegou perto", piorar em parte é "ficou mais longe", nunca "ajudou" nem "atrapalhou"', ef(false, 'parcial', true, true) === 'chegou_perto' && ef(false, 'parcial', true, false) === 'chegou_perto_sozinho' && ef('parcial', false, false, true) === 'ficou_mais_longe' && ef('parcial', false, 'nao_le') === 'ficou_mais_longe_sozinho' && ef('parcial', true, true) === 'ajudou', '');
  { const um = C.comparaCaso(est({}, {}, {}, { condutaApp: { base: 'lista', topo: ['reversa'], ordem: 'reversa:P', hora: h } }), des);
    chk('0.31 conduta: com uma opção só no alto da lista, igual à do especialista, o app acertou', um.itens.conduta.acertoApp === true && um.itens.conduta.efeito === 'ajudou', JSON.stringify(um.itens.conduta)); }
  { const r = C.resumoEfeito([{ estudo: { previa: P(), ia: A() }, desfecho: des, desfecho_quem: 'responsavel' }, { estudo: est({}, {}, { viu: false }), desfecho: des, desfecho_quem: 'responsavel' }, { estudo: Object.assign(est({}, {}, { viu: false }), { ia: null }), desfecho: des, desfecho_quem: 'responsavel' }]);
    chk('0.31 resumo: conta quem parou na conferência e quem não viu a leitura do app, tenha ela existido ou não', r.pararam === 1 && r.semVer === 2, JSON.stringify([r.pararam, r.semVer])); }
  { const emp = (de, para, esp) => C.comparaCaso(est({}, {}, {}, { antes: Object.assign({}, est({}, {}, {}).antes, { conduta: de }), condutaDepois: { conduta: para, hora: h } }), Object.assign({}, des, { conduta: esp }));
    const e1 = emp('nao_operatorio', 'reversa', 'nao_operatorio'), e2 = emp('nao_operatorio', 'reversa', 'reversa'), e3 = emp('nao_sei', 'reversa', 'reversa');
    chk('0.31 conduta: trocar entre duas empatadas do app não é efeito dele', e1.itens.conduta.efeito === 'errou_sozinho' && e2.itens.conduta.efeito === 'acertou_sozinho' && e1.decisaoConduta === 'mudou_entre_apoiadas' && e1.efeito === 'sem_efeito' && e3.itens.conduta.efeito === 'ajudou' && e3.decisaoConduta === 'mudou_para_app' && C.linhasComparacao(est({}, {}, {}, { antes: Object.assign({}, est({}, {}, {}).antes, { conduta: 'nao_operatorio' }) }), des).filter(l => l.item === 'conduta')[0].decisao === 'trocou entre as empatadas do app', JSON.stringify([e1.itens.conduta, e1.decisaoConduta])); }
  { const vaz = { estudo: est({}, {}, {}, { ia: null }), desfecho: des, desfecho_quem: 'responsavel', id: 'v', residente_id: 3, criado: h }; let ok = true, m = ''; try { C.resumoEfeito([vaz]); C.planilhaComparacao([], [vaz]); C.planilhaResidentes([], [vaz]); } catch (e) { ok = false; m = e.message; }
    chk('0.31 painel: um caso sem a leitura do app guardada não derruba a conta nem as planilhas', ok, m); }
  { const ia2 = { ap: { quando: '2026-12-25T10:00:00.000Z' }, pf: { quando: '2026-12-25T11:00:00.000Z' } }, tr = (d) => Object.keys(C.iaAteTrava(ia2, d)).join();
    chk('0.31 estudo: a incidência lida depois da trava não entra na leitura que valeu na conferência; quem não viu nenhuma fica com todas', tr(D({ viu: true, hora: '2026-12-25T10:30:00.000Z' })) === 'ap' && tr(D({ viu: true, hora: '2026-12-25T12:00:00.000Z' })) === 'ap,pf' && tr(D({ viu: false, hora: '2026-12-25T10:30:00.000Z' })) === 'ap,pf' && tr(null) === 'ap,pf', tr(D({ viu: true, hora: '2026-12-25T10:30:00.000Z' }))); }
  { const li = (p, a, d) => { const o = {}; C.linhasComparacao(est(p, a, d), null).forEach(l => { o[l.item] = l.decisao; }); return o; };
    const l1 = li({ luxacao: null }, { luxacao: 'anterior', motor: 'ia' }, { luxacao: null, escolha: 'mantem' }), l2 = li({ luxacao: null }, { luxacao: 'nao', motor: 'ia' }, { luxacao: null }), l3 = li({ fratura: 'duvida', tracos: [], partes: null }, { fratura: 'nao', tracos: [] }, { fratura: 'nao', tracos: [], partes: null, escolha: 'muda' });
    chk('0.31 comparação: "nada a decidir" só onde o app não pediu decisão', l1.luxacao === 'manteve a sua' && l2.luxacao === 'nada a decidir' && !l3.onde && !l3.partes, JSON.stringify([l1, l2, l3])); }
  { const sus = C.resumoEfeito([{ estudo: est({}, { fratura: 'duvida', tracos: [] }, {}), desfecho: des, desfecho_quem: 'responsavel' }]);
    chk('0.31 resumo: a suspeita do app não é contada como "não lê"', sus.fratura.appN === 0 && sus.fratura.naoLe === 0 && sus.partes.naoLe === 1 && sus.luxacao.naoLe === 1, JSON.stringify([sus.fratura.naoLe, sus.partes.naoLe])); }
  { const vis = { id: 'q1', residente_id: 3, criado: h, estudo: est({}, {}, {}), desfecho: Object.assign({}, des, { condutaDe: undefined }), desfecho_quem: 'responsavel', desfecho_em: h, respostas_vistas_em: h }, res = Object.assign({}, vis, { id: 'q2', desfecho_quem: 'residente', desfecho_em: '2026-12-26T10:00:00.000Z', desfecho_residente: Object.assign({}, des, { em: '2026-12-21T10:00:00.000Z' }) });
    const g = C.planilhaResidentes([], [vis, res]).replace(/^\uFEFF/, '').trim().split('\r\n').map(l => l.split(';')), v = (i, n) => g[i][g[0].indexOf(n)];
    chk('0.31 planilha: conduta da 0.30 não é opinião de especialista; hora em que viu as respostas só quando viu; e a data do residente quando vale a dele', v(1, 'acerto_conduta') === '' && v(1, 'respostas_vistas_em') === '' && /2026-12-21/.test(v(2, 'resultado_em')), JSON.stringify([v(1, 'acerto_conduta'), v(1, 'respostas_vistas_em'), v(2, 'resultado_em')])); }
  { const o = (id, p, s) => ({ id, papel: p, semEnsaio: s }), u1 = [o('naoop', 'A', true), o('fixtm', 'E')], u2 = [o('naoop', 'A', true), o('fixtm', 'A', true)];
    chk('0.31 conduta: sem ensaio e sozinha no alto da lista, é a primeira opção do app; com duas, é a discutir', C.degrausDe(u1)[0] === 'Primeira opção, sem ensaio' && C.condutaDoApp({ opcoes: u1 }, null, h).topo.join() === 'nao_operatorio' && C.degrausDe(u2)[0] === 'Sem ensaio: a discutir' && !C.condutaDoApp({ opcoes: u2 }, null, h).topo.length, C.degrausDe(u1).join()); }
  const semD = C.comparaCaso(est({}, {}, {}), null);
  chk('0.31 caso: sem o resultado do especialista, há concordância mas não há acerto nem efeito', semD.efeito === null && semD.itens.fratura.concorda === 'igual' && semD.itens.fratura.acertoAntes === null, JSON.stringify(semD.itens.fratura));
  const parou = { previa: P({ fratura: 'duvida', tracos: [], partes: null }), ia: A() };
  chk('0.31 caso: quem parou na conferência entra com a leitura travada, e não em branco', C.antesDe(parou).parou === true && C.acertoCaso(parou, des).fratura === 'nao_sabia' && C.antesDe({}) === null && C.antesDe(null) === null, '');
  chk('0.31 resultado: as regiões confirmadas valem fratura, e a conduta diz de quem é a opinião', C.desfechoLimpo({ tracos: ['cc', 'hs', 'x'] }).fratura === 'sim' && C.desfechoLimpo({ tracos: ['cc', 'hs', 'x'] }).tracos.join() === 'cc' && C.desfechoLimpo({ fratura: 'nao', tracos: ['cc'] }).tracos === undefined && C.desfechoLimpo({ conduta: 'placa', condutaDe: 'especialista' }).condutaDe === 'especialista' && C.desfechoLimpo({ conduta: 'placa' }).condutaDe === undefined, '');
  /* o app sozinho */
  const so = (a, d) => C.comparaCaso(est({}, a, {}), Object.assign({}, des, d)).itens;
  chk('0.31 app: o que ele não lê não conta como erro dele', so({}, { tracos: ['ca'] }).onde.acertoApp === false && so({ tracos: [] }, { tracos: ['ca'] }).onde.acertoApp === 'nao_le' && so({}, {}).luxacao.acertoApp === 'nao_le' && so({}, {}).onde.acertoApp === 'parcial' && so({ fratura: 'duvida', tracos: [] }, {}).fratura.acertoApp === 'suspeita', JSON.stringify(so({}, { tracos: ['ca'] }).onde));
  /* a conduta do app: o que está no degrau de cima da lista */
  const op = (id, p) => ({ id, papel: p }), cA = C.condutaDoApp({ opcoes: [op('naoop', 'A'), op('reversa', 'A'), op('placa', 'D'), op('hemi', 'E')] }, null, h), cB = C.condutaDoApp(null, { linhas: [{ est: null }, { est: null }] }, h), cC = C.condutaDoApp({ opcoes: [op('fix', 'D'), op('hemi', 'E')] }, null, h);
  chk('0.31 conduta do app: as opções do degrau de cima; sem partes, "depende das partes"; sem nenhuma apoiada, nenhuma', cA.base === 'lista' && cA.topo.join() === 'nao_operatorio,reversa' && cA.ordem === 'naoop:A;reversa:A;placa:D;hemi:E' && cB.base === 'por_partes' && !cB.topo.length && !cC.topo.length, JSON.stringify([cA, cB, cC]));
  /* planilhas */
  const casos = [{ id: 'z1', codigo: 'A1', residente_id: 3, criado: h, ano_no_caso: 'R1', estudo: est({}, { tracos: ['cc', 'tm'], modelo: 'umero_v1' }, { tracos: ['cc', 'tm'], partes: '3', escolha: 'muda' }), desfecho: des, desfecho_quem: 'responsavel' }, { id: 'z2', residente_id: 3, criado: h, estudo: parou }, { id: 'z3', residente_id: 3, criado: h, estudo: {} },
    { id: 'z4', residente_id: 3, criado: h, estudo: est({ fratura: 'duvida', tracos: [], partes: null }, { tracos: ['cc'] }, { partes: null, escolha: 'muda' }), desfecho: { fratura: 'nao', fonte: 'tc' }, desfecho_quem: 'responsavel' }, { id: 'z5', residente_id: 3, criado: h, estudo: est({}, {}, {}), desfecho: des, desfecho_quem: 'residente' }];
  const RES3 = [{ id: 3, nome: 'Bruno; o "R"', ano: 'R1' }], cel = (l) => { const o = []; let s = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; } else if (ch === ';' && !q) { o.push(s); s = ''; } else s += ch; } o.push(s); return o; };
  const L1 = C.planilhaResidentes(RES3, casos).replace(/^\uFEFF/, '').trim().split('\r\n').map(cel), cx = (i, n) => L1[i][L1[0].indexOf(n)];
  chk('0.31 planilha do estudo: toda linha tem o mesmo número de colunas', L1.length === 6 && L1.every(l => l.length === L1[0].length), L1.map(l => l.length).join());
  chk('0.31 planilha do estudo: antes, app, decisão, depois, especialista e efeito', cx(1, 'antes_tracos') === 'cc' && cx(1, 'ia_tracos') === 'cc+tm' && cx(1, 'leitura_decisao') === 'mudou_para_app' && cx(1, 'depois_tracos') === 'cc+tm' && cx(1, 'resultado_tracos') === 'cc+tm' && cx(1, 'efeito_onde') === 'ajudou' && cx(1, 'antes_conduta') === 'fixacao' && cx(1, 'app_conduta') === 'nao_operatorio+reversa' && cx(1, 'depois_conduta') === 'reversa' && cx(1, 'conduta_decisao') === 'mudou_para_app' && cx(1, 'resultado_conduta_de') === 'especialista' && cx(1, 'efeito_conduta') === 'ajudou' && cx(1, 'efeito_caso') === 'ajudou' && cx(1, 'ia_modelo') === 'umero_v1', JSON.stringify(L1[1].slice(-35)));
  chk('0.31 planilha do estudo: o caso que parou na conferência sai com o que foi respondido; o vazio continua vazio', cx(2, 'antes_fratura') === 'duvida' && cx(2, 'parou_na_conferencia') === 'sim' && cx(3, 'parou_na_conferencia') === '' && cx(3, 'antes_fratura') === '', cx(2, 'antes_fratura') + '|' + cx(2, 'parou_na_conferencia') + '|' + cx(3, 'parou_na_conferencia'));
  chk('0.31 planilha do estudo: não sabia, seguiu o app errado e errou = induziu ao erro', cx(4, 'efeito_fratura') === 'induziu_ao_erro' && cx(4, 'efeito_caso') === 'induziu_ao_erro', cx(4, 'efeito_fratura') + '|' + cx(4, 'efeito_caso'));
  const L2 = C.planilhaComparacao(RES3, casos).replace(/^\uFEFF/, '').trim().split('\r\n').map(cel), cy = (l, n) => l[L2[0].indexOf(n)], doZ1 = L2.filter(l => l[0] === 'A1');
  chk('0.31 planilha para ler: uma linha por item, por extenso, com as quatro respostas', L2.every(l => l.length === C.COMPARACAO_COLUNAS.length) && doZ1.length === 5 && doZ1.map(l => cy(l, 'item')).join() === 'Fratura,Onde,Partes de Neer,Luxação,Tratamento' && cy(doZ1[1], 'residente_antes') === 'colo cirúrgico' && cy(doZ1[1], 'app') === 'colo cirúrgico + tuberosidade maior' && cy(doZ1[1], 'decisao_do_residente') === 'mudou para a do app' && cy(doZ1[1], 'efeito_do_app') === 'ajudou' && cy(doZ1[4], 'residente_antes') === 'fixação' && cy(doZ1[4], 'app') === 'não operatório ou reversa' && cy(doZ1[4], 'residente_depois') === 'reversa' && cy(doZ1[4], 'especialista') === 'reversa' && cy(doZ1[4], 'confirmado_por') === 'TC' && cy(doZ1[2], 'decisao_do_residente') === 'mudou para outra' && cy(doZ1[2], 'efeito_do_app') === 'passou a acertar por conta própria' && cy(doZ1[0], 'caso_id') === 'z1' && cy(doZ1[0], 'residente_id') === '3', JSON.stringify(doZ1));
  chk('0.31 planilha para ler: nada de id interno, "undefined" nem "null"', !/undefined|null|\[object/.test(C.planilhaComparacao(RES3, casos) + C.planilhaResidentes(RES3, casos)), '');
  const R1 = C.resumoEfeito(casos), T1 = C.textoEfeito(R1);
  chk('0.31 resumo: conta só o resultado do responsável, separa app certo de app errado e conta a indução', R1.fora.doResidente === 1 && R1.fratura.pares === 2 && R1.fratura.antes === 1 && R1.fratura.depois === 1 && R1.fratura.induziu === 1 && R1.fratura.appErrado.n === 1 && R1.fratura.appCerto.n === 1 && R1.onde.ajudou === 1 && R1.conduta.ajudou === 1 && R1.conduta.app === 0 && R1.conduta.appEntre === 1 && T1.length === 4 && /entre as empatadas do app, o residente acertava 0 e passou a acertar 1/.test(T1[3]) && /ficou com a resposta errada do app 1 vez/.test(T1[0]) && /no caso em que o app errou, acertava 0 e passou a acertar 0/.test(T1[0]) && R1.partes.ajudou === 0 && R1.partes.sozinho === 1, T1.join(' | '));
  const ida = C.estudoCompacto({ estudo: { leituraAntes: est({}, {}, {}).antes, leituraPrevia: P(), leituraDepois: D({ escolha: 'mantem' }), condutaApp: { base: 'lista', topo: ['reversa', 'x'], ordem: 'a:P' }, condutaDepois: { conduta: 'reversa', hora: h } }, achados: {}, paciente: {} });
  chk('0.31 estudo: o que vai para o servidor leva a resposta de depois, a conduta do app e a de depois, só com valores conhecidos', ida.depois && ida.depois.escolha === 'mantem' && ida.condutaApp.topo.join() === 'reversa' && ida.condutaDepois.conduta === 'reversa' && C.condutaDepoisLimpa({ conduta: 'xx' }) === null && C.depoisLimpo([]) === null, JSON.stringify(ida.depois));
}

{ // 0.31: o tratamento depois da revisão clínica
  const T0 = C.T, vai = (m, f, c) => { const x = { m, f: Object.assign({ fratura: 'sim', lux: 'nao', headsplit: 'nao', v_ap: true, v_y: true, fx_cc: true }, f), c, T: T0 }, r = C.evaluate(x); return { r, e: C.estratoDo(r, x), se: C.propostaSe(r, x) }; };
  const med = { nsa: 130, translPct: 30, pfAng: 15, pfTranslPct: 20, gtMm: 3, dti: 1.2, calcarMm: 6, hingeMm: 3 }, sau = { indep: 'independente', cog: 'preservada', comorb: 'nao', demanda: 'alta' }, op = (e, id) => e.opcoes.find(o => o.id === id), G = (e) => C.degrausDe(e.opcoes).join('|');
  const a1 = vai(Object.assign({}, med, { translPct: 110, translDir: 'medial' }), { partes: '2' }, Object.assign({ idade: 72 }, sau));
  chk('0.31 tratamento: com critério de exceção, a caixa diz qual, e a frase à vista da fixação é o motivo', /translação de 100% ou mais/.test(a1.r.lead) && /^Motivo para discutir/.test(C.frasesDe(op(a1.e, 'fix'))[0].texto) && /^Pesa contra/.test(C.frasesDe(op(a1.e, 'fix'))[1].texto), a1.r.lead + ' | ' + C.frasesDe(op(a1.e, 'fix')).map(l => l.texto).join(' || '));
  const a2 = vai(Object.assign({}, med, { nsa: 85, translPct: 60, translDir: 'lateral' }), { partes: '2' }, Object.assign({ idade: 72 }, sau)), v2 = C.frasesDe(op(a2.e, 'naoop'));
  chk('0.31 tratamento: na mais apoiada, a frase que apoia vem primeiro e a que pesa contra fica à vista', !/^Pesa contra/.test(v2[0].texto) && v2.length === 2 && /^Pesa contra: ângulo até 90/.test(v2[1].texto), v2.map(l => l.texto).join(' || '));
  const fr = vai({}, { partes: '4', fx_tm: true, fx_tme: true }, { idade: 85, indep: 'dependente', cog: 'comprometida', comorb: 'sim', demanda: 'baixa' }), vf = C.frasesDe(op(fr.e, 'placa'));
  chk('0.31 tratamento: idoso frágil sem medidas: a placa fica em Evitar, com os 45% e a exceção à vista', op(fr.e, 'placa').papel === 'E' && /45% de complicações/.test(vf[0].texto) && /^Exceção: lesão arterial/.test(vf[1].texto), G(fr.e) + ' | ' + vf.map(l => l.texto).join(' || '));
  const mj = Object.assign({}, med, { nsa: 95, translPct: 60, translDir: 'medial', gtMm: 8 }), j2 = vai(Object.assign({}, mj, { gtMm: 3 }), { partes: '2' }, { idade: 45 }), j3 = vai(mj, { partes: '3', fx_tm: true }, { idade: 45 });
  if (!j2.e || !j3.e) console.log('SEM GRUPO', j2.r.estado, j2.r.title, '|', j3.r.estado, j3.r.title);
  chk('0.31 tratamento: abaixo de 60 anos a introdução não chama a ordem de preferência; empate só quando há', !/preferência/.test(j2.e.intro) && /98% deles operariam/.test(j2.e.intro) && /empatadas/.test(j2.e.nota) && j3.e.nota === '' && G(j3.e) === 'Mais apoiada|Só em caso escolhido|Último recurso', j2.e.intro + ' | ' + j3.e.nota + ' | ' + G(j3.e));
  const tm = vai(Object.assign({}, med, { gtMm: 12 }), { partes: '2', fx_cc: false, fx_tm: true }, Object.assign({ idade: 72 }, sau));
  chk('0.31 tratamento: tuberosidade acima de 10 mm, sem ensaio: nenhuma é "mais apoiada", e as frases são diferentes', G(tm.e) === 'Sem ensaio: a discutir|Sem ensaio: a discutir' && C.frasesDe(tm.e.opcoes[0])[0].texto !== C.frasesDe(tm.e.opcoes[1])[0].texto && !C.condutaDoApp(tm.e, null, null).topo.length, G(tm.e) + ' | ' + tm.e.opcoes.map(o => C.frasesDe(o)[0].texto).join(' || '));
  const se = vai({}, { partes: null, lux: null }, { idade: 45 }), l34 = se.se && se.se.linhas.find(l => l.partes === '3+4');
  chk('0.31 tratamento: na linha de três ou quatro partes do jovem, a faixa "95% a 100%"', !!l34 && /95% a 100% operariam/.test(op(l34.est, 'fix').linhas[0].texto), JSON.stringify(l34 && l34.est && op(l34.est, 'fix').linhas[0].texto));
  chk('0.31 tratamento: "papéis" e "papel" não aparecem em texto da tela', !/pap(el|éis)/i.test([a1, a2, fr, j2, j3, tm].map(x => x.r.title + x.r.lead + x.e.intro + x.e.nota).join(' ')), '');
}

testaSw().then(() => {
  chk('versão do app',C.VERSAO === '0.33', C.VERSAO);
  { /* 0.33: a redução da foto é do app, igual em todo aparelho */
    const ui = html.match(/<script>([\s\S]*?)<\/script>\s*$/)[1], ent = ui.slice(ui.indexOf('function ltEntrada('), ui.indexOf('/* as notas, as partes e os mapas'));
    chk('0.33: a entrada do leitor não usa a redução do navegador', ent.length > 200 && !/drawImage/.test(ent) && /C\.reduzArea\(C\.cinza\(/.test(ent), ent.length);
    chk('0.33: a foto grande também é reduzida pelo app, com a do navegador só de reserva', /C\.reduzFoto\(W, H, c\.width, c\.height/.test(ui) && /if \(!feita\) g\.drawImage\(im, 0, 0, c\.width, c\.height\);/.test(ui), '');
    const W = 701, H = 613, px = new Uint8ClampedArray(W * H * 4); let u = 7; for (let i = 0; i < px.length; i++) { u = (u * 1103515245 + 12345) % 2147483648; px[i] = i % 4 === 3 ? 255 : u >> 16; }
    const ped = [], faixa = (y, n) => { ped.push([y, n]); return px.subarray(y * W * 4, (y + n) * W * 4); };
    for (const [w, h] of [[400, 350], [233, 204], [700, 612]]) { const o = C.reduzFoto(W, H, w, h, faixa); let pior = 0; for (let a = 0; a < 3; a++) { const g = new Uint8Array(W * H); for (let j = 0; j < g.length; j++) g[j] = px[4 * j + a]; const e = C.reduzArea(g, W, H, w, h); for (let j = 0; j < e.length; j++) pior = Math.max(pior, Math.abs(e[j] - o[4 * j + a])); } chk('0.33: a foto em faixas, a ' + w + 'x' + h + ', é a média por área em cada cor', pior <= 1 && o.length === w * h * 4 && o[3] === 255, pior); }
    chk('0.33: pede a foto em faixas de no máximo 256 linhas, sem pular nenhuma', ped.every((p) => p[1] <= 256) && ped.slice(0, 3).reduce((a, p) => a + p[1], 0) === H, ped.slice(0, 3));
    const g4 = Uint8Array.from([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160]); chk('0.33: 4x4 para 2x2 é a média de cada quadrado', [...C.reduzArea(g4, 4, 4, 2, 2)].join() === '35,55,115,135', [...C.reduzArea(g4, 4, 4, 2, 2)]);
    chk('0.33: ampliar é bilinear, e o mesmo tamanho não muda nada', [...C.reduzArea(Uint8Array.from([0, 100]), 2, 1, 4, 1)].join() === '0,25,75,100' && C.reduzArea(g4, 4, 4, 4, 4) === g4, [...C.reduzArea(Uint8Array.from([0, 100]), 2, 1, 4, 1)]);
    chk('0.33: tons de cinza com os pesos do treino', [...C.cinza([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 90, 90, 90, 255])].join() === '76,150,29,90', '');
  }

  chk('todo ponto tem exemplo',C.LANDMARKS.every(l => C.SAMPLE_PTS[l.id]), C.LANDMARKS.length + ' pontos');
  console.log(fail ? fail + ' FALHAS' : 'TUDO OK');
  if (fail) process.exitCode = 1;
});
