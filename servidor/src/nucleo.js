// Gerado por tools/build.js a partir de app/umero-proximal-rx.html. Não edite à mão.
const m = { exports: {} };
(function (module) {

/* Núcleo sem DOM: pontos, geometria, leitura das medidas e regras do rascunho. */
var Core = (function () {
  var VERSAO = '0.20';
  var VIEWS = {
    ap: { nome: 'AP', titulo: 'Pontos na incidência AP' },
    pf: { nome: 'Perfil', titulo: 'Pontos no perfil escapular' },
    ax: { nome: 'Axilar', titulo: 'Pontos na incidência axilar' }
  };
  var GROUPS = {
    quadro: { v: 'ap', cor: 'quadro', nome: 'Enquadramento (opcional)', rende: 'checagem da inclinação da foto' },
    cabeca: { v: 'ap', cor: 'cabeca', nome: 'Cabeça', rende: 'ângulo cervicodiafisário e escala em milímetros' },
    colo: { v: 'ap', cor: 'colo', nome: 'Colo cirúrgico', rende: 'calcar, dobradiça medial e translação' },
    diafise: { v: 'ap', cor: 'diafise', nome: 'Diáfise', rende: 'eixo da diáfise e DTI' },
    tm: { v: 'ap', cor: 'tm', nome: 'Tuberosidade maior', rende: 'desvio da tuberosidade maior' },
    pquadro: { v: 'pf', cor: 'quadro', nome: 'Enquadramento (opcional)', rende: 'checagem da inclinação da foto' },
    pcabeca: { v: 'pf', cor: 'cabeca', nome: 'Fragmento da cabeça', rende: 'angulação e translação no perfil' },
    pdiafise: { v: 'pf', cor: 'diafise', nome: 'Diáfise', rende: 'eixo da diáfise no perfil' },
    aquadro: { v: 'ax', cor: 'quadro', nome: 'Enquadramento (opcional)', rende: 'checagem da inclinação da foto' },
    acabeca: { v: 'ax', cor: 'cabeca', nome: 'Cabeça', rende: 'centralização da cabeça e escala em milímetros' },
    aglenoide: { v: 'ax', cor: 'diafise', nome: 'Glenoide', rende: 'linha da glenoide' },
    atm: { v: 'ax', cor: 'tm', nome: 'Tuberosidade menor', rende: 'desvio da tuberosidade menor' }
  };
  var CANTO = 'Canto da radiografia na tela ou no filme. Se os cantos não aparecem na foto, toque em Pular: os quatro são pulados.';
  var LANDMARKS = [
    { id: 'E1', v: 'ap', g: 'quadro', nome: 'Canto superior esquerdo', como: CANTO },
    { id: 'E2', v: 'ap', g: 'quadro', nome: 'Canto superior direito', como: CANTO },
    { id: 'E3', v: 'ap', g: 'quadro', nome: 'Canto inferior direito', como: CANTO },
    { id: 'E4', v: 'ap', g: 'quadro', nome: 'Canto inferior esquerdo', como: CANTO },
    { id: 'H1', v: 'ap', g: 'cabeca', nome: 'Margem articular superior', como: 'Onde a superfície articular encontra a tuberosidade maior.' },
    { id: 'H2', v: 'ap', g: 'cabeca', nome: 'Margem articular inferior', como: 'Fim da superfície articular, junto ao calcar.' },
    { id: 'H3', v: 'ap', g: 'cabeca', nome: 'Ápice da cabeça', como: 'Ponto da superfície articular mais distante da linha H1–H2.' },
    { id: 'S1', v: 'ap', g: 'colo', nome: 'Ponta medial da cabeça', como: 'Fim da cortical medial que ficou presa ao fragmento da cabeça.' },
    { id: 'S2', v: 'ap', g: 'colo', nome: 'Diáfise medial no traço', como: 'Começo da cortical medial da diáfise, na linha de fratura.' },
    { id: 'P1', v: 'ap', g: 'diafise', nome: 'Diáfise lateral, proximal', como: 'Borda externa lateral da diáfise, 2 a 3 cm abaixo da fratura.' },
    { id: 'P2', v: 'ap', g: 'diafise', nome: 'Diáfise medial, proximal', como: 'Borda externa medial, na altura de P1.' },
    { id: 'X1', v: 'ap', g: 'diafise', nome: 'DTI: lateral, borda externa', como: 'Logo acima da tuberosidade deltoide, onde as corticais ficam paralelas. Amplie antes de marcar.' },
    { id: 'X2', v: 'ap', g: 'diafise', nome: 'DTI: lateral, borda interna', como: 'Mesma altura, no limite entre a cortical lateral e o canal.' },
    { id: 'X3', v: 'ap', g: 'diafise', nome: 'DTI: medial, borda interna', como: 'Mesma altura, no limite entre o canal e a cortical medial.' },
    { id: 'X4', v: 'ap', g: 'diafise', nome: 'DTI: medial, borda externa', como: 'Mesma altura, borda externa medial.' },
    { id: 'T1', v: 'ap', g: 'tm', nome: 'Tub. maior: fragmento', como: 'Um ponto reconhecível do fragmento desviado.' },
    { id: 'T2', v: 'ap', g: 'tm', nome: 'Tub. maior: leito', como: 'Onde esse mesmo ponto deveria estar.' },
    { id: 'F1', v: 'pf', g: 'pquadro', nome: 'Canto superior esquerdo', como: CANTO },
    { id: 'F2', v: 'pf', g: 'pquadro', nome: 'Canto superior direito', como: CANTO },
    { id: 'F3', v: 'pf', g: 'pquadro', nome: 'Canto inferior direito', como: CANTO },
    { id: 'F4', v: 'pf', g: 'pquadro', nome: 'Canto inferior esquerdo', como: CANTO },
    { id: 'L1', v: 'pf', g: 'pcabeca', nome: 'Cabeça no traço: canto anterior', como: 'Canto anterior do fragmento da cabeça, na linha de fratura.' },
    { id: 'L2', v: 'pf', g: 'pcabeca', nome: 'Cabeça no traço: canto posterior', como: 'Canto posterior do fragmento da cabeça, na linha de fratura.' },
    { id: 'Q1', v: 'pf', g: 'pdiafise', nome: 'Diáfise anterior, proximal', como: 'Borda externa anterior da diáfise, 2 a 3 cm abaixo da fratura.' },
    { id: 'Q2', v: 'pf', g: 'pdiafise', nome: 'Diáfise posterior, proximal', como: 'Borda externa posterior, na altura de Q1.' },
    { id: 'Q3', v: 'pf', g: 'pdiafise', nome: 'Diáfise anterior, distal', como: 'Borda externa anterior, o mais distal que a imagem permitir.' },
    { id: 'Q4', v: 'pf', g: 'pdiafise', nome: 'Diáfise posterior, distal', como: 'Borda externa posterior, na altura de Q3.' },
    { id: 'K1', v: 'ax', g: 'aquadro', nome: 'Canto superior esquerdo', como: CANTO },
    { id: 'K2', v: 'ax', g: 'aquadro', nome: 'Canto superior direito', como: CANTO },
    { id: 'K3', v: 'ax', g: 'aquadro', nome: 'Canto inferior direito', como: CANTO },
    { id: 'K4', v: 'ax', g: 'aquadro', nome: 'Canto inferior esquerdo', como: CANTO },
    { id: 'A1', v: 'ax', g: 'acabeca', nome: 'Contorno da cabeça, ponto 1', como: 'Três pontos bem separados sobre o contorno da cabeça. Este é o primeiro.' },
    { id: 'A2', v: 'ax', g: 'acabeca', nome: 'Contorno da cabeça, ponto 2', como: 'Segundo ponto do contorno, longe do primeiro.' },
    { id: 'A3', v: 'ax', g: 'acabeca', nome: 'Contorno da cabeça, ponto 3', como: 'Terceiro ponto do contorno, do lado oposto.' },
    { id: 'G1', v: 'ax', g: 'aglenoide', nome: 'Rebordo anterior da glenoide', como: 'Ponta anterior da superfície da glenoide, do lado do coracoide.' },
    { id: 'G2', v: 'ax', g: 'aglenoide', nome: 'Rebordo posterior da glenoide', como: 'Ponta posterior da superfície da glenoide, do lado do acrômio.' },
    { id: 'M1', v: 'ax', g: 'atm', nome: 'Tub. menor: fragmento', como: 'Um ponto reconhecível do fragmento desviado.' },
    { id: 'M2', v: 'ax', g: 'atm', nome: 'Tub. menor: leito', como: 'Onde esse mesmo ponto deveria estar.' }
  ];
  /* Pontos dos dois desenhos esquemáticos de exemplo (imagens de 1000 x 1400). */
  var SAMPLE_PTS = {
    E1: { x: 40, y: 40 }, E2: { x: 960, y: 40 }, E3: { x: 960, y: 1360 }, E4: { x: 40, y: 1360 },
    F1: { x: 40, y: 40 }, F2: { x: 960, y: 40 }, F3: { x: 960, y: 1360 }, F4: { x: 40, y: 1360 },
    H1: { x: 500.8, y: 384 }, H2: { x: 589.2, y: 656 }, H3: { x: 644, y: 487.8 },
    S1: { x: 575, y: 726 }, S2: { x: 597, y: 740 },
    P1: { x: 447.7, y: 800 }, P2: { x: 596.3, y: 800 },
    X1: { x: 452, y: 1150 }, X2: { x: 469, y: 1150 }, X3: { x: 575, y: 1150 }, X4: { x: 592, y: 1150 },
    T1: { x: 368, y: 485 }, T2: { x: 385, y: 520 },
    L1: { x: 387.7, y: 542.5 }, L2: { x: 552.3, y: 637.5 },
    Q1: { x: 425.9, y: 800 }, Q2: { x: 574.1, y: 800 }, Q3: { x: 428.3, y: 1150 }, Q4: { x: 571.7, y: 1150 },
    K1: { x: 40, y: 40 }, K2: { x: 960, y: 40 }, K3: { x: 960, y: 1360 }, K4: { x: 40, y: 1360 },
    A1: { x: 620.2, y: 499.8 }, A2: { x: 670, y: 620 }, A3: { x: 500, y: 790 },
    G1: { x: 735, y: 480 }, G2: { x: 735, y: 760 }, M1: { x: 462, y: 438 }, M2: { x: 442, y: 460 }
  };
  var T = {
    idadeECR: 60, varo: 120, varoAcentuado: 100, valgo: 150,
    translDesvio: 50, translSemContato: 100, tmDesvio: 5, tmCirurgia: 10,
    dti: 1.4, calcar: 8, dobradica: 2, angPerfil: 45,
    inclinacao: 1.10, centroMin: 30, centroMax: 70, hsaBom: 140, hsaRuim: 90, varoFuncao: 119, varoPlaca: 110, delphiVaro: 105, delphiValgo: 180
  };
  var SRC = {
    cochrane: { n: 'Cochrane 2022', u: 'https://pubmed.ncbi.nlm.nih.gov/35727196/' },
    profher: { n: 'PROFHER 2015', u: 'https://pubmed.ncbi.nlm.nih.gov/25756440/' },
    nitep: { n: 'NITEP 2023', u: 'https://trepo.tuni.fi/bitstream/10024/153632/1/journal.pmed.1004308.pdf' },
    delphi: { n: 'DelPhi 2020', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7508281' },
    lopiz19: { n: 'Lopiz 2019', u: 'https://docta.ucm.es/entities/publication/49655f70-1f61-4601-a9fd-ab7b6e393a5e' },
    lopiz25: { n: 'Lopiz 2025', u: 'https://docta.ucm.es/entities/publication/98b67ba2-ab5a-4d7e-bfd2-4a70934afebb/full' },
    lapner: { n: 'Posição canadense 2024', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10959448/' },
    neer: { n: 'Neer Circle 2025', u: 'https://pubmed.ncbi.nlm.nih.gov/39855326/' },
    dach: { n: 'Delphi DACH 2023', u: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10635939/' },
    kersch: { n: 'Kerschbaum 2025', u: 'https://epub.uni-regensburg.de/76703/' },
    hertel: { n: 'Hertel 2004', u: 'https://pubmed.ncbi.nlm.nih.gov/15220884/' },
    vacc: { n: 'Vaccalluzzo 2026', u: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12842701/' },
    spross15: { n: 'Spross 2015', u: 'https://link.springer.com/doi/10.1007/s11999-015-4322-x' },
    spek: { n: 'Spek 2024', u: 'https://europepmc.org/article/MED/39481431' },
    pade: { n: 'Padegimas 2020', u: 'https://pubmed.ncbi.nlm.nih.gov/31447284/' },
    chen: { n: 'Chen 2017', u: 'https://advances.massgeneral.org/ortho/journal.aspx?id=1073' },
    mort: { n: 'Calculadora de mortalidade', u: 'https://bjarty.shinyapps.io/mortality_app/' },
    goudie: { n: 'Goudie & Robinson 2021', u: 'https://doi.org/10.2106/JBJS.20.01139' },
    jacxsens: { n: 'Jacxsens 2025', u: 'https://doi.org/10.1016/j.jse.2024.08.034' },
    floyd: { n: 'Floyd 2025', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12659269/' },
    kussad: { n: 'Kussad 2026', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13774997/' },
    moosmann: { n: 'Moosmann 2026', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13416642/' },
    spross19: { n: 'Spross 2019', u: 'https://doi.org/10.1016/j.jse.2019.02.015' },
    rot1: { n: 'Rotação em ombros sem fratura', u: 'https://pubmed.ncbi.nlm.nih.gov/28576698/' },
    rot2: { n: 'Rotação em fraturas operadas', u: 'https://pubmed.ncbi.nlm.nih.gov/37393111/' },
    luxpost: { n: 'Revisão de luxação posterior', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12231864/' },
    dasilva: { n: 'Da Silva 2025', u: 'https://doi.org/10.1007/s00590-025-04307-3' },
    peters: { n: 'Peters 2020', u: 'https://doi.org/10.2106/JBJS.19.00320' },
    platzer: { n: 'Platzer 2005', u: 'https://doi.org/10.1016/j.injury.2005.02.018' },
    ao: { n: 'AO Surgery Reference', u: 'https://surgeryreference.aofoundation.org/orthopedic-trauma/adult-trauma/proximal-humerus/extraarticular-2-part-greater-tuberosity-displaced/definition' },
    tmtc: { n: 'Desvio da tuberosidade na TC', u: 'https://pubmed.ncbi.nlm.nih.gov/39722336/' },
    jung: { n: 'Jung 2015', u: 'https://doi.org/10.1097/BOT.0000000000000252' },
    osterhoff: { n: 'Osterhoff 2012', u: 'https://doi.org/10.1016/j.injury.2012.04.015' },
    iyengar: { n: 'Iyengar 2011', u: 'https://doi.org/10.1097/BOT.0b013e3182008df8' },
    martinez: { n: 'Martínez 2021', u: 'https://doi.org/10.2106/JBJS.20.02137' },
    hoskins: { n: 'Hoskins & Haase 2026', u: 'https://doi.org/10.1016/j.injury.2026.113748' },
    nice: { n: 'NICE NG38', u: 'https://www.nice.org.uk/guidance/ng38/chapter/recommendations' },
    fotoinc: { n: 'Fotos inclinadas de radiografia', u: 'https://pubmed.ncbi.nlm.nih.gov/40722076/' }
  };

  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
  function mul(a, k) { return { x: a.x * k, y: a.y * k }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function len(a) { return Math.hypot(a.x, a.y); }
  function dist(a, b) { return len(sub(a, b)); }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function unit(a) { var l = len(a); return l ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }; }
  function circle3(a, b, c) {
    var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 1e-6) return null;
    var a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
    var ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
    var uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
    return { c: { x: ux, y: uy }, r: Math.hypot(a.x - ux, a.y - uy) };
  }
  function has(v) { return v != null && !Number.isNaN(v); }
  function fmt(n, d) { return has(n) ? n.toFixed(d == null ? 1 : d).replace('.', ',') : '—'; }

  function computeMeasures(p, opt) {
    opt = opt || {};
    var D = opt.headDiameterMm || 46, tol = opt.tolMm == null ? 4 : opt.tolMm;
    var m = { headDiameterMm: D, mmLo: (D - tol) / D, mmHi: (D + tol) / D, tolMm: tol };
    var ok = function () { for (var i = 0; i < arguments.length; i++) if (!p[arguments[i]]) return false; return true; };
    /* Inclinação da foto: razão entre lados opostos do quadro (cantos sup. esq., sup. dir., inf. dir., inf. esq.) */
    function inclin(a, b, c2, d) {
      var top = dist(a, b), bot = dist(d, c2), lef = dist(a, d), rig = dist(b, c2);
      if (Math.min(top, bot, lef, rig) < 1) return null;
      var h = Math.max(top, bot) / Math.min(top, bot), v2 = Math.max(lef, rig) / Math.min(lef, rig);
      return { h: h, v: v2, max: Math.max(h, v2) };
    }
    if (ok('E1', 'E2', 'E3', 'E4')) m.tiltAP = inclin(p.E1, p.E2, p.E3, p.E4);
    if (ok('F1', 'F2', 'F3', 'F4')) m.tiltPF = inclin(p.F1, p.F2, p.F3, p.F4);
    /* AP */
    if (ok('P1', 'P2', 'X1', 'X4')) {
      var a = mid(p.P1, p.P2), b = mid(p.X1, p.X4);
      if (dist(a, b) > 1) m.axis = { a: a, b: b, dir: unit(sub(b, a)), widthPx: dist(p.P1, p.P2), med: unit(sub(p.P2, p.P1)) };
    }
    if (ok('H1', 'H2', 'H3')) {
      var c = circle3(p.H1, p.H2, p.H3);
      if (c && c.r > 1) {
        var N = mid(p.H1, p.H2), n = unit(sub(p.H2, p.H1)), h = { x: -n.y, y: n.x };
        if (dot(h, sub(p.H3, N)) < 0) h = mul(h, -1);
        m.head = { c: c.c, r: c.r, N: N, h: h };
        m.mmPerPx = D / (2 * c.r);
      }
    }
    if (m.axis && m.head) m.nsa = Math.acos(Math.max(-1, Math.min(1, dot(m.head.h, m.axis.dir)))) * 180 / Math.PI;
    if (ok('X1', 'X2', 'X3', 'X4') && dist(p.X2, p.X3) > 0.5) m.dti = dist(p.X1, p.X4) / dist(p.X2, p.X3);
    if (ok('H2', 'S1') && m.mmPerPx) m.calcarMm = dist(p.H2, p.S1) * m.mmPerPx;
    if (ok('S1', 'S2') && m.mmPerPx) m.hingeMm = dist(p.S1, p.S2) * m.mmPerPx;
    if (ok('S1', 'S2') && m.axis && m.axis.widthPx > 1) {
      var v = sub(p.S2, p.S1), perp = sub(v, mul(m.axis.dir, dot(v, m.axis.dir)));
      m.translPct = len(perp) / m.axis.widthPx * 100;
      m.translDir = dot(perp, m.axis.med) >= 0 ? 'medial' : 'lateral';
    }
    if (ok('T1', 'T2') && m.mmPerPx) m.gtMm = dist(p.T1, p.T2) * m.mmPerPx;
    /* Perfil: o eixo aponta para proximal */
    if (ok('Q1', 'Q2', 'Q3', 'Q4')) {
      var pa = mid(p.Q1, p.Q2), pb = mid(p.Q3, p.Q4);
      if (dist(pa, pb) > 1) m.pfAxis = { a: pa, b: pb, dir: unit(sub(pa, pb)), widthPx: dist(p.Q1, p.Q2) };
    }
    if (ok('L1', 'L2') && m.pfAxis && dist(p.L1, p.L2) > 1) {
      var s = m.pfAxis.dir, bd = unit(sub(p.L2, p.L1)), hh = { x: -bd.y, y: bd.x };
      if (dot(hh, s) < 0) hh = mul(hh, -1);
      var Mb = mid(p.L1, p.L2), wb = dist(p.L1, p.L2);
      m.pfHead = { Mb: Mb, h: hh, wPx: wb };
      m.pfAng = Math.acos(Math.max(-1, Math.min(1, dot(hh, s)))) * 180 / Math.PI;
      var lat = sub(hh, mul(s, dot(hh, s)));
      /* cabeça inclinada para posterior = ápice anterior */
      if (m.pfAng >= 3) m.pfApex = dot(lat, sub(p.L1, p.L2)) > 0 ? 'posterior' : 'anterior';
      var vv = sub(Mb, m.pfAxis.a), pp = sub(vv, mul(s, dot(vv, s)));
      m.pfTranslPct = len(pp) / ((m.pfAxis.widthPx + wb) / 2) * 100;
    }
    /* Axilar: posição do centro da cabeça ao longo da linha da glenoide (0 = rebordo anterior, 100 = posterior) */
    if (ok('K1', 'K2', 'K3', 'K4')) m.tiltAX = inclin(p.K1, p.K2, p.K3, p.K4);
    if (ok('A1', 'A2', 'A3')) {
      var ca = circle3(p.A1, p.A2, p.A3);
      if (ca && ca.r > 1) { m.axHead = { c: ca.c, r: ca.r }; m.axMmPerPx = D / (2 * ca.r); }
    }
    if (m.axHead && ok('G1', 'G2') && dist(p.G1, p.G2) > 1) {
      var gv = sub(p.G2, p.G1);
      m.axCentro = dot(sub(m.axHead.c, p.G1), gv) / dot(gv, gv) * 100;
    }
    if (ok('M1', 'M2') && m.axMmPerPx) m.ltMm = dist(p.M1, p.M2) * m.axMmPerPx;
    return m;
  }

  function interpret(m, th, f) {
    th = th || T; f = f || {};
    var rows = [];
    function linhaInclin(v, key, t) {
      if (t) push(v, key, 'Inclinação da foto', 'Inclinação', fmt((t.max - 1) * 100, 0) + '%', t.max <= th.inclinacao ? 'ok' : 'warn',
        t.max <= th.inclinacao ? 'lados opostos quase iguais: foto de frente' : 'lados opostos diferem mais de 10%: refaça de frente para a tela');
      else push(v, key, 'Inclinação da foto', 'Inclinação', '—', 'na', 'opcional: marque os 4 cantos da radiografia');
    }
    function faixa(v) { return fmt(v * m.mmLo) + ' a ' + fmt(v * m.mmHi) + ' mm'; }
    function cruza(v, lim) { return v * m.mmLo < lim && v * m.mmHi > lim; }
    function push(v, key, label, curto, value, status, note, extra) {
      rows.push({ v: v, key: key, label: label, curto: curto, value: value, status: status, note: note, extra: extra || '' });
    }
    function transl(v, key, label, pct, dir, falta) {
      if (has(pct)) {
        var st = pct >= th.translSemContato ? 'crit' : (pct >= th.translDesvio ? 'warn' : 'ok');
        var nt = pct >= th.translSemContato ? 'sem contato entre cabeça e diáfise' : (pct >= th.translDesvio ? 'metade da largura ou mais' : 'menos da metade da largura');
        push(v, key, label, 'Translação', fmt(pct, 0) + '%', st, nt + (dir && pct >= 5 ? ', diáfise para ' + dir : ''));
      } else push(v, key, label, 'Translação', '—', 'na', falta);
    }
    if (has(m.nsa)) {
      var s = 'ok', n = 'habitual (referência em torno de 135°)';
      if (m.nsa <= th.varoAcentuado) { s = 'crit'; n = 'varo acentuado (até ' + th.varoAcentuado + '°)'; }
      else if (m.nsa < th.varo) { s = 'warn'; n = 'varo (abaixo de ' + th.varo + '°)'; }
      else if (m.nsa > th.valgo) { s = 'warn'; n = 'valgo (acima de ' + th.valgo + '°)'; }
      push('ap', 'nsa', 'Ângulo cervicodiafisário', 'Ângulo', fmt(m.nsa, 0) + '°', s, n + (f.rot === 'interna' ? '; AP em rotação interna: o ângulo parece mais valgo do que é' : ''));
    } else push('ap', 'nsa', 'Ângulo cervicodiafisário', 'Ângulo', '—', 'na', 'marque a cabeça (H1 a H3) e a diáfise (P1, P2, X1, X4)');

    if (has(m.dti)) push('ap', 'dti', 'DTI (qualidade óssea)', 'DTI', fmt(m.dti, 2), m.dti < th.dti ? 'warn' : 'ok',
      m.dti < th.dti ? 'sugere baixa densidade óssea local (abaixo de 1,4); índice contestado' : 'acima do corte de 1,4');
    else push('ap', 'dti', 'DTI (qualidade óssea)', 'DTI', '—', 'na', 'marque X1 a X4');

    if (has(m.gtMm)) {
      var st = m.gtMm > th.tmCirurgia ? 'crit' : (m.gtMm >= th.tmDesvio ? 'warn' : 'ok');
      var nt = m.gtMm > th.tmCirurgia ? 'acima de 10 mm' : (m.gtMm >= th.tmDesvio ? 'entre 5 e 10 mm' : 'abaixo de 5 mm');
      if (cruza(m.gtMm, th.tmDesvio) || cruza(m.gtMm, th.tmCirurgia)) { nt += '; limítrofe pela escala'; if (st === 'ok') st = 'warn'; }
      push('ap', 'gt', 'Desvio da tuberosidade maior', 'Tub. maior', fmt(m.gtMm) + ' mm', st, nt, faixa(m.gtMm));
    } else push('ap', 'gt', 'Desvio da tuberosidade maior', 'Tub. maior', '—', 'na', m.mmPerPx ? 'marque T1 e T2, se houver fratura' : 'marque T1, T2 e a cabeça (escala)');

    if (has(m.calcarMm)) {
      var sc = m.calcarMm < th.calcar ? 'warn' : 'ok', nc = m.calcarMm < th.calcar ? 'curto (abaixo de 8 mm)' : '8 mm ou mais';
      if (cruza(m.calcarMm, th.calcar)) { nc += '; limítrofe pela escala'; sc = 'warn'; }
      push('ap', 'calcar', 'Extensão metafisária (calcar)', 'Calcar', fmt(m.calcarMm) + ' mm', sc, nc, faixa(m.calcarMm));
    } else push('ap', 'calcar', 'Extensão metafisária (calcar)', 'Calcar', '—', 'na', 'marque H2, S1 e a cabeça (escala)');

    if (has(m.hingeMm)) {
      var sh = m.hingeMm > th.dobradica ? 'warn' : 'ok', nh = m.hingeMm > th.dobradica ? 'rompida (mais de 2 mm)' : 'íntegra (até 2 mm)';
      if (cruza(m.hingeMm, th.dobradica)) { nh += '; limítrofe pela escala'; sh = 'warn'; }
      push('ap', 'hinge', 'Dobradiça medial', 'Dobradiça', fmt(m.hingeMm) + ' mm', sh, nh + '. Medida fina: confira com zoom', faixa(m.hingeMm));
    } else push('ap', 'hinge', 'Dobradiça medial', 'Dobradiça', '—', 'na', 'marque S1, S2 e a cabeça (escala)');

    transl('ap', 'transl', 'Translação no AP', m.translPct, m.translDir, 'marque S1, S2 e a diáfise');
    linhaInclin('ap', 'tiltap', m.tiltAP);

    if (has(m.pfAng)) push('pf', 'pfang', 'Angulação no perfil', 'Angulação', fmt(m.pfAng, 0) + '°', m.pfAng > th.angPerfil ? 'warn' : 'ok',
      (m.pfAng > th.angPerfil ? 'acima de 45° (critério de Neer)' : 'até 45°') + (m.pfApex ? ', ápice ' + m.pfApex : ''));
    else push('pf', 'pfang', 'Angulação no perfil', 'Angulação', '—', 'na', 'marque os 6 pontos do perfil');
    transl('pf', 'pftransl', 'Translação no perfil', m.pfTranslPct, null, 'marque os 6 pontos do perfil');
    linhaInclin('pf', 'tiltpf', m.tiltPF);

    if (has(m.axCentro)) {
      var ce = m.axCentro, sx = 'ok', nx = 'cabeça centrada na glenoide';
      if (ce < 0 || ce > 100) { sx = 'crit'; nx = 'cabeça fora da glenoide, para ' + (ce < 0 ? 'anterior' : 'posterior') + ': luxação'; }
      else if (ce < th.centroMin || ce > th.centroMax) { sx = 'warn'; nx = 'cabeça descentrada para ' + (ce < 50 ? 'anterior' : 'posterior'); }
      push('ax', 'axcentro', 'Centralização no axilar', 'Centralização', fmt(ce, 0) + '%', sx, nx + ' (50% é o centro da glenoide)');
    } else push('ax', 'axcentro', 'Centralização no axilar', 'Centralização', '—', 'na', 'marque a cabeça (A1 a A3) e a glenoide (G1, G2)');
    if (has(m.ltMm)) {
      var sl = m.ltMm >= th.tmDesvio ? 'warn' : 'ok', nl = m.ltMm >= th.tmDesvio ? '5 mm ou mais' : 'abaixo de 5 mm';
      if (cruza(m.ltMm, th.tmDesvio)) { nl += '; limítrofe pela escala'; sl = 'warn'; }
      push('ax', 'lt', 'Desvio da tuberosidade menor', 'Tub. menor', fmt(m.ltMm) + ' mm', sl, nl, faixa(m.ltMm));
    } else push('ax', 'lt', 'Desvio da tuberosidade menor', 'Tub. menor', '—', 'na', m.axMmPerPx ? 'marque M1 e M2, se houver fratura' : 'marque M1, M2 e a cabeça (escala)');
    linhaInclin('ax', 'tiltax', m.tiltAX);
    return rows;
  }

  function evaluate(ctx) {
    var m = ctx.m, f = ctx.f, c = ctx.c, th = ctx.T || T, age = c.idade;
    var items = [];
    function add(id, kind, text, ev, src) { items.push({ id: id, kind: kind, text: text, ev: ev, src: src || [] }); }

    if (f.exposta || f.neurovasc) add('R01', 'urg', 'Fratura exposta ou déficit neurovascular: avaliação imediata do ortopedista.', 'Prática padrão');
    if (f.lux === 'anterior' || f.lux === 'posterior') add('R02', 'urg', 'Fratura-luxação: redução e avaliação por ombrista. No Delphi do Neer Circle, a fratura-luxação de quatro partes foi o único padrão com consenso para cirurgia em idosos com comorbidades. Os ensaios randomizados não cobrem fratura-luxação.', 'Consenso', [SRC.neer, SRC.cochrane]);

    if (f.headsplit === 'suspeita') add('R03', 'cir', 'Suspeita de head-split ou traço articular: peça TC. O RX não é confiável para isso, e head-split teve 100% de acordo como gatilho de cirurgia em dois consensos. Numa série de osteossínteses de head-split houve 88% de complicações e 42% de necrose.', 'Consenso', [SRC.dach, SRC.floyd, SRC.peters]);
    if (!f.v_ap && !f.v_y && !f.v_ax) add('R04a', 'img', 'Informe as incidências disponíveis na etapa Achados.', 'Dado ausente');
    else if (!f.v_y && !f.v_ax) add('R04', 'img', 'Só com o AP, a luxação posterior não pode ser excluída. Peça o perfil escapular ou a axilar.', 'Prática padrão');
    else if (!f.v_ax) add('R04c', 'img', 'Sem axilar, a luxação é avaliada no perfil escapular: confira se a cabeça está centrada na glenoide. A luxação posterior passa despercebida em 50 a 79% das primeiras avaliações. Se o perfil não permitir, peça axilar, Velpeau ou TC.', 'Prática padrão', [SRC.luxpost]);
    if (f.lux === 'nao_avaliavel') add('R04b', 'img', 'Luxação não avaliável nestas incidências: peça axilar, Velpeau ou TC.', 'Prática padrão');
    if (has(m.axCentro)) {
      var foraGl = m.axCentro < 0 || m.axCentro > 100;
      if (foraGl && f.lux === 'nao') add('R40', 'img', 'No axilar marcado, o centro da cabeça ficou fora da glenoide (' + fmt(m.axCentro, 0) + '%), mas a luxação está informada como ausente. Confira os pontos e a resposta.', 'Medida do app');
      else if (!foraGl && m.axCentro >= th.centroMin && m.axCentro <= th.centroMax) add('R41', 'img', 'No axilar marcado, a cabeça está centrada na glenoide (' + fmt(m.axCentro, 0) + '%), o que reforça a exclusão de luxação.', 'Medida do app');
      else if (!foraGl) add('R42', 'img', 'No axilar marcado, a cabeça está descentrada (' + fmt(m.axCentro, 0) + '%; o centro é 50%). Avalie subluxação.', 'Limiar de trabalho');
    }
    if (f.mec && !f.v_ax) add('R25', 'img', 'Convulsão, choque elétrico ou alta energia aumentam a chance de luxação posterior: peça axilar, Velpeau ou TC antes de decidir.', 'Regra de segurança');
    if ((f.partes === '3' || f.partes === '4' || f.fx_ca) && f.headsplit !== 'suspeita') add('R26', 'img', 'Em padrões de três ou quatro partes ou de colo anatômico, o head-split e o desvio posterior da tuberosidade escapam do AP e do perfil. Considere TC.', 'Regra de segurança');
    [['AP', m.tiltAP], ['perfil', m.tiltPF], ['axilar', m.tiltAX]].forEach(function (t) {
      if (t[1] && t[1].max > th.inclinacao) add('R28' + t[0], 'img', 'A foto do ' + t[0] + ' está inclinada: os lados opostos do quadro diferem ' + fmt((t[1].max - 1) * 100, 0) + '%. Refaça de frente para a tela. Em simulação, 10° de inclinação somam cerca de 2° de erro no ângulo.', 'Limiar de trabalho', [SRC.fotoinc]);
    });
    if (has(m.nsa) && f.rot === 'interna') add('R24', 'mod', 'AP com o braço em rotação interna (tipoia): o ângulo parece mais valgo do que é. Em ombros sem fratura, a média foi de 145° na tipoia contra 132° em neutro. Um ângulo normal ou em valgo neste filme não exclui varo.', 'Estudo de medida', [SRC.rot1, SRC.rot2]);
    else if (has(m.nsa) && (!f.rot || f.rot === 'nao_sei')) add('R24b', 'img', 'Informe a posição do braço no AP na etapa Achados: a rotação pode mudar o ângulo medido em mais de 10°.', 'Estudo de medida', [SRC.rot1]);

    var tr = Math.max(has(m.translPct) ? m.translPct : -1, has(m.pfTranslPct) ? m.pfTranslPct : -1), temTr = tr >= 0;
    if (temTr && tr >= th.translSemContato) add('R05', 'cir', 'Diáfise sem contato com a cabeça (translação de 100% ou mais): a posição canadense sugere cirurgia, com baixa certeza.', 'Consenso', [SRC.lapner]);
    if (has(m.gtMm) && m.gtMm > th.tmCirurgia) add('R06', 'cir', 'Tuberosidade maior desviada mais de 10 mm: a posição canadense sugere cirurgia, com baixa certeza.', 'Consenso', [SRC.lapner]);
    else if (has(m.gtMm) && m.gtMm >= th.tmDesvio) add('R07', 'mod', 'Tuberosidade maior desviada entre 5 e 10 mm: as fontes divergem. A AO considera significativo acima de 5 mm, e a posição canadense só recomenda cirurgia acima de 10 mm. A radiografia subestima o desvio posterior. Em paciente ativo, discuta com ombrista.', 'Opinião de especialistas', [SRC.ao, SRC.lapner, SRC.tmtc]);
    else if (has(m.gtMm) && f.fx_tm) add('R07c', 'cons', 'Tuberosidade maior desviada menos de 5 mm: 97% de resultados bons ou excelentes sem cirurgia numa série de 135 pacientes.', 'Série de casos', [SRC.platzer]);

    var desv = [];
    if (has(m.nsa) && m.nsa < th.varo) desv.push('varo');
    if (has(m.nsa) && m.nsa > th.valgo) desv.push('valgo');
    if (temTr && tr >= th.translDesvio) desv.push('translação');
    if (has(m.pfAng) && m.pfAng > th.angPerfil) desv.push('angulação no perfil');
    if (has(m.gtMm) && m.gtMm >= th.tmDesvio) desv.push('tuberosidade maior');
    var nMed = (has(m.nsa) ? 1 : 0) + (temTr ? 1 : 0) + (has(m.gtMm) ? 1 : 0) + (has(m.pfAng) ? 1 : 0);

    if (has(age) && age >= th.idadeECR) {
      add('R08', 'cons', 'A partir de 60 anos, o tratamento não operatório é o padrão: nos ensaios randomizados a cirurgia não deu melhor função em 1 e 2 anos e pode aumentar reoperações.', 'ECR', [SRC.cochrane, SRC.profher]);
      var temMed = has(m.nsa) || has(m.pfAng) || temTr;
      var grave = (has(m.nsa) && (m.nsa <= th.delphiVaro || m.nsa >= th.delphiValgo)) || (has(m.pfAng) && m.pfAng > th.angPerfil) || (temTr && tr > th.translDesvio);
      if (age >= 65 && age <= 85) add('R09', 'op', 'Entre 65 e 85 anos, com desvio grave (mais de 45° de valgo ou 30° de varo no AP, mais de 45° no perfil, ou mais de 50% de desvio), a artroplastia reversa superou a placa (Constant 68,0 contra 54,6), sobretudo nas fraturas AO/OTA C2 e entre 65 e 74 anos.' + (temMed ? (grave ? ' As medidas deste caso atingem esse desvio.' : ' As medidas deste caso não atingem esse desvio, tomando 135° como alinhamento normal.') : ''), 'ECR', [SRC.delphi]);
      if (age >= 65) add('R34', 'op', 'Contra o tratamento não operatório, a reversa somou 8,5 pontos de Constant em 12 meses em três ensaios, abaixo da diferença mínima importante de 9,3.', 'ECR', [SRC.kussad]);
      add('R10', 'op', 'A placa em fraturas de 3 ou 4 partes, a partir de 60 anos, teve 45% de complicações e 22% de revisão.', 'ECR', [SRC.nitep]);
      if (age >= 80) add('R11', 'op', 'A partir de 80 anos, a reversa só melhorou a dor em 12 meses, sem ganho funcional sobre o não operatório.', 'ECR', [SRC.lopiz19]);
    } else if (has(age)) {
      add('R13a', 'info', 'Abaixo de 60 anos, os ensaios randomizados são insuficientes para orientar a conduta.', 'ECR', [SRC.cochrane]);
      if (desv.length) add('R13b', 'cir', 'Fratura desviada (' + desv.join(', ') + ') abaixo de 60 anos: discuta redução e fixação com ombrista. No Delphi do Neer Circle houve consenso para operar quase todos os padrões desviados em jovens saudáveis.', 'Consenso', [SRC.neer]);
      else if (nMed > 0) add('R13c', 'cons', 'Nenhuma das medidas feitas atinge o limiar de desvio: tratamento não operatório.', 'Prática padrão');
    }
    if (c.cog === 'grave' || c.indep === 'dependente' || c.comorb) add('R12', 'cons', 'Comprometimento cognitivo grave, dependência ou comorbidade grave pesam contra a artroplastia.', 'Critérios publicados', [SRC.lopiz25]);
    if (has(age) && age < 50) add('R20', 'op', 'Num levantamento com 340 cirurgiões, a preferência abaixo de 50 anos foi a placa.', 'Opinião de cirurgiões', [SRC.kersch]);
    if (has(age) && age > 70) add('R20b', 'op', 'Num levantamento com 340 cirurgiões, a preferência acima de 70 anos foi a artroplastia reversa.', 'Opinião de cirurgiões', [SRC.kersch]);

    if (has(m.dti) && m.dti < th.dti) add('R14', 'mod', 'DTI abaixo de 1,4: sugere baixa densidade óssea local. O índice é contestado: num estudo independente a concordância entre observadores foi de 0,55, e ele não previu falha da placa. Use como modificador, não como chave entre fixação e artroplastia.', 'Critério publicado', [SRC.spross15, SRC.dasilva, SRC.moosmann]);
    if (has(m.nsa) && m.nsa < th.varoPlaca) add('R35', 'op', 'Ângulo pré-operatório abaixo de 110° foi fator independente de perda de redução depois de placa.', 'Coorte', [SRC.jung]);
    var hc = has(m.calcarMm), hh = has(m.hingeMm);
    if (hc && hh) {
      var curto = m.calcarMm < th.calcar, romp = m.hingeMm > th.dobradica;
      if (curto && romp) add('R15', 'mod', 'Calcar menor que 8 mm e dobradiça medial rompida: preditores de isquemia da cabeça. Em idosos o valor preditivo positivo foi de 24,7%, então isso não indica artroplastia por si só.', 'Critério publicado', [SRC.hertel, SRC.vacc]);
      else if (curto || romp) add('R15b', 'mod', 'Um dos dois critérios de Hertel está presente (' + (curto ? 'calcar curto' : 'dobradiça rompida') + '). Sozinho, prediz pouco a isquemia da cabeça.', 'Critério publicado', [SRC.hertel, SRC.vacc]);
      else add('R15c', 'mod', 'Critérios de Hertel ausentes: isquemia da cabeça é improvável (valor preditivo negativo de 99,2% em idosos).', 'Critério publicado', [SRC.hertel, SRC.vacc]);
    }
    if (has(m.nsa) && m.nsa <= th.varoAcentuado) add('R16', 'mod', 'Varo acentuado. Confira a medida com zoom: é o parâmetro em que a leitura automática do RX mais falhou.', 'Limiar de trabalho', [SRC.spek]);
    if (has(m.pfAng) && m.pfAng > th.angPerfil) add('R23', 'mod', 'Angulação no perfil acima de 45°: desvio pela convenção de Neer, que a literatura descreve como arbitrária.', 'Limiar de trabalho');
    if (f.com_med) add('R22', 'mod', 'Cominuição medial: razão de chances de 4,4 para resultado funcional ruim depois de placa, e o calcar não restaurado prediz colapso em varo.', 'Critério publicado', [SRC.osterhoff, SRC.pade]);

    /* prognóstico sem cirurgia */
    if (has(m.nsa)) {
      var pt;
      if (temTr && m.nsa <= th.hsaRuim && tr >= th.translDesvio) pt = 'Ângulo até 90° com translação de 50% ou mais: pseudartrose de 83,7% sem cirurgia.';
      else if (temTr && m.nsa > th.hsaRuim && tr < th.translDesvio) pt = 'Ângulo acima de 90° com translação abaixo de 50%: pseudartrose em torno de 1% sem cirurgia.';
      else if (m.nsa > th.hsaBom) pt = 'Ângulo acima de 140°: pseudartrose de 0,8% sem cirurgia.';
      else pt = 'Ângulo até 140°: pseudartrose de 12,4% sem cirurgia, no conjunto desse grupo.';
      add('R30', 'prog', pt + ' Coorte de 2.230 pacientes; a forma de medir do estudo pode diferir da deste app.', 'Coorte', [SRC.goudie]);
      if (m.nsa < th.varoFuncao) add('R33', 'prog', 'Varo abaixo de 119° no AP em rotação interna, somado a tuberosidade maior alta no perfil, foi o pior grupo de função sem cirurgia numa coorte de 272 pacientes. Lido só no resumo.', 'Coorte', [SRC.jacxsens]);
    }
    if (c.tabaco) add('R31', 'prog', 'Tabagismo é preditor independente de pseudartrose.', 'Coorte', [SRC.goudie]);
    if (has(age)) add('R32', 'prog', 'Sem cirurgia, a consolidação foi de 98% e o Constant médio de 74 numa revisão de 650 pacientes. Imobilizar por uma semana em vez de três não mudou dor nem função até dois anos.', 'Revisão e ECR', [SRC.iyengar, SRC.martinez]);

    var temCir = items.some(function (i) { return i.kind === 'cir'; });
    if (temCir) add('R19', 'img', 'Se a cirurgia for considerada, a TC com reconstrução 3D ajuda no planejamento.', 'Consenso', [SRC.neer]);
    if (has(age) && age >= 65) add('R18', 'info', 'Para pesar o risco: há uma calculadora de mortalidade em 1 ano, validada externamente, para pacientes a partir de 65 anos.', 'Modelo validado', [SRC.mort]);
    add('R17', 'info', 'Num ensaio em rádio distal, ler a imagem no celular aumentou a indicação de cirurgia (89% contra 78%). Confirme no PACS antes de indicar.', 'ECR', [SRC.chen]);

    var falta = [];
    if (!has(m.nsa)) falta.push('ângulo cervicodiafisário');
    if (!has(m.translPct)) falta.push('translação no AP');
    if (f.v_y && !has(m.pfAng)) falta.push('angulação e translação no perfil');
    if (!has(m.gtMm) && f.fx_tm) falta.push('desvio da tuberosidade maior');
    if (!has(m.dti)) falta.push('DTI');

    var urg = items.some(function (i) { return i.kind === 'urg'; });
    var level, title, lead;
    if (urg) { level = 'crit'; title = 'Avaliação urgente pelo ortopedista'; lead = 'Há bandeira vermelha ou fratura-luxação. O restante da análise fica em segundo plano.'; }
    else if (!has(age)) { level = 'na'; title = 'Informe a idade para ver a sugestão'; lead = 'A evidência muda aos 60 anos, então o rascunho não sugere nada sem a idade.'; }
    else if (!f.lux || !f.headsplit) { level = 'na'; title = 'Responda sobre luxação e head-split'; lead = 'São os dois achados que mais mudam a conduta e os que o AP e o perfil mais deixam passar. O rascunho não sugere nada sem essas duas respostas.'; }
    else if (age < th.idadeECR && nMed === 0 && !temCir) { level = 'na'; title = 'Marque os pontos para ver a sugestão'; lead = 'Abaixo de 60 anos a sugestão depende das medidas de desvio.'; }
    else if (temCir && age >= th.idadeECR) { level = 'warn'; title = 'Padrão não operatório, com critério para discutir cirurgia'; lead = 'A evidência geral favorece não operar nesta idade, mas este caso tem pelo menos um critério de exceção.'; }
    else if (temCir) { level = 'warn'; title = 'Discutir cirurgia com ombrista'; lead = 'Há critério de desvio numa faixa etária em que os consensos favorecem operar.'; }
    else { level = 'ok'; title = 'Tratamento não operatório como padrão'; lead = age >= th.idadeECR ? 'Nesta idade, operar não deu melhor resultado funcional nos ensaios randomizados.' : 'As medidas feitas não atingem os limiares de desvio.'; }

    return { level: level, title: title, lead: lead, items: items, falta: falta, desvio: desv, fired: items.map(function (i) { return i.id; }) };
  }

  /* Algoritmo de St. Gallen, versão de 2019, lido do fluxograma reproduzido em Moosmann 2026. */
  function sga2019(m, f, c, th) {
    th = th || T;
    f = Object.assign({}, f, { partes: f.partes === '4' ? '3' : f.partes });   // a árvore trata três e quatro partes juntas
    var age = c.idade;
    if (!has(age)) return { falta: ['idade'] };
    var lux = f.lux === 'anterior' || f.lux === 'posterior', hs = f.headsplit === 'suspeita';
    var temTub = f.fx_tm || f.fx_tme;
    function jovem(via6, comReversa) {
      var pre = via6 ? '6, pela árvore dos menores de 65 anos (via ' : '', pos = via6 ? ')' : '';
      if (!f.partes && !lux) return { falta: ['partes de Neer'] };
      if (f.partes === '1' && !lux) {
        if (temTub && !has(m.gtMm)) return { falta: ['desvio da tuberosidade'] };
        if (temTub && m.gtMm > th.tmDesvio) return { via: pre + '1' + pos, conduta: 'Redução aberta ou artroscópica com fixação da tuberosidade' };
        return { via: pre + '2' + pos, conduta: 'Não operatório' };
      }
      if (!f.impac) return { falta: ['impacção da cabeça'] };
      if (f.impac === 'valgo') return { via: pre + '3' + pos, conduta: 'Osteossíntese com placa terço de tubo' };
      return { via: pre + '4 ou 5' + pos, conduta: 'Osteossíntese com placa bloqueada se a reconstrução estável e anatômica for possível; se não for, ' + (comReversa ? 'artroplastia reversa' : 'hemiartroplastia') };
    }
    if (age < 65) return jovem(false, false);
    if (!c.demanda || !c.indep) return { falta: ['demanda funcional e independência'] };
    if (c.demanda === 'baixa' || c.indep !== 'independente') {
      if (!f.lux) return { falta: ['luxação'] };
      return lux ? { via: '17', conduta: 'Hemiartroplastia' }
        : { via: '16', conduta: 'Não operatório, com reavaliação em 3 semanas: dor persistente ou falta de rotação em bloco levam a hemiartroplastia' };
    }
    if (!has(m.dti)) return { falta: ['DTI'] };
    if (m.dti >= th.dti) return jovem(true, age > 70);
    var protese = age >= 70 ? 'Artroplastia reversa' : 'Hemiartroplastia';
    if (lux || hs) return { via: '15', conduta: protese };
    if (!f.partes) return { falta: ['partes de Neer'] };
    if (f.partes === '1') return { via: '7', conduta: 'Não operatório' };
    if (!f.impac) return { falta: ['impacção da cabeça'] };
    if (f.partes === '2') return f.impac !== 'nao' ? { via: '8', conduta: 'Não operatório' } : { via: '9', conduta: 'Osteossíntese com placa bloqueada' };
    if (f.impac !== 'valgo') return { via: '14', conduta: protese };
    if (!has(m.gtMm)) return { falta: ['desvio da tuberosidade'] };
    if (m.gtMm < 10) return { via: '10', conduta: 'Não operatório' };
    if (age >= 70) return { via: '11', conduta: 'Artroplastia reversa' };
    return { via: '12 ou 13', conduta: 'Osteossíntese com placa bloqueada se a redução anatômica for possível; se não for, hemiartroplastia' };
  }

  var LIMIARES = [
    ['Idade em que os ensaios se aplicam', '60 anos ou mais', 'População de ensaio: Cochrane 2022'],
    ['Ângulo e pseudartrose', 'acima de 140°; até 90° com translação de 50%', 'Prognóstico: Goudie & Robinson 2021'],
    ['Varo com pior função', 'abaixo de 119° no AP em rotação interna', 'Prognóstico: Jacxsens 2025, lido só no resumo'],
    ['Varo e perda de redução com placa', 'abaixo de 110° antes da cirurgia', 'Prognóstico: Jung 2015'],
    ['Desvio grave do ensaio DelPhi', '45° de valgo, 30° de varo, 45° no perfil ou 50% de desvio', 'População de ensaio: DelPhi 2020'],
    ['Varo', 'ângulo abaixo de 120°', 'Limiar de trabalho, a definir no consenso'],
    ['Varo acentuado', 'ângulo até 100°', 'Característica avaliada em Spek 2024'],
    ['Valgo', 'ângulo acima de 150°', 'Limiar de trabalho, a definir no consenso'],
    ['Angulação no perfil', 'mais de 45°', 'Convenção de Neer, descrita como arbitrária'],
    ['Translação (AP ou perfil)', '50% da largura', 'Definição do Delphi de Floyd 2025; prognóstico em Goudie & Robinson 2021'],
    ['Diáfise sem contato', '100% da largura', 'Opinião: posição canadense 2024, certeza muito baixa'],
    ['Tuberosidade maior desviada', '5 mm', 'Convenção: AO e Park 1997; 3 mm para atividade acima da cabeça'],
    ['Tuberosidade maior, critério cirúrgico', 'mais de 10 mm', 'Opinião: posição canadense 2024, certeza muito baixa'],
    ['DTI', 'abaixo de 1,4', 'Spross 2015; contestado em Da Silva 2025'],
    ['Calcar', 'menor que 8 mm', 'Hertel 2004; Solberg 2009 usa 2 mm'],
    ['Dobradiça medial', 'desvio maior que 2 mm', 'Hertel 2004'],
    ['Centralização no axilar', 'centro da cabeça entre 30% e 70% da linha da glenoide', 'Limiar de trabalho, a definir no consenso'],
    ['Tuberosidade menor desviada', '5 mm', 'Limiar de trabalho, por analogia com a tuberosidade maior'],
    ['Inclinação da foto', 'lados opostos com até 10% de diferença', 'Limite provisório, de simulação']
  ];

  /* Checagem simples da foto. Limiares calibrados em 343 radiografias de ombro do FracAtlas com borrão, escurecimento
     e reflexo simulados (tools/calibra_qualidade.py). Ainda falta calibrar com fotos de celular de verdade. */
  var QT = { nitidez: 20, estouro: 0.03, escura: 40, lado: 900, moire: 50 };

  /* Moiré de foto de tela: num recorte de 256 px na resolução da imagem, o maior pico do espectro de Fourier dividido pela
     mediana do anel de mesma frequência. Um padrão periódico (as ondas da tela) aparece como pico isolado. A nota da foto
     é o terceiro maior entre nove recortes, para um detalhe isolado (letra, borda) não disparar o aviso.
     Calibrado em tools/calibra_moire.py com radiografias digitais limpas e fotos reais de tela; limiar provisório. */
  var MN = 256, MR0 = 12, mJanela = null, mAneis = null;
  function fft1(re, im, n) {
    var i, j = 0, k, len, t;
    for (i = 1; i < n; i++) { k = n >> 1; while (j & k) { j ^= k; k >>= 1; } j ^= k; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < h; k++) {
          var a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }
  function moirePico(gray) {
    var n = MN, N2 = n * n, i, x, y, soma = 0, s2 = 0;
    if (!gray || gray.length < N2) return 0;
    for (i = 0; i < N2; i++) { soma += gray[i]; s2 += gray[i] * gray[i]; }
    var media = soma / N2;
    if (Math.sqrt(Math.max(0, s2 / N2 - media * media)) < 4) return 0;
    if (!mJanela) {
      mJanela = new Float64Array(n);
      for (i = 0; i < n; i++) mJanela[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
      mAneis = []; for (i = 0; i < n / 2; i++) mAneis.push([]);
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
        var u = x < n / 2 ? x : x - n, v = y < n / 2 ? y : y - n, r = Math.round(Math.sqrt(u * u + v * v));
        if (r >= MR0 && r < n / 2) mAneis[r].push(y * n + x);
      }
    }
    var re = new Float64Array(N2), im = new Float64Array(N2), lr = new Float64Array(n), li = new Float64Array(n);
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) re[y * n + x] = (gray[y * n + x] - media) * mJanela[y] * mJanela[x];
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) { lr[x] = re[y * n + x]; li[x] = 0; }
      fft1(lr, li, n);
      for (x = 0; x < n; x++) { re[y * n + x] = lr[x]; im[y * n + x] = li[x]; }
    }
    for (x = 0; x < n; x++) {
      for (y = 0; y < n; y++) { lr[y] = re[y * n + x]; li[y] = im[y * n + x]; }
      fft1(lr, li, n);
      for (y = 0; y < n; y++) { re[y * n + x] = lr[y]; im[y * n + x] = li[y]; }
    }
    var melhor = 0;
    for (var rr = MR0; rr < n / 2; rr++) {
      var idx = mAneis[rr], m = new Float64Array(idx.length), mx = 0;
      for (i = 0; i < idx.length; i++) { m[i] = Math.sqrt(re[idx[i]] * re[idx[i]] + im[idx[i]] * im[idx[i]]); if (m[i] > mx) mx = m[i]; }
      m.sort();
      var med = m.length % 2 ? m[(m.length - 1) / 2] : (m[m.length / 2 - 1] + m[m.length / 2]) / 2;
      if (med > 0 && mx / med > melhor) melhor = mx / med;
    }
    return melhor;
  }
  /* nota de moiré da foto: terceiro maior pico entre os recortes */
  function moireNota(picos) {
    var p = (picos || []).slice().sort(function (a, b) { return b - a; });
    return p.length >= 3 ? p[2] : null;
  }
  function photoQuality(gray, w, h, ladoMenorPx, moire) {
    var total = w * h, soma = 0, claros = 0, i, x, y, n = 0, s1 = 0, s2 = 0, l;
    for (i = 0; i < total; i++) { soma += gray[i]; if (gray[i] >= 250) claros++; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; l = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      s1 += l; s2 += l * l; n++;
    }
    var q = { nitidez: n ? s2 / n - (s1 / n) * (s1 / n) : 0, estouro: total ? claros / total : 0, media: total ? soma / total : 0, ladoMenorPx: ladoMenorPx, avisos: [] };
    if (q.nitidez < QT.nitidez) q.avisos.push('parece borrada: apoie o celular e refaça');
    if (q.estouro > QT.estouro) q.avisos.push('tem área estourada (reflexo ou fundo aceso): mude o ângulo ou enquadre só o osso');
    if (q.media < QT.escura) q.avisos.push('está escura: aumente o brilho da tela');
    if (ladoMenorPx < QT.lado) q.avisos.push('tem baixa resolução: aproxime ou use a câmera principal');
    if (has(moire)) { q.moire = moire; if (moire >= QT.moire) q.avisos.push('tem moiré (ondas da tela): afaste ou incline um pouco o celular até as ondas sumirem; com moiré a nitidez medida não vale'); }
    q.nivel = q.avisos.length ? 'warn' : 'ok';
    return q;
  }

  var EVID = [
    { n: 'PROFHER 2015, com 5 anos', u: SRC.profher.u, quem: '250 pacientes de 32 hospitais britânicos, fratura desviada com colo cirúrgico. Cirurgia contra não operatório.', achado: 'Oxford Shoulder Score em 2 anos: 39,07 contra 38,32. Sem diferença em complicações, reoperações ou mortalidade, e nada mudou em 5 anos.' },
    { n: 'Cochrane 2022', u: SRC.cochrane.u, quem: '10 ensaios, 717 participantes, 66% com 3 ou 4 partes. Cirurgia contra não operatório.', achado: 'Certeza alta ou moderada de que a cirurgia não é melhor em 1 e 2 anos e pode aumentar reoperações. Evidência insuficiente abaixo de 60 anos, em trauma de alta energia, tuberosidade isolada e fratura-luxação.' },
    { n: 'NITEP 2023', u: SRC.nitep.u, quem: '160 pacientes a partir de 60 anos, 3 ou 4 partes. Não operatório, placa ou hemiartroplastia.', achado: 'DASH em 2 anos sem diferença. Complicações de 5,8%, 45% e 10%; 22% de revisão na placa.' },
    { n: 'DelPhi 2020', u: SRC.delphi.u, quem: '65 a 85 anos, AO/OTA B2 e C2. Artroplastia reversa contra placa.', achado: 'Constant 68,0 contra 54,6. Diferença de 18,7 pontos nas C2 e não significativa nas B2.' },
    { n: 'Lopiz 2019', u: SRC.lopiz19.u, quem: '80 anos ou mais. Artroplastia reversa contra não operatório.', achado: 'Em 12 meses só a dor melhorou; a diferença funcional não foi significativa.' },
    { n: 'PROFHER-2', u: 'https://isrctn.com/ISRCTN76296703', quem: 'Acima de 65 anos, 3 ou 4 partes. Reversa, hemiartroplastia ou não operatório.', achado: 'Concluído no registro; resultados não encontrados até novembro de 2026. Pode mudar o ramo da reversa.' },
    { n: 'Posição canadense 2024', u: SRC.lapner.u, quem: 'Sociedades canadenses de ombro e de trauma.', achado: 'Acima de 60 anos, nenhuma cirurgia além da reversa melhora função ou dor; a reversa dá função parecida com a do não operatório, com menos dor. Sugere cirurgia, com baixa certeza, para diáfise sem contato e tuberosidade maior acima de 10 mm.' },
    { n: 'Neer Circle 2025', u: SRC.neer.u, quem: 'Delphi com 86 especialistas da sociedade americana de ombro.', achado: 'Em jovens saudáveis, consenso para operar quase todos os padrões desviados. Em idosos com comorbidades, só a fratura-luxação de 4 partes. Consenso sobre o valor da TC 3D.' },
    { n: 'Delphi DACH 2023', u: SRC.dach.u, quem: 'Especialistas da Alemanha, Áustria e Suíça.', achado: 'Head-split, tuberosidades desviadas e fratura-luxação foram os fatores da fratura com acordo.' },
    { n: 'Spross 2021', u: 'https://pubmed.ncbi.nlm.nih.gov/34129538/', quem: '334 pacientes tratados com um algoritmo explícito.', achado: 'Quando a conduta seguiu o algoritmo: complicações de 16,3% contra 30,8% e revisões de 10,6% contra 26,9%.' },
    { n: 'Kerschbaum 2025', u: SRC.kersch.u, quem: '340 cirurgiões, 7.012 cenários.', achado: 'Preferência por placa abaixo de 50 anos e por reversa acima de 70.' },
    { n: 'Lopiz 2025', u: SRC.lopiz25.u, quem: 'Critérios antes de indicar reversa em idosos.', achado: 'Pesam contra: comprometimento cognitivo grave, dependência, falta de apoio social e Charlson acima de 5.' },
    { n: 'Hertel 2004 e Vaccalluzzo 2026', u: SRC.vacc.u, quem: 'Preditores de isquemia da cabeça: calcar abaixo de 8 mm e dobradiça medial rompida.', achado: 'Em idosos: sensibilidade de 95,5%, valor preditivo negativo de 99,2% e positivo de 24,7%. Serve para excluir isquemia, não para indicar artroplastia.' },
    { n: 'Spross 2015', u: SRC.spross15.u, quem: 'Índice da tuberosidade deltoide (DTI) no AP.', achado: 'Correlação de 0,80 com a densidade óssea local. Abaixo de 1,4 indica osso de baixa densidade.' },
    { n: 'Mennes 2026', u: SRC.mort.u, quem: '2.999 pacientes holandeses a partir de 65 anos.', achado: 'Calculadora de mortalidade em 1 ano, com AUC de 0,83 a 0,85 na validação externa.' },
    { n: 'Goudie & Robinson 2021', u: SRC.goudie.u, quem: '2.230 pacientes tratados sem cirurgia; modelo de pseudartrose validado em outros 735.', achado: 'Pseudartrose de 0,8% com ângulo acima de 140° e de 12,4% com ângulo até 140°. Com ângulo até 90° e translação de 50% ou mais, 83,7%. Tabagismo é preditor independente.' },
    { n: 'Jacxsens 2025', u: SRC.jacxsens.u, quem: '272 pacientes tratados sem cirurgia; medidas no AP em rotação interna e no perfil.', achado: 'Varo abaixo de 119° com tuberosidade maior alta no perfil foi o pior grupo. Cada 10° de varo custam cerca de 1 ponto de Constant e 4° de flexão. Lido só no resumo.' },
    { n: 'Floyd 2025', u: SRC.floyd.u, quem: 'Consenso americano sobre os achados radiográficos que importam.', achado: 'Luxação e head-split com 100% de acordo, translação 93%, angulação 83%. Definições: desvio acima de 1 cm ou 45° (5 mm para tuberosidades), translação em 50% e 100%, head-split a partir de 20% da superfície articular.' },
    { n: 'Spross 2019 e Moosmann 2026', u: SRC.moosmann.u, quem: 'Algoritmo de St. Gallen: 192 pacientes na coorte de origem e 730 na validação externa.', achado: 'Na origem, 83% foram tratados conforme o algoritmo. Na validação externa, a conduta coincidiu em 43% e a falha foi de 11% contra 14%, sem diferença significativa.' },
    { n: 'Kussad 2026', u: SRC.kussad.u, quem: 'Meta-análise de três ensaios: reversa contra não operatório.', achado: 'A reversa somou 8,5 pontos de Constant em 12 meses (IC 95% de 0,5 a 16,5), abaixo da diferença mínima importante de 9,3.' },
    { n: 'Rotação do braço e ângulo', u: SRC.rot1.u, quem: 'Ombros sem fratura em AP verdadeiro, e 24 fraturas fixadas com placa.', achado: 'Ângulo de 132° em neutro contra 145° na tipoia. Nas fraturas operadas, 26,4° a mais em rotação interna do que em rotação externa de 30°.' },
    { n: 'Luxação posterior', u: SRC.luxpost.u, quem: 'Revisão sobre a luxação posterior do ombro.', achado: 'Passa despercebida em 50 a 79% das primeiras avaliações. A incidência axilar confirma o diagnóstico.' },
    { n: 'Da Silva 2025', u: SRC.dasilva.u, quem: '100 fraturas tratadas com placa.', achado: 'O DTI não se correlacionou com cut-out, e a concordância entre observadores foi de 0,55.' },
    { n: 'Peters 2020', u: SRC.peters.u, quem: 'Osteossíntese de fraturas com head-split.', achado: '88% de complicações e 42% de necrose.' },
    { n: 'Platzer 2005', u: SRC.platzer.u, quem: '135 fraturas da tuberosidade maior com desvio de 1 a 5 mm, sem cirurgia.', achado: '97% de resultados bons ou excelentes.' },
    { n: 'Iyengar 2011 e Martínez 2021', u: SRC.martinez.u, quem: 'Revisão de 650 pacientes sem cirurgia, e ensaio de imobilização por uma ou três semanas.', achado: 'Consolidação de 98% e Constant médio de 74. Uma semana de imobilização não mudou dor nem função até dois anos.' },
    { n: 'Hoskins & Haase 2026', u: SRC.hoskins.u, quem: 'Revisão dos limiares em uso.', achado: 'Nenhum corte em milímetros ou graus foi validado como critério de tratamento em ensaio randomizado.' },
    { n: 'NICE NG38', u: SRC.nice.u, quem: 'Diretriz britânica, recomendação 1.4.8.', achado: 'Tratamento não cirúrgico para fraturas desviadas de baixa energia sem complicação. Considerar cirurgia com ferida aberta, pele em tenda, lesão vascular, fratura-luxação ou head-split.' }
  ];

  /* Caixa em volta de cada traço de fratura, por incidência. É o rótulo de localização para o treino do detector. */
  var REGIOES = [
    { id: 'cc', nome: 'Colo cirúrgico', chave: 'colo_cirurgico', campo: 'fx_cc' },
    { id: 'tm', nome: 'Tuberosidade maior', chave: 'tuberosidade_maior', campo: 'fx_tm' },
    { id: 'tme', nome: 'Tuberosidade menor', chave: 'tuberosidade_menor', campo: 'fx_tme' },
    { id: 'ca', nome: 'Colo anatômico', chave: 'colo_anatomico', campo: 'fx_ca' },
    { id: 'hs', nome: 'Head-split', chave: 'head_split', campo: null }
  ];
  var VISTA_SAIDA = { ap: 'ap', pf: 'perfil', ax: 'axilar' };
  function r1(x) { return Math.round(x * 10) / 10; }
  /* dois cantos quaisquer viram uma caixa dentro da imagem; caixa menor que 8 px não vale */
  function normRegiao(a, b, w, h) {
    if (!a || !b) return null;
    var x1 = Math.max(0, Math.min(w, Math.min(a.x, b.x))), x2 = Math.max(0, Math.min(w, Math.max(a.x, b.x)));
    var y1 = Math.max(0, Math.min(h, Math.min(a.y, b.y))), y2 = Math.max(0, Math.min(h, Math.max(a.y, b.y)));
    if (!(x2 - x1 >= 8) || !(y2 - y1 >= 8)) return null;
    return { x1: x1, y1: y1, x2: x2, y2: y2 };
  }
  function regioesSaida(reg) {
    return (reg || []).map(function (r) {
      var d = REGIOES.filter(function (q) { return q.id === r.t; })[0];
      if (!d || !VISTA_SAIDA[r.v]) return null;
      var o = { incidencia: VISTA_SAIDA[r.v], traco: d.chave, x1: r1(r.x1), y1: r1(r.y1), x2: r1(r.x2), y2: r1(r.y2) };
      if (r.sug) o.origem = 'ia';   /* caixa sugerida pela IA em que o médico ainda não mexeu */
      return o;
    }).filter(Boolean);
  }
  /* lê as caixas de um arquivo: ignora o que não reconhece e fica com uma caixa por traço em cada incidência */
  function regioesEntrada(lista) {
    var out = [], visto = {};
    (Array.isArray(lista) ? lista : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var v = null, k, d = REGIOES.filter(function (q) { return q.chave === r.traco; })[0];
      for (k in VISTA_SAIDA) if (VISTA_SAIDA[k] === r.incidencia) v = k;
      if (!v || !d || visto[v + ':' + d.id]) return;
      var q2 = normRegiao({ x: +r.x1, y: +r.y1 }, { x: +r.x2, y: +r.y2 }, Infinity, Infinity);
      if (!q2 || !isFinite(q2.x2) || !isFinite(q2.y2)) return;
      visto[v + ':' + d.id] = true; out.push({ v: v, t: d.id, x1: q2.x1, y1: q2.y1, x2: q2.x2, y2: q2.y2, sug: r.origem === 'ia' });
    });
    return out;
  }
  /* traços assinalados nos achados que ainda não têm caixa em nenhuma incidência */
  function regioesFaltando(f, reg) {
    var out = [];
    REGIOES.forEach(function (d) {
      var marcado = !!f && (d.campo ? f[d.campo] === true : f.headsplit === 'suspeita');
      if (marcado && !(reg || []).some(function (r) { return r.t === d.id; })) out.push(d.nome);
    });
    return out;
  }

  /* ---------- sugestão da IA: perguntas e leitura das respostas ----------
     São duas perguntas por incidência. A primeira vê a foto inteira e devolve os achados e as caixas.
     A segunda vê só o recorte ampliado do úmero proximal e devolve os pontos. Coordenadas de 0 a 1000. */
  var IA_VISTA = { ap: 'AP verdadeiro (Grashey)', pf: 'perfil escapular (em Y)', ax: 'axilar' };
  var IA_COORD = 'Coordenadas: números de 0 a 1000. x=0 é a borda esquerda da imagem e x=1000 a direita; y=0 é o topo e y=1000 a base.';
  function iaPergunta1(v) {
    return [
      'Você ajuda um cirurgião de ombro numa pesquisa sobre fratura do úmero proximal. A imagem é a foto de uma radiografia do ombro, incidência ' + IA_VISTA[v] + ', tirada com celular, muitas vezes de uma tela. Sua resposta é uma primeira sugestão, que o cirurgião vai conferir e corrigir.',
      'Responda SOMENTE com um objeto JSON, sem texto antes nem depois, neste formato:',
      '{"radiografia_de_ombro": true, "fratura_umero_proximal": "sim" | "nao" | "duvida", "lado": "direito" | "esquerdo" | null,',
      ' "umero_proximal": [x1, y1, x2, y2],',
      ' "tracos": [{"traco": "colo_cirurgico" | "tuberosidade_maior" | "tuberosidade_menor" | "colo_anatomico" | "head_split", "caixa": [x1, y1, x2, y2], "confianca": 0.0 a 1.0}],',
      ' "partes_neer": "1" | "2" | "3" | "4" | null, "impaccao": "valgo" | "varo" | "nao" | null,',
      ' "luxacao": "nao" | "anterior" | "posterior" | "nao_avaliavel" | null, "cominuicao_medial": true | false | null,',
      ' "comentario": "até 200 caracteres, em português"}',
      IA_COORD,
      '"umero_proximal" é a caixa que contém a cabeça do úmero inteira e a diáfise até logo abaixo da tuberosidade deltoide (o terço proximal do úmero), com pequena folga.',
      'Em "tracos", cada caixa envolve um traço de fratura que você vê nesta incidência, justa em volta do traço e dos fragmentos vizinhos. Não marque traço que você não vê; na dúvida, deixe de fora ou use confiança baixa. Sem fratura, devolva "tracos": [].',
      '"lado" é o lado do paciente, se der para saber pela anatomia ou por um marcador na imagem. Partes de Neer: conte só os segmentos desviados mais de 1 cm ou 45 graus; null se não der para dizer.',
      'Se a imagem não for uma radiografia de ombro, devolva "radiografia_de_ombro": false e o resto vazio.'
    ].join('\n');
  }
  function iaPontosDaVista(v) { return LANDMARKS.filter(function (l) { return l.v === v && GROUPS[l.g].cor !== 'quadro'; }); }
  function iaPergunta2(v) {
    var linhas = [
      'Você ajuda um cirurgião de ombro numa pesquisa sobre fratura do úmero proximal. A imagem é um recorte ampliado do úmero proximal, tirado da foto de uma radiografia do ombro na incidência ' + IA_VISTA[v] + '. Marque os pontos anatômicos pedidos. É uma primeira sugestão, que o cirurgião vai conferir e corrigir.',
      'Responda SOMENTE com um objeto JSON, sem texto antes nem depois, neste formato:',
      '{"pontos": {"ID": [x, y], ...}, ' + (v === 'ap' ? '"contorno_cabeca": [[x, y], ...], ' : '') + '"nao_visiveis": ["ID", ...]}',
      IA_COORD + ' As coordenadas são relativas a este recorte.',
      'Pontos:'
    ];
    iaPontosDaVista(v).forEach(function (l) { linhas.push('- ' + l.id + ': ' + l.nome + '. ' + l.como); });
    if (v === 'ap') linhas.push('"contorno_cabeca": de 6 a 10 pontos espalhados ao longo da superfície articular da cabeça do úmero (a borda arredondada voltada para a glenoide), de uma margem articular à outra.');
    linhas.push('Coloque cada ponto exatamente sobre a borda do osso. Um ponto que não se aplica (por exemplo, os da tuberosidade quando ela não está fraturada ou desviada) ou que não aparece no recorte vai em "nao_visiveis": não invente posição.');
    return linhas.join('\n');
  }
  function ia01(x) { x = (typeof x === 'number' || typeof x === 'string') ? +x : NaN; return isFinite(x) ? Math.max(0, Math.min(1000, x)) : null; }
  function iaCaixa(c, w, h) {
    if (!Array.isArray(c) || c.length !== 4) return null;
    var a = c.map(ia01); if (a.indexOf(null) >= 0) return null;
    return normRegiao({ x: a[0] / 1000 * w, y: a[1] / 1000 * h }, { x: a[2] / 1000 * w, y: a[3] / 1000 * h }, w, h);
  }
  function iaUm(v, lista) { return lista.indexOf(v) >= 0 ? v : null; }
  /* primeira resposta: achados e caixas, em pixels da imagem de w por h */
  function iaLe1(o, w, h) {
    o = (o && typeof o === 'object') ? o : {};
    var out = { ombro: o.radiografia_de_ombro !== false, fratura: iaUm(o.fratura_umero_proximal, ['sim', 'nao', 'duvida']), lado: iaUm(o.lado, ['direito', 'esquerdo']),
      recorte: iaCaixa(o.umero_proximal, w, h), tracos: [], partes: iaUm(typeof o.partes_neer === 'number' ? String(o.partes_neer) : o.partes_neer, ['1', '2', '3', '4']),
      impac: iaUm(o.impaccao, ['valgo', 'varo', 'nao']), lux: iaUm(o.luxacao, ['nao', 'anterior', 'posterior', 'nao_avaliavel']),
      comMed: o.cominuicao_medial === true ? true : (o.cominuicao_medial === false ? false : null), comentario: typeof o.comentario === 'string' ? o.comentario.slice(0, 300) : '' };
    (Array.isArray(o.tracos) ? o.tracos : []).slice(0, 12).forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      var d = REGIOES.filter(function (q) { return q.chave === t.traco; })[0], c = iaCaixa(t.caixa, w, h), conf = +t.confianca;
      if (!d || !c || out.tracos.some(function (x) { return x.t === d.id; })) return;
      out.tracos.push({ t: d.id, x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, conf: isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0.5 });
    });
    return out;
  }
  /* área que vai ampliada para a segunda pergunta: a caixa do úmero proximal com folga; sem caixa que preste, a imagem inteira */
  function iaRecorte(r, w, h) {
    if (!r || (r.x2 - r.x1) < w * 0.08 || (r.y2 - r.y1) < h * 0.08) return { x: 0, y: 0, w: w, h: h };
    var mx = (r.x2 - r.x1) * 0.12, my = (r.y2 - r.y1) * 0.12;
    var x1 = Math.max(0, r.x1 - mx), y1 = Math.max(0, r.y1 - my), x2 = Math.min(w, r.x2 + mx), y2 = Math.min(h, r.y2 + my);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  /* círculo por mínimos quadrados (Kåsa) */
  function circuloAjustado(pts) {
    var k = pts.length, i, sx = 0, sy = 0; if (k < 3) return null;
    for (i = 0; i < k; i++) { sx += pts[i].x; sy += pts[i].y; }
    var mx = sx / k, my = sy / k, suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0, u, v2;
    for (i = 0; i < k; i++) { u = pts[i].x - mx; v2 = pts[i].y - my; suu += u * u; svv += v2 * v2; suv += u * v2; suuu += u * u * u; svvv += v2 * v2 * v2; suvv += u * v2 * v2; svuu += v2 * u * u; }
    var det = suu * svv - suv * suv; if (Math.abs(det) < 1e-9) return null;
    var b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2, uc = (b1 * svv - b2 * suv) / det, vc = (b2 * suu - b1 * suv) / det;
    var r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / k);
    return isFinite(r) ? { c: { x: uc + mx, y: vc + my }, r: r } : null;
  }
  /* segunda resposta: pontos em pixels da imagem inteira; rec é a área recortada {x, y, w, h} */
  function iaLe2(o, v, rec) {
    o = (o && typeof o === 'object') ? o : {};
    var ids = iaPontosDaVista(v).map(function (l) { return l.id; }), p = (o.pontos && typeof o.pontos === 'object') ? o.pontos : {};
    var out = { pts: {}, pulados: [], contorno: [], ajuste: null };
    function pt(q) { if (!Array.isArray(q) || q.length !== 2) return null; var x = ia01(q[0]), y = ia01(q[1]); return (x === null || y === null) ? null : { x: rec.x + x / 1000 * rec.w, y: rec.y + y / 1000 * rec.h }; }
    ids.forEach(function (id) { var q = pt(p[id]); if (q) out.pts[id] = q; });
    (Array.isArray(o.nao_visiveis) ? o.nao_visiveis : []).forEach(function (id) { if (ids.indexOf(id) >= 0 && !out.pts[id] && out.pulados.indexOf(id) < 0) out.pulados.push(id); });
    (Array.isArray(o.contorno_cabeca) ? o.contorno_cabeca : []).slice(0, 16).forEach(function (q) { var a = pt(q); if (a) out.contorno.push(a); });
    if (v === 'ap' && out.pts.H1 && out.pts.H2 && out.contorno.length >= 4) {
      /* a cabeça vira o círculo que melhor passa pelo contorno; H1 e H2 vão para o círculo e H3 é o ponto dele mais distante da linha H1-H2 */
      var c = circuloAjustado(out.contorno.concat([out.pts.H1, out.pts.H2]));
      if (c && c.r > 5 && c.r < Math.max(rec.w, rec.h)) {
        var proj = function (q) { var d = unit(sub(q, c.c)); return { x: c.c.x + d.x * c.r, y: c.c.y + d.y * c.r }; };
        var h1 = proj(out.pts.H1), h2 = proj(out.pts.H2), cen = { x: 0, y: 0 };
        out.contorno.forEach(function (q) { cen.x += q.x / out.contorno.length; cen.y += q.y / out.contorno.length; });
        if (dist(h1, h2) > c.r * 0.3) {
          var nn = unit(sub(h2, h1)), hh = { x: -nn.y, y: nn.x };
          if (dot(hh, sub(cen, mid(h1, h2))) < 0) hh = mul(hh, -1);
          out.pts.H1 = h1; out.pts.H2 = h2; out.pts.H3 = { x: c.c.x + hh.x * c.r, y: c.c.y + hh.y * c.r }; out.ajuste = 'circulo';
        }
      }
    }
    return out;
  }

  /* ---------- "Tem fratura?": segunda opinião para residentes, em qualquer região ---------- */
  var TRIAGEM_REGIOES = [
    { id: 'mao', nome: 'Mão e dedos', conferir: [
      'Base do 5º metacarpo e luxação carpometacarpal: confira no perfil e na oblíqua.',
      'Avulsões nas falanges: base dorsal da falange distal (dedo em martelo) e placa volar da falange média.',
      'Colo do 5º metacarpo: meça a angulação no perfil.',
      'Ar ou fragmento nas partes moles: fratura exposta ou corpo estranho.'] },
    { id: 'punho', nome: 'Punho', conferir: [
      'Escafoide: dor na tabaqueira anatômica com radiografia normal não exclui fratura; peça incidências de escafoide e, se a dúvida continuar, imobilize e repita ou peça TC ou RM.',
      'Luxação perilunar e do semilunar: no perfil, rádio, semilunar e capitato ficam alinhados.',
      'Piramidal: pequeno fragmento dorsal, visto só no perfil.',
      'Rádio distal: inclinação volar, altura radial e degrau articular; veja o estiloide ulnar.'] },
    { id: 'antebraco', nome: 'Antebraço', conferir: [
      'Monteggia (ulna fraturada com luxação da cabeça do rádio) e Galeazzi (rádio fraturado com lesão da radioulnar distal): inclua sempre cotovelo e punho.',
      'Um osso fraturado com desvio quase sempre vem com lesão do outro osso ou de uma articulação.'] },
    { id: 'cotovelo', nome: 'Cotovelo', conferir: [
      'Coxim gorduroso posterior visível, ou anterior elevado em vela, indica derrame: no adulto, pense em cabeça do rádio; na criança, em supracondiliana.',
      'A linha umeral anterior passa pelo terço médio do capítulo, e a linha radiocapitelar cruza o capítulo em qualquer incidência.',
      'Cabeça e colo do rádio: a fratura sem desvio é sutil.',
      'Processo coronoide e olécrano, no perfil.'] },
    { id: 'ombro', nome: 'Ombro e úmero proximal', conferir: [
      'Luxação posterior: cabeça em lâmpada no AP e perda da congruência; confirme no axilar ou no perfil escapular.',
      'Tuberosidade maior sem desvio: traço fino logo abaixo do acrômio.',
      'Clavícula distal e articulação acromioclavicular.',
      'Glenoide: fragmento ântero-inferior depois de luxação.'] },
    { id: 'umero', nome: 'Diáfise do úmero', conferir: [
      'Inclua ombro e cotovelo.',
      'Lesão patológica: lise, reação periosteal, cortical afilada.',
      'Registre o exame do nervo radial.'] },
    { id: 'clavicula', nome: 'Clavícula', conferir: [
      'Terço distal e articulação acromioclavicular.',
      'Terço medial e esternoclavicular: na suspeita, TC.',
      'Encurtamento e desvio no AP com inclinação cefálica.'] },
    { id: 'cervical', nome: 'Coluna cervical', conferir: [
      'Todas as vértebras de C1 até a transição C7-T1 precisam aparecer; se não aparecem, o exame está incompleto.',
      'As três linhas (anterior e posterior dos corpos e espinolaminar) são contínuas; espaço pré-vertebral aumentado sugere lesão.',
      'Odontoide e massas laterais de C1 na incidência transoral.',
      'No trauma de energia, a TC é o exame indicado; radiografia normal não libera a coluna.'] },
    { id: 'toracolombar', nome: 'Coluna torácica e lombar', conferir: [
      'Perda de altura do corpo vertebral e alargamento da distância entre os pedículos (fratura explosão).',
      'Processos transversos lombares.',
      'A transição toracolombar (T11 a L2) concentra as fraturas.'] },
    { id: 'pelve', nome: 'Pelve e quadril', conferir: [
      'Colo do fêmur sem desvio: compare o trabeculado e a linha de Shenton com o outro lado. Idoso com dor que não apoia, com radiografia normal, pede RM ou TC.',
      'Ramos púbicos e acetábulo (linhas iliopectínea e ilioisquiática).',
      'Sacro: arcos dos forames sacrais assimétricos.',
      'O anel pélvico costuma quebrar em dois lugares: achou um, procure o segundo.'] },
    { id: 'femur', nome: 'Fêmur', conferir: [
      'Inclua quadril e joelho.',
      'Fratura atípica: espessamento localizado da cortical lateral abaixo do trocânter menor, em uso prolongado de bisfosfonato.',
      'Lesão patológica.'] },
    { id: 'joelho', nome: 'Joelho', conferir: [
      'Nível líquido-gordura no perfil com raio horizontal (lipo-hemartrose) indica fratura intra-articular, mesmo sem traço visível.',
      'Platô tibial lateral: afundamento sutil; na dúvida, TC.',
      'Fratura de Segond (avulsão da borda lateral da tíbia) indica lesão do LCA.',
      'Patela bipartida (bordas arredondadas, súpero-lateral) não é fratura; cabeça da fíbula: avulsão.'] },
    { id: 'perna', nome: 'Perna', conferir: [
      'Inclua joelho e tornozelo.',
      'Fíbula proximal fraturada com lesão do tornozelo (Maisonneuve).',
      'Fratura espiral do terço distal da tíbia costuma vir com fratura do maléolo posterior.'] },
    { id: 'tornozelo', nome: 'Tornozelo', conferir: [
      'Maléolo posterior, no perfil.',
      'Espaço claro medial alargado na incidência da mortalha indica instabilidade.',
      'Processo lateral e cúpula do tálus.',
      'Base do 5º metatarso aparece na incidência do tornozelo: confira.'] },
    { id: 'pe', nome: 'Pé', conferir: [
      'Lisfranc: a borda medial do 2º metatarso alinha com a do cuneiforme intermédio; afastamento entre 1º e 2º metatarsos; peça incidência com carga.',
      'Calcâneo: ângulo de Böhler diminuído e processo anterior.',
      'Base do 5º metatarso: avulsão da tuberosidade é diferente da fratura de Jones (junção metáfise-diáfise).',
      'Navicular e fratura por estresse dos metatarsos.'] },
    { id: 'outra', nome: 'Outra região', conferir: [] }
  ];
  var TRIAGEM_IDADE = {
    crianca: [
      'Fise: a fratura de Salter-Harris pode aparecer só como alargamento da fise; na dúvida, compare com o lado oposto.',
      'Fratura em toro (abaulamento da cortical) e em galho verde.',
      'Centros de ossificação podem parecer fragmento.',
      'Fraturas sem explicação, múltiplas, em idades diferentes, metafisárias em canto ou de costelas posteriores: pense em maus-tratos e siga o protocolo do serviço.'],
    adulto: [],
    idoso: [
      'A osteopenia esconde fratura: colo do fêmur, ramos púbicos, sacro, platô tibial e compressão vertebral.',
      'Trauma leve com dor e perda de função e radiografia normal: considere TC ou RM.',
      'Lesão patológica: lise e destruição da cortical.']
  };
  var TRIAGEM_IDADE_NOME = { crianca: 'criança ou adolescente, com fises abertas', adulto: 'adulto', idoso: 'idoso' };
  var TRIAGEM_REGRAS = [
    'Uma incidência só não basta: peça pelo menos duas, ortogonais.',
    'Em fratura de osso longo, inclua a articulação de cima e a de baixo.',
    'Radiografia sem fratura visível não exclui fratura. Com suspeita clínica, imobilize, repita ou peça TC ou RM, e discuta com o staff.',
    'Leia a imagem inteira: depois da primeira fratura, procure a segunda.',
    'Na dúvida sobre a anatomia, compare com o lado oposto.'
  ];
  function regiaoTriagem(id) { return TRIAGEM_REGIOES.filter(function (r) { return r.id === id; })[0] || TRIAGEM_REGIOES[TRIAGEM_REGIOES.length - 1]; }
  function iaPerguntaTriagem(regiao, idade) {
    var r = regiaoTriagem(regiao), id2 = TRIAGEM_IDADE_NOME[idade] ? idade : 'adulto', conf = r.conferir.concat(TRIAGEM_IDADE[id2]);
    return [
      'Você ajuda residentes de ortopedia a revisar radiografias de trauma. A imagem é a foto de uma radiografia, muitas vezes tirada com celular de uma tela. Região informada: ' + r.nome + '. Paciente: ' + TRIAGEM_IDADE_NOME[id2] + '. Sua leitura é uma segunda opinião para ensino, que o residente vai discutir com o staff.',
      'Responda SOMENTE com um objeto JSON, sem texto antes nem depois, neste formato:',
      '{"radiografia": true, "regiao_vista": "texto curto", "incidencia": "texto curto", "qualidade": "boa" | "limitada" | "ruim", "motivo_qualidade": "texto curto ou vazio",',
      ' "fratura": "sim" | "nao" | "duvida",',
      ' "achados": [{"tipo": "fratura" | "luxacao" | "sinal_indireto" | "outro", "descricao": "até 160 caracteres, em português", "caixa": [x1, y1, x2, y2], "confianca": 0.0 a 1.0}],',
      ' "conferir": ["até 4 pontos desta imagem que o residente deve olhar de novo"],',
      ' "incidencias_a_mais": ["até 3 incidências ou exames que ajudariam"],',
      ' "comentario": "até 240 caracteres, em português"}',
      IA_COORD,
      'Em "achados", cada caixa envolve, justa, o que você descreve. Inclua luxações e sinais indiretos: derrame articular, coxim gorduroso elevado, nível líquido-gordura, edema de partes moles.',
      'Procure a fratura e, depois de achar uma, procure a segunda. Na dúvida entre fratura sutil e normal, use "duvida" e descreva o que viu. Use "nao" só quando a imagem estiver adequada e não houver sinal direto nem indireto.',
      conf.length ? 'Nesta região e idade, costumam passar despercebidos: ' + conf.join(' ') : 'Leia todos os ossos e articulações que aparecem.',
      'Se a imagem não for uma radiografia, devolva "radiografia": false e o resto vazio.'
    ].join('\n');
  }
  function iaTxt(x, k) { return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, k) : ''; }
  function iaLista(x, quantos, k) { return (Array.isArray(x) ? x : []).map(function (t) { return iaTxt(t, k); }).filter(Boolean).slice(0, quantos); }
  /* resposta da tela "Tem fratura?", com as caixas em pixels da imagem de w por h */
  function iaLeTriagem(o, w, h) {
    o = (o && typeof o === 'object') ? o : {};
    var out = { radiografia: o.radiografia !== false, fratura: iaUm(o.fratura, ['sim', 'nao', 'duvida']), qualidade: iaUm(o.qualidade, ['boa', 'limitada', 'ruim']),
      motivo: iaTxt(o.motivo_qualidade, 160), regiao: iaTxt(o.regiao_vista, 80), incidencia: iaTxt(o.incidencia, 80), achados: [],
      conferir: iaLista(o.conferir, 4, 220), incidencias: iaLista(o.incidencias_a_mais, 3, 140), comentario: iaTxt(o.comentario, 300) };
    (Array.isArray(o.achados) ? o.achados : []).slice(0, 8).forEach(function (a) {
      if (!a || typeof a !== 'object') return;
      var d = iaTxt(a.descricao, 200), c = iaCaixa(a.caixa, w, h), conf = +a.confianca;
      if (!d && !c) return;
      out.achados.push({ tipo: iaUm(a.tipo, ['fratura', 'luxacao', 'sinal_indireto', 'outro']) || 'outro', descricao: d, caixa: c, conf: isFinite(conf) ? Math.max(0, Math.min(1, conf)) : null });
    });
    return out;
  }

  /* ---------- tela Treino: casos de bases externas, separados dos casos do serviço ---------- */
  var TREINO_PREFIXOS = ['RBF', 'MUR'];
  var RE_TREINO = new RegExp('^(' + TREINO_PREFIXOS.join('|') + ')-\\d{4}$', 'i');
  var RE_IMG_TREINO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/]+=*$/;
  var TREINO_TRACOS = [{ id: 'cc', nome: 'Colo cirúrgico' }, { id: 'tm', nome: 'Tuberosidade maior' }, { id: 'tme', nome: 'Tuberosidade menor' }, { id: 'ca', nome: 'Colo anatômico' }];
  /* caso de base externa: nunca entra no banco de casos do serviço */
  function ehTreino(c) {
    if (!c || typeof c !== 'object') return false;
    var d = (c.dados && typeof c.dados === 'object') ? c.dados : {};
    if (d.versao === 'base-externa' || (d.treino && typeof d.treino === 'object')) return true;
    return [c.codigo, d.caso, c.id].some(function (v) { return typeof v === 'string' && RE_TREINO.test(v); });
  }
  function treinoClasse(v) { return ['NORMAL', '1', '2', '3', '4'].indexOf(v) >= 0 ? v : null; }
  /* arquivo de treino -> itens com imagem; null se não for arquivo do app */
  function treinoEntrada(o) {
    if (!o || typeof o !== 'object' || o.app !== 'umero-proximal-rx' || !Array.isArray(o.casos)) return null;
    var out = [], vistos = {};
    o.casos.slice(0, 1000).forEach(function (c) {
      if (!ehTreino(c)) return;
      var d = (c.dados && typeof c.dados === 'object') ? c.dados : {}, cod = typeof c.codigo === 'string' ? c.codigo : d.caso;
      if (typeof cod !== 'string' || !RE_TREINO.test(cod) || vistos[cod.toUpperCase()]) return;
      var img = c.imagens && c.imagens.ap;
      if (typeof img !== 'string' || img.length > 12e6 || !RE_IMG_TREINO.test(img)) return;
      var t = (d.treino && typeof d.treino === 'object') ? d.treino : {};
      cod = cod.toUpperCase(); vistos[cod] = true;
      out.push({ id: cod, codigo: cod, base: iaTxt(t.base, 80), classeBase: treinoClasse(t.classeBase), nota: iaTxt(t.obs, 160), img: img });
    });
    return out;
  }
  /* leitura do médico, só com valores válidos */
  function treinoLeitura(r) {
    r = (r && typeof r === 'object') ? r : {};
    var fx = iaUm(r.fratura, ['sim', 'nao']), tr = Array.isArray(r.tracos) ? r.tracos : [];
    return { fratura: fx, partes: fx === 'sim' ? iaUm(r.partes, ['1', '2', '3', '4']) : null,
      tracos: fx === 'sim' ? TREINO_TRACOS.map(function (t) { return t.id; }).filter(function (id) { return tr.indexOf(id) >= 0; }) : [],
      lux: iaUm(r.lux, ['nao', 'anterior', 'posterior']), descartar: r.descartar === true };
  }
  /* o que falta para a classificação valer; lista vazia = completa */
  function treinoFalta(r) {
    var l = treinoLeitura(r), f = [];
    if (l.descartar) return f;
    if (!l.fratura) f.push('se há fratura');
    if (l.fratura === 'sim' && !l.tracos.length) f.push('quais partes estão fraturadas');
    if (l.fratura === 'sim' && !l.partes) f.push('as partes de Neer');
    if (!l.lux) f.push('a luxação');
    return f;
  }
  /* ponto de partida: a classe que veio da base, sem luxação nem traços */
  function treinoPreenche(classeBase) {
    var c = treinoClasse(classeBase);
    return { fratura: c === 'NORMAL' ? 'nao' : (c ? 'sim' : null), partes: (c && c !== 'NORMAL') ? c : null, tracos: [], lux: null, descartar: false };
  }
  /* exportação: só a classificação e quem leu, sem imagem */
  function treinoSaida(itens, quando, leitor) {
    leitor = iaTxt(leitor, 40);
    return { app: 'umero-proximal-rx', tipo: 'treino', versao: VERSAO, exportado: quando, leitor: leitor || null,
      itens: (itens || []).map(function (i) { return { codigo: i.codigo, base: i.base || '', classeBase: treinoClasse(i.classeBase), leitor: iaTxt(i.leitor, 40) || leitor || null,
        conferido: i.conferido === true, alterado: i.alterado || null, leitura: treinoLeitura(i.leitura) }; }) };
  }

  return { iaPergunta1: iaPergunta1, iaPergunta2: iaPergunta2,
    TREINO_TRACOS: TREINO_TRACOS, ehTreino: ehTreino, treinoEntrada: treinoEntrada, treinoLeitura: treinoLeitura, treinoFalta: treinoFalta, treinoPreenche: treinoPreenche, treinoSaida: treinoSaida,
    TRIAGEM_REGIOES: TRIAGEM_REGIOES, TRIAGEM_IDADE: TRIAGEM_IDADE, TRIAGEM_REGRAS: TRIAGEM_REGRAS, regiaoTriagem: regiaoTriagem, iaPerguntaTriagem: iaPerguntaTriagem, iaLeTriagem: iaLeTriagem, iaLe1: iaLe1, iaLe2: iaLe2, iaRecorte: iaRecorte, circuloAjustado: circuloAjustado,
    REGIOES: REGIOES, normRegiao: normRegiao, regioesSaida: regioesSaida, regioesEntrada: regioesEntrada, regioesFaltando: regioesFaltando,
    VERSAO: VERSAO, VIEWS: VIEWS, GROUPS: GROUPS, LANDMARKS: LANDMARKS, SAMPLE_PTS: SAMPLE_PTS, T: T, QT: QT, SRC: SRC, LIMIARES: LIMIARES, EVID: EVID,
    computeMeasures: computeMeasures, interpret: interpret, evaluate: evaluate, sga2019: sga2019, photoQuality: photoQuality, moirePico: moirePico, moireNota: moireNota, fmt: fmt, has: has, circle3: circle3 };
})();
if (typeof module !== 'undefined') module.exports = Core;

})(m);
export const iaPergunta1 = m.exports.iaPergunta1;
export const iaPergunta2 = m.exports.iaPergunta2;
export const iaPerguntaTriagem = m.exports.iaPerguntaTriagem;
export const TRIAGEM_REGIOES = m.exports.TRIAGEM_REGIOES.map(function (r) { return r.id; });
export const VERSAO = m.exports.VERSAO;
export const treinoLeitura = m.exports.treinoLeitura;
export const treinoFalta = m.exports.treinoFalta;
