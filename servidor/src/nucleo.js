// Gerado por tools/build.js a partir de app/umero-proximal-rx.html. Não edite à mão.
const m = { exports: {} };
(function (module) {

/* Núcleo sem DOM: pontos, geometria, leitura das medidas e regras do rascunho. */
var Core = (function () {
  var VERSAO = '0.33';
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
    inclinacao: 1.10, centroMin: 30, centroMax: 70, hsaBom: 140, hsaRuim: 90, varoFuncao: 119, varoPlaca: 110, delphiVaro: 105, delphiValgo: 180, varoMatheron: 115,
    razaoCabecaMin: 1.5, razaoCabecaMax: 2.6, cordaMin: 0.75, mmPorPx: 0.25   /* checagem do círculo da cabeça e da resolução no osso: limiares de trabalho, a calibrar com os casos */
  };
  /* Posição do braço no AP. Regra empírica, dos dois estudos de medida já citados (rot1 e rot2): em tipoia ou rotação interna o ângulo aparece
     13° maior que em neutro em ombros sem fratura (145 contra 132°) e cerca de 19° maior em fraturas com placa (26,4 menos 7,6). Com o filme em
     tipoia, ou sem a posição informada, o app mostra a faixa equivalente em neutro (13 a 19° a menos). Limiar de trabalho; não há fórmula publicada. */
  var ROT = { min: 13, max: 19 };
  /* Erro de medida entre especialistas, para o estado 'limítrofe' da caixa (0.22). Distâncias: erro entre especialistas de 1,3 a 2,5 mm;
     ângulo cervicodiafisário: limites de concordância de ±12°. Fonte (0.25): base BLAB de Genebra (Zenodo 25039697, 33 fraturas de 3 ou 4 partes,
     3 observadores e remarcação), medida pelo núcleo do app em 23/12/2026 (conta refeita no mesmo dia, com os 12 casos em que a base troca o filme de antes pelo de depois da cirurgia já corrigidos): ICC 0,97; no par de observadores que mais divergiu, limites de concordância de −12,3° a +4,2°;
     o mesmo observador, remarcando, de −5,6° a +5,2° (32 casos). Está na lista de evidências. Uso a banda conservadora: o valor de cima das distâncias (2,5 mm) e os ±12° inteiros. Sem dado próprio, a angulação
     no perfil usa a mesma banda do ângulo no AP, e a translação usa 10 pontos percentuais (2,5 mm sobre uma diáfise de cerca de 25 mm).
     Limiar de trabalho: quando uma medida que muda a caixa fica dentro dessa banda de um corte, a caixa não sai verde. */
  var ERRO_MED = { anguloGraus: 12, perfilGraus: 12, distanciaMm: 2.5, translacaoPct: 10 };
  /* 0.25: marcação dupla. A cabeça (H1–H3) e a diáfise (P1, P2, X1, X4) dão o ângulo; marcadas duas vezes, o app usa o ponto médio de cada par
     (a média de duas marcações reduz o erro de marcação por um fator de cerca de 1/√2). O ângulo não depende da escala. */
  var DUPLA_IDS = ['H1', 'H2', 'H3', 'P1', 'P2', 'X1', 'X4'];
  function mediaPontos(a, b, ids) { var o = {}; (ids || DUPLA_IDS).forEach(function (id) { if (a && b && a[id] && b[id]) o[id] = { x: (a[id].x + b[id].x) / 2, y: (a[id].y + b[id].y) / 2 }; }); return o; }
  function marcacaoDupla(p1, p2) {
    var pm = Object.assign({}, p2, mediaPontos(p1, p2)), n1 = computeMeasures(p1).nsa, n2 = computeMeasures(p2).nsa, nm = computeMeasures(pm).nsa;
    var dif = has(n1) && has(n2) ? Math.abs(n1 - n2) : null;
    return { nsa1: has(n1) ? n1 : null, nsa2: has(n2) ? n2 : null, nsaMedia: has(nm) ? nm : null, diferenca: dif, acimaDoErro: dif !== null && dif > ERRO_MED.anguloGraus, pontos: pm };
  }
  /* 0.25: estudo com residentes. Segundos entre dois carimbos ISO (null se faltar um ou se a ordem estiver trocada). */
  function segundosEntre(a, b) { var x = Date.parse(a), y = Date.parse(b); return (isNaN(x) || isNaN(y) || y < x) ? null : Math.round((y - x) / 1000); }
  var NIVEIS = ['R1', 'R2', 'R3', 'R4', 'ombro', 'ortopedista', 'outro'];
  var CONDUTA_ANTES = ['nao_operatorio', 'fixacao', 'hemiartroplastia', 'reversa', 'nao_sei'];
  /* 0.26: residente com cadastro (nome, senha e ano), resultado confirmado de cada caso e o painel do responsável.
     Acerto = a leitura do residente ANTES da caixa (travada quando o resultado abre) bate com o resultado confirmado (TC, cirurgia ou staff).
     Cada item tem a sua conta e o seu denominador; nada é somado entre itens (0.26b).
     Partes: as quatro de Neer, iguais; em branco conta à parte. Luxação: não, anterior ou posterior, iguais; "não avaliável" e em branco contam à parte,
     e as luxações confirmadas têm conta própria (reconhecidas antes em X de Y). Conduta: três grupos, não operatório, fixação (placa, haste, percutânea e
     fixação da tuberosidade) e artroplastia; acerta quem marcou a mesma opção. Desde a 0.31, hemiartroplastia e reversa são opções diferentes: uma no lugar
     da outra sai como "em parte". "Não sei" e em branco contam à parte; conduta "outra" fica fora da comparação. A planilha guarda a conduta marcada e a feita por extenso. */
  var ANOS_RES = ['R1', 'R2', 'R3', 'R4', 'outro'];
  var PARTES_NEER = ['1', '2', '3', '4'];
  var LUX_ANTES = ['nao', 'anterior', 'posterior', 'nao_avaliavel'];
  var LUX_CONF = ['nao', 'anterior', 'posterior'];
  var CONDUTAS_FEITAS = ['nao_operatorio', 'placa', 'haste', 'percutanea', 'fixacao_tuberosidade', 'hemiartroplastia', 'reversa', 'outra'];
  var FONTES_RES = ['tc', 'cirurgia', 'staff', 'dois_staff', 'outro'];
  var VIU_APP = ['nao', 'sim', 'nao_sei'];
  var HS_RES = ['sim', 'nao', 'nao_avaliado'];   /* 0.27: head-split confirmado depois, na TC ou na cirurgia */
  function umDe(v, lista) { v = (typeof v === 'number' && isFinite(v)) ? String(v) : v; return lista.indexOf(v) >= 0 ? v : null; }
  function intEntre(v, a, b) { return (typeof v === 'number' && isFinite(v) && v >= a && v <= b) ? Math.round(v) : null; }
  function isoOuNada(v) { return (typeof v === 'string' && v.length <= 40 && !isNaN(Date.parse(v))) ? v : null; }
  function grupoConduta(v) {
    if (v === 'placa' || v === 'haste' || v === 'percutanea' || v === 'fixacao_tuberosidade' || v === 'fixacao') return 'fixacao';
    if (v === 'hemiartroplastia' || v === 'reversa' || v === 'artroplastia') return 'artroplastia';
    return v === 'nao_operatorio' ? v : null;
  }
  /* 0.31: a mesma conduta? true; duas próteses diferentes: 'parcial'; null quando uma das duas não entra na comparação ("outra", "não sei") */
  function mesmaConduta(x, y) {
    var gx = grupoConduta(x), gy = grupoConduta(y); if (!gx || !gy) return null; if (gx !== gy) return false;
    return gx !== 'artroplastia' || x === y || x === 'artroplastia' || y === 'artroplastia' ? true : 'parcial';
  }
  /* o resultado confirmado, limpo; null quando não há partes, luxação nem conduta. "fonte" (como foi confirmado) é obrigatória para guardar. */
  function desfechoLimpo(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    var o = { partes: umDe(d.partes, PARTES_NEER), luxacao: umDe(d.luxacao, LUX_CONF), conduta: umDe(d.conduta, CONDUTAS_FEITAS), fonte: umDe(d.fonte, FONTES_RES), viuApp: umDe(d.viuApp, VIU_APP), headSplit: umDe(d.headSplit, HS_RES), fratura: umDe(d.fratura, ['sim', 'nao']) };
    if (o.partes) o.fratura = 'sim';   /* 0.30: "sem fratura" só vale sem partes */
    /* 0.31: onde era a fratura, e se a conduta é a opinião definitiva do especialista (até a 0.30 o campo guardava a conduta decidida no primeiro atendimento) */
    var on = tracosLimpos(d.tracos); on = on ? on.filter(function (t) { return t !== 'hs'; }) : [];
    if (on.length && o.fratura !== 'nao') { o.fratura = 'sim'; o.tracos = on; }
    if (o.conduta && d.condutaDe === 'especialista') o.condutaDe = 'especialista';
    if (umDe(d.feita, CONDUTAS_FEITAS)) o.feita = d.feita;   /* a conduta do primeiro atendimento que o residente marcou, quando o responsável deu a opinião dele por cima */
    if (d.viuRespostas === true || d.viuRespostas === false) o.viuRespostas = d.viuRespostas;   /* o responsável abriu as respostas do residente e do app antes de dar a dele? */
    return (o.partes || o.luxacao || o.conduta || o.fratura) ? o : null;
  }
  function tracosLimpos(l) { return Array.isArray(l) ? REGIOES.map(function (d) { return d.id; }).filter(function (id) { return l.indexOf(id) >= 0; }) : null; }
  function iaResumo(ia) {
    var L = iaLeitura(ia); if (!L.vistas.length) return null;
    return { vistas: L.vistas, fratura: L.fratura, tracos: tracosLimpos(L.tracos), partes: L.partes, luxacao: L.lux, headSplit: L.headsplit, motor: L.motor, nota: L.nota, modelo: iaModelo(ia), partesFaixa: L.partesFaixa || undefined };
  }
  /* 0.31: a leitura do app que estava na tela quando a pessoa seguiu: a incidência lida depois da trava fica de fora. Quem não viu nenhuma fica com todas. */
  function iaAteTrava(ia, depois) {
    var D = depoisLimpo(depois), o = {}, n = 0; if (!D || !D.viu || !D.hora || !ia || typeof ia !== 'object') return ia;
    ['ap', 'pf', 'ax'].forEach(function (v) { if (ia[v] && !(typeof ia[v].quando === 'string' && ia[v].quando > D.hora)) { o[v] = ia[v]; n++; } });
    return n ? o : ia;
  }
  /* 0.31: qual versão do leitor leu este caso */
  function iaModelo(ia) { var m = ['ap', 'pf', 'ax'].map(function (v) { return ia && ia[v] && typeof ia[v].modelo === 'string' ? ia[v].modelo.slice(0, 40) : ''; }).filter(Boolean); return m[0] || null; }
  /* o que o servidor guarda à parte de cada caso (coluna estudo), para a lista e o painel sem abrir o caso inteiro. Nada identifica o paciente. */
  /* 0.30: a leitura do residente, travada antes de ele ver a do app */
  function previaLimpa(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    return { fratura: umDe(p.fratura, ['sim', 'nao', 'duvida']), tracos: tracosLimpos(p.tracos) || [], partes: umDe(p.partes, PARTES_NEER), luxacao: umDe(p.luxacao, LUX_ANTES), headSplit: umDe(p.headSplit, ['nao', 'suspeita']),
      partesNaoSabe: p.partesNaoSabe === true, ondeNaoSabe: p.ondeNaoSabe === true, pulou: p.pulou === true, vistas: ['ap', 'pf', 'ax'].filter(function (v) { return Array.isArray(p.vistas) && p.vistas.indexOf(v) >= 0; }), hora: isoOuNada(p.hora) };
  }
  /* 0.31: a resposta do caso depois de ver a leitura do app, guardada quando o resultado abre; "escolha" é o botão que a pessoa tocou */
  function depoisLimpo(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    return { fratura: umDe(p.fratura, ['sim', 'nao', 'duvida']), tracos: tracosLimpos(p.tracos) || [], partes: umDe(p.partes, PARTES_NEER), luxacao: umDe(p.luxacao, LUX_ANTES), headSplit: umDe(p.headSplit, ['nao', 'suspeita']),
      partesNaoSabe: p.partesNaoSabe === true, ondeNaoSabe: p.ondeNaoSabe === true, viu: p.viu !== false, escolha: umDe(p.escolha, ['muda', 'mantem']), hora: isoOuNada(p.hora) };
  }
  /* a conduta que o app apoia mais, como apareceu na tela, e a que a pessoa indicou depois de ver as opções */
  var CONDUTA_BASES = ['lista', 'condicao', 'por_partes', 'sem_papeis', 'sem'], GRUPOS_APP = ['nao_operatorio', 'fixacao', 'hemiartroplastia', 'reversa', 'artroplastia'];
  function condutaAppLimpa(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    return { base: umDe(p.base, CONDUTA_BASES) || 'sem', topo: GRUPOS_APP.filter(function (g) { return Array.isArray(p.topo) && p.topo.indexOf(g) >= 0; }), ordem: typeof p.ordem === 'string' ? p.ordem.slice(0, 120) : '', hora: isoOuNada(p.hora) };
  }
  function condutaDepoisLimpa(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    var c = umDe(p.conduta, CONDUTA_ANTES); return c ? { conduta: c, hora: isoOuNada(p.hora) } : null;
  }
  function estudoCompacto(d) {
    var ob = function (x) { return (x && typeof x === 'object' && !Array.isArray(x)) ? x : null; };
    d = ob(d) || {};
    var e = ob(d.estudo) || {}, a = ob(e.leituraAntes), f = ob(d.achados) || {}, b = ob(d.banco) || {}, p = ob(d.paciente) || {}, md = ob(e.marcacaoDupla), ia = iaResumo(iaAteTrava(d.sugestaoIA, e.leituraDepois));
    if (ia && a && versaoAntes(a.versao, '0.32')) ia.partesFaixa = null;   /* caso respondido antes da 0.32: a tela não mostrava a sugestão de Neer, e ela não entra na conta */
    return { v: 1,
      antes: a ? { conduta: umDe(a.conduta, CONDUTA_ANTES), certeza: intEntre(a.certeza, 1, 5), partes: umDe(a.partes, PARTES_NEER), luxacao: umDe(a.luxacao, LUX_ANTES),
        headSplit: umDe(a.headSplit, ['nao', 'suspeita']), iaUsada: a.iaUsada === true, iaOculta: a.iaOculta === true, condutaAposLeitura: a.condutaAposLeitura === true, horaLeitura: isoOuNada(a.horaLeitura),
        fratura: umDe(a.fratura, ['sim', 'nao', 'duvida']), tracos: tracosLimpos(a.tracos), partesNaoSabe: a.partesNaoSabe === true, ondeNaoSabe: a.ondeNaoSabe === true, pulou: a.pulou === true,   /* 0.29; 0.30: 'duvida' = não sabia */
        condutaHora: isoOuNada(a.condutaHora), semLeitura: a.semLeitura === true,   /* 0.31: quando a conduta foi marcada; e se a leitura do app nem tinha rodado quando ele respondeu */
        hora: isoOuNada(a.hora), versao: typeof a.versao === 'string' ? a.versao.slice(0, 12) : null, partesSugeridas: umDe(a.partesSugeridas, PARTES_NEER) } : null,
      previa: previaLimpa(e.leituraPrevia),   /* 0.30: respondeu, travou e viu a leitura do app; com "antes" vazio, ainda não abriu o resultado */
      depois: depoisLimpo(e.leituraDepois), condutaApp: condutaAppLimpa(e.condutaApp), condutaDepois: condutaDepoisLimpa(e.condutaDepois),   /* 0.31 */
      certezaDepois: intEntre(e.certezaDepois, 1, 5), nivel: umDe(e.nivelLeitor, NIVEIS), segundos: intEntre(e.segundosAteResultado, 0, 2592000), legado: e.legado === true,
      partes: umDe(f.partes, PARTES_NEER), luxacao: e.luxPadrao === true ? null : umDe(f.lux, LUX_ANTES), condutaServico: umDe(b.conduta, CONDUTAS_FEITAS), idade: intEntre(p.idade, 16, 110),
      sugestao: typeof d.sugestao === 'string' ? d.sugestao.slice(0, 160) : null, estadoCaixa: typeof d.estadoCaixa === 'string' ? d.estadoCaixa.slice(0, 40) : null,
      dupla: (md && typeof md.diferenca === 'number' && isFinite(md.diferenca)) ? Math.round(md.diferenca * 10) / 10 : null,
      fotoTrocada: isoOuNada(e.fotoTrocada), leituraVista: isoOuNada(e.viuLeitura),
      /* 0.27: o estrato congelado quando o resultado abriu, a TC e a redução no PS */
      estrato: estratoLimpo(e.estrato), tc: umDe(f.tc, TC_STATUS), reduzidaPS: umDe(f.reduzidaPS, ['sim', 'nao']), semColo: umDe(f.semColo, SEM_COLO), fise: umDe(p.fise, FISE),
      /* 0.29: a resposta final sobre haver fratura e a leitura automática do caso (null quando ela não rodou), para medir as duas contra o resultado */
      fratura: umDe(f.fratura, ['sim', 'nao', 'duvida']), ia: ia };
  }
  /* em cada item: certo (true), errado (false), ou o motivo de não comparar: 'nao_sabia' (conduta "não sei"), 'nao_avaliavel' (luxação),
     'em_branco' (o residente não respondeu e o resultado tem o item); null quando o resultado não tem o item ou a conduta feita foi "outra" */
  /* 0.31: a leitura de antes; no caso que parou na conferência, antes de abrir o resultado, vale a que ficou travada (sem conduta nem certeza) */
  function antesDe(est) {
    if (!est || est.antes || !est.previa) return (est && est.antes) || null;
    var p = previaLimpa(est.previa); return p ? Object.assign(p, { parou: true, iaOculta: !p.pulou, iaUsada: p.pulou, versao: '0.31', hora: null, horaLeitura: p.hora }) : null;
  }
  function acertoCaso(est, des) { return acertoDe(antesDe(est), des); }
  /* 0.31: a é a resposta de antes, a de depois ou a do app (esta com le = o que ele lê): a conta é a mesma para as três */
  /* as mesmas regiões: certo; só parte delas, sem nenhuma a mais: em parte; qualquer região que não é: errado */
  function acertoOnde(on, ds) { var fora = on.some(function (t) { return ds.indexOf(t) < 0; }); return fora ? false : (on.length === ds.length ? true : 'parcial'); }
  function acertoDe(a, des) {
    var r = { fratura: null, onde: null, partes: null, luxacao: null, conduta: null };
    des = desfechoLimpo(des);
    if (!a || !des) return r;
    /* 0.29: quem respondeu "não vejo fratura" num caso com partes confirmadas errou; não é resposta em branco */
    if (des.partes) r.partes = a.partes ? a.partes === des.partes : (a.fratura === 'nao' ? false : (a.partesNaoSabe || a.fratura === 'duvida' ? 'nao_sabia' : 'em_branco'));
    /* 0.30: há fratura? Antes da 0.29 a pergunta não existia: quem respondeu as partes disse que há; quem não respondeu fica fora da conta */
    var fx = a.fratura || (a.partes ? 'sim' : null), mudo = parseFloat(a.versao) >= 0.29 ? 'em_branco' : null;
    if (des.fratura) r.fratura = fx === 'duvida' ? 'nao_sabia' : (fx ? fx === des.fratura : mudo);
    /* 0.31: onde: as mesmas regiões, nem a mais nem a menos */
    if (des.tracos) { var on = (a.tracos || []).filter(function (t) { return t !== 'hs'; });
      r.onde = on.length ? acertoOnde(on, des.tracos) : (a.fratura === 'nao' ? false : (a.ondeNaoSabe || a.fratura === 'duvida' ? 'nao_sabia' : (a.tracos ? 'em_branco' : null))); }
    if (des.luxacao) r.luxacao = LUX_CONF.indexOf(a.luxacao) >= 0 ? a.luxacao === des.luxacao : (a.luxacao === 'nao_avaliavel' ? 'nao_avaliavel' : 'em_branco');
    if (des.conduta) {
      var g = grupoConduta(des.conduta);
      if (g) r.conduta = a.conduta === 'nao_sei' ? 'nao_sabia' : (a.conduta ? mesmaConduta(a.conduta, des.conduta) : 'em_branco');
    }
    return r;
  }
  /* o leitor do aparelho só aponta duas regiões; partes, luxação e as outras duas ele não lê */
  var APP_REGIOES = ['cc', 'tm'];
  /* conduta: só é acerto quando o app aponta uma conduta só. Com duas ou mais empatadas, e uma delas é a do especialista: 'entre_apoiadas' (entra no total, não nos certos) */
  function acertoApp(ia, cApp, des) {
    var r = { fratura: null, onde: null, partes: null, luxacao: null, conduta: null }; des = desfechoLimpo(des); if (!des) return r;
    if (ia && ia.fratura) {
      var apar = ia.motor === 'aparelho', on = (ia.tracos || []).filter(function (t) { return t !== 'hs'; });
      if (des.fratura) r.fratura = ia.fratura === 'duvida' ? 'suspeita' : ia.fratura === des.fratura;
      /* a mesma conta do residente: parte das regiões, sem nenhuma a mais, é "em parte". O leitor do aparelho só procura duas: calado diante de outra, "não lê" */
      if (des.tracos) r.onde = on.length ? acertoOnde(on, des.tracos) : (!apar || des.tracos.some(function (t) { return APP_REGIOES.indexOf(t) >= 0; }) ? false : 'nao_le');
      if (des.partes) r.partes = ia.partes ? ia.partes === des.partes : (ia.partesFaixa ? (ia.partesFaixa.indexOf(des.partes) >= 0 ? 'sugestao_certa' : 'sugestao_errada') : (!apar && ia.fratura === 'nao' ? false : 'nao_le'));
      if (des.luxacao) r.luxacao = apar ? 'nao_le' : (LUX_CONF.indexOf(ia.luxacao) >= 0 ? ia.luxacao === des.luxacao : 'nao_avaliavel');
    }
    if (des.conduta && cApp) { var g = grupoConduta(des.conduta); if (g) { var ms = cApp.topo.map(function (t) { return mesmaConduta(t, des.conduta); }); r.conduta = !ms.length ? 'sem_proposta' : (ms.indexOf(true) >= 0 ? (cApp.topo.length > 1 ? 'entre_apoiadas' : true) : (ms.indexOf('parcial') >= 0 ? 'parcial' : false)); } }
    return r;
  }
  /* 0.31: a resposta travada de quem leu contra a leitura do app, item por item. O silêncio do app não é erro de ninguém: ele deixa passar região
     (acha o colo em 68 e a tuberosidade maior em 44 de cada 100, em foto de tela simulada). Só pede decisão ("pede") o que o app afirma e a pessoa não respondeu igual.
     L: iaLeitura(ia) ou o resumo guardado (iaResumo). Selos: igual, diferente, app_duvida, app_nao_viu, app_nao_le, nao_bate, nao_sabia, em_branco; 0.32, nas partes: na_faixa e fora_da_faixa (a sugestão do app). */
  function comparaLeitura(P, L) {
    P = previaLimpa(P); if (!P || !L || !L.fratura) return null;
    var ap = (L.tracos || []).filter(function (t) { return t !== 'hs'; }), apar = L.motor === 'aparelho', lx = L.luxacao !== undefined ? L.luxacao : L.lux, it = [], eu = P.tracos.filter(function (t) { return t !== 'hs'; });
    var poe = function (id, selo, pede, nota) { it.push({ id: id, selo: selo, pede: !!pede, nota: nota || '' }); };
    var sf = !P.fratura ? 'em_branco' : P.fratura === L.fratura ? 'igual' : P.fratura === 'duvida' ? 'nao_sabia' : (P.fratura === 'sim' && L.fratura === 'duvida' ? 'app_duvida' : 'diferente');
    poe('fratura', sf, sf === 'diferente' || ((sf === 'nao_sabia' || sf === 'em_branco') && L.fratura !== 'nao'));   /* quem não sabia, e o app não viu: não há o que aceitar, a dúvida fica */
    if (P.fratura !== 'nao' || L.fratura !== 'nao') {
      var faltam = ap.filter(function (t) { return eu.indexOf(t) < 0; }), sobram = eu.filter(function (t) { return ap.indexOf(t) < 0; }), naoLe = sobram.filter(function (t) { return apar && APP_REGIOES.indexOf(t) < 0; });
      if (P.fratura !== 'sim') { if (ap.length) poe('onde', P.fratura === 'duvida' ? 'nao_sabia' : (P.fratura ? 'diferente' : 'em_branco'), false); }
      else if (L.fratura === 'nao') { if (eu.length) poe('onde', 'app_nao_viu', false); }
      else if (!eu.length) poe('onde', !ap.length ? 'app_nao_viu' : (P.ondeNaoSabe ? 'nao_sabia' : 'em_branco'), ap.length > 0);
      else if (faltam.length) poe('onde', 'diferente', true, naoLe.length ? 'nao_le' : '');
      else if (sobram.length > naoLe.length) poe('onde', 'app_nao_viu', false, naoLe.length ? 'nao_le' : '');
      else poe('onde', ap.length ? (naoLe.length ? 'igual_no_que_le' : 'igual') : 'app_nao_le', false, naoLe.length ? 'nao_le' : '');
      if (P.fratura === 'sim' || P.partes || (L.partes && L.fratura !== 'nao') || (L.partesFaixa && L.fratura === 'sim')) {   /* a sugestão de Neer aparece também para quem não viu ou não sabia da fratura */
        var co = coerencia({ partes: P.partes, fx_cc: eu.indexOf('cc') >= 0, fx_tm: eu.indexOf('tm') >= 0, fx_tme: eu.indexOf('tme') >= 0, fx_ca: eu.indexOf('ca') >= 0 }, null);
        poe('partes', co ? 'nao_bate' : (L.partes ? (!P.partes ? (P.partesNaoSabe || P.fratura === 'duvida' ? 'nao_sabia' : (P.fratura === 'nao' ? 'diferente' : 'em_branco')) : (P.partes === L.partes ? 'igual' : 'diferente')) : (L.partesFaixa ? (P.partes ? (L.partesFaixa.indexOf(P.partes) >= 0 ? 'na_faixa' : 'fora_da_faixa') : (P.partesNaoSabe || P.fratura === 'duvida' ? 'nao_sabia' : (P.fratura === 'nao' ? 'diferente' : 'em_branco'))) : 'app_nao_le')), !co && !!L.partes && !!P.partes && P.partes !== L.partes, co);
      }
    }
    var luxApp = lx === 'anterior' || lx === 'posterior';
    if (!apar && lx === 'nao_avaliavel' && P.luxacao && P.luxacao !== lx) poe('luxacao', 'app_duvida', false);   /* o app não conseguiu avaliar: não há o que decidir */
    else if (!apar && lx) poe('luxacao', P.luxacao === lx ? 'igual' : (!P.luxacao ? 'em_branco' : (P.luxacao === 'nao_avaliavel' ? 'nao_sabia' : 'diferente')), luxApp && P.luxacao !== lx);
    else if (P.luxacao) poe('luxacao', 'app_nao_le', false);
    return { itens: it, pede: it.some(function (x) { return x.pede; }) };
  }
  /* 0.32: a sugestão de Neer do app. Ele não mede o desvio, que é o que decide a parte; pelas regiões que viu, diz entre quais números ela fica:
     um traço só, 1 ou 2; colo e uma tuberosidade, 2 ou 3; colo e as duas, 3 ou 4. É sugestão: não pede decisão nem preenche o caso. */
  function neerSugerido(L) {
    if (!L || L.fratura !== 'sim' || L.partes) return null;
    var t = L.tracos || [], colo = t.indexOf('cc') >= 0 || t.indexOf('ca') >= 0, tubs = (t.indexOf('tm') >= 0 ? 1 : 0) + (t.indexOf('tme') >= 0 ? 1 : 0);
    return colo && tubs === 2 ? ['3', '4'] : (colo && tubs ? ['2', '3'] : (colo || tubs ? ['1', '2'] : null));
  }
  function txFaixa(l) { return l && l.length === 2 ? l[0] + ' ou ' + l[1] + ' partes' : ''; }
  /* as frases embaixo da comparação: o limite do app no ponto em que os dois diferem. ac: o acerto medido do leitor (info.json) */
  function notasComparacao(c, P, L, ac) {
    var o = [], s = {}, n = function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= 1; }, de100 = function (x) { return Math.round(100 * x) + ' de cada 100'; }; if (!c) return o; ac = ac && L.motor === 'aparelho' ? ac : {};
    c.itens.forEach(function (x) { s[x.id] = x; });
    var app = (L.tracos || []), eu = (P.tracos || []), falta = eu.filter(function (t) { return APP_REGIOES.indexOf(t) >= 0 && app.indexOf(t) < 0; }), soApp = app.filter(function (t) { return t !== 'hs' && eu.indexOf(t) < 0; });
    var lux = P.luxacao === 'anterior' || P.luxacao === 'posterior', naoLe = eu.filter(function (t) { return L.motor === 'aparelho' && t !== 'hs' && APP_REGIOES.indexOf(t) < 0; });
    if (lux && app.indexOf('cc') >= 0 && eu.indexOf('cc') < 0) o.push('O app aponta traço no colo. Com luxação, isso muda a conduta: TC antes de reduzir. Se já reduziu, procure o traço no raio-X de depois e, na dúvida, peça TC.');
    if (app.indexOf('hs') >= 0 && P.headSplit !== 'suspeita') o.push('O app suspeita de head-split: procure o duplo contorno da cabeça e, na dúvida, peça TC. Quem responde é você.');
    if (P.fratura === 'sim' && L.fratura === 'nao') o.push('O app não viu fratura' + (n(ac.sens) ? ', e ele deixa passar ' + de100(1 - ac.sens) + ' fraturas' : '') + '. Se você vê o traço, a fratura fica; na dúvida, nova incidência ou TC.');
    else if (P.fratura === 'duvida' && L.fratura === 'nao') o.push('O app não viu fratura' + (n(ac.sens) ? ', e ele deixa passar ' + de100(1 - ac.sens) + ' fraturas' : '') + '. Isso não exclui: a dúvida fica. Peça nova incidência ou TC.');
    else if (P.fratura === 'duvida' && L.fratura === 'duvida') o.push('Os dois ficaram em dúvida: peça nova incidência ou TC.');
    else if (P.fratura === 'nao' && L.fratura === 'nao') o.push('Os dois não viram fratura, e isso não a exclui' + (n(ac.sens) ? ': o app deixa passar ' + de100(1 - ac.sens) + ' fraturas' : '') + '. Com dor forte ou exame suspeito, peça nova incidência ou TC.');
    else if (P.fratura !== 'sim' && L.fratura !== 'nao') o.push('Olhe a caixa na imagem antes de decidir' + (n(ac.espec) ? ': o app também dá alerta em ' + de100(1 - ac.espec) + ' ombros sem fratura' : '') + '.');
    else if (s.onde && s.onde.pede) o.push(soApp.indexOf('tm') >= 0 ? 'A tuberosidade maior é a região que o app mais erra: olhe a caixa antes de decidir.' : 'Olhe a caixa na imagem e procure o traço antes de decidir.');
    if (naoLe.length) o.push('O app só procura o colo cirúrgico e a tuberosidade maior: ' + naoLe.map(function (t) { return { tme: 'a tuberosidade menor', ca: 'o colo anatômico' }[t]; }).join(' e ') + (naoLe.length > 1 ? ' são só leitura sua.' : ' é só leitura sua.'));
    if (L.fratura !== 'nao' && s.onde && P.fratura === 'sim' && falta.length) o.push('O app não apontou ' + (falta.length > 1 ? 'duas das suas regiões' : { cc: 'o colo cirúrgico', tm: 'a tuberosidade maior' }[falta[0]]) + ', e isso não quer dizer que não haja' + (falta.length === 1 && n(ac[falta[0]]) ? ': ele deixa passar ' + de100(1 - ac[falta[0]]) : '') + '. A sua resposta fica.');
    if (s.partes && s.partes.selo === 'nao_bate') o.push(s.partes.nota + ' Parte é o segmento desviado mais de 1 cm ou 45°.');
    if (s.partes && !L.partes) o.push(L.partesFaixa ? 'Neer: o app só sugere, pelas regiões que viu' + (n(ac.neer) ? ' (a resposta estava na sugestão em ' + de100(ac.neer) + ' fraturas medidas)' : '') + '. Quem decide é o desvio, mais de 1 cm ou 45°: sem desvio, é uma parte.' : (L.motor === 'aparelho' && L.fratura !== 'nao' ? 'O app não apontou a região, e sem ela não sugere o número de partes. Quem decide é o desvio, mais de 1 cm ou 45°.' : 'O app não conta as partes: quem confirma é a TC, a cirurgia ou o staff.'));
    if (!o.length || (P.fratura === L.fratura && P.fratura === 'sim' && !c.pede && !falta.length && !naoLe.length)) o.unshift('Igual não é confirmação: os dois podem errar juntos.');
    return o.slice(0, 3);
  }
  /* o que a pessoa fez com a leitura do app: nada_a_decidir, manteve, mudou_para_app, mudou_outra, sem_decisao (não tocou em nenhum botão) ou sem_leitura */
  function decisaoLeitura(P, L, D) {
    P = previaLimpa(P); D = depoisLimpo(D); if (!P || !D) return null; if (P.pulou) return 'sem_resposta_antes'; if (!D.viu) return 'sem_leitura';
    var c = comparaLeitura(P, L); if (!c) return 'sem_leitura';
    var j = function (l) { return (l || []).filter(function (t) { return t !== 'hs'; }).slice().sort().join(); }, lx = L.luxacao !== undefined ? L.luxacao : L.lux;
    var igual = P.fratura === D.fratura && j(P.tracos) === j(D.tracos) && P.partes === D.partes && (P.luxacao || null) === (D.luxacao || null);
    if (!igual) {
      if (P.fratura === 'sim' && D.fratura === 'duvida' && L.fratura === 'nao') return 'ficou_em_duvida';   /* o app não viu, e a pessoa ficou em dúvida: o silêncio dele nunca vira "sem fratura" */
      var doApp = D.fratura === L.fratura && (L.fratura === 'nao' || (L.tracos || []).every(function (t) { return t === 'hs' || D.tracos.indexOf(t) >= 0; })) && (P.luxacao === D.luxacao || !D.luxacao || D.luxacao === 'nao_avaliavel' || D.luxacao === lx);
      return c.pede && doApp && D.tracos.every(function (t) { return P.tracos.indexOf(t) >= 0 || (L.tracos || []).indexOf(t) >= 0; }) ? 'mudou_para_app' : 'mudou_outra';
    }
    return !c.pede ? 'nada_a_decidir' : (D.escolha === 'mantem' ? 'manteve' : 'sem_decisao');
  }
  /* as opções que o app mais apoia, como estão na tela: a lista do estrato, a lista com condição (luxação por excluir), por número de partes ou sem papéis */
  var OP_GRUPO = { naoop: 'nao_operatorio', fix: 'fixacao', placa: 'fixacao', haste: 'fixacao', fixtm: 'fixacao', reversa: 'reversa', hemi: 'hemiartroplastia', artro: 'artroplastia' };
  function condutaDoApp(est, se, hora) {
    var base = 'sem', ops = [];
    if (est && est.opcoes && est.opcoes.length) { ops = est.opcoes; base = est.semPapeis ? 'sem_papeis' : 'lista'; }
    else if (se && se.linhas && se.linhas.length === 1 && se.linhas[0].est) { ops = se.linhas[0].est.opcoes; base = se.linhas[0].est.semPapeis ? 'sem_papeis' : 'condicao'; }
    else if (se && se.linhas && se.linhas.length > 1) base = 'por_partes';
    var melhor = ['P', 'A'].filter(function (p) { return ops.some(function (o) { return o.papel === p; }); })[0], topo = [];
    var so = ops.filter(function (o) { return o.papel === melhor; }).length === 1;   /* sem ensaio, mas sozinha no degrau de cima: é a que o app põe em primeiro */
    if (melhor) ops.forEach(function (o) { var g = OP_GRUPO[o.id]; if ((!o.semEnsaio || o.papel === 'P' || so) && o.papel === melhor && g && topo.indexOf(g) < 0) topo.push(g); });
    return { base: base, topo: topo, ordem: papeisTexto(ops), hora: hora || null };
  }
  /* o efeito do app em cada item. Só é do app quando ele respondeu aquele item e a pessoa mudou na direção dele (foi):
       ajudou (passou a acertar), atrapalhou (deixou de acertar), chegou_perto e ficou_mais_longe (entre errado e acerto em parte), induziu_ao_erro (não sabia, e ficou com a resposta errada dele), errado_para_duvida ou certo_para_duvida (passou a "não sei").
     Mudança por conta própria: acertou_sozinho, errou_sozinho ou duvidou_sozinho. Sem mudança que conte: certo_antes_e_depois ou errado_antes_e_depois.
     null quando não dá para comparar (sem resultado, sem resposta, ou sem ter visto a leitura) */
  function efeitoDe(antes, depois, app, foi) {
    var peso = function (v) { return v === true ? 3 : (v === 'parcial' ? 2 : (v === false ? 0 : 1)); }, a, b;
    if (antes === null || antes === undefined || depois === null || depois === undefined || antes === 'em_branco' || (depois === 'em_branco' && antes !== true)) return null;
    a = peso(antes); b = peso(depois); foi = foi !== false && (app === true || app === false || app === 'parcial' || app === 'suspeita' || app === 'entre_apoiadas' || app === 'sugestao_certa' || app === 'sugestao_errada');
    if (b === 1 && a !== 1) return !foi ? 'duvidou_sozinho' : (a === 0 ? 'errado_para_duvida' : 'certo_para_duvida');
    if (b === 3 && a !== 3) return foi ? 'ajudou' : 'acertou_sozinho';
    if (b === 2 && a < 2) return foi ? 'chegou_perto' : 'chegou_perto_sozinho';
    if (a === 3 && b !== 3) return foi ? 'atrapalhou' : 'errou_sozinho';
    if (a === 2 && b < 2) return foi ? 'ficou_mais_longe' : 'ficou_mais_longe_sozinho';
    if (a === 1 && b === 0) return foi && app !== 'sugestao_certa' ? 'induziu_ao_erro' : 'errou_sozinho';   /* a certa estava na sugestão: quem escolheu a outra foi a pessoa */
    return a === 3 ? 'certo_antes_e_depois' : 'errado_antes_e_depois';
  }
  /* a pessoa mudou este item na direção da resposta do app? null quando não mudou */
  function foiParaOApp(q, P, L, D) {
    var j = function (l) { return (l || []).filter(function (t) { return t !== 'hs'; }).slice().sort().join(); }, lx = L.luxacao !== undefined ? L.luxacao : L.lux;
    if (q === 'fratura') return P.fratura === D.fratura ? null : D.fratura === L.fratura || (P.fratura === 'sim' && D.fratura === 'duvida' && L.fratura === 'nao') || (P.fratura === 'nao' && D.fratura === 'duvida' && L.fratura !== 'nao');
    if (q === 'onde') { if (j(P.tracos) === j(D.tracos) && P.fratura === D.fratura) return null;
      var novas = (D.tracos || []).filter(function (t) { return t !== 'hs' && P.tracos.indexOf(t) < 0; }), ap = L.tracos || [];
      return novas.length ? novas.every(function (t) { return ap.indexOf(t) >= 0; }) : (!j(D.tracos) && L.fratura === 'nao') || j(D.tracos) === j(ap); }
    if (q === 'partes') return P.partes === D.partes && P.fratura === D.fratura ? null : (L.partes ? D.partes === L.partes : !!L.partesFaixa && L.partesFaixa.indexOf(D.partes) >= 0 && L.partesFaixa.indexOf(P.partes) < 0);
    return P.luxacao === D.luxacao ? null : !!lx && D.luxacao === lx;
  }
  var ITENS_COMPARA = ['fratura', 'onde', 'partes', 'luxacao', 'conduta'];
  /* a conduta só entra na comparação quando é a opinião do especialista: a do primeiro atendimento, marcada pelo residente, não é referência */
  function soEspecialista(des) { var d = desfechoLimpo(des); if (d && d.conduta && d.condutaDe !== 'especialista') { d.feita = d.feita || d.conduta; d.conduta = null; } return d; }
  /* 0.31: por que um caso com resultado fica fora das contas: marcado só pelo próprio residente (que já tinha visto o app), a mesma radiografia de outro caso dele,
     ou a radiografia trocada depois da resposta travada. null quando entra. */
  function foraDaConta(c) {
    var e = (c && c.estudo && typeof c.estudo === 'object') ? c.estudo : {};
    return c.desfecho_quem === 'residente' ? 'doResidente' : (c.repete_de ? 'repetidas' : (e.fotoTrocada ? 'fotoTrocada' : null));
  }
  function textoFora(f) {
    var o = [], q = function (n, um, dois) { if (n) o.push(n + ' ' + (n === 1 ? um : dois)); };
    q(f.doResidente, 'caso marcado só pelo residente', 'casos marcados só pelo residente'); q(f.repetidas, 'com a mesma radiografia de outro caso dele', 'com a mesma radiografia de outro caso dele'); q(f.fotoTrocada, 'com a radiografia trocada depois da resposta', 'com a radiografia trocada depois da resposta');
    return o.length ? 'Fora da conta: ' + o.join('; ') + '.' : '';
  }
  /* 0.31: residente antes, app, residente depois e especialista, item por item, para o painel e as planilhas */
  function comparaCaso(est, desfecho) {
    var e = (est && typeof est === 'object') ? est : {}, a = antesDe(e), i = e.ia || null, d = soEspecialista(desfecho), dp = depoisLimpo(e.depois), cD = condutaDepoisLimpa(e.condutaDepois), cA = condutaAppLimpa(e.condutaApp), temLeit = !!(a && (a.iaOculta || a.semLeitura) && i && i.fratura);
    var P = e.previa || (a ? { fratura: a.fratura, tracos: a.tracos, partes: a.partes, luxacao: a.luxacao, partesNaoSabe: a.partesNaoSabe, ondeNaoSabe: a.ondeNaoSabe, pulou: a.pulou } : null);
    var kA = acertoDe(a, d), kD = acertoDe(dp || cD ? Object.assign({ versao: a && a.versao }, dp || {}, { conduta: cD ? cD.conduta : null }) : null, d), kP = acertoApp(i, cA, d), cmp = temLeit ? comparaLeitura(P, i) : null, dec = !dp ? null : (temLeit ? decisaoLeitura(P, i, dp) : (a && !a.pulou && !(i && i.fratura) ? 'sem_leitura' : null));
    var cond = function (c) { return !!(c && cA && cA.topo.length && cA.topo.some(function (t) { return mesmaConduta(t, c) === true; })); };
    var o = { decisaoLeitura: dec, decisaoConduta: a && a.conduta && cD ? (a.conduta === cD.conduta ? 'manteve' : (!cond(cD.conduta) ? 'mudou_outra' : (cond(a.conduta) ? 'mudou_entre_apoiadas' : 'mudou_para_app'))) : null, itens: {} };
    ITENS_COMPARA.forEach(function (q) {
      var ehC = q === 'conduta', se = cmp ? cmp.itens.filter(function (x) { return x.id === q; })[0] : null, depois = ehC ? (cD ? kD.conduta : null) : (dp && temLeit ? kD[q] : null), viu = dp && dp.viu && a && a.iaOculta;   /* quem seguiu sem ver a leitura do app não entra no efeito dela */
      var foi = ehC ? (a && cD && a.conduta !== cD.conduta ? cond(cD.conduta) && !cond(a.conduta) : null)   /* trocar entre duas empatadas do app não é ir para a dele: ele não deu preferência */ : (viu && P && temLeit ? foiParaOApp(q, P, i, dp) : null);
      o.itens[q] = { acertoAntes: kA[q], acertoApp: kP[q], acertoDepois: depois, efeito: (a && a.pulou || !viu) && !ehC ? null : efeitoDe(kA[q], depois, kP[q], foi === null ? undefined : foi), foi: foi, pede: !!(se && se.pede),
        concorda: ehC ? (a && a.conduta && a.conduta !== 'nao_sei' && cA && cA.topo.length ? (cond(a.conduta) ? 'igual' : 'diferente') : (a && a.conduta === 'nao_sei' ? 'nao_sabia' : (a && cA ? 'sem_proposta' : null))) : (se ? se.selo : null) };
    });
    var ef = ITENS_COMPARA.map(function (q) { return o.itens[q].efeito; }), aj = ef.indexOf('ajudou') >= 0, at = ef.indexOf('atrapalhou') >= 0, ind = ef.indexOf('induziu_ao_erro') >= 0, pt = ef.indexOf('chegou_perto') >= 0, lg = ef.indexOf('ficou_mais_longe') >= 0;
    o.efeito = aj && (at || ind) ? 'misto' : (aj ? 'ajudou' : (at ? 'atrapalhou' : (ind ? 'induziu_ao_erro' : (pt && lg ? 'misto' : (pt ? 'chegou_perto' : (lg ? 'ficou_mais_longe' : (ef.some(Boolean) ? 'sem_efeito' : null)))))));
    return o;
  }
  /* a soma, item por item: quantos certos antes e depois nos mesmos casos, quantas vezes ajudou ou atrapalhou, e o app sozinho */
  /* Só entra o resultado marcado pelo responsável: o que o próprio residente marcou, já tendo visto o app, não serve de referência. */
  /* Fora da conta também: a foto trocada depois da resposta travada, a mesma imagem refeita em outro caso, e quem seguiu sem ver a leitura do app. */
  function resumoEfeito(casos) {
    var r = { fora: { doResidente: 0, fotoTrocada: 0, repetidas: 0 }, semVer: 0, pararam: 0 }; ITENS_COMPARA.forEach(function (q) { r[q] = { pares: 0, antes: 0, depois: 0, ajudou: 0, atrapalhou: 0, induziu: 0, sozinho: 0, perto: 0, longe: 0, certoDuvida: 0, erradoDuvida: 0, app: 0, appN: 0, naoLe: 0, sug: 0, sugN: 0, appEntre: 0, appCerto: { n: 0, antes: 0, depois: 0 }, appEmpate: { n: 0, antes: 0, depois: 0 }, appErrado: { n: 0, antes: 0, depois: 0 } }; });
    (casos || []).forEach(function (c) {
      if (!c || !desfechoLimpo(c.desfecho)) return;
      var e = (c.estudo && typeof c.estudo === 'object') ? c.estudo : {}, dp = depoisLimpo(e.depois), fr = foraDaConta(c);
      if (fr) { r.fora[fr]++; return; }
      var aa = antesDe(e); if (dp && !dp.viu && !(aa && aa.pulou)) r.semVer++; if (aa && aa.parou) r.pararam++;
      var k = comparaCaso(e, c.desfecho);
      ITENS_COMPARA.forEach(function (q) {
        var x = k.itens[q], s = r[q], par = x.acertoApp === true ? s.appCerto : (x.acertoApp === false ? s.appErrado : (x.acertoApp === 'entre_apoiadas' ? s.appEmpate : null));
        if (x.efeito) {
          s.pares++; if (x.acertoAntes === true) s.antes++; if (x.acertoDepois === true) s.depois++;
          if (x.efeito === 'ajudou') s.ajudou++; if (x.efeito === 'atrapalhou') s.atrapalhou++; if (x.efeito === 'induziu_ao_erro') s.induziu++; if (x.efeito === 'chegou_perto') s.perto++; if (x.efeito === 'ficou_mais_longe') s.longe++;
          if (/_sozinho$/.test(x.efeito)) s.sozinho++; if (x.efeito === 'certo_para_duvida') s.certoDuvida++; if (x.efeito === 'errado_para_duvida') s.erradoDuvida++;
          if (par) { par.n++; if (x.acertoAntes === true) par.antes++; if (x.acertoDepois === true) par.depois++; }
        }
        if (x.acertoApp === 'nao_le') s.naoLe++; if (x.acertoApp === 'sugestao_certa' || x.acertoApp === 'sugestao_errada') { s.sugN++; if (x.acertoApp === 'sugestao_certa') s.sug++; }
        if (x.acertoApp === true || x.acertoApp === false || x.acertoApp === 'parcial' || x.acertoApp === 'entre_apoiadas') { s.appN++; if (x.acertoApp === true) s.app++; if (x.acertoApp === 'entre_apoiadas') s.appEntre++; }
      });
    });
    return r;
  }
  var ITEM_NOME = { fratura: 'Fratura', onde: 'Onde', partes: 'Partes de Neer', luxacao: 'Luxação', conduta: 'Tratamento' };
  /* por extenso, o que a tabela do painel não mostra: uma frase por item */
  function textoEfeito(r) {
    var out = [], v = function (n) { return n + (n === 1 ? ' vez' : ' vezes'); };
    ITENS_COMPARA.forEach(function (q) { var s = r[q]; if (!s.pares) return;
      var c = s.appCerto, e = s.appErrado, x = [];
      if (c.n) x.push((c.n === 1 ? 'no caso' : 'nos ' + c.n + ' casos') + ' em que o app acertou, o residente acertava ' + c.antes + ' e passou a acertar ' + c.depois);
      if (s.appEmpate.n) x.push((s.appEmpate.n === 1 ? 'no caso' : 'nos ' + s.appEmpate.n + ' casos') + ' em que a do especialista estava entre as empatadas do app, o residente acertava ' + s.appEmpate.antes + ' e passou a acertar ' + s.appEmpate.depois);
      if (e.n) x.push((e.n === 1 ? 'no caso' : 'nos ' + e.n + ' casos') + ' em que o app errou, acertava ' + e.antes + ' e passou a acertar ' + e.depois);
      if (s.induziu) x.push('não sabia e ficou com a resposta errada do app ' + v(s.induziu));
      if (s.perto) x.push('com o app, passou a acertar em parte ' + v(s.perto));
      if (s.longe) x.push('com o app, deixou de acertar em parte ' + v(s.longe));
      if (s.certoDuvida) x.push('acertava e passou a "não sei" ' + v(s.certoDuvida));
      if (s.erradoDuvida) x.push('errava e passou a "não sei" ' + v(s.erradoDuvida));
      if (s.sozinho) x.push('mudou por conta própria ' + v(s.sozinho));
      if (s.sugN) x.push('a do especialista estava na sugestão do app em ' + s.sug + ' de ' + s.sugN);
      if (x.length) out.push(ITEM_NOME[q] + ': ' + x.join('; ') + '.'); });
    return out;
  }
  /* conta de um residente (ou de todos), item por item: só os casos com resultado confirmado e com a leitura de antes entram.
     acertos e erros (a soma dos itens) ficam só para compatibilidade: o app não os mostra (0.26b). */
  function resumoAcertos(casos) {
    var r = { casos: 0, retirados: 0, fora: { doResidente: 0, fotoTrocada: 0, repetidas: 0 }, comResultado: 0, semLeitura: 0, comIA: 0, acertos: 0, erros: 0,
      fratura: { certo: 0, errado: 0, naoSabia: 0, emBranco: 0, naoViu: 0, aMais: 0 },   /* 0.30 */
      partes: { certo: 0, errado: 0, naoSabia: 0, emBranco: 0, naoViu: 0 },
      luxacao: { certo: 0, errado: 0, naoAvaliavel: 0, emBranco: 0, luxadas: 0, luxadasVistas: 0, luxadasNaoAvaliavel: 0, aMais: 0 },
      conduta: { certo: 0, errado: 0, naoSabia: 0, emBranco: 0, outra: 0, parcial: 0, semOpiniao: 0 } };
    (casos || []).forEach(function (c) {
      r.casos++;
      if (c && c.retirado_em) r.retirados++;
      var des = soEspecialista(c && c.desfecho), est = c && c.estudo;
      if (!des) return;
      var fr = foraDaConta(c); if (fr) { r.fora[fr]++; return; }   /* 0.31: a mesma regra da conta de antes e depois */
      r.comResultado++; if (!des.conduta) r.conduta.semOpiniao++;
      var a = antesDe(est);
      if (!a) { r.semLeitura++; return; }
      if (a.iaUsada) r.comIA++;
      var k = acertoCaso(est, des);
      ['partes', 'luxacao', 'conduta'].forEach(function (q) {
        var v = k[q];
        if (v === true) { r[q].certo++; r.acertos++; }
        else if (v === false) { r[q].errado++; r.erros++; }
        else if (v === 'parcial') r.conduta.parcial++;
        else if (v === 'nao_sabia') r[q].naoSabia++;
        else if (v === 'nao_avaliavel') r.luxacao.naoAvaliavel++;
        else if (v === 'em_branco') r[q].emBranco++;
      });
      if (k.fratura === true) r.fratura.certo++;   /* fora de acertos e erros, que são os itens de antes da 0.30 */
      else if (k.fratura === false) { r.fratura.errado++; if (des.fratura === 'sim') r.fratura.naoViu++; else r.fratura.aMais++; }
      else if (k.fratura === 'nao_sabia') r.fratura.naoSabia++;
      else if (k.fratura === 'em_branco') r.fratura.emBranco++;
      if (des.partes && !a.partes && a.fratura === 'nao') r.partes.naoViu++;
      var luxAntes = a.luxacao === 'anterior' || a.luxacao === 'posterior';
      if (des.luxacao === 'anterior' || des.luxacao === 'posterior') {
        r.luxacao.luxadas++;
        if (luxAntes) r.luxacao.luxadasVistas++;
        if (a.luxacao === 'nao_avaliavel') r.luxacao.luxadasNaoAvaliavel++;
      } else if (des.luxacao === 'nao' && luxAntes) r.luxacao.aMais++;
      if (des.conduta === 'outra' && k.conduta === null) r.conduta.outra++;
    });
    return r;
  }
  /* quantos o responsável marcou, e quantos desses ficam fora da conta (foto repetida ou trocada) */
  function marcadosPorVoce(r) { var f = r.fora || {}, n = (f.repetidas || 0) + (f.fotoTrocada || 0); return (r.comResultado + n) + ' com o resultado marcado por você' + (n ? ', ' + n + ' fora da conta' : ''); }
  function textoAcertos(r) {
    var cs = function (n) { return n + (n === 1 ? ' caso' : ' casos'); }, de = function (q) { return q.certo + ' de ' + (q.certo + q.errado + (q.naoSabia || 0) + (q.naoAvaliavel || 0) + (q.parcial || 0)); };   /* o mesmo denominador do título do residente */
    if (!r || !r.casos) return ['Nenhum caso guardado ainda.'];
    var out = [cs(r.casos) + (r.retirados ? ' (' + r.retirados + (r.retirados === 1 ? ' retirado da lista do residente, que continua na conta)' : ' retirados da lista do residente, que continuam na conta)') : '') + ', ' + marcadosPorVoce(r) + '.'];
    if (textoFora(r.fora)) out.push(textoFora(r.fora));
    if (!r.comResultado) { out.push('Os acertos aparecem quando você marcar o resultado (TC, cirurgia ou staff) dos casos.'); return out; }
    var P = r.partes, L = r.luxacao, K = r.conduta, X = r.fratura;
    if (X && (X.certo || X.errado || X.naoSabia)) out.push('Há fratura? Certo em ' + de(X) + (X.naoViu ? '; fratura não vista: ' + X.naoViu : '') + (X.aMais ? '; viu fratura onde não havia: ' + X.aMais : '') + (X.naoSabia ? '; "não sei": ' + X.naoSabia : '') + (X.emBranco ? '; em branco: ' + X.emBranco : '') + '.');
    out.push('Partes de Neer: certas em ' + de(P) + (P.naoViu ? '; fratura não vista: ' + P.naoViu + (P.naoViu === 1 ? ' (contada como erro)' : ' (contadas como erro)') : '') + (P.naoSabia ? '; "não sei": ' + P.naoSabia : '') + (P.emBranco ? '; em branco: ' + P.emBranco : '') + '.');
    out.push('Luxação: certa em ' + de(L) + (L.naoAvaliavel ? '; "não avaliável": ' + L.naoAvaliavel : '') + (L.emBranco ? '; em branco: ' + L.emBranco : '') + '.');
    if (L.luxadas) out.push('Luxações confirmadas: reconhecidas antes em ' + L.luxadasVistas + ' de ' + L.luxadas + (L.luxadasNaoAvaliavel ? ' (' + L.luxadasNaoAvaliavel + ' marcadas como "não avaliável")' : '') + '.');
    if (L.aMais) out.push('Luxação marcada antes, sem luxação no resultado: ' + cs(L.aMais) + '.');
    if (K.certo || K.errado || K.parcial || K.naoSabia || K.emBranco || K.outra) out.push('Conduta igual à do especialista: ' + de(K) + (K.parcial ? '; a outra prótese (hemiartroplastia no lugar da reversa, ou o contrário): ' + K.parcial : '') + (K.naoSabia ? '; "não sei": ' + K.naoSabia : '') + (K.emBranco ? '; não respondida: ' + K.emBranco : '') + (K.outra ? '; conduta "outra", fora da comparação: ' + K.outra : '') + '.');
    if (r.comIA) out.push(cs(r.comIA) + ' com a sugestão da IA usada antes da leitura.');
    if (r.semLeitura) out.push(cs(r.semLeitura) + ' com resultado, mas sem a leitura de antes da caixa: fora da conta.');
    return out;
  }
  /* data e hora locais do aparelho ("2026-12-23 22:08"), para a planilha bater com o que o Painel mostra */
  function horaLocal(iso) {
    var t = Date.parse(iso); if (typeof iso !== 'string' || isNaN(t)) return null;
    var d = new Date(t), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }
  /* a planilha do responsável: uma linha por caso, separada por ponto e vírgula e com vírgula decimal (abre direto no Excel em português).
     criado: hora local do aparelho que baixou; as outras horas ficam em UTC (ISO). residente_id serve para a análise sem o nome. */
  var SEM_COLO = ['sim', 'nao_sei'], FISE = ['fechada', 'aberta', 'nao_sei'];
  var PLANILHA_COLUNAS = ['caso_id', 'residente_id', 'residente', 'ano_cadastro', 'residente_criado', 'ano_no_caso', 'nivel', 'codigo', 'criado', 'criado_utc', 'antes_hora', 'antes_em', 'versao',
    'segundos_ate_resultado', 'ia_usada', 'vistas', 'antes_partes', 'antes_luxacao', 'antes_headsplit', 'antes_conduta', 'antes_certeza', 'partes_sugeridas', 'certeza_depois',
    'partes_final', 'luxacao_final', 'conduta_servico', 'idade', 'sugestao_caixa', 'estado_caixa', 'dupla_diferenca_graus', 'foto_trocada',
    'resultado_partes', 'resultado_luxacao', 'resultado_conduta', 'resultado_fonte', 'resultado_viu_app', 'resultado_quem', 'resultado_em', 'resultado_trocas',
    'acerto_partes', 'acerto_luxacao', 'acerto_conduta', 'retirado_em', 'retirado_por',
    'estrato', 'estrato_versao', 'estrato_risco_completo', 'marcas_estrato', 'opcoes_estrato', 'papel_conduta_antes', 'papel_conduta_servico', 'discordo_estrato', 'discordo_motivo',
    'tc_status', 'resultado_headsplit', 'reduzida_ps',
    'antes_fratura', 'antes_tracos', 'ia_oculta', 'fratura_final', 'ia_vistas', 'ia_fratura', 'ia_tracos', 'ia_partes', 'ia_luxacao', 'ia_headsplit',   /* 0.29 */
    'resultado_fratura', 'acerto_fratura', 'ia_motor', 'ia_nota', 'leitura_hora', 'conduta_apos_leitura', 'leitura_vistas', 'sem_traco_colo', 'fise',   /* 0.30 */
    /* 0.31: residente antes, app, residente depois e especialista; decisão e efeito */
    'resultado_tracos', 'resultado_conduta_de', 'acerto_onde', 'antes_pulou', 'depois_fratura', 'depois_tracos', 'depois_partes', 'depois_luxacao', 'depois_hora', 'leitura_decisao',
    'app_conduta', 'app_conduta_base', 'conduta_no_app_antes', 'depois_conduta', 'depois_conduta_hora', 'conduta_decisao',
    'app_acerto_fratura', 'app_acerto_onde', 'app_acerto_partes', 'app_acerto_luxacao', 'app_acerto_conduta',
    'depois_acerto_fratura', 'depois_acerto_onde', 'depois_acerto_partes', 'depois_acerto_luxacao', 'depois_acerto_conduta',
    'efeito_fratura', 'efeito_onde', 'efeito_partes', 'efeito_luxacao', 'efeito_conduta', 'efeito_caso', 'ia_modelo', 'parou_na_conferencia', 'resultado_viu_respostas',
    'conduta_primeiro_atendimento', 'respostas_vistas_em', 'primeira_resposta_do_especialista', 'resultado_do_residente', 'foto_repetida', 'leitura_vista_em', 'antes_conduta_hora', 'respondeu_sem_leitura', 'fora_da_conta'];
  function celula(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'sim' : 'nao';
    if (typeof v === 'number') return isFinite(v) ? String(v).replace('.', ',') : '';
    var s = String(v).replace(/[\r\n]+/g, ' ');
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;   /* nada vira fórmula no Excel */
    return /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function planilhaResidentes(residentes, casos) {
    var porId = {};
    (residentes || []).forEach(function (r) { if (r && r.id !== undefined) porId[r.id] = r; });
    var ac = function (v) { return v === true ? 'certo' : (v === false ? 'errado' : (typeof v === 'string' ? v : '')); };   /* nao_sabia, nao_avaliavel ou em_branco */
    var linhas = [PLANILHA_COLUNAS.join(';')];
    (casos || []).forEach(function (c) {
      var r = porId[c.residente_id] || {}, e = (c.estudo && typeof c.estudo === 'object') ? c.estudo : {}, a = antesDe(e) || {}, i = e.ia || {}, d = desfechoLimpo(c.desfecho) || {}, k = acertoCaso(e, soEspecialista(c.desfecho)), leu = !!antesDe(e);   /* 0.31: o caso que parou na conferência sai com a leitura travada */
      if (e.previa && !Array.isArray(e.previa.vistas)) e = Object.assign({}, e, { previa: previaLimpa(e.previa) });
      var temRes = !!(d.partes || d.luxacao || d.conduta || d.fratura);
      var es = (e.estrato && typeof e.estrato === 'object') ? e.estrato : null, PN = { P: 'padrao', A: 'alternativa', D: 'discutir', E: 'evitar', nao_listada: 'nao_listada' };
      linhas.push([c.id, c.residente_id, r.nome || '', r.ano || '', r.criado || null, c.ano_no_caso || '', e.nivel, c.codigo || '', horaLocal(c.criado), c.criado, a.hora, c.antes_em, a.versao,
        e.segundos, leu ? a.iaUsada === true : null, Array.isArray(c.vistas) ? c.vistas.filter(function (v) { return typeof v === 'string'; }).join('+') : '',
        a.partes, a.luxacao, a.headSplit, a.conduta, a.certeza, a.partesSugeridas, e.certezaDepois,
        e.partes, e.luxacao, e.condutaServico, e.idade, e.sugestao, e.estadoCaixa, e.dupla, e.fotoTrocada,
        d.partes, d.luxacao, d.conduta, d.fonte, d.viuApp, temRes ? c.desfecho_quem : null, temRes ? (c.desfecho_quem === 'residente' && c.desfecho_residente && c.desfecho_residente.em) || c.desfecho_em : null,   /* apagado o do responsável, vale a data em que o residente marcou */  c.desfecho_trocas || 0,
        ac(k.partes), ac(k.luxacao), ac(k.conduta), c.retirado_em || null, c.retirado_por || null,
        es ? es.id : null, es ? es.versao : null, es ? es.riscoCompleto : null, es ? (es.marcas || []).join('+') : null, es ? String(es.opcoes || '').replace(/;/g, ' ') : null,   /* os papéis separados por espaço: a célula não leva ponto e vírgula */
        PN[papelDe(a.conduta, es)] || null, PN[papelDe(d.conduta || e.condutaServico, es)] || null, es ? !!es.discordo : null, (es && es.discordo) ? es.discordo.motivo : null,
        e.tc, d.headSplit, e.reduzidaPS,
        a.fratura, (a.tracos || []).join('+'), leu ? a.iaOculta === true : null, e.fratura, i.vistas ? i.vistas.join('+') : null, i.fratura, i.tracos ? i.tracos.join('+') : null, i.partes, i.luxacao, i.headSplit,
        d.fratura, ac(k.fratura), i.motor, i.nota, a.horaLeitura || (e.previa && e.previa.hora) || null, e.antes ? a.condutaAposLeitura === true : null, e.previa ? e.previa.vistas.join('+') : null, e.semColo, e.fise].concat(colunas031(e, a, d, k, c)).map(celula).join(';'));
    });
    return linhas.join('\r\n') + '\r\n';
  }
  /* um resultado inteiro numa célula só: "fratura=sim onde=cc+tm partes=3 conduta=reversa fonte=tc" */
  function desfechoTexto(x) {
    var d = desfechoLimpo(x); if (!d) return null;
    return [['fratura', d.fratura], ['onde', d.tracos ? d.tracos.join('+') : null], ['partes', d.partes], ['luxacao', d.luxacao], ['headsplit', d.headSplit], ['conduta', d.conduta], ['fonte', d.fonte]].filter(function (q) { return !!q[1]; }).map(function (q) { return q.join('='); }).join(' ');
  }
  function colunas031(e, a, d, k, c) {
    var desfecho = c.desfecho, ac = function (v) { return v === true ? 'certo' : (v === false ? 'errado' : (typeof v === 'string' ? v : '')); }, x = comparaCaso(e, desfecho), p = depoisLimpo(e.depois) || {}, cA = condutaAppLimpa(e.condutaApp), cD = condutaDepoisLimpa(e.condutaDepois) || {}, it = x.itens;
    var de = function (campo) { return ITENS_COMPARA.map(function (q) { return campo === 'efeito' ? it[q].efeito : ac(it[q][campo]); }); };
    return [d.tracos ? d.tracos.join('+') : null, d.condutaDe || (d.conduta ? 'primeiro_atendimento' : null), ac(k.onde), antesDe(e) ? a.pulou === true : null, p.fratura, (p.tracos || []).join('+'), p.partes, p.luxacao, p.hora, x.decisaoLeitura,
      cA ? cA.topo.join('+') : null, cA ? cA.base : null, it.conduta.concorda, cD.conduta, cD.hora, x.decisaoConduta].concat(de('acertoApp'), de('acertoDepois'), de('efeito'), [x.efeito, e.ia ? e.ia.modelo : null, antesDe(e) ? a.parou === true : null, d.viuRespostas,
      d.feita || (d.condutaDe !== 'especialista' ? d.conduta : null), c.desfecho_quem === 'responsavel' && d.viuRespostas !== true ? null : c.respostas_vistas_em, desfechoTexto(c.desfecho_cego), desfechoTexto(c.desfecho_residente || (c.desfecho_quem === 'residente' ? c.desfecho : null)), c.repete_de ? true : false, e.leituraVista || null, a.condutaHora, antesDe(e) ? a.semLeitura === true : null,
      { doResidente: 'marcado_so_pelo_residente', repetidas: 'foto_repetida', fotoTrocada: 'foto_trocada' }[desfechoLimpo(desfecho) ? foraDaConta(c) : ''] || null]);
  }
  /* 0.31: a planilha para ler: uma linha por item de cada caso, com as quatro respostas lado a lado, por extenso */
  var COMPARACAO_COLUNAS = ['caso', 'criado', 'residente', 'ano', 'item', 'residente_antes', 'app', 'residente_x_app', 'decisao_do_residente', 'residente_depois', 'especialista', 'confirmado_por', 'residente_antes_acertou', 'app_acertou', 'residente_depois_acertou', 'efeito_do_app', 'especialista_viu_as_respostas', 'foto_trocada', 'foto_repetida', 'residente_id', 'caso_id'];
  var CMP_TX = { sim: 'há fratura', nao: 'não há fratura', duvida: 'não sabe', igual: 'igual', diferente: 'diferente', app_duvida: 'app em dúvida', app_nao_viu: 'app não apontou', app_nao_le: 'app não lê', na_faixa: 'dentro da sugestão do app', fora_da_faixa: 'fora da sugestão do app', sugestao_certa: 'na sugestão', sugestao_errada: 'fora da sugestão', igual_no_que_le: 'igual no que o app lê', nao_bate: 'partes não batem com o local', nao_sabia: 'não sabia', em_branco: 'em branco', sem_proposta: 'app sem proposta única',
    nada_a_decidir: 'nada a decidir', manteve: 'manteve a sua', mudou_para_app: 'mudou para a do app', mudou_entre_apoiadas: 'trocou entre as empatadas do app', mudou_outra: 'mudou para outra', ficou_em_duvida: 'ficou em dúvida', sem_decisao: 'não decidiu', sem_leitura: 'não viu a leitura do app antes', sem_resposta_antes: 'pulou a sua leitura',
    ajudou: 'ajudou', atrapalhou: 'atrapalhou', induziu_ao_erro: 'induziu ao erro', chegou_perto: 'chegou mais perto', ficou_mais_longe: 'ficou mais longe', chegou_perto_sozinho: 'chegou mais perto por conta própria', ficou_mais_longe_sozinho: 'ficou mais longe por conta própria', entre_apoiadas: 'entre as mais apoiadas', acertou_sozinho: 'passou a acertar por conta própria', errou_sozinho: 'passou a errar por conta própria', duvidou_sozinho: 'passou a não saber por conta própria', errado_para_duvida: 'errava e passou a não saber', certo_para_duvida: 'acertava e passou a não saber', parcial: 'em parte', certo_antes_e_depois: 'já acertava', errado_antes_e_depois: 'continuou sem acertar', nao_avaliavel: 'não avaliável', nao_le: 'app não lê', suspeita: 'só suspeitou' };
  var REG_TX = { cc: 'colo cirúrgico', tm: 'tuberosidade maior', tme: 'tuberosidade menor', ca: 'colo anatômico', hs: 'head-split' }, LUX_TX = { nao: 'sem luxação', anterior: 'luxação anterior', posterior: 'luxação posterior', nao_avaliavel: 'não sabe' };
  var COND_TX = { nao_operatorio: 'não operatório', fixacao: 'fixação', placa: 'placa', haste: 'haste', percutanea: 'osteossíntese percutânea', fixacao_tuberosidade: 'fixação da tuberosidade', hemiartroplastia: 'hemiartroplastia', reversa: 'reversa', artroplastia: 'artroplastia', outra: 'outra', nao_sei: 'não sabe' };
  function respostaTx(q, r, app) {
    if (!r) return '';
    if (q === 'fratura') return r.fratura ? (app && r.fratura === 'duvida' ? 'suspeita de fratura' : CMP_TX[r.fratura]) : '';
    if (q === 'onde') { var on = (r.tracos || []).filter(function (t) { return t !== 'hs'; }); return on.length ? on.map(function (t) { return REG_TX[t]; }).join(' + ') : (r.ondeNaoSabe ? 'não sabe' : (app && r.fratura && r.fratura !== 'nao' ? 'não definiu' : '')); }
    if (q === 'partes') return r.partes ? (r.partes === '1' ? '1 parte' : r.partes + ' partes') : (r.partesNaoSabe ? 'não sabe' : (app && r.partesFaixa ? 'sugere ' + txFaixa(r.partesFaixa) : (app && r.fratura ? (r.motor === 'aparelho' ? 'sem sugestão' : 'não lê') : '')));
    if (q === 'luxacao') return r.luxacao ? LUX_TX[r.luxacao] : (app && r.motor === 'aparelho' ? 'não lê' : '');
    return '';
  }
  function linhasComparacao(est, desfecho) {
    var e = (est && typeof est === 'object') ? est : {}, a = antesDe(e), i = e.ia || null, d = soEspecialista(desfecho), dp = depoisLimpo(e.depois), cA = condutaAppLimpa(e.condutaApp), cD = condutaDepoisLimpa(e.condutaDepois), k = comparaCaso(e, desfecho);
    var ac = function (v) { return v === true ? 'certo' : (v === false ? 'errado' : (CMP_TX[v] || '')); }, out = [];
    ITENS_COMPARA.forEach(function (q) {
      var x = k.itens[q], c = q === 'conduta', batida = x.concorda === 'nao_bate' && a && a.partes && i && i.partes ? (a.partes === i.partes ? 1 : 2) : 0, l = { item: q, nome: ITEM_NOME[q], antes: c ? (a && a.conduta ? COND_TX[a.conduta] : '') : respostaTx(q, a), app: c ? (cA ? (cA.topo.length ? cA.topo.map(function (t) { return COND_TX[t]; }).join(' ou ') : (cA.base === 'por_partes' ? 'depende das partes' : 'sem proposta única')) : '') : respostaTx(q, i, true),
        depois: c ? (cD ? COND_TX[cD.conduta] : '') : respostaTx(q, dp), especialista: c ? (d && d.conduta ? COND_TX[d.conduta] : '') : respostaTx(q, d), concorda: batida ? (batida === 1 ? 'igual' : 'diferente') + ' (partes não batem com o local)' : CMP_TX[x.concorda] || '', acertoAntes: ac(x.acertoAntes), acertoApp: ac(x.acertoApp), acertoDepois: ac(x.acertoDepois), efeito: CMP_TX[x.efeito] || '', bruto: x };
      /* a decisão é uma só para a leitura; na linha do item ela diz se aquele item mudou */
      var mexeu = c ? k.decisaoConduta : (!k.decisaoLeitura || !dp || !a ? null : (respostaTx(q, a) === l.depois ? (dp.viu && (batida === 2 || x.pede || (['diferente', 'nao_sabia', 'app_nao_viu'].indexOf(x.concorda) >= 0 && !(q === 'partes' && !(i && i.partes)))) && k.decisaoLeitura !== 'sem_resposta_antes' ? 'manteve' : (['sem_leitura', 'sem_resposta_antes'].indexOf(k.decisaoLeitura) >= 0 ? k.decisaoLeitura : ((q === 'onde' || q === 'partes') && a.fratura !== dp.fratura ? null : 'nada_a_decidir'))) : (k.decisaoLeitura === 'ficou_em_duvida' ? k.decisaoLeitura : (x.foi === true || (x.foi === null && l.depois === l.app) ? 'mudou_para_app' : 'mudou_outra'))));
      l.decisao = CMP_TX[mexeu] || ''; if (l.antes || l.app || l.depois || l.especialista) out.push(l);
    });
    return out;
  }
  function planilhaComparacao(residentes, casos) {
    var porId = {}; (residentes || []).forEach(function (r) { if (r && r.id !== undefined) porId[r.id] = r; });
    var FT = { tc: 'TC', cirurgia: 'cirurgia', staff: 'staff', dois_staff: 'dois staffs', outro: 'outro' }, linhas = [COMPARACAO_COLUNAS.join(';')];
    (casos || []).forEach(function (c) {
      var r = porId[c.residente_id] || {}, d = desfechoLimpo(c.desfecho);
      linhasComparacao(c.estudo, c.desfecho).forEach(function (l) {
        linhas.push([c.codigo || c.id, horaLocal(c.criado), r.nome || '', c.ano_no_caso || r.ano || '', l.nome, l.antes, l.app, l.concorda, l.decisao, l.depois, l.especialista, d ? FT[d.fonte] + (c.desfecho_quem === 'residente' ? ' (marcado pelo residente)' : '') : '', l.acertoAntes, l.acertoApp, l.acertoDepois, l.efeito, d && c.desfecho_quem !== 'residente' ? d.viuRespostas : null, !!(c.estudo && c.estudo.fotoTrocada), !!c.repete_de, c.residente_id, c.id].map(celula).join(';'));
      });
    });
    return linhas.join('\r\n') + '\r\n';
  }
  function anguloNeutro(nsa, rot) {
    if (!has(nsa) || rot === 'neutra' || rot === 'externa') return null;
    var tip = rot === 'interna';
    return { lo: nsa - ROT.max, hi: nsa - ROT.min, tipoia: tip, filme: tip ? 'AP em tipoia ou rotação interna' : 'posição do braço no AP não informada' };
  }
  /* Intervalo de marcação: sorteia os pontos com erro gaussiano de 1 mm em cada eixo (convertido em pixels pela escala da cabeça) e refaz as medidas.
     Devolve o intervalo de 95% de cada medida. Só marcação: não inclui a escala, a posição do braço nem a inclinação da foto. O 1 mm é presumido
     (limiar de trabalho), a trocar pelo erro medido com dupla marcação. Semente fixa: o mesmo caso dá sempre o mesmo intervalo. Nenhuma regra usa isto. */
  var MC = { sorteios: 500, erroMm: 1, semente: 20261206, minimo: 250 };
  var MC_AP = ['H1', 'H2', 'H3', 'S1', 'S2', 'P1', 'P2', 'X1', 'X2', 'X3', 'X4', 'T1', 'T2'], MC_AX = ['A1', 'A2', 'A3', 'G1', 'G2', 'M1', 'M2'];
  var MC_MED = ['nsa', 'dti', 'gtMm', 'calcarMm', 'hingeMm', 'translPct', 'axCentro', 'ltMm'];
  function incerteza(p, opt) {
    opt = opt || {};
    var base = computeMeasures(p, opt), n = opt.sorteios || MC.sorteios, erro = opt.erroMm || MC.erroMm, s = (opt.semente == null ? MC.semente : opt.semente) >>> 0;
    var sAP = base.mmPerPx ? erro / base.mmPerPx : 0, sAX = base.axMmPerPx ? erro / base.axMmPerPx : 0;
    if (!sAP && !sAX) return null;
    function rnd() { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    function gauss() { var u = rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u || 1e-12)) * Math.cos(2 * Math.PI * v); }
    var vals = {}, k, i, q = {}, id, out = { erroMm: erro, sorteios: n };
    MC_MED.forEach(function (key) { vals[key] = []; });
    for (id in p) q[id] = p[id];
    function mexe(ids, sig) { ids.forEach(function (j) { if (p[j]) q[j] = { x: p[j].x + gauss() * sig, y: p[j].y + gauss() * sig }; }); }
    for (i = 0; i < n; i++) {
      if (sAP) mexe(MC_AP, sAP);
      if (sAX) mexe(MC_AX, sAX);
      var r = computeMeasures(q, opt);
      for (k = 0; k < MC_MED.length; k++) if (has(base[MC_MED[k]]) && has(r[MC_MED[k]])) vals[MC_MED[k]].push(r[MC_MED[k]]);
    }
    MC_MED.forEach(function (key) {
      var a = vals[key]; if (a.length < Math.min(MC.minimo, n)) return;
      a.sort(function (x, y) { return x - y; });
      out[key] = [a[Math.floor(0.025 * (a.length - 1))], a[Math.ceil(0.975 * (a.length - 1))]];
    });
    return out;
  }
  /* Escala em milímetros. Ordem que prevalece: diâmetro medido no visor, depois presumido pelo sexo, depois os 46 mm fixos dos casos salvos antes da 0.21.
     45 e 52 mm e as faixas vêm da base de Utah (391 úmeros em TC, esfera ajustada à superfície articular): ±5 mm cobre 89% das mulheres e 88% dos homens;
     sem sexo, 48 mm ±7 cobre 87,9% de uma mistura de 75% de mulheres e 25% de homens (±6 cobre 81,1%). Limiares de trabalho. */
  var ESCALA = { antigoMm: 46, antigoTol: 4, F: 45, M: 52, semSexo: 48, tolSexo: 5, tolSemSexo: 7, tolVisor: 1, min: 36, max: 66 };
  function escala(e) {
    e = e || {};
    var sexo = e.sexo === 'F' || e.sexo === 'M' ? e.sexo : null, pres = sexo ? ESCALA[sexo] : ESCALA.semSexo, tolPres = sexo ? ESCALA.tolSexo : ESCALA.tolSemSexo;
    var nomePres = sexo ? 'presumido pelo sexo ' + (sexo === 'F' ? 'feminino' : 'masculino') : 'presumido sem o sexo informado';
    var out = { origem: 'presumido_sexo', rotulo: nomePres, diametroMm: pres, tolMm: tolPres, sexo: sexo, presumidoMm: pres, medidoMm: null, recusado: false, aviso: '' };
    if (e.origem === 'antigo') {
      var a = +e.antigoMm; if (!(isFinite(a) && a >= 36 && a <= 60)) a = ESCALA.antigoMm;   /* 36 a 60: o que a 0.20 aceitava */
      out.origem = 'presumido_antigo'; out.diametroMm = a; out.tolMm = ESCALA.antigoTol;
      out.rotulo = 'escala da versão anterior (' + fmt(a, a % 1 ? 1 : 0) + (a === ESCALA.antigoMm ? ' mm fixo)' : ' mm, digitado)');
    } else if (e.origem === 'visor') {
      var txt = e.visorMm == null ? '' : String(e.visorMm).trim().replace(',', '.'), v = txt === '' ? NaN : +txt;
      if (isFinite(v) && v >= ESCALA.min && v <= ESCALA.max) { out.origem = 'medido_visor'; out.rotulo = 'medido no visor'; out.diametroMm = v; out.tolMm = ESCALA.tolVisor; out.medidoMm = v; }
      else if (txt === '') out.aviso = 'Digite o diâmetro da cabeça medido no visor. Enquanto isso, a escala usa o diâmetro ' + nomePres + ', de ' + pres + ' mm.';
      else { out.recusado = true; out.aviso = 'Valor recusado: o diâmetro medido precisa estar entre ' + ESCALA.min + ' e ' + ESCALA.max + ' mm. Confira a medida no visor. Enquanto isso, a escala usa o diâmetro ' + nomePres + ', de ' + pres + ' mm.'; }
    }
    return out;
  }
  function escalaMotivo(m) {
    var o = [];
    if (has(m.escalaRazao) && (m.escalaRazao < T.razaoCabecaMin || m.escalaRazao > T.razaoCabecaMax)) o.push('diâmetro da cabeça de ' + fmt(m.escalaRazao, 1) + ' vezes a largura da diáfise, esperado de 1,5 a 2,6');
    if (has(m.escalaCorda) && m.escalaCorda < T.cordaMin) o.push('corda H1–H2 com ' + fmt(m.escalaCorda * 100, 0) + '% do diâmetro, esperado 75% ou mais');
    return o.join('; ');
  }
  var NSA_AVISO = {
    eixo: 'confira os pontos: o eixo da diáfise parece invertido (X1 a X4 ficam mais distais que P1 e P2)',
    trocados: 'confira os pontos: H1 e H2, ou P1 e P2 (lateral e medial), parecem trocados',
    pontos: 'confira os pontos da cabeça e da diáfise: a cabeça ficou apontando para distal e lateral'
  };
  /* O que cada translação divide, para o arquivo do caso (o denominador está em definição com o ombrista). */
  var DEFINICOES = {
    translacaoAP: 'componente transversal ao eixo da diáfise da distância S1-S2, dividido pela largura da diáfise em P1-P2 (2 a 3 cm abaixo da fratura)',
    translacaoPerfil: 'distância do meio de L1-L2 ao eixo da diáfise, dividida pela média entre a largura da diáfise em Q1-Q2 e a base da cabeça em L1-L2',
    dobradica: 'distância total S1-S2 (critério das regras R15 e R15b); hingeTransMm é o componente transversal ao eixo da diáfise e hingeAxialMm, o cavalgamento ao longo do eixo',
    angulo: 'ângulo com sinal entre a perpendicular a H1-H2 e o eixo da diáfise, medido para o lado medial; passa de 180° quando a cabeça ultrapassa o eixo para lateral'
  };
  var SRC = {
    cochrane: { n: 'Cochrane 2022', u: 'https://pubmed.ncbi.nlm.nih.gov/35727196/' },
    profher: { n: 'PROFHER 2015', u: 'https://pubmed.ncbi.nlm.nih.gov/25756440/' },
    nitep: { n: 'NITEP 2023', u: 'https://trepo.tuni.fi/bitstream/10024/153632/1/journal.pmed.1004308.pdf', pmid: '38015877' },
    delphi: { n: 'DelPhi 2020', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7508281' },
    lopiz19: { n: 'Lopiz 2019', u: 'https://docta.ucm.es/entities/publication/49655f70-1f61-4601-a9fd-ab7b6e393a5e', pmid: '31500986' },
    lopiz26crit: { n: 'Lopiz 2026 (critérios para reversa)', u: 'https://pubmed.ncbi.nlm.nih.gov/41397513/', pmid: '41397513' },
    lopiz25lp: { n: 'Lopiz 2025 (7 anos)', u: 'https://pubmed.ncbi.nlm.nih.gov/39579859/', pmid: '39579859' },
    lapner: { n: 'Posição canadense 2024', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10959448/' },
    neer: { n: 'Neer Circle 2025', u: 'https://pubmed.ncbi.nlm.nih.gov/39855326/' },
    dach: { n: 'Delphi DACH 2023', u: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10635939/' },
    kersch: { n: 'Kerschbaum 2025', u: 'https://epub.uni-regensburg.de/76703/', pmid: '39579861' },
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
    fotoinc: { n: 'Fotos inclinadas de radiografia', u: 'https://pubmed.ncbi.nlm.nih.gov/40722076/' },
    blab: { n: 'BLAB, Genebra 2026', u: 'https://zenodo.org/records/25039697' },
    green22: { n: 'Green 2022', u: 'https://pubmed.ncbi.nlm.nih.gov/34648967/' },
    mackenzie21: { n: 'Mackenzie 2021', u: 'https://pubmed.ncbi.nlm.nih.gov/33755550/' },
    robinson19: { n: 'Robinson 2019', u: 'https://pubmed.ncbi.nlm.nih.gov/31800426/' },
    kriechling24: { n: 'Kriechling 2024', u: 'https://pubmed.ncbi.nlm.nih.gov/39084641/' },
    matheron24: { n: 'Matheron 2024', u: 'https://pubmed.ncbi.nlm.nih.gov/38517527/' },
    miquel24: { n: 'Miquel 2024', u: 'https://pubmed.ncbi.nlm.nih.gov/38548095/' },
    hanisch26: { n: 'Hanisch 2026', u: 'https://pubmed.ncbi.nlm.nih.gov/41768092/' },
    /* 0.27: fontes da estratificação, todas pelo PubMed */
    nitep2: { n: 'NITEP 2019 (2 partes)', u: 'https://pubmed.ncbi.nlm.nih.gov/31318863/', pmid: '31318863' },
    cb2001: { n: 'Court-Brown 2001', u: 'https://pubmed.ncbi.nlm.nih.gov/11521917/', pmid: '11521917' },
    cb2002: { n: 'Court-Brown 2002', u: 'https://pubmed.ncbi.nlm.nih.gov/12043768/', pmid: '12043768' },
    cb2004: { n: 'Court-Brown 2004', u: 'https://pubmed.ncbi.nlm.nih.gov/15762264/', pmid: '15762264' },
    solberg: { n: 'Solberg 2009', u: 'https://pubmed.ncbi.nlm.nih.gov/19169103/', pmid: '19169103' },
    boons: { n: 'Boons 2012', u: 'https://pubmed.ncbi.nlm.nih.gov/22895694/', pmid: '22895694' },
    fast: { n: 'Robinson 2026 (FAST)', u: 'https://pubmed.ncbi.nlm.nih.gov/42061872/', pmid: '42061872' },
    mennesT: { n: 'Mennes 2026 (prazo)', u: 'https://pubmed.ncbi.nlm.nih.gov/42780974/', pmid: '42780974' },
    mennesM: { n: 'Mennes 2026 (mortalidade em 1 ano)', u: 'https://pubmed.ncbi.nlm.nih.gov/41564299/', pmid: '41564299' },
    du26: { n: 'Du 2026', u: 'https://pubmed.ncbi.nlm.nih.gov/41834043/', pmid: '41834043' },
    park97: { n: 'Park 1997', u: 'https://pubmed.ncbi.nlm.nih.gov/9361919/', pmid: '9361919' },
    ripoll: { n: 'Ripoll 2023', u: 'https://pubmed.ncbi.nlm.nih.gov/37373779/', pmid: '37373779' }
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
        /* checagem do círculo: H3 raso ou H1 e H2 próximos dão um raio grande demais e milímetros pequenos demais */
        m.escalaCorda = dist(p.H1, p.H2) / (2 * c.r);
        if (m.axis && m.axis.widthPx > 1) m.escalaRazao = 2 * c.r / m.axis.widthPx;
        if (m.escalaCorda < T.cordaMin || (has(m.escalaRazao) && (m.escalaRazao < T.razaoCabecaMin || m.escalaRazao > T.razaoCabecaMax))) m.escalaAviso = true;
      }
    }
    if (m.axis && m.head) {
      /* Ângulo com sinal, medido do eixo (para distal) até a direção da cabeça, girando para medial: passa de 180° quando a cabeça cruza o eixo para lateral.
         Guardas: a cabeça fica do lado proximal de P1-P2 (senão o eixo está invertido), e o sentido H1, H3, H2 é o oposto do sentido lateral, distal, medial
         (senão H1 e H2, ou P1 e P2, estão trocados). Nesses casos não há ângulo: a tela pede para conferir os pontos. */
      var mp = sub(m.axis.med, mul(m.axis.dir, dot(m.axis.med, m.axis.dir))), hN = unit(sub(p.H2, p.H1));
      var vz = function (u, w) { return u.x * w.y - u.y * w.x; };
      if (dot(sub(m.head.c, m.axis.a), m.axis.dir) >= 0) m.nsaAviso = 'eixo';
      else if (len(mp) < 0.2 || vz(hN, m.head.h) * vz(mp, m.axis.dir) >= 0) m.nsaAviso = 'trocados';
      else {
        var ang = Math.atan2(dot(m.head.h, unit(mp)), dot(m.head.h, m.axis.dir)) * 180 / Math.PI;
        if (ang < -90) ang += 360;
        if (ang <= 0) m.nsaAviso = 'pontos'; else m.nsa = ang;
      }
    }
    if (ok('X1', 'X2', 'X3', 'X4') && dist(p.X2, p.X3) > 0.5) m.dti = dist(p.X1, p.X4) / dist(p.X2, p.X3);
    if (ok('H2', 'S1') && m.mmPerPx) m.calcarMm = dist(p.H2, p.S1) * m.mmPerPx;
    if (ok('S1', 'S2') && m.mmPerPx) {
      m.hingeMm = dist(p.S1, p.S2) * m.mmPerPx;
      if (m.axis) {   /* os dois componentes: transversal ao eixo (desvio) e ao longo do eixo (cavalgamento ou encurtamento) */
        var hv = sub(p.S2, p.S1), hax = dot(hv, m.axis.dir);
        m.hingeAxialMm = Math.abs(hax) * m.mmPerPx; m.hingeTransMm = len(sub(hv, mul(m.axis.dir, hax))) * m.mmPerPx;
      }
    }
    if (ok('S1', 'S2') && m.axis && m.axis.widthPx > 1) {
      var v = sub(p.S2, p.S1), perp = sub(v, mul(m.axis.dir, dot(v, m.axis.dir)));
      m.translPct = len(perp) / m.axis.widthPx * 100;
      if (m.nsaAviso !== 'trocados') m.translDir = dot(perp, m.axis.med) >= 0 ? 'medial' : 'lateral';   /* com P1 e P2 em dúvida, não há lado */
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
    function faixa(v, k) { k = k || m.mmPerPx; return fmt(v * m.mmLo) + ' a ' + fmt(v * m.mmHi) + ' mm' + (k ? '; 2 px de erro de marcação valem ' + fmt(2 * k) + ' mm' : ''); }
    var semEsc = m.escalaAviso ? '; escala a conferir (H1 a H3): milímetros não confiáveis' : '';
    function cruza(v, lim) { return v * m.mmLo < lim && v * m.mmHi > lim; }
    /* intervalo de marcação (m.ic, de incerteza()): só texto ao lado da medida; não muda a cor da linha nem regra alguma */
    var ic = m.ic || {};
    function marc(key, un, d, cortes) {
      var q = ic[key]; if (!q) return '';
      var lim = cortes.some(function (k) { return q[0] < k && q[1] > k; });
      return '; só marcação: ' + fmt(q[0], d) + ' a ' + fmt(q[1], d) + un + (lim ? '; limítrofe (marcação)' : '');
    }
    function push(v, key, label, curto, value, status, note, extra) {
      rows.push({ v: v, key: key, label: label, curto: curto, value: value, status: status, note: note, extra: extra || '' });
    }
    function transl(v, key, label, pct, dir, falta) {
      if (has(pct)) {
        var st = pct >= th.translSemContato ? 'crit' : (pct >= th.translDesvio ? 'warn' : 'ok');
        var nt = pct >= th.translSemContato ? 'sem contato entre cabeça e diáfise' : (pct >= th.translDesvio ? 'metade da largura ou mais' : 'menos da metade da largura');
        push(v, key, label, 'Translação', fmt(pct, 0) + '%', st, nt + (dir && pct >= 5 ? ', diáfise para ' + dir : '') + (key === 'transl' ? marc('translPct', '%', 0, [th.translDesvio, th.translSemContato]) : ''));
      } else push(v, key, label, 'Translação', '—', 'na', falta);
    }
    if (has(m.nsa)) {
      var s = 'ok', n = 'habitual (referência em torno de 135°)', nt0 = anguloNeutro(m.nsa, f.rot);
      if (m.nsa <= th.varoAcentuado) { s = 'crit'; n = 'varo acentuado (até ' + th.varoAcentuado + '°)'; }
      else if (m.nsa < th.varo) { s = 'warn'; n = 'varo (abaixo de ' + th.varo + '°)'; }
      else if (m.nsa > th.valgo && nt0 && nt0.tipoia && nt0.lo <= th.valgo) n = 'acima de ' + th.valgo + '° neste filme; sozinho, não conta como valgo';
      else if (m.nsa > th.valgo) { s = 'warn'; n = 'valgo (acima de ' + th.valgo + '°)'; }
      else if (nt0 && nt0.lo < th.varo) { s = 'warn'; n = 'varo não excluído neste filme (referência em torno de 135°)'; }
      var dv = Math.round(m.nsa) - 135;
      n += '; ' + (dv === 0 ? 'sem desvio em relação a 135°' : Math.abs(dv) + '° de ' + (dv < 0 ? 'varo' : 'valgo') + ' em relação a 135°');
      if (m.nsa > 180) n += '; a cabeça passa do eixo da diáfise para lateral (até a versão 0.20 este ângulo aparecia como ' + fmt(360 - m.nsa, 0) + '°)';
      /* a faixa pela posição do braço vem antes do intervalo de marcação, que é bem menor: o número não pode parecer mais exato do que é */
      if (nt0) n += '; ' + nt0.filme + ': em neutro seria cerca de ' + ROT.min + ' a ' + ROT.max + '° a menos (' + fmt(nt0.lo, 0) + ' a ' + fmt(nt0.hi, 0) + '°' + (ic.nsa ? '; com o erro de marcação, ' + fmt(ic.nsa[0] - ROT.max, 0) + ' a ' + fmt(ic.nsa[1] - ROT.min, 0) + '°' : '') + ')';
      push('ap', 'nsa', 'Ângulo cervicodiafisário', 'Ângulo', fmt(m.nsa, 0) + '°', s, n + marc('nsa', '°', 0, [th.varoAcentuado, th.varo, th.valgo]));
    } else if (m.nsaAviso) push('ap', 'nsa', 'Ângulo cervicodiafisário', 'Ângulo', '—', 'warn', NSA_AVISO[m.nsaAviso] + '. Ângulo não calculado');
    else push('ap', 'nsa', 'Ângulo cervicodiafisário', 'Ângulo', '—', 'na', 'marque a cabeça (H1 a H3) e a diáfise (P1, P2, X1, X4)');

    if (has(m.dti)) push('ap', 'dti', 'DTI (qualidade óssea)', 'DTI', fmt(m.dti, 2), m.dti < th.dti ? 'warn' : 'ok',
      (m.dti < th.dti ? 'sugere baixa densidade óssea local (abaixo de 1,4); índice contestado' : 'acima do corte de 1,4') + marc('dti', '', 2, [th.dti]));
    else push('ap', 'dti', 'DTI (qualidade óssea)', 'DTI', '—', 'na', 'marque X1 a X4');

    if (has(m.gtMm)) {
      var st = m.gtMm > th.tmCirurgia ? 'crit' : (m.gtMm >= th.tmDesvio ? 'warn' : 'ok');
      var nt = m.gtMm > th.tmCirurgia ? 'acima de 10 mm' : (m.gtMm >= th.tmDesvio ? 'entre 5 e 10 mm' : 'abaixo de 5 mm');
      if (cruza(m.gtMm, th.tmDesvio) || cruza(m.gtMm, th.tmCirurgia)) { nt += '; limítrofe pela escala'; if (st === 'ok') st = 'warn'; }
      if (semEsc && st === 'ok') st = 'warn';
      push('ap', 'gt', 'Desvio da tuberosidade maior', 'Tub. maior', fmt(m.gtMm) + ' mm', st, nt + semEsc + marc('gtMm', ' mm', 1, [th.tmDesvio, th.tmCirurgia]), faixa(m.gtMm));
    } else push('ap', 'gt', 'Desvio da tuberosidade maior', 'Tub. maior', '—', 'na', m.mmPerPx ? 'marque T1 e T2, se houver fratura' : 'marque T1, T2 e a cabeça (escala)');

    if (has(m.calcarMm)) {
      var sc = m.calcarMm < th.calcar ? 'warn' : 'ok', nc = m.calcarMm < th.calcar ? 'curto (abaixo de 8 mm)' : '8 mm ou mais';
      if (cruza(m.calcarMm, th.calcar)) { nc += '; limítrofe pela escala'; sc = 'warn'; }
      if (semEsc) sc = 'warn';
      push('ap', 'calcar', 'Extensão metafisária (calcar)', 'Calcar', fmt(m.calcarMm) + ' mm', sc, nc + semEsc + marc('calcarMm', ' mm', 1, [th.calcar]), faixa(m.calcarMm));
    } else push('ap', 'calcar', 'Extensão metafisária (calcar)', 'Calcar', '—', 'na', 'marque H2, S1 e a cabeça (escala)');

    if (has(m.hingeMm)) {
      var sh = m.hingeMm > th.dobradica ? 'warn' : 'ok', nh = m.hingeMm > th.dobradica ? 'rompida (mais de 2 mm)' : 'íntegra (até 2 mm)';
      if (cruza(m.hingeMm, th.dobradica)) { nh += '; limítrofe pela escala'; sh = 'warn'; }
      if (has(m.hingeTransMm)) {
        nh += '; desvio transversal de ' + fmt(m.hingeTransMm) + ' mm e cavalgamento de ' + fmt(m.hingeAxialMm) + ' mm ao longo do eixo';
        if (m.hingeMm > th.dobradica && m.hingeTransMm <= th.dobradica) { nh += '; o desvio transversal é de ' + fmt(m.hingeTransMm) + ' mm: confira (critério em definição)'; sh = 'warn'; }
      }
      if (semEsc) sh = 'warn';
      push('ap', 'hinge', 'Dobradiça medial', 'Dobradiça', fmt(m.hingeMm) + ' mm', sh, nh + semEsc + marc('hingeMm', ' mm', 1, [th.dobradica]) + '. Medida fina: confira com zoom', faixa(m.hingeMm));
    } else push('ap', 'hinge', 'Dobradiça medial', 'Dobradiça', '—', 'na', 'marque S1, S2 e a cabeça (escala)');

    transl('ap', 'transl', 'Translação no AP', m.translPct, m.translDir, 'marque S1, S2 e a diáfise');
    if (has(m.mmPerPx)) {
      var se = 'ok', ne = m.head ? 'cabeça com ' + fmt(2 * m.head.r, 0) + ' px de diâmetro na foto' : 'escala pelo círculo da cabeça';
      if (m.mmPerPx > th.mmPorPx) { se = 'warn'; ne = 'radiografia pequena na foto: amplie no visor e aproxime; medidas em milímetros pouco confiáveis'; }
      if (m.escalaAviso) { se = 'warn'; ne = 'confira H1 a H3: a escala parece errada (' + escalaMotivo(m) + ')' + (m.mmPerPx > th.mmPorPx ? '; ' + ne : ''); }
      push('ap', 'escala', 'Escala pela cabeça', 'Escala', fmt(m.mmPerPx, 2) + ' mm/px', se, ne);
    } else push('ap', 'escala', 'Escala pela cabeça', 'Escala', '—', 'na', 'marque a cabeça (H1 a H3)');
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
      push('ax', 'axcentro', 'Centralização no axilar', 'Centralização', fmt(ce, 0) + '%', sx, nx + ' (50% é o centro da glenoide)' + marc('axCentro', '%', 0, [0, th.centroMin, th.centroMax, 100]));
    } else push('ax', 'axcentro', 'Centralização no axilar', 'Centralização', '—', 'na', 'marque a cabeça (A1 a A3) e a glenoide (G1, G2)');
    if (has(m.ltMm)) {
      var sl = m.ltMm >= th.tmDesvio ? 'warn' : 'ok', nl = m.ltMm >= th.tmDesvio ? '5 mm ou mais' : 'abaixo de 5 mm';
      if (cruza(m.ltMm, th.tmDesvio)) { nl += '; limítrofe pela escala'; sl = 'warn'; }
      push('ax', 'lt', 'Desvio da tuberosidade menor', 'Tub. menor', fmt(m.ltMm) + ' mm', sl, nl + marc('ltMm', ' mm', 1, [th.tmDesvio]), faixa(m.ltMm, m.axMmPerPx));
    } else push('ax', 'lt', 'Desvio da tuberosidade menor', 'Tub. menor', '—', 'na', m.axMmPerPx ? 'marque M1 e M2, se houver fratura' : 'marque M1, M2 e a cabeça (escala)');
    linhaInclin('ax', 'tiltax', m.tiltAX);
    return rows;
  }

  function evaluate(ctx) {
    var m = ctx.m, f = ctx.f, c = ctx.c, th = ctx.T || T, age = c.idade;
    var items = [];
    /* 0.27: comorbidade e tabagismo são sim/não (a caixa marcada dos casos antigos conta como sim; em branco nunca conta como não).
       A TC responde o head-split: feita sem head-split tira a suspeita; feita com head-split leva à caixa própria. */
    var comorbSim = c.comorb === true || c.comorb === 'sim', tabacoSim = c.tabaco === true || c.tabaco === 'sim';
    var tcFeita = f.tc === 'sem_headsplit' || f.tc === 'com_headsplit', hsConf = f.tc === 'com_headsplit', hsSusp = f.headsplit === 'suspeita' && !tcFeita;
    /* 0.31: o critério é nomeado; "pelo menos um critério" não dizia qual */
    function critCir() { var t = cirMotivos.map(function (k) { return { transl100: 'diáfise sem contato com a cabeça (translação de 100% ou mais)', tm10: 'tuberosidade maior desviada mais de 10 mm' }[k]; }).filter(Boolean);
      return t.length ? 'critério para discutir cirurgia: ' + t.join(' e ') : 'pelo menos um critério para discutir cirurgia'; }
    var partes34 = f.partes === '3' || f.partes === '4', p34 = has(age) && age >= th.idadeECR && partes34, cirMotivos = [], alertaTipos = [];
    function add(id, kind, text, ev, src, curto) { var it = { id: id, kind: kind, text: text, ev: ev, src: src || [] }; if (curto) it.curto = curto; items.push(it); }
    /* escala em dúvida: os milímetros do AP ficam fora das regras, e a caixa não tranquiliza com eles */
    var escRuim = !!m.escalaAviso, gtBruto = m.gtMm;
    if (escRuim) m = Object.assign({}, m, { gtMm: undefined, calcarMm: undefined, hingeMm: undefined });

    if (f.exposta || f.neurovasc) add('R01', 'urg', 'Fratura exposta ou déficit neurovascular: avaliação imediata do ortopedista.', 'Prática padrão');
    /* 0.23: fratura-luxação. Com traço no colo, ou sem certeza de que a fratura é só da tuberosidade maior, não reduzir no PS (Green 2022);
       com fratura isolada da tuberosidade maior (só a caixa ou o traço da TM marcados, sem colo, sem TM menor, sem head-split), a redução no PS é aceitável (Mackenzie 2021). */
    var fxLux = f.lux === 'anterior' || f.lux === 'posterior';
    var soTM = !!f.fx_tm && !f.fx_cc && !f.fx_ca && !f.fx_tme && !hsSusp && !hsConf && (!f.partes || f.partes === '1' || f.partes === '2');
    /* 0.27: fratura-luxação do tubérculo maior isolado já reduzida no PS, com raio-X depois da redução sem traço no colo: sai da urgência.
       A luxação continua informada como anterior ou posterior, e o alerta vascular (R48) fica. */
    var luxReduzida = fxLux && soTM && f.reduzidaPS === 'sim' && f.semColo !== 'nao_sei';
    /* 0.29: quem lê marcou que não vê fratura. A luxação sem fratura não recebe a regra da fratura-luxação */
    /* 0.29: "não vejo fratura" só vale sozinho; com traço, partes, head-split ou TC positiva respondidos, o caso segue como fratura */
    var semFx = f.fratura === 'nao' && !f.fx_cc && !f.fx_tm && !f.fx_tme && !f.fx_ca && !f.partes && f.headsplit !== 'suspeita' && f.tc !== 'com_headsplit';
    var fxDuv = f.fratura === 'duvida' && !f.fx_cc && !f.fx_tm && !f.fx_tme && !f.fx_ca && !f.partes && f.headsplit !== 'suspeita' && f.tc !== 'com_headsplit';   /* 0.30: ninguém disse que há fratura, mas ela é suspeitada */
    var nInc = [f.v_ap, f.v_y, f.v_ax].filter(function (v) { return v === true; }).length;
    if (semFx && fxLux) add('R02c', 'urg', 'Luxação sem fratura vista nestas radiografias.' + (nInc === 1 ? ' Falta a segunda incidência' + (f.v_ap ? ' (perfil escapular ou axilar)' : '') + ' antes de reduzir: numa só, a fratura escapa mais.' : '') + (f.lux === 'posterior' ? ' Na posterior, não reduza no PS sem o ortopedista.' : '') + ' Antes de reduzir, confira nas incidências se não há traço no colo: com dúvida, não reduza e peça TC. Radiografia depois da redução, para confirmar e procurar fratura. O app trata da fratura do úmero proximal: siga a rotina de luxação do serviço.', 'Regra de segurança');
    else if (fxDuv && fxLux) add('R02d', 'urg', 'Luxação com suspeita de fratura: não reduza antes de excluir traço no colo. Peça TC e avaliação por ombrista. Com traço no colo sem desvio, a tentativa de redução no PS desviou o traço em 6 de 8 casos.', 'Coorte', [SRC.green22, SRC.robinson19]);
    else if (luxReduzida) add('R02b', 'info', 'Fratura-luxação com fratura isolada da tuberosidade maior, já reduzida no PS e com raio-X depois da redução sem traço no colo. Meça o desvio da tuberosidade no raio-X depois da redução: é ele que orienta a conduta.' + (f.lux === 'posterior' ? '' : ' Numa série, a redução fechada deu certo em 86% das tentativas, e o traço propagou para o colo em 0,5%.') + ' Se aparecer traço no colo, TC e avaliação por ombrista.', f.lux === 'posterior' ? 'Regra de segurança' : 'Coorte', f.lux === 'posterior' ? [] : [SRC.mackenzie21]);
    /* 0.30: "só a tuberosidade maior" vem muitas vezes da leitura do app, que perde traço no colo. A redução no PS só é liberada quando a pessoa responde que procurou e não há traço no colo */
    /* 0.31: a série que apoia a redução no PS (Mackenzie 2021) só reduziu depois de duas incidências adequadas, e o resumo não separa a luxação posterior */
    else if (fxLux && soTM && f.semColo === 'sim' && f.lux === 'posterior') add('R02f', 'urg', 'Luxação posterior com fratura da tuberosidade maior: não reduza no PS sem o ortopedista. A série que apoia a redução no PS (86% de sucesso) não informa, no resumo, o resultado na luxação posterior. Peça TC se houver qualquer dúvida de traço no colo.', 'Regra de segurança', [SRC.mackenzie21]);
    else if (fxLux && soTM && f.semColo === 'sim' && nInc < 2) add('R02g', 'urg', 'Fratura-luxação com fratura isolada da tuberosidade maior, ' + (nInc === 0 ? 'sem as incidências informadas. Faltam duas incidências (AP e perfil escapular ou axilar)' : (f.v_ap ? 'vista só no AP. Falta a segunda incidência (perfil escapular ou axilar)' : 'vista em uma incidência só. Falta a segunda')) + ' antes de reduzir: ela confirma a direção da luxação e ajuda a procurar traço no colo. Na dúvida, não reduza: TC antes. Avaliação por ombrista.', 'Regra de segurança', [SRC.mackenzie21]);
    else if (fxLux && soTM && f.semColo === 'sim') add('R02b', 'urg', 'Fratura-luxação anterior com fratura isolada da tuberosidade maior: a redução fechada no PS, sob sedação, é aceitável. Numa série, com duas incidências adequadas antes, deu certo em 86% das tentativas, e o traço propagou para o colo em 0,5%. Faça raio-X depois da redução, para confirmar a redução e procurar traço no colo. Se houver qualquer dúvida de traço no colo, não reduza: TC antes. Avaliação por ombrista.', 'Coorte', [SRC.mackenzie21]);
    else if (fxLux && soTM && f.reduzidaPS === 'sim') add('R02e', 'urg', 'Fratura-luxação já reduzida no PS, mas não se sabe se há traço no colo. Procure o traço no raio-X depois da redução. Se a dúvida continuar, peça TC e avaliação por ombrista antes de decidir.', 'Regra de segurança');
    else if (fxLux) add('R02', 'urg', (soTM ? 'Só a tuberosidade maior está marcada, e ' + (f.semColo === 'nao_sei' ? 'não se sabe' : 'falta responder') + ' se há traço no colo. ' : '') + 'Fratura-luxação com traço no colo, ou sem certeza de que a fratura é só da tuberosidade maior: não reduza no PS. Peça TC antes de qualquer redução e a avaliação por ombrista. Com traço no colo sem desvio, a tentativa de redução no PS desviou o traço em 6 de 8 casos. No Delphi do Neer Circle, a fratura-luxação de quatro partes foi o único padrão com consenso para cirurgia em idosos com comorbidades. Os ensaios randomizados não cobrem fratura-luxação.', 'Coorte', [SRC.green22, SRC.robinson19, SRC.neer]);

    if (hsSusp) add('R03', 'cir', 'Suspeita de head-split ou traço articular: peça TC. O RX não é confiável para isso, e head-split teve 100% de acordo como gatilho de cirurgia em dois consensos. Numa série de osteossínteses de head-split houve 88% de complicações e 42% de necrose.', 'Consenso', [SRC.dach, SRC.floyd, SRC.peters]);
    if (hsConf) add('R51', 'op', 'Head-split ou traço articular confirmado na TC. Os ensaios randomizados e a posição canadense não cobrem esse padrão. Numa série de 30 casos, a osteossíntese teve complicações em 88% e necrose em 42%; os autores concluem que a reversa pode ser a opção mais previsível em idosos. Head-split é fator de decisão em dois consensos de especialistas.', 'Série de casos', [SRC.peters, SRC.dach, SRC.floyd, SRC.cochrane, SRC.lapner]);
    var TX04 = 'Só com o AP, a luxação posterior não pode ser excluída. Peça o perfil escapular ou a axilar.', TX04b = f.v_ax ? 'Luxação não excluída: confira na axilar se a cabeça está centrada na glenoide. Se não der para avaliar, peça TC.'
      : (f.v_y ? 'Luxação não excluída: confira no perfil escapular se a cabeça está centrada na glenoide. Se não der para avaliar, peça axilar, Velpeau ou TC.' : 'Luxação não avaliável nestas incidências: peça axilar, Velpeau ou TC.');
    var TX25 = 'Convulsão, choque elétrico ou alta energia aumentam a chance de luxação posterior: peça axilar, Velpeau ou TC antes de decidir.', TX40 = '';
    var semVista = !f.v_ap && !f.v_y && !f.v_ax, soAP = !semVista && !f.v_y && !f.v_ax;
    if (semVista) add('R04a', 'img', 'Informe as incidências disponíveis na etapa Achados.', 'Dado ausente');
    else if (soAP) add('R04', 'img', TX04, 'Prática padrão');
    else if (!f.v_ax) add('R04c', 'img', 'Sem axilar, a luxação é avaliada no perfil escapular: confira se a cabeça está centrada na glenoide. A luxação posterior passa despercebida em 50 a 79% das primeiras avaliações. Se o perfil não permitir, peça axilar, Velpeau ou TC.', 'Prática padrão', [SRC.luxpost]);
    if (f.lux === 'nao_avaliavel') add('R04b', 'img', TX04b, 'Prática padrão');
    if (has(m.axCentro)) {
      var foraGl = m.axCentro < 0 || m.axCentro > 100;
      if (foraGl && f.lux === 'nao') { TX40 = 'No axilar marcado, o centro da cabeça ficou fora da glenoide (' + fmt(m.axCentro, 0) + '%), mas a luxação está informada como ausente. Confira os pontos e a resposta.'; add('R40', 'img', TX40, 'Medida do app'); }
      else if (!foraGl && m.axCentro >= th.centroMin && m.axCentro <= th.centroMax) add('R41', 'img', 'No axilar marcado, a cabeça está centrada na glenoide (' + fmt(m.axCentro, 0) + '%), o que reforça a exclusão de luxação.', 'Medida do app');
      else if (!foraGl) add('R42', 'img', 'No axilar marcado, a cabeça está descentrada (' + fmt(m.axCentro, 0) + '%; o centro é 50%). Avalie subluxação.', 'Limiar de trabalho');
    }
    if (f.mec && !f.v_ax) add('R25', 'img', TX25, 'Regra de segurança');
    if ((partes34 || f.fx_ca) && f.headsplit !== 'suspeita' && !tcFeita) add('R26', 'img', 'Em padrões de três ou quatro partes ou de colo anatômico, o head-split e o desvio posterior da tuberosidade escapam do AP e do perfil. Considere TC.', 'Regra de segurança');
    [['AP', m.tiltAP], ['perfil', m.tiltPF], ['axilar', m.tiltAX]].forEach(function (t) {
      if (t[1] && t[1].max > th.inclinacao) add('R28' + t[0], 'img', 'A foto do ' + t[0] + ' está inclinada: os lados opostos do quadro diferem ' + fmt((t[1].max - 1) * 100, 0) + '%. Refaça de frente para a tela. Em simulação com 64 radiografias (pontos da base BLAB), 10° de inclinação mudaram o ângulo cervicodiafisário em 1,7° em média e 20°, em 3,6° (até 8,5°); de lado a foto empurra para o varo, e de cima esconde o varo.', 'Limiar de trabalho', [SRC.fotoinc]);
    });
    if (escRuim) add('R44', 'img', 'Confira H1 a H3: a escala parece errada (' + escalaMotivo(m) + '). As medidas em milímetros do AP ficam fora das regras até a conferência.', 'Limiar de trabalho');
    if (has(m.mmPerPx) && m.mmPerPx > th.mmPorPx) add('R45', 'img', 'Radiografia pequena na foto: amplie no visor e aproxime; medidas em milímetros pouco confiáveis. A escala está em ' + fmt(m.mmPerPx, 2) + ' mm por pixel, e 2 px de erro de marcação valem ' + fmt(2 * m.mmPerPx) + ' mm.', 'Limiar de trabalho');
    if (m.nsaAviso && NSA_AVISO[m.nsaAviso]) add('R46', 'img', 'O ângulo cervicodiafisário não foi calculado: ' + NSA_AVISO[m.nsaAviso] + '.', 'Medida do app');
    /* posição do braço: em tipoia, rotação interna ou posição não informada, o ângulo vem com a faixa equivalente em neutro (13 a 19° a menos) */
    var neu = anguloNeutro(m.nsa, f.rot), FXNEU = neu ? fmt(neu.lo, 0) + ' a ' + fmt(neu.hi, 0) + '°' : '', TXNEU = neu ? 'O ângulo medido, de ' + fmt(m.nsa, 0) + '°, equivale a cerca de ' + FXNEU + ' em neutro (' + ROT.min + ' a ' + ROT.max + '° a menos).' : '';
    if (neu && neu.tipoia) add('R24', 'mod', 'AP com o braço em rotação interna (tipoia): o ângulo parece mais valgo do que é. Em ombros sem fratura, a média foi de 145° na tipoia contra 132° em neutro; em fraturas fixadas com placa, a diferença entre rotação interna e neutro foi de cerca de 19°. ' + TXNEU + ' Um ângulo normal ou em valgo neste filme não exclui varo.', 'Estudo de medida', [SRC.rot1, SRC.rot2]);
    else if (neu) add('R24b', 'img', 'Informe a posição do braço no AP, junto da foto ou na etapa Achados: em tipoia ou rotação interna o ângulo aparece 13 a 19° maior que em neutro. Enquanto a posição não é informada, o rascunho trata o filme como se fosse de tipoia. ' + TXNEU, 'Estudo de medida', [SRC.rot1, SRC.rot2]);
    /* varo não excluído: o ângulo medido não é varo, mas a faixa em neutro cruza o corte de 120° */
    var varoNaoExcl = !!neu && m.nsa >= th.varo && neu.lo < th.varo;
    /* valgo acima de 150° nesse filme só conta como desvio quando a faixa em neutro inteira fica acima do corte */
    var valgoConta = has(m.nsa) && m.nsa > th.valgo && (!neu || !neu.tipoia || neu.lo > th.valgo);   /* só o filme declarado em tipoia desconta o valgo: posição em branco não tranquiliza */
    if (neu && has(m.nsa) && m.nsa > th.valgo && !valgoConta) add('R47', 'mod', 'Ângulo acima de 150° num AP em tipoia ou rotação interna: em neutro seria cerca de 13° a menos (' + FXNEU + ', 13 a 19° a menos). Em ombros sem fratura a média na tipoia foi de 145° com desvio padrão de 6°. Sozinho, este ângulo não conta como desvio em valgo.', 'Limiar de trabalho', [SRC.rot1, SRC.rot2]);

    var tr = Math.max(has(m.translPct) ? m.translPct : -1, has(m.pfTranslPct) ? m.pfTranslPct : -1), temTr = tr >= 0;
    /* 0.23: alerta vascular (Kriechling 2024): diáfise medializada com translação de 100% ou mais no AP, ou fratura-luxação. Não muda a caixa; aparece em destaque. */
    var vascMot = [];
    if (has(m.translPct) && m.translPct >= th.translSemContato && m.translDir === 'medial') vascMot.push('diáfise medializada, com translação de ' + fmt(m.translPct, 0) + '% no AP');
    if (fxLux && !semFx) vascMot.push(fxDuv ? 'luxação com suspeita de fratura' : 'fratura-luxação');
    var vascular = '';
    if (vascMot.length) {
      vascular = 'Alerta vascular (' + vascMot.join(' e ') + '): cheque os pulsos e a perfusão distal e compare com o outro lado. A isquemia pode estar mascarada pela circulação colateral: pulso palpável não exclui lesão arterial. Se houver dúvida, considere angio-TC. Numa série de lesões arteriais em fratura do úmero proximal, a diáfise medializada com separação completa teve razão de chances de 39,5, e a fratura-luxação, de 5,0.';
      add('R48', 'vasc', vascular, 'Coorte', [SRC.kriechling24]);
    }
    if (temTr && tr >= th.translSemContato) { cirMotivos.push('transl100'); add('R05', 'cir', 'Diáfise sem contato com a cabeça (translação de 100% ou mais): a posição canadense sugere cirurgia (recomendação condicional, com certeza muito baixa).', 'Consenso', [SRC.lapner]); }
    if (has(m.gtMm) && m.gtMm > th.tmCirurgia) { cirMotivos.push('tm10'); add('R06', 'cir', 'Tuberosidade maior desviada mais de 10 mm: a posição canadense sugere cirurgia (recomendação condicional, com certeza muito baixa).', 'Consenso', [SRC.lapner]); }
    else if (has(m.gtMm) && m.gtMm >= th.tmDesvio) add('R07', 'mod', 'Tuberosidade maior desviada entre 5 e 10 mm: as fontes divergem. A AO considera significativo acima de 5 mm, e a posição canadense só recomenda cirurgia acima de 10 mm. A radiografia subestima o desvio posterior. Em paciente ativo, discuta com ombrista.', 'Opinião de especialistas', [SRC.ao, SRC.lapner, SRC.tmtc]);
    else if (has(m.gtMm) && f.fx_tm) add('R07c', 'cons', 'Tuberosidade maior desviada menos de 5 mm: 97% de resultados bons ou excelentes sem cirurgia numa série de 135 pacientes.', 'Série de casos', [SRC.platzer]);

    var desv = [];
    if (has(m.nsa) && m.nsa < th.varo) desv.push('varo');
    if (valgoConta) desv.push('valgo');
    if (temTr && tr >= th.translDesvio) desv.push('translação');
    if (has(m.pfAng) && m.pfAng > th.angPerfil) desv.push('angulação no perfil');
    if (has(m.gtMm) && m.gtMm >= th.tmDesvio) desv.push('tuberosidade maior');
    var nMed = (has(m.nsa) ? 1 : 0) + (temTr ? 1 : 0) + (has(m.gtMm) ? 1 : 0) + (has(m.pfAng) ? 1 : 0);

    /* abaixo de 60 anos, o rascunho só tranquiliza com o conjunto mínimo medido e sem partes de Neer desviadas marcadas */
    /* 0.23: em qualquer idade, o verde só sai com as partes de Neer informadas e as medidas essenciais feitas (a decisão 6 da 0.21 dizia o contrário a partir de 60 anos) */
    var minFalta = [], partesOk = f.partes === '1' || f.partes === '2' || f.partes === '3' || f.partes === '4';
    if (!partesOk) minFalta.push('partes de Neer');
    if (!has(m.nsa)) minFalta.push('ângulo cervicodiafisário');
    if (has(age) && age >= th.idadeECR) { if (!temTr) minFalta.push('translação (no AP ou no perfil)'); }
    else if (!has(m.translPct)) minFalta.push('translação no AP');
    if (f.fx_tm && !has(m.gtMm)) minFalta.push('desvio da tuberosidade maior' + (escRuim && has(gtBruto) ? ' (escala a conferir)' : ''));
    /* 0.22: perfil informado e não marcado não tranquiliza (0.23: em qualquer idade; o desvio no perfil pode ser o único) */
    if (f.v_y && !has(m.pfAng)) minFalta.push('angulação e translação no perfil (o perfil foi informado e não foi marcado)');
    var partesDesv = f.partes === '2' || f.partes === '3' || f.partes === '4', graveDelphi = false;

    if (has(age) && age >= th.idadeECR) {
      /* 0.27: cada linha só aparece na população da própria fonte (o tubérculo maior isolado e a fratura sem desvio ficaram fora dos ensaios; reversa, placa e DelPhi são de 3 e 4 partes) */
      if (!soTM && !(f.partes === '1' && !desv.length)) add('R08', 'cons', 'A partir de 60 anos, o tratamento não operatório é o padrão: nos ensaios randomizados a cirurgia não deu melhor função em 1 e 2 anos e pode aumentar reoperações.', 'ECR', [SRC.cochrane, SRC.profher]);
      /* 0.23: 3 ou 4 partes a partir de 60 anos: dois ECRs de reversa contra não operatório (Miquel 2024, acima de 70; Hanisch 2026, 60 a 90) */
      if (f.partes === '3' || f.partes === '4') add('R49', 'op', 'Em fratura de 3 ou 4 partes, dois ensaios randomizados compararam a artroplastia reversa com o tratamento não operatório. Acima de 70 anos, Constant de 61,2 contra 52,4 com a reversa (diferença de 8,8, perto da diferença mínima importante). De 60 a 90 anos, WOOS de 76,9 contra 56,2, com 3 pseudartroses e 5 pacientes que migraram para cirurgia no grupo não operatório; o estudo é pequeno.', 'ECR', [SRC.miquel24, SRC.hanisch26],
        'Em 3 ou 4 partes, a reversa contra o não operatório: Constant de 61,2 contra 52,4 acima de 70 anos; WOOS de 76,9 contra 56,2 de 60 a 90 anos (estudo pequeno).');
      var temMed = has(m.nsa) || has(m.pfAng) || temTr;
      var grave = (has(m.nsa) && (m.nsa <= th.delphiVaro || m.nsa >= th.delphiValgo)) || (has(m.pfAng) && m.pfAng > th.angPerfil) || (temTr && tr > th.translDesvio);
      graveDelphi = age >= 65 && age <= 85 && !!grave;
      var r09fim = temMed ? (grave ? ' As medidas deste caso atingem esse desvio.' : ' As medidas deste caso não atingem esse desvio, tomando 135° como alinhamento normal.') : '';
      if (age >= 65 && age <= 85 && partes34) add('R09', 'op', 'Entre 65 e 85 anos, com desvio grave (mais de 45° de valgo ou 30° de varo no AP, mais de 45° no perfil, ou mais de 50% de desvio), a artroplastia reversa superou a placa (Constant 68,0 contra 54,6), sobretudo nas fraturas AO/OTA C2 e entre 65 e 74 anos.' + r09fim, 'ECR', [SRC.delphi],
        'Entre 65 e 85 anos, com desvio grave, a reversa superou a placa (Constant 68,0 contra 54,6).' + r09fim);
      if (age >= 65 && partes34) add('R34', 'op', 'Contra o tratamento não operatório, a reversa somou 8,5 pontos de Constant em 12 meses em três ensaios, abaixo da diferença mínima importante de 9,3.', 'ECR', [SRC.kussad]);
      if (partes34) add('R10', 'op', 'A placa em fraturas de 3 ou 4 partes, a partir de 60 anos, teve 45% de complicações e 22% de revisão.', 'ECR', [SRC.nitep]);
      if (age >= 80 && partes34) add('R11', 'op', 'A partir de 80 anos, a reversa só melhorou a dor em 12 meses, sem ganho funcional sobre o não operatório.', 'ECR', [SRC.lopiz19]);
    } else if (has(age)) {
      add('R13a', 'info', 'Abaixo de 60 anos, os ensaios randomizados são insuficientes para orientar a conduta.', 'ECR', [SRC.cochrane]);
      if (desv.length) add('R13b', 'cir', 'Fratura desviada (' + desv.join(', ') + ') abaixo de 60 anos: discuta redução e fixação com ombrista. No Delphi do Neer Circle houve consenso para operar quase todos os padrões desviados em jovens saudáveis.', 'Consenso', [SRC.neer]);
      else if (nMed > 0 && !minFalta.length && !partesDesv && !varoNaoExcl) add('R13c', 'cons', 'Nenhuma das medidas feitas atinge o limiar de desvio: tratamento não operatório.', 'Prática padrão');
    }
    var avisoIdade = '';
    if (has(age) && age >= 55 && age <= 65) {
      avisoIdade = 'Idade no limite das populações dos ensaios: o corte de 60 anos vem da população dos ensaios randomizados, e as fontes usam cortes de 50 a 80 anos. Entre 55 e 65 anos, um ano a mais ou a menos troca a sugestão do rascunho.';
      add('R43', 'info', avisoIdade, 'Limiar de trabalho', [SRC.cochrane]);
    }
    if (c.cog === 'grave' || c.indep === 'dependente' || comorbSim) add('R12', 'cons', 'Comprometimento cognitivo grave, dependência ou comorbidade grave pesam contra a artroplastia.', 'Critérios publicados', [SRC.lopiz26crit]);
    if (has(age) && age < 50 && partes34) add('R20', 'op', 'Num levantamento com 340 cirurgiões, a preferência abaixo de 50 anos, em padrões complexos, foi a placa.', 'Opinião de cirurgiões', [SRC.kersch]);
    if (has(age) && age > 70 && partes34) add('R20b', 'op', 'Num levantamento com 340 cirurgiões, a preferência acima de 70 anos foi a artroplastia reversa.', 'Opinião de cirurgiões', [SRC.kersch]);

    if (has(m.dti) && m.dti < th.dti) add('R14', 'mod', 'DTI abaixo de 1,4: sugere baixa densidade óssea local. O índice é contestado: num estudo independente a concordância entre observadores foi de 0,55, e ele não previu falha da placa. Use como modificador, não como chave entre fixação e artroplastia.', 'Critério publicado', [SRC.spross15, SRC.dasilva, SRC.moosmann]);
    if (has(m.nsa) && m.nsa < th.varoPlaca) add('R35', 'op', 'Ângulo pré-operatório abaixo de 110° foi fator independente de perda de redução depois de placa.', 'Coorte', [SRC.jung]);
    var hc = has(m.calcarMm), hh = has(m.hingeMm);
    if (hc && hh) {
      var curto = m.calcarMm < th.calcar, romp = m.hingeMm > th.dobradica;
      /* o critério segue pela distância total S1-S2; quando só o cavalgamento passa de 2 mm, a regra avisa (critério em definição com o ombrista) */
      var soAxial = romp && has(m.hingeTransMm) && m.hingeTransMm <= th.dobradica ? ' A dobradiça passa de 2 mm pela distância total, mas o desvio transversal é de ' + fmt(m.hingeTransMm) + ' mm: confira (critério em definição).' : '';
      if (curto && romp) add('R15', 'mod', 'Calcar menor que 8 mm e dobradiça medial rompida: preditores de isquemia da cabeça. Em idosos o valor preditivo positivo foi de 24,7%, então isso não indica artroplastia por si só.' + soAxial, 'Critério publicado', [SRC.hertel, SRC.vacc]);
      else if (curto || romp) add('R15b', 'mod', 'Um dos dois critérios de Hertel está presente (' + (curto ? 'calcar curto' : 'dobradiça rompida') + '). Sozinho, prediz pouco a isquemia da cabeça.' + (curto ? '' : soAxial), 'Critério publicado', [SRC.hertel, SRC.vacc]);
      else add('R15c', 'mod', 'Critérios de Hertel ausentes: isquemia da cabeça é improvável (valor preditivo negativo de 99,2% em idosos).', 'Critério publicado', [SRC.hertel, SRC.vacc]);
    }
    if (has(m.nsa) && m.nsa <= th.varoAcentuado) add('R16', 'mod', 'Varo acentuado. Confira a medida com zoom: é o parâmetro em que a leitura automática do RX mais falhou.', 'Limiar de trabalho', [SRC.spek]);
    if (has(m.pfAng) && m.pfAng > th.angPerfil) add('R23', 'mod', 'Angulação no perfil acima de 45°: desvio pela convenção de Neer, que a literatura descreve como arbitrária.', 'Limiar de trabalho');
    if (f.com_med) add('R22', 'mod', 'Cominuição medial: razão de chances de 4,4 para resultado funcional ruim depois de placa, e o calcar não restaurado prediz colapso em varo.', 'Critério publicado', [SRC.osterhoff, SRC.pade]);

    /* prognóstico sem cirurgia */
    var r30ruim = false;
    if (has(m.nsa)) {
      var pt;
      if (temTr && m.nsa <= th.hsaRuim && tr >= th.translDesvio) { pt = 'Ângulo até 90° com translação de 50% ou mais: pseudartrose de 83,7% sem cirurgia.'; r30ruim = true; }
      else if (temTr && m.nsa > th.hsaRuim && tr < th.translDesvio) pt = 'Ângulo acima de 90° com translação abaixo de 50%: pseudartrose em torno de 1% sem cirurgia.';
      else if (m.nsa > th.hsaBom) pt = 'Ângulo acima de 140°: pseudartrose de 0,8% sem cirurgia.';
      /* 0.22: sem a translação medida, o ângulo até 90° (ou a faixa em neutro que chega a 90°) não exclui o grupo de 83,7% */
      else if (!temTr && (m.nsa <= th.hsaRuim || (neu && neu.lo <= th.hsaRuim))) pt = 'Ângulo ' + (m.nsa <= th.hsaRuim ? 'até 90°' : 'que pode chegar a 90° em neutro') + ' e translação não medida: o grupo de pseudartrose de 83,7% sem cirurgia (ângulo até 90° com translação de 50% ou mais) não foi excluído. Meça a translação.';
      else pt = 'Ângulo até 140°: pseudartrose de 12,4% sem cirurgia, no conjunto desse grupo.' + (temTr ? '' : ' A translação não foi medida.');
      /* o grupo segue pelo ângulo medido; quando a faixa em neutro cruza um corte da regra (90° ou 140°), a frase leva a ressalva */
      var cortesR30 = neu ? [th.hsaRuim, th.hsaBom].filter(function (k) { return m.nsa > k && neu.lo <= k; }) : [];
      var ressalva = cortesR30.length ? ' Ressalva: ' + neu.filme + '; em neutro o ângulo seria de cerca de ' + FXNEU + ', faixa que cruza o corte de ' + cortesR30.join('° e o de ') + '° desta regra, e não se sabe em que posição do braço o estudo mediu. O percentual acima vale para o ângulo medido neste filme.' : '';
      add('R30', 'prog', pt + ' Coorte de 2.230 pacientes; a forma de medir do estudo pode diferir da deste app.' + ressalva, 'Coorte', [SRC.goudie], pt);
      /* o corte de 119° de Jacxsens foi medido no AP em rotação interna: a regra só vale nesse filme */
      if (m.nsa < th.varoFuncao && f.rot === 'interna') add('R33', 'prog', 'Varo abaixo de 119° neste AP em tipoia ou rotação interna. O corte foi medido no AP em rotação interna, e por isso o rascunho só o aplica a esse filme: somado a tuberosidade maior alta no perfil, foi o pior grupo de função sem cirurgia numa coorte de 272 pacientes. Lido só no resumo.', 'Coorte', [SRC.jacxsens]);
    }
    if (tabacoSim) add('R31', 'prog', 'Tabagismo é preditor independente de pseudartrose.', 'Coorte', [SRC.goudie]);
    if (has(age)) add('R32', 'prog', 'Sem cirurgia, a consolidação foi de 98% e o Constant médio de 74 numa revisão de 650 pacientes. Imobilizar por uma semana em vez de três não mudou dor nem função até dois anos.', 'Revisão e ECR', [SRC.iyengar, SRC.martinez]);

    var temCir = items.some(function (i) { return i.kind === 'cir'; });
    if (temCir) add('R19', 'img', 'Se a cirurgia for considerada, a TC com reconstrução 3D ajuda no planejamento.', 'Consenso', [SRC.neer]);
    if (has(age) && age >= 65) add('R18', 'info', 'Para pesar o risco: há uma calculadora de mortalidade em 1 ano, validada externamente, para pacientes a partir de 65 anos.', 'Modelo validado', [SRC.mort]);
    add('R17', 'info', 'Num ensaio em rádio distal, ler a imagem no celular aumentou a indicação de cirurgia (89% contra 78%). Confirme no PACS antes de indicar.', 'ECR', [SRC.chen]);

    var falta = [];
    if (!has(m.nsa)) falta.push('ângulo cervicodiafisário');
    if (!has(m.translPct)) falta.push('translação no AP');
    if (f.v_y && !has(m.pfAng)) falta.push('angulação e translação no perfil');
    if (!has(m.gtMm) && (f.fx_tm || (escRuim && has(gtBruto)))) falta.push('desvio da tuberosidade maior' + (escRuim && has(gtBruto) ? ' (escala a conferir)' : ''));
    if (!has(m.dti)) falta.push('DTI');

    /* Precedência da caixa: urgência > falta excluir luxação > dados que faltam > critério de cirurgia > alerta (âmbar) > falta a translação (a partir de 60) > varo não excluído pela posição do braço > medida limítrofe > verde. */
    var urg = items.some(function (i) { return i.kind === 'urg'; });
    var faltaLux = [];
    if (f.lux === 'nao_avaliavel') faltaLux.push(TX04b);
    if (soAP) faltaLux.push(TX04);
    if (f.mec && !f.v_ax) faltaLux.push(TX25);
    if (TX40) faltaLux.push(TX40);
    /* resposta que pode ter vindo da IA, em caso salvo antes da 0.21, só vale depois de confirmada pelo médico */
    var conf = Array.isArray(f.confirmar) ? f.confirmar : [], luxMed = !!f.lux && conf.indexOf('lux') < 0, hsMed = !!f.headsplit && conf.indexOf('headsplit') < 0;
    var alertas = [];
    if (has(age) && age >= th.idadeECR && r30ruim) { alertaTipos.push('goudie'); alertas.push('Ângulo até 90° com translação de 50% ou mais: pseudartrose de 83,7% sem cirurgia numa coorte de 2.230 pacientes; a forma de medir do estudo pode diferir da deste app.'); }
    /* 0.27: o DelPhi incluiu só 3 e 4 partes. Fora disso o alerta continua (a caixa não sai verde com esse desvio), com texto próprio. */
    if (graveDelphi) alertaTipos.push('delphi');
    if (graveDelphi && !partes34) alertas.push(f.partes === '2'
      ? 'Desvio grave em 2 partes: as medidas atingem o desvio grave usado no ensaio DelPhi (65 a 85 anos), que só incluiu fraturas de 3 e 4 partes. Nos ensaios de 2 partes, operar não melhorou a função, e a reversa não foi testada em 2 partes. Confira as partes e as medidas antes de decidir.'
      : 'As medidas atingem o desvio grave usado no ensaio DelPhi (65 a 85 anos), que só incluiu fraturas de 3 e 4 partes. Confira as partes de Neer informadas antes de decidir.');
    else if (graveDelphi) alertas.push('As medidas atingem o desvio grave do ensaio DelPhi (65 a 85 anos), em que a artroplastia reversa superou a placa (Constant 68,0 contra 54,6). Contra o tratamento não operatório, a reversa somou 8,5 pontos de Constant em 12 meses em três ensaios, abaixo da diferença mínima importante de 9,3.');

    /* 0.22, trava 2: a partir de 60 anos, ângulo no corte de varo ou abaixo sem a translação medida não tranquiliza (o grupo de 83,7% não foi excluído) */
    var faltaTr = has(age) && age >= th.idadeECR && has(m.nsa) && m.nsa <= th.varo && !temTr;
    var TXTR = 'Com ângulo até 90° e translação de 50% ou mais, a pseudartrose sem cirurgia foi de 83,7% numa coorte de 2.230 pacientes; com ângulo acima de 90° e translação abaixo de 50%, em torno de 1%. Sem a translação, o grupo de 83,7% não está excluído.';
    /* 0.22, trava 1: varo não excluído pela posição do braço vale em qualquer idade. Abaixo de 60 anos, o corte é o de varo (120°); a partir de 60,
       os cortes de ângulo que mudam a caixa nessa idade: 105° do desvio grave do DelPhi (65 a 85 anos) e 90° do grupo de 83,7% (com translação de 50% ou mais).
       Num AP em tipoia, ou sem a posição informada, sem o ângulo medido, a partir de 60 anos o varo também não está excluído. */
    var cortesVaro60 = [], idMatheron = has(age) && age >= th.idadeECR && age < 65;
    /* 0.23: de 60 a 64 anos (fora da faixa do DelPhi), o corte de 115° em neutro de Matheron 2024: abaixo dele, pior resultado funcional sem cirurgia */
    var varoRel = idMatheron && has(m.nsa) && m.nsa < th.varoMatheron;
    if (varoRel) add('R50', 'mod', 'Varo abaixo de 115° (ângulo de ' + fmt(m.nsa, 0) + '° neste AP' + (neu ? ', ainda menor em neutro' : '') + '): numa coorte de fraturas de 3 e 4 partes tratadas sem cirurgia, o ângulo abaixo de 115° teve pior Oxford Shoulder Score. Em 2 partes impactadas em varo, noutra coorte, o grau de varo não piorou a função em 1 ano. Entre 60 e 64 anos não há ensaio randomizado que decida.', 'Coorte', [SRC.matheron24, SRC.cb2004]);
    if (has(age) && age >= th.idadeECR && neu) {
      if (idMatheron && m.nsa >= th.varoMatheron && neu.lo < th.varoMatheron) cortesVaro60.push(th.varoMatheron);
      if (age >= 65 && age <= 85 && m.nsa > th.delphiVaro && neu.lo <= th.delphiVaro) cortesVaro60.push(th.delphiVaro);
      if (temTr && tr >= th.translDesvio && m.nsa > th.hsaRuim && neu.lo <= th.hsaRuim) cortesVaro60.push(th.hsaRuim);
    }
    var semAngTipoia = has(age) && age >= th.idadeECR && !has(m.nsa) && f.rot !== 'neutra' && f.rot !== 'externa';
    var CORTE_NOME = {}; CORTE_NOME[th.delphiVaro] = th.delphiVaro + '° do desvio grave do ensaio DelPhi (65 a 85 anos)'; CORTE_NOME[th.hsaRuim] = th.hsaRuim + '° do grupo de pseudartrose de 83,7%'; CORTE_NOME[th.varoMatheron] = th.varoMatheron + '° de Matheron 2024 (varo com pior resultado sem cirurgia, aplicado de 60 a 64 anos)';

    /* 0.22, trava 4: medida dentro do erro de medida de um corte que muda a caixa nesta idade. Para o varo, vale o menor valor plausível
       (a faixa em neutro, quando o filme é de tipoia ou sem a posição informada). */
    var limite = [], E = ERRO_MED, angEf = has(m.nsa) ? (neu ? neu.lo : m.nsa) : null, vistos = {};
    function lim(chave, nome, v, corte, banda, un, d) {
      if (!has(v) || Math.abs(v - corte) > banda || vistos[chave + corte]) return;
      vistos[chave + corte] = true;
      limite.push({ medida: chave, valor: v, corte: corte, banda: banda,
        texto: nome + ' de ' + fmt(v, d) + un + ', a ' + fmt(Math.abs(v - corte), d) + un + ' do corte de ' + corte + un + ': dentro do erro de medida entre especialistas (±' + fmt(banda, d) + un + ').' });
    }
    var NOME_ANG = neu ? 'Ângulo em neutro estimado' : 'Ângulo cervicodiafisário';
    if (has(age) && age < th.idadeECR) {
      lim('nsa', NOME_ANG, angEf, th.varo, E.anguloGraus, '°', 0);
      lim('nsa', 'Ângulo cervicodiafisário', m.nsa, (neu && neu.tipoia) ? th.valgo + ROT.max : th.valgo, E.anguloGraus, '°', 0);
      lim('transl', 'Translação', temTr ? tr : null, th.translDesvio, E.translacaoPct, '%', 0);
      lim('transl', 'Translação', temTr ? tr : null, th.translSemContato, E.translacaoPct, '%', 0);
      lim('gt', 'Desvio da tuberosidade maior', m.gtMm, th.tmDesvio, E.distanciaMm, ' mm', 1);
      lim('gt', 'Desvio da tuberosidade maior', m.gtMm, th.tmCirurgia, E.distanciaMm, ' mm', 1);
      lim('pf', 'Angulação no perfil', m.pfAng, th.angPerfil, E.perfilGraus, '°', 0);
    } else if (has(age)) {
      lim('gt', 'Desvio da tuberosidade maior', m.gtMm, th.tmCirurgia, E.distanciaMm, ' mm', 1);
      lim('transl', 'Translação', temTr ? tr : null, th.translSemContato, E.translacaoPct, '%', 0);
      if (idMatheron) lim('nsa', NOME_ANG, angEf, th.varoMatheron, E.anguloGraus, '°', 0);
      if (age >= 65 && age <= 85) {
        lim('nsa', NOME_ANG, angEf, th.delphiVaro, E.anguloGraus, '°', 0);
        lim('nsa', 'Ângulo cervicodiafisário', m.nsa, th.delphiValgo, E.anguloGraus, '°', 0);
        lim('pf', 'Angulação no perfil', m.pfAng, th.angPerfil, E.perfilGraus, '°', 0);
        lim('transl', 'Translação', temTr ? tr : null, th.translDesvio, E.translacaoPct, '%', 0);
      }
      if (temTr && tr >= th.translDesvio - E.translacaoPct) lim('nsa', NOME_ANG, angEf, th.hsaRuim, E.anguloGraus, '°', 0);
      if (has(angEf) && angEf <= th.hsaRuim + E.anguloGraus) lim('transl', 'Translação', temTr ? tr : null, th.translDesvio, E.translacaoPct, '%', 0);
    }
    /* 0.24: AP inclinado (cantos do filme marcados, lados opostos diferindo mais de 10%) com o ângulo medido: a caixa não sai verde.
       Simulação na base BLAB (64 AP): a 20° de inclinação o ângulo muda 3,6° em média e até 8,5°, e 4 radiografias cruzam o corte de varo. */
    if (m.tiltAP && m.tiltAP.max > th.inclinacao && has(m.nsa)) limite.push({ medida: 'foto', valor: m.tiltAP.max, corte: th.inclinacao, banda: 0,
      texto: 'Foto do AP inclinada (lados opostos do quadro diferindo ' + fmt((m.tiltAP.max - 1) * 100, 0) + '%): a inclinação muda o ângulo cervicodiafisário (3,6° em média a 20°, até 8,5°). Refaça a foto de frente para a tela.' });
    var soFoto = limite.length > 0 && limite.every(function (l) { return l.medida === 'foto'; });
    var level, title, lead, estado, semFise = has(age) && age < 18 && c.fise !== 'fechada', avisoFise = '';   /* 0.30: placa de crescimento aberta ou não conferida */
    /* 0.30: duas partes só com o colo anatômico ou a tuberosidade menor: os estudos por trás do app não cobrem, e a lista do colo cirúrgico não serve */
    var raro2 = f.partes === '2' && !f.fx_cc && (!!f.fx_ca || !!f.fx_tme);
    /* a caixa "Varo não excluído". 0.29: também com medidas incompletas (varoAntes), senão faltar uma medida abriria a lista de opções que a medida completa trava */
    function caixaVaro() {
      if (age < th.idadeECR) { estado = 'varo_nao_excluido'; level = 'warn'; title = 'Varo não excluído neste filme'; lead = (neu.tipoia ? 'O AP foi feito em tipoia ou rotação interna' : 'A posição do braço no AP não foi informada, e o rascunho trata o filme como se fosse de tipoia') + '. ' + TXNEU + ' Essa faixa cruza o corte de varo de ' + th.varo + '°. Repita o AP em neutro ou meça no controle: o rascunho não sugere tratamento não operatório só por este ângulo.'; }
      else { estado = 'varo_nao_excluido'; level = 'warn'; title = 'Varo não excluído neste filme'; lead = (neu.tipoia ? 'O AP foi feito em tipoia ou rotação interna' : 'A posição do braço no AP não foi informada, e o rascunho trata o filme como se fosse de tipoia') + '. ' + TXNEU + ' Essa faixa cruza o corte de ' + cortesVaro60.map(function (k) { return CORTE_NOME[k]; }).join(' e o de ') + '. Repita o AP em neutro ou meça no controle: o rascunho não sugere tratamento não operatório só por este ângulo.'; }
    }
    var varoAntes = minFalta.length > 0 && partesOk && !soTM && (age < th.idadeECR ? (varoNaoExcl && f.partes === '1') : (cortesVaro60.length > 0 && !p34));
    if (urg) { estado = 'urgente'; level = 'crit'; title = 'Avaliação urgente pelo ortopedista'; lead = 'Há bandeira vermelha ou fratura-luxação. O restante da análise fica em segundo plano.';
      /* 0.23: o que fazer na fratura-luxação vai na própria caixa (reduzir ou não no PS) */
      var urgTx = items.filter(function (i) { return i.kind === 'urg'; }).map(function (i) { return i.text; });
      if (urgTx.length) lead = urgTx.join(' ') + ' O restante da análise fica em segundo plano.'; }
    else if (c.menor === true) { estado = 'sem_idade'; level = 'warn'; title = 'O app não serve para menores de 16 anos'; lead = 'A placa de crescimento muda a leitura da radiografia e o tratamento: nem a leitura nem a proposta deste app valem. Siga a rotina de ortopedia pediátrica.'; }
    else if (faltaLux.length) { estado = 'falta_luxacao'; level = 'warn'; title = 'Falta excluir luxação'; lead = 'O rascunho não sugere conduta enquanto a luxação não for excluída.';
      /* 0.30: o título não esconde a resposta principal */
      if (semFx) title = 'Nenhuma fratura do úmero proximal vista, mas falta excluir luxação'; else if (fxDuv) { title = 'Suspeita de fratura, e falta excluir luxação'; lead = LEAD_DUV_FX; } }
    else if (semFx && luxMed) { estado = 'sem_fratura'; level = 'na'; title = TIT_SEM_FX; lead = LEAD_SEM_FX; }
    else if (fxDuv && luxMed) { estado = 'suspeita_fratura'; level = 'warn'; title = TIT_DUV_FX; lead = LEAD_DUV_FX; }   /* 0.30 */
    else if (semFise) { estado = 'sem_fise'; level = 'warn'; title = c.fise === 'aberta' ? 'Placa de crescimento aberta: as regras de adulto não valem' : 'Confirme se a placa de crescimento está fechada'; lead = (c.fise === 'aberta' ? 'Os estudos por trás deste app são de adultos' : 'Aos 16 e 17 anos ela pode estar aberta, e os estudos por trás deste app são de adultos') + ': sem a placa fechada, o rascunho não propõe tratamento, e o leitor pode confundir a placa com fratura. Discuta com ortopedia pediátrica.'; }   /* 0.30 */
    else if (!has(age)) { estado = 'sem_idade'; level = 'na'; title = 'Informe a idade para ver a sugestão'; lead = 'A evidência muda aos 60 anos, então o rascunho não sugere nada sem a idade.'; }
    else if (!luxMed || !hsMed) {
      estado = 'sem_resposta'; level = 'na';
      if (f.lux && f.headsplit) { title = 'Confirme luxação e head-split'; lead = 'Este caso foi salvo numa versão em que a IA podia preencher luxação e head-split, e a resposta coincide com a sugestão dela. Confirme ou troque a resposta na etapa Achados: o rascunho só sugere com as duas respostas dadas pelo médico.'; }
      else if (f.lux) { title = 'Falta excluir head-split'; lead = 'A radiografia deixa passar o traço que entra na articulação, e ele muda a conduta. Procure o duplo contorno da cabeça; na dúvida, peça TC.'; }
      else { title = 'Responda sobre luxação e head-split'; lead = 'São os dois achados que mais mudam a conduta e os que o AP e o perfil mais deixam passar. O rascunho não sugere nada sem essas duas respostas.'; }
    }
    else if (raro2 && !semVista && !hsSusp && !hsConf) { estado = 'sem_padrao_raro'; level = 'warn'; title = 'Padrão raro: discuta com ombrista'; lead = 'Duas partes sem traço no colo cirúrgico, com fratura ' + (f.fx_ca && f.fx_tme ? 'do colo anatômico e da tuberosidade menor' : f.fx_ca ? 'do colo anatômico' : 'da tuberosidade menor') + ', é um padrão que os ensaios quase não incluíram: o rascunho não lista opções. Considere TC para confirmar o traço.'; }
    else if (semVista) { estado = 'sem_incidencias'; level = 'na'; title = 'Informe as incidências disponíveis'; lead = 'Sem saber quais incidências existem, o rascunho não considera a luxação excluída e não sugere nada.'; }
    else if (hsConf) { estado = 'head_split'; level = 'warn'; title = 'Head-split ou traço articular confirmado na TC: decisão com ombrista'; lead = 'A TC confirmou head-split ou traço articular. Os ensaios randomizados e a posição canadense não cobrem esse padrão: o rascunho não aponta um padrão, e a ordem da lista não é preferência.'; }
    else if (hsSusp) { estado = 'tc_antes'; level = 'warn'; title = 'Peça TC antes de decidir'; lead = 'Há suspeita de head-split ou traço articular. A radiografia não é confiável para isso, e o achado muda a conduta: o rascunho não sugere tratamento antes da TC.'; }
    else if (age < th.idadeECR && nMed === 0 && !temCir) { estado = 'sem_medidas'; level = 'na'; title = 'Marque os pontos para ver a sugestão'; lead = 'Nenhuma medida de desvio foi feita. O rascunho só sugere tratamento não operatório como padrão com as partes de Neer e as medidas essenciais.' + (minFalta.length ? ' Falta: ' + minFalta.join(', ') + '.' : '');
      /* 0.29: com as partes de Neer, a proposta sai pela classificação e pelo paciente (o estrato), sem padrão e dizendo o que não foi verificado */
      if (soTM && !has(m.gtMm)) { title = TIT_TM_SEM; lead = LEAD_TM_SEM; }
      else if (partesOk) { title = TIT_SEM_MED; lead = LEAD_SEM_MED + (minFalta.length ? ' Falta: ' + minFalta.join(', ') + '.' : ''); } }
    else if (temCir && age >= th.idadeECR) { estado = 'excecao_cirurgia'; level = 'warn'; title = 'Padrão não operatório, com critério para discutir cirurgia'; lead = 'A evidência geral favorece não operar nesta idade, mas este caso tem ' + critCir() + '.';
      /* 0.27: o título acompanha o padrão da fratura; o estado e a cor não mudam */
      if (soTM && cirMotivos.indexOf('tm10') >= 0) { title = 'Tubérculo maior isolado desviado mais de 10 mm: fora dos ensaios, discuta a fixação com ombrista'; lead = 'Os ensaios randomizados e a posição canadense não incluíram o tubérculo maior isolado. Acima de 10 mm de desvio, a escolha entre fixar e não operar é do ombrista, com o paciente.'; }
      else if (p34) { title = 'Decisão compartilhada, com critério para discutir cirurgia'; lead = 'Fratura em ' + f.partes + ' partes a partir de 60 anos. O tratamento não operatório e a artroplastia reversa são opções a discutir com o paciente, e este caso tem ' + critCir() + '.'; } }
    else if (temCir) { estado = 'discutir_cirurgia'; level = 'warn'; title = 'Discutir cirurgia com ombrista'; lead = 'Há critério de desvio numa faixa etária em que os consensos favorecem operar.'; }
    else if (escRuim && has(gtBruto)) { estado = 'sem_escala'; level = 'na'; title = 'Confira a escala para ver a sugestão'; lead = 'O círculo da cabeça (H1 a H3) parece errado, e o desvio da tuberosidade maior em milímetros não é confiável. Confira os três pontos: o rascunho não sugere conduta com a escala em dúvida.'; }
    else if (faltaTr) { estado = 'falta_translacao'; level = 'warn'; title = 'Falta medir a translação'; lead = 'Ângulo de ' + fmt(m.nsa, 0) + '°, no corte de varo (' + th.varo + '°) ou abaixo, e a translação entre a cabeça e a diáfise não foi medida. ' + TXTR + ' Marque S1, S2 e a diáfise (P1, P2, X1, X4) no AP, ou os pontos do perfil: o rascunho não sugere conduta sem a translação.'; }
    else if (alertas.length) { estado = 'alerta'; level = 'warn'; title = 'Padrão não operatório, com alerta'; lead = 'Nesta idade, operar não deu melhor resultado funcional nos ensaios randomizados, mas as medidas deste caso pedem atenção antes de decidir.';
      if (p34) { title = 'Decisão compartilhada, com alerta: não operatório ou artroplastia reversa'; lead = 'Fratura em ' + f.partes + ' partes a partir de 60 anos. O tratamento não operatório e a artroplastia reversa são opções a discutir com o paciente, e as medidas deste caso pedem atenção antes de decidir.'; } }
    else if (varoAntes) { caixaVaro(); lead += ' Falta também: ' + minFalta.join(', ') + '.'; }
    else if (minFalta.length) { estado = 'sem_medidas'; level = 'na'; title = 'Faltam dados para ver a sugestão'; lead = 'O rascunho só sugere tratamento não operatório como padrão com as partes de Neer informadas e as medidas essenciais feitas. Falta: ' + minFalta.join(', ') + '.';
      if (soTM && !has(m.gtMm)) { title = TIT_TM_SEM; lead = LEAD_TM_SEM; }
      else if (f.partes === '1' && desv.length) { title = 'Achados e medidas não batem: confira'; lead = 'Você marcou uma parte (sem desvio), mas uma das medidas feitas atinge o limiar de desvio. Confira os pontos e as partes antes de seguir. Falta também: ' + minFalta.join(', ') + '.'; }
      else if (partesOk) { title = nMed ? TIT_MED_INC : TIT_SEM_MED; lead = (nMed ? LEAD_MED_INC : LEAD_SEM_MED) + ' Falta: ' + minFalta.join(', ') + '.'; } }
    else if (age >= th.idadeECR && (f.partes === '3' || f.partes === '4')) { estado = 'decisao_compartilhada'; level = 'warn'; title = 'Decisão compartilhada: não operatório ou artroplastia reversa'; lead = 'Fratura em ' + f.partes + ' partes a partir de 60 anos. O tratamento não operatório e a artroplastia reversa são opções a discutir com o paciente: em dois ensaios randomizados recentes a reversa deu melhor função, com ganho perto da diferença mínima importante.' + ((c.demanda === 'baixa' || c.indep === 'dependente' || c.cog === 'grave' || comorbSim) ? ' Baixa demanda, dependência, cognição comprometida ou comorbidade grave pesam a favor do não operatório.' : ''); }
    else if (varoRel) { estado = 'varo_relevante'; level = 'warn'; title = 'Varo relevante: discuta antes de decidir'; lead = 'Ângulo de ' + fmt(m.nsa, 0) + '°' + (neu ? ' neste AP (em neutro seria ainda menor)' : ' em neutro') + ', abaixo de 115°. Numa coorte de fraturas de 3 e 4 partes tratadas sem cirurgia, o varo abaixo de 115° teve pior resultado funcional; em 2 partes impactadas em varo, noutra coorte, o grau de varo não piorou a função em 1 ano. Entre 60 e 64 anos não há ensaio randomizado que decida: o rascunho não sugere o não operatório como padrão neste caso.'; }
    else if (age < th.idadeECR && partesDesv) { estado = 'nao_bate'; level = 'warn'; title = 'Achados e medidas não batem: confira'; lead = 'Você marcou ' + { '2': 'duas', '3': 'três', '4': 'quatro' }[f.partes] + ' partes de Neer (segmento desviado mais de 1 cm ou 45°), mas nenhuma das medidas feitas atinge o limiar de desvio. Confira os pontos e as partes antes de seguir; o rascunho não sugere conduta com essa diferença.'; }
    else if (age < th.idadeECR && varoNaoExcl) caixaVaro();
    else if (cortesVaro60.length) caixaVaro();
    else if (semAngTipoia) { estado = 'varo_nao_excluido'; level = 'warn'; title = 'Varo não excluído neste filme'; lead = (f.rot === 'interna' ? 'O AP foi feito em tipoia ou rotação interna' : 'A posição do braço no AP não foi informada, e o rascunho trata o filme como se fosse de tipoia') + ', e o ângulo cervicodiafisário não foi medido. Nesse filme o ângulo aparece 13 a 19° maior que em neutro, e o varo passa despercebido. Marque a cabeça (H1 a H3) e a diáfise, ou repita o AP em neutro: o rascunho não sugere tratamento não operatório sem excluir o varo.'; }
    else if (limite.length) { estado = 'limitrofe'; level = 'warn'; title = 'Medida no limite: confira antes de decidir'; lead = soFoto ? 'Sem essa ressalva, a sugestão seria tratamento não operatório como padrão. Mas a foto do AP está inclinada, e a inclinação muda o ângulo o bastante para trocar a sugestão. Refaça a foto de frente para a tela e marque de novo.' : 'Sem essa medida, a sugestão seria tratamento não operatório como padrão. Mas ' + (limite.length === 1 ? 'uma medida que muda a caixa está' : 'há medidas que mudam a caixa') + ' dentro do erro de medida de um corte: 1 ou 2 pixels de diferença na marcação trocariam a sugestão. Meça de novo com zoom ou no PACS.'; }
    else { estado = 'padrao'; level = 'ok'; title = 'Tratamento não operatório como padrão'; lead = age >= th.idadeECR ? 'Nesta idade, operar não deu melhor resultado funcional nos ensaios randomizados.' : 'As medidas feitas não atingem os limiares de desvio.';
      /* 0.27: o verde do tubérculo maior isolado e o da fratura sem desvio não citam ensaios que não incluíram esses padrões */
      if (soTM && has(m.gtMm)) lead = m.gtMm < th.tmDesvio ? 'Tubérculo maior isolado com desvio abaixo de 5 mm: numa série de 135 pacientes tratados sem cirurgia, 97% tiveram resultado bom ou excelente. Os ensaios randomizados não incluíram o tubérculo maior isolado.'
        : 'Tubérculo maior isolado com desvio de 5 a 10 mm: não há ensaio randomizado, e as fontes divergem sobre fixar a partir de 5 mm. Em paciente ativo, discuta com ombrista.';
      else if (age >= th.idadeECR && f.partes === '1' && !desv.length) lead = 'Fratura sem desvio (1 parte): sem cirurgia, a consolidação foi de 98% numa revisão de séries. Os ensaios de cirurgia incluíram fraturas desviadas.'; }

    /* 0.29: o app mediu mais de 10 mm na tuberosidade maior e quem leu não a marcou como fraturada: a medida não entra na conduta, mas a caixa não tranquiliza com ela pendente */
    if (level === 'ok' && !semFx && has(m.gtFora) && m.gtFora > th.tmCirurgia) { estado = 'limitrofe'; level = 'warn'; title = 'Confira a tuberosidade maior antes de decidir'; lead = 'Sem essa ressalva, a sugestão seria tratamento não operatório como padrão. Mas os pontos do app dão ' + fmt(m.gtFora, 1) + ' mm de desvio na tuberosidade maior, que não está marcada como fraturada. Se ela está fraturada, marque; se não está, confira os pontos dela (T1 e T2).'; }
    if (semFise && estado !== 'sem_fise') { avisoFise = c.fise === 'aberta' ? 'Placa de crescimento aberta: as regras deste app são de adulto e não valem aqui. Discuta com ortopedia pediátrica.' : 'Falta confirmar se a placa de crescimento está fechada: sem isso, as regras deste app, que são de adulto, não valem. Discuta com ortopedia pediátrica.'; lead += ' ' + avisoFise; }
    var semAdulto = semFise || c.menor === true;
    if (semFx || fxDuv || semAdulto) { falta = []; minFalta = []; limite = []; items = items.filter(function (i) { return i.kind === 'urg' || i.kind === 'img' || i.kind === 'info'; }); }   /* sem fratura vista, só suspeitada, ou com placa de crescimento não fechada, nada de tratamento de fratura de adulto */
    if (semAdulto && hsSusp) items.push({ id: 'R03', kind: 'img', text: 'Suspeita de head-split ou traço articular: peça TC.', ev: 'Prática padrão', src: [] });
    return { nMed: nMed, estado: estado, level: level, title: title, lead: lead, items: items, falta: falta, desvio: desv, fired: items.map(function (i) { return i.id; }),
      faltaLux: estado === 'falta_luxacao' ? faltaLux : [], alertas: (estado === 'alerta' || estado === 'falta_translacao') ? alertas : [], avisoIdade: avisoIdade, anguloNeutro: neu ? { lo: neu.lo, hi: neu.hi, tipoia: neu.tipoia } : null, ecr: has(age) && age >= th.idadeECR,
      limite: limite, faltaTranslacao: faltaTr, minFalta: has(age) ? minFalta : [], vascular: vascular,
      soTM: soTM, partesDesv: partesDesv, r30ruim: r30ruim, graveDelphi: graveDelphi, varoRel: varoRel, cirMotivos: cirMotivos, alertaTipos: alertaTipos, hsConfirmado: hsConf, luxReduzida: luxReduzida, p34: p34, avisoFise: avisoFise, orienta: c.menor === true ? '' : semFx ? LEAD_SEM_FX : fxDuv ? LEAD_DUV_FX : '' };
  }

  /* Linha fixa sob a caixa: o que o St. Gallen indicaria e, quando ele e a caixa apontam para lados diferentes, o motivo. */
  /* a opção do estrato que corresponde ao que o St. Gallen indicaria (pelo texto da conduta) */
  function sgaOpcoes(conduta) {
    if (/^Não operatório/.test(conduta)) return ['naoop'];
    if (/tuberosidade/.test(conduta)) return ['fixtm', 'fix'];
    if (/^Osteossíntese/.test(conduta)) return ['placa', 'fix'];
    if (/^Artroplastia reversa/.test(conduta)) return ['reversa', 'artro'];
    if (/^Hemiartroplastia/.test(conduta)) return ['hemi', 'artro'];
    return [];
  }
  function sgaLinha(res, sg, est) {
    if (sg && sg.naoVale) return { linha: sg.naoVale, opera: null, diverge: false, frase: '' };
    if (!sg || sg.falta || !sg.conduta) return { linha: 'St. Gallen 2019 indicaria: faltam dados para percorrer a árvore (' + ((sg && sg.falta) || ['idade']).join(', ') + ').', opera: null, diverge: false, frase: '' };
    var opera = !/^Não operatório/.test(sg.conduta), estd = res ? res.estado : '';
    var naoOp = estd === 'padrao' || estd === 'alerta', cir = estd === 'excecao_cirurgia' || estd === 'discutir_cirurgia', frase = '';
    var SGA = 'o St. Gallen é um algoritmo de nível III, e na validação externa a conduta coincidiu com ele em 43% dos casos.';
    var linha = 'St. Gallen 2019 indicaria: ' + sg.conduta.charAt(0).toLowerCase() + sg.conduta.slice(1) + ' (via ' + sg.via + ').';
    /* 0.27: fratura-luxação do tubérculo maior já reduzida: a árvore foi percorrida com a luxação marcada. Fica "conferir", sem frase de divergência. */
    if (res && res.luxReduzida) return { linha: linha, opera: opera, diverge: false, conferir: true, papelEstrato: null,
      frase: 'Conferir: a árvore foi percorrida com a luxação marcada como presente. Com a luxação já reduzida e a fratura isolada do tubérculo maior, esse ramo pode não se aplicar: confira no fluxograma original.' };
    /* 0.27: tubérculo maior isolado marcado como 2 partes: a leitura da árvore cai na via da placa. Fica "conferir", sem frase de divergência. */
    if (res && res.soTM && /^Osteossíntese/.test(sg.conduta)) return { linha: linha, opera: opera, diverge: false, conferir: true, papelEstrato: null,
      frase: 'Conferir: com a fratura isolada do tubérculo maior marcada como 2 partes, a leitura da árvore cai na via da placa. A via que trata da tuberosidade é a 1 (fixação da tuberosidade com desvio acima de 5 mm): confira no fluxograma original.' };
    var papel = null, ops = (est && !est.semPapeis) ? (est.opcoes || []) : [], alvo = sgaOpcoes(sg.conduta);
    for (var i = 0; i < alvo.length && !papel; i++) for (var j = 0; j < ops.length; j++) if (ops[j].id === alvo[i] && ops[j].papel) { papel = ops[j].papel; break; }
    /* 0.27: sempre que o St. Gallen indicar uma opção que o estrato marca EVITAR, a linha ganha a frase de divergência */
    if (papel === 'E') frase = 'Diverge do estrato: o St. Gallen indicaria uma opção que o estrato marca como EVITAR. ' + ((res && res.p34 && /^Osteossíntese/.test(sg.conduta)) ? 'O estrato segue os ensaios de 3 e 4 partes, em que a placa não superou o não operatório e teve mais complicações. ' : '')
      + 'O St. Gallen é um algoritmo de nível III; na validação externa, a conduta coincidiu com ele em 43% dos casos, com falha parecida (11% contra 14%).';
    /* em 3 e 4 partes a partir de 60 anos a frase "operar não deu melhor função" não vale para a reversa: ali só a divergência com o estrato */
    else if (naoOp && opera && res && res.soTM) frase = 'Diverge da caixa. Não há ensaio randomizado para o tubérculo maior isolado, e as fontes divergem sobre fixar entre 5 e 10 mm; ' + SGA;
    else if (naoOp && opera && !(res && res.p34)) frase = 'Diverge da caixa. ' + (res.ecr ? 'A caixa segue os ensaios randomizados, em que operar não deu melhor função nesta idade; ' : 'A caixa segue as medidas deste caso, que não atingem os limiares de desvio, numa idade sem ensaio randomizado que oriente; ') + SGA;
    else if (cir && !opera) frase = 'Diverge da caixa. A caixa aponta critério de consenso para discutir cirurgia, e o St. Gallen indicaria não operar; ' + SGA;
    return { linha: linha, opera: opera, diverge: !!frase, frase: frase, papelEstrato: papel };
  }

  /* 0.22: a conduta da tela de resultado, em lista curta e ordenada. Não cria regra nem número: agrupa as regras que já dispararam
     (res.items) por opção de tratamento, com uma frase curta tirada do texto da própria regra, a fonte e o tipo de evidência.
     A ordem segue a caixa: estado sem sugestão (ou urgência) devolve lista vazia. */
  var SEM_SUGESTAO = ['falta_luxacao', 'nao_bate', 'varo_nao_excluido', 'falta_translacao', 'tc_antes'];
  /* 0.29: sem as medidas essenciais, mas com as partes de Neer, a caixa continua sem padrão (estado 'sem_medidas') e o estrato sai pela classificação */
  /* 0.29: a resposta "Não vejo fratura" */
  var TIT_SEM_FX = 'Nenhuma fratura do úmero proximal vista nestas radiografias';
  var LEAD_SEM_FX = 'O rascunho não propõe tratamento de fratura. A radiografia pode não mostrar uma fratura sem desvio, sobretudo da tuberosidade maior: com dor ou limitação depois do trauma, imobilize, reavalie e repita a radiografia; complete as incidências (AP verdadeiro, perfil escapular e axilar) e considere TC ou ressonância. O app só olha o úmero proximal: confira você a clavícula, a escápula e a glenoide.';
  /* 0.30: suspeita, sem certeza (o app ficou entre os dois cortes, ou quem lê respondeu "Não sei") */
  var TIT_DUV_FX = 'Suspeita de fratura do úmero proximal, a confirmar';
  var LEAD_DUV_FX = 'O rascunho não propõe tratamento enquanto a fratura não for confirmada. Complete as incidências (AP verdadeiro, perfil escapular e axilar), examine de novo e mostre a imagem a quem tem mais experiência; se a dúvida continuar, considere TC ou ressonância. Até lá, trate o ombro como se houvesse fratura: imobilize e evite manobras.';
  var TIT_TM_SEM = 'Falta medir o desvio da tuberosidade maior';
  var LEAD_TM_SEM = 'Na fratura isolada da tuberosidade maior, a conduta depende do desvio em milímetros, com cortes em 5 e 10 mm, e ele não foi medido. Marque no AP a cabeça (H1 a H3) e a tuberosidade (T1 e T2).';
  var TIT_SEM_MED = 'Proposta pela classificação, sem medidas';
  var TIT_MED_INC = 'Proposta pela classificação, com medidas incompletas';
  var LEAD_MED_INC = 'As opções abaixo saem das partes de Neer e do paciente. Só parte das medidas foi feita, e por isso o rascunho não aponta um padrão.';
  var LEAD_SEM_MED = 'As opções abaixo saem das partes de Neer e do paciente. Sem as medidas, o rascunho não aponta um padrão e não verifica o que depende delas: varo, translação e desvio da tuberosidade.';
  var OPCOES = {
    naoop: 'Tratamento não operatório', fix: 'Redução e fixação, discutida com ombrista', cir: 'Discutir cirurgia com ombrista',
    reversa: 'Artroplastia reversa', placa: 'Osteossíntese com placa'
  };
  var CONDUTA_LINHA = {
    R08: ['naoop', 'A partir de 60 anos, operar não deu melhor função em 1 e 2 anos nos ensaios randomizados e pode aumentar reoperações.'],
    R13c: ['naoop', 'Nenhuma das medidas feitas atinge o limiar de desvio.'],
    R07c: ['naoop', 'Tuberosidade maior desviada menos de 5 mm: 97% de resultados bons ou excelentes sem cirurgia (135 pacientes).'],
    R30: ['naoop', null],
    R32: ['naoop', 'Sem cirurgia, consolidação de 98% e Constant médio de 74 (650 pacientes).'],
    R31: ['naoop', 'Tabagismo é preditor independente de pseudartrose.'],
    R13b: ['fix', 'Fratura desviada abaixo de 60 anos: no Delphi do Neer Circle houve consenso para operar quase todos os padrões desviados em jovens saudáveis.'],
    R05: ['cir', 'Diáfise sem contato com a cabeça (translação de 100% ou mais): a posição canadense sugere cirurgia (recomendação condicional, com certeza muito baixa).'],
    R06: ['cir', 'Tuberosidade maior desviada mais de 10 mm: a posição canadense sugere cirurgia (recomendação condicional, com certeza muito baixa).'],
    R03: ['cir', 'Suspeita de head-split: peça TC. Gatilho de cirurgia com 100% de acordo em dois consensos; na osteossíntese, 88% de complicações e 42% de necrose numa série.'],
    R09: ['reversa', null],
    R49: ['reversa', null],
    R34: ['reversa', 'Contra o não operatório, a reversa somou 8,5 pontos de Constant em 12 meses, abaixo da diferença mínima importante de 9,3.'],
    R11: ['reversa', 'A partir de 80 anos, a reversa só melhorou a dor em 12 meses, sem ganho funcional sobre o não operatório.'],
    R20b: ['reversa', 'Acima de 70 anos, a reversa foi a preferência num levantamento com 340 cirurgiões.'],
    R12: ['reversa', 'Comprometimento cognitivo grave, dependência ou comorbidade grave pesam contra a artroplastia.'],
    R20: ['placa', 'Abaixo de 50 anos, a placa foi a preferência em padrões complexos num levantamento com 340 cirurgiões.'],
    R10: ['placa', 'Placa em 3 ou 4 partes a partir de 60 anos: 45% de complicações e 22% de revisão.'],
    R35: ['placa', 'Ângulo abaixo de 110° antes da cirurgia: fator independente de perda de redução depois de placa.']
  };
  /* 0.27: a linha que pesa contra (ou que limita a população) vem primeiro e nunca é cortada pelo limite de três linhas */
  var PRIO_LINHA = { R12: 1, R11: 1 };
  function opcoesConduta(res) {
    if (!res || res.estado === 'urgente' || res.estado === 'head_split' || SEM_SUGESTAO.indexOf(res.estado) >= 0 || /^sem_/.test(res.estado || '')) return [];
    var por = {}, n = 0;
    res.items.forEach(function (i) {
      var d = CONDUTA_LINHA[i.id]; if (!d) return;
      var txt = d[1] || i.curto || i.text;
      (por[d[0]] = por[d[0]] || []).push({ prio: PRIO_LINHA[i.id] || 2, n: n++, l: { id: i.id, texto: txt, ev: i.ev, fontes: i.src.map(function (q) { return { n: q.n, u: q.u }; }) } });
    });
    var ordem;
    if (res.estado === 'discutir_cirurgia') ordem = ['fix', 'cir', 'placa', 'naoop'];
    else if (res.estado === 'excecao_cirurgia') ordem = ['naoop', 'cir', 'reversa', 'placa'];
    else if (res.ecr) ordem = ['naoop', 'reversa', 'placa'];
    else ordem = ['naoop', 'fix', 'placa'];
    return ordem.filter(function (k) { return por[k] && por[k].length; }).map(function (k) {
      return { id: k, nome: OPCOES[k], linhas: por[k].sort(function (a, b) { return (a.prio - b.prio) || (a.n - b.n); }).slice(0, 3).map(function (x) { return x.l; }) };
    });
  }
  /* 0.30: a proposta com a condição escrita. Quem lê muitas vezes não sabe as partes, ou não tem incidência que exclua a luxação. A caixa continua dizendo
     o que falta; aqui o app mostra o que proporia se o que falta for excluído, e por número de partes quando ele não foi respondido. Não cria regra:
     roda as mesmas com a resposta suposta. Devolve null quando o caso já tem lista própria, não tem fratura afirmada, idade, ou há urgência. */
  var PARTES_SE = { 1: 'Uma parte (sem desvio maior que 1 cm ou 45°)', 2: 'Duas partes', 3: 'Três partes', 4: 'Quatro partes' };
  function propostaSe(res, ctx) {
    var f = (ctx && ctx.f) || {}, c = (ctx && ctx.c) || {};
    if (!res || f.fratura !== 'sim' || !has(c.idade) || f.exposta || f.neurovasc || f.lux === 'anterior' || f.lux === 'posterior' || f.headsplit === 'suspeita' || f.tc === 'com_headsplit') return null;
    if (['falta_luxacao', 'sem_resposta', 'sem_incidencias', 'sem_medidas'].indexOf(res.estado) < 0) return null;
    if (Array.isArray(f.confirmar) && f.confirmar.length) return null;
    if (c.idade < 18 && c.fise !== 'fechada') return null;   /* placa de crescimento aberta ou não conferida: as regras são de adulto */
    var axc = ctx.m ? ctx.m.axCentro : null; if (has(axc) && (axc < 0 || axc > 100)) return null;   /* a axilar marcada põe a cabeça fora da glenoide: não dá para supor que não há luxação */
    var semP = PARTES_NEER.indexOf(f.partes) < 0, se = [], g = Object.assign({}, f);
    if (res.estado === 'falta_luxacao' || !f.lux || res.estado === 'sem_incidencias') {
      se.push(f.mec && !f.v_ax ? 'luxação (conferida na axilar, em Velpeau ou na TC)' : 'luxação'); g.lux = 'nao'; g.v_ap = true;
      if (f.mec) g.v_ax = true;   /* convulsão, choque ou alta energia: o que se supõe é a axilar já conferida */
      if (!g.v_y && !g.v_ax) g.v_y = true;
    }
    if (!f.headsplit && f.tc !== 'sem_headsplit') { se.push('traço articular (head-split)'); g.headsplit = 'nao'; }
    if (!se.length && !semP) return null;   /* já há proposta normal */
    var lin = (semP ? ['1', '2', '3', '4'] : [f.partes]).map(function (p) {
      var x = Object.assign({}, ctx, { f: Object.assign({}, g, { partes: p }) }), r = evaluate(x), e = estratoDo(r, x);
      return { partes: p, nome: PARTES_SE[p], res: r, est: e && e.opcoes && e.opcoes.length ? e : null, chave: e ? papeisTexto(e.opcoes) + '|' + e.osso : r.estado + '|' + r.title };
    });
    /* três e quatro partes com a mesma lista viram uma linha só */
    if (semP && lin[2].chave === lin[3].chave) { lin[2].nome = 'Três ou quatro partes'; lin[2].partes = '3+4'; lin.pop();
      if (c.idade < 60) { var xj = Object.assign({}, ctx, { f: Object.assign({}, g, { partes: '3', conjunta: true }) }), ej = estratoDo(evaluate(xj), xj); if (ej && ej.opcoes && ej.opcoes.length) lin[2].est = ej; } }
    if (semP) lin[1].nome = 'Duas partes (' + (g.fx_cc ? 'colo cirúrgico' : [g.fx_ca && 'colo anatômico', g.fx_tm && 'tuberosidade maior', g.fx_tme && 'tuberosidade menor'].filter(Boolean).join(' ou ') || 'colo cirúrgico') + ')';
    var gt = ctx.m && has(ctx.m.gtMm);
    return { se: se, semPartes: semP, linhas: lin, nota: gt ? '' : 'Se a tuberosidade maior estiver fraturada, meça o desvio dela: 5 mm ou mais pode mudar a conduta, mesmo em uma parte.' };
  }
  /* o que fica gravado: o que foi suposto e o papel de cada opção por número de partes */
  function propostaCompacta(p) { return p ? { se: p.se.slice(), linhas: p.linhas.map(function (l) { return { partes: l.partes, opcoes: l.est ? papeisTexto(l.est.opcoes) : l.res.estado }; }) } : null; }
  /* 0.23: a frase sob a lista. "A primeira é a que a evidência apoia" só na caixa verde; nos estados âmbar (alerta, limítrofe, decisão compartilhada,
     varo relevante, critério de cirurgia) as opções são apresentadas como equivalentes, a discutir. */
  function opcoesNota(res, ops, est) {
    /* 0.27: com estrato e papéis (ou a lista fixa do head-split), a frase é a do estrato */
    if (est && est.opcoes && est.opcoes.length && est.nota) return est.nota;
    ops = ops || opcoesConduta(res);
    if (!ops.length && res && res.estado === 'sem_fratura') return '';
    if (!ops.length) return res && res.estado === 'urgente' ? 'Urgência: as opções de tratamento ficam para depois do atendimento da urgência.' : 'O app não lista opções enquanto faltar o que está acima.';
    if (res.level === 'ok') return 'Em ordem: a primeira é a que a evidência apoia para este quadro; as seguintes são as alternativas a discutir.';
    return 'Opções equivalentes, a discutir com o paciente e com ombrista: nenhuma é o padrão para este quadro, e a ordem da lista não é de preferência.';
  }

  /* 0.27: estratificação do tratamento (tabela E1). O estrato fica sob a caixa e nunca muda estado, cor nem título; onde a caixa não lista opções, ele não aparece.
     Cinco estratos (sem desvio, jovem desviada, 60+ simples, 60+ complexa, 60+ baixa reserva) e dois subtipos (tubérculo maior isolado; impactada em valgo).
     Cada opção leva um papel: PADRÃO (só na caixa verde), ALTERNATIVA, DISCUTIR ou EVITAR. Cada linha tem fonte, tipo de evidência e população; a linha que pesa contra vem primeiro. */
  var ESTRATO_VERSAO = 'E1';
  var PAPEIS = { P: 'PADRÃO', A: 'ALTERNATIVA', D: 'DISCUTIR', E: 'EVITAR' };
  var PRIORIDADE_MARCAS = ['sem_medidas', 'medidas_incompletas', 'alerta', 'excecao', 'vascular', 'varo6064', 'fora_ensaios', 'fronteira_idade', 'no_limite'];
  var MARCA_NOME = { sem_medidas: 'sem medidas', medidas_incompletas: 'medidas incompletas', alerta: 'alerta', excecao: 'exceção', vascular: 'vascular', varo6064: 'varo 60–64', fora_ensaios: 'fora dos ensaios', fronteira_idade: 'fronteira de idade', no_limite: 'no limite' };
  var MARCA_TEXTO = {
    medidas_incompletas: 'Medidas incompletas: a proposta vem das partes de Neer e do paciente. Os alertas e as exceções que dependem do que não foi medido não foram verificados.',
    sem_medidas: 'Sem medidas: a proposta vem só das partes de Neer e do paciente. O ângulo, a translação e o desvio da tuberosidade não foram medidos, e os alertas e as exceções que dependem deles não foram verificados.',
    alerta: 'Alerta: as medidas deste caso pedem atenção antes de decidir (o motivo está na caixa).',
    excecao: 'Exceção: translação de 100% ou mais, ou tubérculo maior desviado mais de 10 mm, a partir de 60 anos.',
    vascular: 'Vascular: diáfise medializada com translação de 100% ou mais, ou fratura-luxação. Cheque pulsos e perfusão.',
    varo6064: 'Varo entre 60 e 64 anos: ângulo abaixo de 115°, numa faixa de idade sem ensaio que decida.',
    fora_ensaios: 'Fora dos ensaios: os ensaios randomizados não cobrem o tubérculo maior isolado.',
    fronteira_idade: 'Fronteira de idade: entre 55 e 65 anos, um ano a mais ou a menos troca o estrato.',
    no_limite: 'No limite: uma medida está dentro do erro de medida de um corte que muda a sugestão.'
  };
  var DISCORDO_MOTIVOS = ['idade', 'reserva', 'padrao_fratura', 'medida', 'preferencia_paciente', 'outro'];
  var TC_STATUS = ['nao_feita', 'sem_headsplit', 'com_headsplit'];
  var OPCOES_ESTRATO = { naoop: 'Tratamento não operatório', fix: 'Redução e fixação (placa ou haste)', placa: 'Osteossíntese com placa', reversa: 'Artroplastia reversa',
    hemi: 'Hemiartroplastia', fixtm: 'Fixação do tubérculo maior', artro: 'Artroplastia (hemi ou reversa)' };
  function LE(texto, src, ev, pop, det) { return { texto: texto, ev: ev, pop: pop || '', det: det || '', fontes: (src || []).map(function (q) { return { n: q.n, u: q.u, pmid: q.pmid || null }; }) }; }
  var POP_GOUDIE = '2.230 adultos, mediana de 72 anos; a forma de medir do estudo pode diferir da deste app';
  var LN = {
    iyengar: LE('Sem cirurgia, a consolidação foi de 98% numa revisão de séries.', [SRC.iyengar], 'Revisão', '12 estudos, 650 pacientes, média de 65 anos, a maioria com 1 ou 2 partes', 'Complicações em 13%; Constant médio de 74.'),
    martinez: LE('Imobilizar por 1 semana em vez de 3 não mudou dor nem função até 2 anos.', [SRC.martinez], 'ECR', '143 randomizados e 111 analisados, tratados sem cirurgia, média de 70 anos, padrões de fratura variados'),
    nitep2: LE('Em 2 partes a partir de 60 anos, operar não melhorou a função: diferença de 1,1 ponto no DASH.', [SRC.nitep2], 'ECR', '88 pacientes de 60 anos ou mais, 2 partes com desvio acima de 1 cm ou 45°, colo cirúrgico ou anatômico', 'IC 95% de −7,8 a 9,4; diferença mínima importante de 10. As 3 complicações que exigiram nova cirurgia foram no grupo operado.'),
    profher: LE('Com o colo cirúrgico envolvido, operar não melhorou o Oxford: diferença de 0,75 ponto.', [SRC.profher], 'ECR', '250 adultos, média de 66 anos, fratura desviada com o colo cirúrgico envolvido', 'IC 95% de −1,33 a 2,84; diferença mínima importante de 5.'),
    cb2001: LE('Em 2 partes com translação no idoso, operar não melhorou o resultado em nenhum grau de translação.', [SRC.cb2001], 'Coorte', '126 fraturas de 2 partes com translação, média de 72 anos'),
    nitep34: LE('Em 3 e 4 partes a partir de 60 anos, placa e hemiartroplastia não superaram o não operatório.', [SRC.nitep], 'ECR', '160 pacientes de 60 anos ou mais, média de 70 anos; a classificação exigia contato ósseo entre os fragmentos', 'DASH contra placa: 1,07 (−9,5 a 11,7); contra hemiartroplastia: 3,78 (−7,0 a 14,6). Complicações em 5,8% (não operatório), 45% (placa) e 10% (hemiartroplastia).'),
    boons: LE('Em 4 partes a partir de 65 anos, a hemiartroplastia não superou o não operatório.', [SRC.boons], 'ECR', '50 pacientes de 65 anos ou mais com fratura de 4 partes'),
    cb2002: LE('Impactada em valgo tratada sem cirurgia: 81% de resultados bons ou excelentes no primeiro ano.', [SRC.cb2002, SRC.moosmann], 'Coorte', '125 fraturas B1.1 impactadas em valgo, tratadas sem cirurgia e documentadas prospectivamente', '80,6%, conforme a idade e o desvio. Na validação retrospectiva do St. Gallen (Moosmann 2026, 730 pacientes), um único paciente seguiu a via 10 (impactada em valgo, sem cirurgia) e teve cirurgia secundária: não permite conclusão.'),
    contraGoudie: LE('Pesa contra: ângulo até 90° com translação de 50% ou mais teve pseudartrose em 84% sem cirurgia.', [SRC.goudie], 'Coorte', POP_GOUDIE, '83,7% nesse grupo; com ângulo acima de 90° e translação abaixo de 50%, em torno de 1%.'),
    contraSemContato: LE('Pesa contra: sem contato entre cabeça e diáfise, o caso fica fora da definição usada no NITEP; a posição canadense sugere cirurgia, com certeza muito baixa.', [SRC.lapner, SRC.nitep], 'Consenso', 'posição canadense: população acima de 60 anos, recomendação condicional; NITEP: contato ósseo entre os fragmentos'),
    tm10em34: LE('Em 3 e 4 partes, o tubérculo desviado mais de 1 cm faz parte da própria definição de Neer usada nos ensaios: aqui é informação, não motivo a mais.', [SRC.nitep], 'ECR', 'NITEP: 3 e 4 partes pela definição de Neer (segmento desviado mais de 1 cm ou 45°)'),
    varo6064: LE('Pesa contra: varo abaixo de 115° teve pior Oxford sem cirurgia numa coorte de 3 e 4 partes.', [SRC.matheron24], 'Coorte', '104 pacientes com fratura de 3 e 4 partes tratados sem cirurgia'),
    cb2004: LE('Em 2 partes impactadas em varo, o grau de varo não piorou a função em 1 ano; a idade foi o principal preditor.', [SRC.cb2004], 'Coorte', '99 pacientes com fratura A2.2 impactada em varo, tratados sem cirurgia'),
    tabaco: LE('Tabagismo é preditor independente de pseudartrose sem cirurgia.', [SRC.goudie], 'Coorte', POP_GOUDIE),
    jovemSemEnsaio: LE('Ensaios insuficientes nesta idade: o resultado a partir de 60 anos não se transfere.', [SRC.cochrane, SRC.lapner], 'Revisão', 'Cochrane 2022: evidência ausente ou insuficiente abaixo de 60 anos; posição canadense: efeito desconhecido nos mais jovens', 'Em andamento: Young Shoulder CARE, ensaio de 50 a 65 anos, osteossíntese contra não operatório, 60 pacientes previstos.'),
    sgaPlaca: LE('St. Gallen: placa se a reconstrução estável for possível, abaixo de 65 anos.', [SRC.spross19], 'Coorte', 'algoritmo de nível III, coorte prospectiva de 192 pacientes'),
    kersch: LE('Abaixo de 50 anos, a placa foi a preferência em padrões complexos num levantamento de cirurgiões.', [SRC.kersch], 'Opinião de cirurgiões', '340 cirurgiões, 7.012 cenários; preferência, não resultado', 'Entre 50 e 70 anos houve equilíbrio entre placa e reversa.'),
    artroSga: LE('Último recurso nesta idade: o St. Gallen indica hemiartroplastia quando a reconstrução estável não é possível, abaixo de 65 anos. Não há ensaio.', [SRC.spross19], 'Coorte', 'algoritmo de nível III, coorte prospectiva de 192 pacientes'),
    cochraneAdd: LE('Pesa contra: sem ganho de função e com mais cirurgia adicional, com risco relativo de 2,06.', [SRC.cochrane], 'Revisão', 'ensaios de cirurgia contra tratamento não operatório, a maioria com pacientes de 60 anos ou mais', 'IC 95% de 1,21 a 3,51; 38 cirurgias adicionais a mais por 1.000; certeza baixa. Placa e haste tiveram resultado parecido (posição canadense; condicional, certeza moderada).'),
    motGoudie: LE('Motivo para discutir: ângulo até 90° com translação de 50% ou mais, grupo com pseudartrose em 84% sem cirurgia.', [SRC.goudie, SRC.fast], 'Coorte', POP_GOUDIE, 'Separação entre cabeça e diáfise na TC 3D (classificação FAST): razão de riscos de pseudartrose em 1 ano de 6,5 (3,9 a 10,9) sem cirurgia, em 993 pacientes com TC, estudo retrospectivo (Robinson 2026).'),
    motDelphi2: LE('Motivo para discutir: desvio grave pelas medidas. Nos ensaios de 2 partes, operar não melhorou a função, e a reversa não foi testada em 2 partes.', [SRC.nitep2, SRC.profher], 'ECR', 'NITEP: 88 pacientes de 60 anos ou mais com 2 partes; PROFHER: 250 adultos com o colo cirúrgico envolvido'),
    motTransl100: LE('Motivo para discutir: translação de 100% ou mais. A posição canadense sugere cirurgia, com certeza muito baixa.', [SRC.lapner], 'Consenso', 'posição canadense: população acima de 60 anos, recomendação condicional'),
    motTm10: LE('Motivo para discutir: tubérculo maior desviado mais de 10 mm. A posição canadense sugere cirurgia, com certeza muito baixa.', [SRC.lapner], 'Consenso', 'posição canadense: população acima de 60 anos, recomendação condicional'),
    motVaro: LE('Motivo para discutir: varo abaixo de 115° entre 60 e 64 anos, faixa de idade sem ensaio que decida.', [SRC.matheron24], 'Coorte', '104 pacientes com fratura de 3 e 4 partes tratados sem cirurgia; em 2 partes o corte não foi estudado'),
    motVasc: LE('Motivo para discutir: alerta vascular. Se houver lesão arterial, redução e fixação fazem parte do reparo.', [SRC.kriechling24], 'Coorte', 'série de lesões arteriais em fratura do úmero proximal'),
    placaNitep: LE('Pesa contra: placa em 3 e 4 partes a partir de 60 anos teve 45% de complicações.', [SRC.nitep], 'ECR', '160 pacientes de 60 anos ou mais, média de 70 anos, com contato ósseo entre os fragmentos', 'Revisão em 22%. A posição canadense relata mais reoperação com placa em 3 e 4 partes (recomendação forte, certeza moderada).'),
    delphi: LE('Entre 65 e 85 anos, com desvio grave, a reversa superou a placa em 13 pontos de Constant.', [SRC.delphi], 'ECR', '124 pacientes de 65 a 85 anos, fraturas AO/OTA B2 e C2 com desvio grave; o ensaio excluiu demência e doença neurológica', 'Constant de 68,0 contra 54,6: diferença de 13,4 (6,2 a 20,6); no grupo C2, 18,7 (9,3 a 28,2); no B2, 7,6 (−3,8 a 19,1).'),
    placa6064ok: LE('De 60 a 64 anos não há ensaio da placa contra a reversa. A placa se discute se a reconstrução estável for possível na TC: aqui o DTI é de 1,4 ou mais, não há cominuição medial e os critérios de Hertel estão ausentes.', [SRC.spross19, SRC.vacc, SRC.osterhoff], 'Coorte', 'St. Gallen: placa abaixo de 65 anos ou com osso bom, nível III; Hertel ausente com valor preditivo negativo de 99,2% para necrose em 204 pacientes de 65 anos ou mais'),
    jung: LE('Ângulo abaixo de 110° antes da cirurgia: fator independente de perda de redução depois de placa.', [SRC.jung], 'Coorte', '252 placas bloqueadas'),
    osterhoff: LE('Cominuição do calcar: razão de chances de 4,4 para resultado funcional ruim depois de placa.', [SRC.osterhoff], 'Coorte', '74 placas, média de 63 anos', 'IC 95% de 1,4 a 13,7, para Constant abaixo de 65.'),
    placaValgoOk: LE('No valgo, a placa falhou bem menos que no varo: complicações em 19% contra 79%.', [SRC.solberg], 'Coorte', '70 placas bloqueadas em pacientes acima de 55 anos com 3 e 4 partes, estudo retrospectivo', 'Constant de 71 contra 63; melhor resultado com extensão metafisária acima de 2 mm.'),
    placaValgoLim: LE('No valgo, a placa só se discute abaixo de 70 anos e com osso bom (DTI de 1,4 ou mais).', [SRC.solberg, SRC.spross19], 'Coorte', 'Solberg: 70 placas acima de 55 anos, retrospectivo; St. Gallen: abaixo de 65 anos ou osso bom, nível III'),
    kussad: LE('Contra o não operatório, a reversa somou 8 pontos de Constant em média, perto do mínimo importante (9,3), com certeza baixa.', [SRC.kussad, SRC.miquel24, SRC.hanisch26, SRC.du26], 'ECR', 'metanálise de 3 ensaios, 190 pacientes de 60 anos ou mais com 3 e 4 partes', '+8,49 (0,53 a 16,46); com o intervalo modificado, −0,55 a 17,53. Complicações em 5 de 90 contra 4 de 100; reoperação só após reversa (2 de 90). Miquel 2024, acima de 70 anos: 8,84 (1,57 a 16,11). Hanisch 2026, 60 a 90 anos: WOOS de 76,9 contra 56,2 (mínimo importante de 12,4), estudo pequeno. Reversa primária com menos revisão que a de salvamento: risco relativo de 0,41 em 17 estudos observacionais (Du 2026); parte da diferença pode ser seleção.'),
    revIdade: LE('Pesa contra: os ensaios da reversa tiveram média de idade acima de 70 anos.', [SRC.miquel24, SRC.hanisch26], 'ECR', 'Miquel 2024: acima de 70 anos; Hanisch 2026: 60 a 90 anos, média de 72,9'),
    rev80: LE('A partir de 80 anos, em 12 meses, a reversa melhorou a dor, sem ganho de função sobre o não operatório.', [SRC.lopiz19], 'ECR', '59 pacientes analisados, de 80 anos ou mais, com 3 ou 4 partes'),
    rev80lp: LE('No mesmo ensaio, com cerca de 7,5 anos, a função foi melhor com a reversa (Constant de 62 contra 51) e a dor foi igual.', [SRC.lopiz25lp], 'ECR', 'só os 29 sobreviventes, de 62 pacientes: resultado a confirmar'),
    revValgo: LE('Não equivalente neste padrão: os ensaios da reversa não separaram a impactada em valgo.', [SRC.delphi, SRC.hanisch26], 'ECR', 'o DelPhi incluiu só fraturas AO/OTA B2 e C2; NITEP e Hanisch não relataram o valgo à parte'),
    contraParcial: LE('Pesa contra: a ajuda parcial se associou a pior resultado depois da reversa, com razão de chances de 3,6.', [SRC.lopiz26crit], 'Coorte', '117 reversas em pacientes de 75 anos ou mais com 3 ou 4 partes, coorte retrospectiva', 'IC 95% de 1,5 a 8,4, em análise univariada; na multivariada, só o ASA ficou independente.'),
    revIndep: LE('Os ensaios da reversa incluíram pacientes independentes.', [SRC.delphi, SRC.hanisch26], 'ECR', 'DelPhi: sem demência nem doença neurológica; Hanisch: sem pacientes institucionalizados nem com baixa cooperação'),
    revExcl: LE('Os ensaios da reversa excluíram demência ou pacientes institucionalizados.', [SRC.delphi, SRC.hanisch26], 'ECR', 'DelPhi: sem demência nem doença neurológica; Hanisch: sem pacientes institucionalizados nem com baixa cooperação'),
    hemiCan: LE('Pesa contra: a reversa superou a hemiartroplastia em função e dor.', [SRC.lapner], 'Consenso', 'posição canadense: recomendação forte, certeza moderada', 'Diferença média de 16,1 pontos (11,5 a 20,7). A Cochrane 2022 (2 ensaios, 161 participantes) não achou diferença de função entre reversa e hemiartroplastia, com certeza muito baixa: diverge da posição canadense.'),
    fragilFix: LE('Pesa contra: mais complicações sem ganho de função, numa população que os ensaios excluíram.', [SRC.cochrane, SRC.delphi], 'ECR', 'o DelPhi excluiu demência e doença neurológica; os demais ensaios incluíram poucos pacientes dependentes'),
    platzer: LE('Desvio abaixo de 5 mm: 97% de resultados bons ou excelentes sem cirurgia.', [SRC.platzer], 'Série de casos', '135 pacientes com desvio de 1 a 5 mm, tratados sem cirurgia e seguidos por 3,7 anos em média', 'Acima de 3 mm o resultado foi um pouco pior, sem significância estatística; pacientes na oitava e na nona décadas tiveram resultado pior.'),
    park: LE('Atividade acima da cabeça: fixar a partir de 3 mm é opinião, tirada de uma série pequena de operados.', [SRC.park97], 'Opinião de especialistas', '14 pacientes operados', 'A mesma fonte sugere fixar acima de 5 mm em jovem ativo.'),
    tmDiverge: LE('Entre 5 e 10 mm as fontes divergem: a AO considera significativo acima de 5 mm, e o St. Gallen indica fixar acima de 5 mm abaixo de 65 anos ou com osso bom.', [SRC.ao, SRC.spross19], 'Opinião de especialistas', 'St. Gallen: algoritmo de nível III, coorte prospectiva de 192 pacientes'),
    tmAcima: LE('A AO já considera significativo o desvio acima de 5 mm, e o St. Gallen indica fixar abaixo de 65 anos ou com osso bom. Não há ensaio.', [SRC.ao, SRC.spross19], 'Opinião de especialistas', 'St. Gallen: algoritmo de nível III, coorte prospectiva de 192 pacientes'),
    tmSemEnsaio: LE('Sem ensaio para o tubérculo maior isolado: para a Cochrane, a evidência é ausente ou insuficiente.', [SRC.cochrane], 'Revisão', 'fratura de tubérculo em 2 partes; PROFHER e NITEP exigiam traço no colo'),
    tmFora: LE('Acima de 10 mm não há ensaio: a posição canadense excluiu o tubérculo isolado, e para a Cochrane a evidência é ausente ou insuficiente.', [SRC.lapner, SRC.cochrane], 'Revisão', 'tubérculo maior isolado: fora da posição canadense, do PROFHER e do NITEP'),
    ripoll: LE('Medidas em 2D subestimaram o desvio do tubérculo em 1 a 2,6 mm contra a medida 3D: perto de 5 ou de 10 mm, considere TC.', [SRC.ripoll], 'Estudo de medida', '77 TCs; medidas 2D projetadas da própria TC, não de radiografia simples'),
    excArterial: LE('Exceção: lesão arterial, em que redução e fixação fazem parte do reparo. Diáfise sem contato com a cabeça: investigue a artéria.', [SRC.kriechling24], 'Coorte', 'série de lesões arteriais em fratura do úmero proximal'),
    tmFragil: LE('Pesa contra: não há estudo da fixação do tubérculo nesta população, e os autores do Delphi favorecem o não operatório no paciente mais doente.', [SRC.neer], 'Opinião de especialistas', 'Delphi com 86 especialistas; no paciente de 75 anos com comorbidades, só houve consenso na fratura-luxação de 4 partes, para operar'),
    hsPeters: LE('Osteossíntese do head-split: complicações em 88% numa série de casos.', [SRC.peters], 'Série de casos', '30 casos (24 osteossínteses, 4 reversas e 2 hemiartroplastias), nível IV', 'Necrose em 42%, revisão em 29% e falha clínica em 50% das osteossínteses.'),
    hsReversa: LE('Os autores da série concluem que a reversa pode ser a opção mais previsível em idosos.', [SRC.peters], 'Série de casos', '30 casos, nível IV; só 4 reversas'),
    hsCons: LE('Head-split é fator de decisão em dois consensos de especialistas.', [SRC.dach, SRC.floyd], 'Consenso', 'Delphi com 18 ombristas e Delphi com 29 cirurgiões'),
    hsFora: LE('Para a Cochrane, a evidência é insuficiente em fratura da superfície articular; a posição canadense excluiu o head-split.', [SRC.cochrane, SRC.lapner], 'Revisão', 'head-split e traço articular: fora das populações dos ensaios'),
    hsPrazo: LE('Se operar, quando: fixação em 3 a 5 dias quando o envolvimento articular é de 35% ou mais. É prazo, não indicação.', [SRC.mennesT], 'Consenso', 'Delphi com 61 especialistas, consenso de 80% ou mais'),
    prazoArtro: LE('Se operar, quando: artroplastia entre 6 e 14 dias quando há varo da cabeça ou translação quase completa da diáfise. É prazo, não indicação.', [SRC.mennesT], 'Consenso', 'Delphi com 61 especialistas, consenso de 80% ou mais; sem consenso para a maioria das fraturas não urgentes')
  };
  function simNao(v) { return v === true ? 'sim' : ((v === 'sim' || v === 'nao') ? v : ''); }
  /* eixo do paciente a partir de 60 anos: 'com' (com reserva), 'leve' (demanda baixa ou ajuda parcial) ou 'fragil' (dependente, cognição grave ou comorbidade grave).
     Resposta em branco nunca vira "com reserva": devolve todos os níveis ainda possíveis com as respostas dadas. */
  function reservaDo(c) {
    c = c || {};
    var R = { demanda: ['baixa', 'moderada', 'alta'], indep: ['independente', 'parcial', 'dependente'], cog: ['preservada', 'grave'], comorb: ['nao', 'sim'] };
    var NOME = { demanda: 'demanda funcional', indep: 'independência', cog: 'cognição', comorb: 'comorbidade grave (sim ou não)' };
    var v = { demanda: c.demanda, indep: c.indep, cog: c.cog, comorb: simNao(c.comorb) }, ks = ['demanda', 'indep', 'cog', 'comorb'];
    var faltam = ks.filter(function (k) { return R[k].indexOf(v[k]) < 0; });
    function nivel(x) { return (x.indep === 'dependente' || x.cog === 'grave' || x.comorb === 'sim') ? 'fragil' : ((x.demanda === 'baixa' || x.indep === 'parcial') ? 'leve' : 'com'); }
    var poss = {};
    (function rec(i, x) {
      if (i === ks.length) { poss[nivel(x)] = true; return; }
      var k = ks[i];
      (faltam.indexOf(k) >= 0 ? R[k] : [v[k]]).forEach(function (val) { var y = Object.assign({}, x); y[k] = val; rec(i + 1, y); });
    })(0, {});
    var niveis = ['com', 'leve', 'fragil'].filter(function (n) { return poss[n]; });
    return { completa: !faltam.length, faltam: faltam.map(function (k) { return NOME[k]; }), niveis: niveis, nivel: niveis.length === 1 ? niveis[0] : null,
      motivos: { dependente: v.indep === 'dependente', cog: v.cog === 'grave', comorb: v.comorb === 'sim', demanda: v.demanda === 'baixa', parcial: v.indep === 'parcial' } };
  }
  /* marcações do caso, já na ordem de prioridade: [alerta] e [exceção] vêm primeiro e nunca saem do cartão */
  function marcasDoEstrato(res, c) {
    var age = c && c.idade, out = [];
    if (res.estado === 'sem_medidas') out.push(res.nMed ? 'medidas_incompletas' : 'sem_medidas');   /* 0.29: fica gravado no estrato do estudo que ele foi mostrado sem medidas */
    if ((res.alertaTipos || []).length) out.push('alerta');
    if (res.ecr && (res.cirMotivos || []).length) out.push('excecao');
    if (res.vascular) out.push('vascular');
    if (res.varoRel) out.push('varo6064');
    if (res.soTM && (res.ecr || res.luxReduzida)) out.push('fora_ensaios');
    if (has(age) && age >= 55 && age <= 65) out.push('fronteira_idade');
    if (res.estado === 'limitrofe') out.push('no_limite');
    return out;
  }
  function listaOu(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' ou ' + l[l.length - 1] : (l[0] || ''); }
  /* as opções e os papéis de um estrato, para um nível de reserva ('com', 'leve' ou 'fragil'; ignorado abaixo de 60 e sem desvio) */
  function opcoesDoEstrato(E, nivel) {
    var res = E.res, f = E.f, c = E.c, m = E.m, th = E.th, age = c.idade, M = E.marcas, ops = [];
    var tem = function (k) { return M.indexOf(k) >= 0; }, P = res.level === 'ok' ? 'P' : 'A', vasc = tem('vascular');
    var p34 = f.partes === '3' || f.partes === '4', jov = age < th.idadeECR, mot = E.reserva.motivos;
    var aGoudie = (res.alertaTipos || []).indexOf('goudie') >= 0, aDelphi = (res.alertaTipos || []).indexOf('delphi') >= 0;
    var exTransl = res.ecr && (res.cirMotivos || []).indexOf('transl100') >= 0, exTm = res.ecr && (res.cirMotivos || []).indexOf('tm10') >= 0, varo = tem('varo6064');
    var fuma = simNao(c.tabaco) === 'sim' ? LN.tabaco : null;
    var r30 = null;
    res.items.forEach(function (i) { if (i.id === 'R30' && i.curto && !aGoudie) r30 = LE(i.curto, [SRC.goudie], 'Coorte', POP_GOUDIE); });
    function op(id, papel, linhas, semEnsaio) { ops.push({ id: id, nome: OPCOES_ESTRATO[id], papel: papel, linhas: linhas.filter(Boolean), semEnsaio: semEnsaio === true }); }
    var fragTx = [mot.dependente ? 'dependência' : '', mot.cog ? 'comprometimento cognitivo grave' : '', mot.comorb ? 'comorbidade grave' : ''].filter(Boolean);
    var leveTx = [mot.demanda ? 'baixa demanda' : '', mot.parcial ? 'ajuda parcial' : ''].filter(Boolean);
    var favorFragil = LE('Pesa a favor: ' + listaOu(fragTx.length ? fragTx : ['dependência', 'comprometimento cognitivo grave', 'comorbidade grave']) + '. Os autores do Delphi favorecem o não operatório, sem consenso formal.', [SRC.neer], 'Opinião de especialistas', 'Delphi com 86 especialistas; as comorbidades e a demanda pesam na decisão, mas no idoso doente só houve consenso na fratura-luxação de 4 partes');
    var favorLeve = LE('Pesa a favor: ' + listaOu(leveTx.length ? leveTx : ['baixa demanda', 'ajuda parcial']) + '. No Delphi, a demanda pesa na decisão, sem consenso sobre operar.', [SRC.neer], 'Opinião de especialistas', 'Delphi com 86 especialistas; a demanda funcional pesa na decisão, sem consenso sobre operar ou não');
    var contraFragil = LE('Pesa contra: ' + listaOu(fragTx.length ? fragTx : ['dependência', 'comprometimento cognitivo grave', 'comorbidade grave']) + ' se associou a pior resultado depois da reversa, em estudo retrospectivo.', [SRC.lopiz26crit], 'Coorte',
      '117 reversas em pacientes de 75 anos ou mais com 3 ou 4 partes, coorte retrospectiva', 'Comprometimento cognitivo grave foi o preditor mais forte (p < 0,001); Charlson acima de 5 com razão de chances de 2,7 (1,1 a 6,3); falta de apoio social, 4,1 (1,2 a 13,6). Análise univariada: na multivariada, só o ASA ficou independente.');
    var prazo = (has(m.nsa) && m.nsa < th.varo) || exTransl ? LN.prazoArtro : null;

    if (E.osso === 'sem_desvio') op('naoop', P, [LN.iyengar, LN.martinez, fuma]);
    else if (E.osso === 'tm') {
      var gt = m.gtMm, banda = gt < th.tmDesvio ? 'lt5' : (gt <= th.tmCirurgia ? 'm5a10' : 'gt10'), acima = c.acimaCabeca === 'sim' && gt >= 3;
      var baixa = !jov && nivel !== 'com', favor = jov ? null : (nivel === 'fragil' ? favorFragil : (nivel === 'leve' ? favorLeve : null));
      if (banda === 'lt5') {
        op('naoop', P, [favor, LN.platzer, fuma]);
        if (acima && !baixa) op('fixtm', 'D', [LN.park]);
      } else if (banda === 'm5a10') {
        if (jov) { op('fixtm', 'A', [LN.tmDiverge, LN.ripoll], true); op('naoop', 'A', [LN.tmSemEnsaio, fuma], true); }
        else { op('naoop', P, [favor, LN.tmSemEnsaio, fuma], true); op('fixtm', baixa ? 'E' : 'D', baixa ? [LN.tmFragil, LN.tmDiverge] : [LN.tmDiverge, LN.ripoll]); }
      } else if (jov) { op('fixtm', 'A', [LN.tmAcima, LN.tmFora]); op('naoop', 'D', [LN.tmFora, fuma]); }
      else if (nivel === 'com') { op('naoop', 'A', [LN.tmFora, fuma], true); op('fixtm', 'A', [LN.tmAcima, LN.tmFora, LN.ripoll], true); }
      else { op('naoop', 'A', [favor, LN.tmFora, fuma]); op('fixtm', nivel === 'leve' ? 'D' : 'E', nivel === 'leve' ? [LN.tmFora, LN.tmDiverge] : [LN.tmFragil, LN.tmFora]); }
    } else if (jov) {
      var fragJ = mot.dependente || mot.cog || mot.comorb, pct = f.conjunta ? '95% a 100%' : (f.partes === '4' ? (f.impac === 'valgo' ? '95%' : '100%') : '98%');   /* 0.31: três ou quatro partes numa linha só: a faixa, conforme o padrão */
      op('fix', 'A', [LE('Especialistas: ' + pct + ' operariam uma vinheta parecida, num paciente de 55 anos saudável' + (f.conjunta ? ', conforme o padrão' : '') + '. É preferência, não resultado.', [SRC.neer], 'Consenso', 'Delphi com 86 especialistas; o resumo não informa o grau de desvio da vinheta'),
        LN.sgaPlaca, (p34 && age < 50) ? LN.kersch : null]);
      op('naoop', (!p34 || fragJ) ? 'A' : 'D', [fragJ ? favorFragil : null, LN.jovemSemEnsaio, r30, fuma]);
      if (p34) op('artro', 'D', [LN.artroSga]);
    } else if (!p34) {
      /* 60+ com 2 partes: simples (com reserva) ou baixa reserva */
      var motivos = [aGoudie ? LN.motGoudie : null, exTransl ? LN.motTransl100 : null, exTm ? LN.motTm10 : null, (aDelphi && !aGoudie) ? LN.motDelphi2 : null,
        (varo && nivel === 'com') ? LN.motVaro : null, vasc ? LN.motVasc : null].filter(Boolean);
      if (nivel === 'fragil') motivos = vasc ? [LN.motVasc] : [];
      op('naoop', P, [aGoudie ? LN.contraGoudie : null, nivel === 'fragil' ? favorFragil : (nivel === 'leve' ? favorLeve : null), varo ? LN.varo6064 : null, varo ? LN.cb2004 : null, LN.nitep2, LN.profher, LN.cb2001, r30, fuma]);
      op('fix', motivos.length ? 'D' : 'E', [nivel === 'fragil' ? LN.fragilFix : LN.cochraneAdd].concat(motivos));
    } else {
      /* 60+ com 3 ou 4 partes: complexa (com reserva), complexa impactada em valgo, ou baixa reserva */
      var valgo = f.impac === 'valgo', nEvid = valgo ? LN.cb2002 : LN.nitep34;
      var contraN = [aGoudie ? LN.contraGoudie : null, exTransl ? LN.contraSemContato : null, varo ? LN.varo6064 : null];
      var hc = has(m.calcarMm) && has(m.hingeMm), hertelNeg = hc && m.calcarMm >= th.calcar && m.hingeMm <= th.dobradica, dtiOk = has(m.dti) && m.dti >= th.dti;
      var falta = [!has(m.dti) ? 'DTI não medido' : (dtiOk ? '' : 'DTI abaixo de 1,4'), f.com_med ? 'cominuição medial' : '', !hc ? 'critérios de Hertel não medidos' : (hertelNeg ? '' : 'critério de Hertel presente')].filter(Boolean);
      var reservaLinhas = nivel === 'fragil' ? [contraFragil, LN.revExcl] : (nivel === 'leve' ? [mot.parcial ? LN.contraParcial : null, LN.revIndep] : []);
      var extraPlaca = [(age >= 65 && age <= 85) ? LN.delphi : null, (has(m.nsa) && m.nsa < th.varoPlaca) ? LN.jung : null, f.com_med ? LN.osterhoff : null];
      var papelPlaca, lPlaca;
      if (nivel === 'fragil') { papelPlaca = 'E'; lPlaca = [LN.placaNitep, LN.fragilFix]; }
      else if (nivel === 'leve') { var ml = [aGoudie ? LN.motGoudie : null, exTransl ? LN.motTransl100 : null].filter(Boolean); papelPlaca = ml.length ? 'D' : 'E'; lPlaca = [LN.placaNitep].concat(ml, extraPlaca); }
      else if (valgo) { var pv = age <= 69 && dtiOk; papelPlaca = pv ? 'D' : 'E'; lPlaca = pv ? [LN.placaNitep, LN.placaValgoOk, LN.placaValgoLim] : [LN.placaValgoLim, LN.placaNitep].concat(extraPlaca); }
      else if (age < 65) {
        var c4 = !falta.length; papelPlaca = c4 ? 'D' : 'E';
        lPlaca = [LN.placaNitep, c4 ? LN.placa6064ok : LE('De 60 a 64 anos, a placa só se discute com DTI de 1,4 ou mais, sem cominuição medial e com os critérios de Hertel ausentes. Neste caso: ' + falta.join('; ') + '.', [SRC.spross19, SRC.vacc, SRC.osterhoff], 'Coorte', 'St. Gallen: placa abaixo de 65 anos ou com osso bom, nível III')].concat(extraPlaca);
      } else { papelPlaca = 'E'; lPlaca = [LN.placaNitep].concat(extraPlaca); }
      op('naoop', (nivel === 'com') ? 'A' : P, contraN.concat([nivel === 'fragil' ? favorFragil : (nivel === 'leve' ? favorLeve : null), nEvid, valgo ? LN.nitep34 : ((f.partes === '4' && age >= 65) ? LN.boons : null), exTm ? LN.tm10em34 : null, fuma]));
      op('reversa', (nivel === 'com' && !valgo) ? 'A' : 'D', reservaLinhas.concat([(valgo && nivel === 'com') ? LN.revValgo : null, age >= 80 ? LN.rev80 : null, age >= 80 ? LN.rev80lp : null, LN.kussad, age < 65 ? LN.revIdade : null, (aDelphi && age >= 65 && age <= 85) ? LN.delphi : null, prazo]));
      op('placa', papelPlaca, lPlaca);
      op('hemi', 'E', [LN.hemiCan, (f.partes === '4' && age >= 65) ? LN.boons : null]);
    }
    /* com alerta vascular, fixação nunca fica em EVITAR: se houver lesão arterial, redução e fixação fazem parte do reparo */
    ops.forEach(function (o) {
      if (vasc && (o.id === 'fix' || o.id === 'placa' || o.id === 'fixtm')) {
        if (o.papel === 'E') o.papel = 'D';
        if (o.papel === 'D' && o.linhas.indexOf(LN.motVasc) < 0) o.linhas.splice(Math.min(1, o.linhas.length), 0, LN.motVasc);
      }
      o.detalhes = o.linhas.slice(); o.linhas = o.linhas.slice(0, 3); o.papelNome = PAPEIS[o.papel];
    });
    return ops;
  }
  /* 0.29: sem todas as medidas, uma opção só fica em EVITAR se nenhuma medida que falta puder mudar esse papel. O caso é refeito pelas próprias
     regras com o que falta preenchido nos valores que abrem exceção (ângulo grave, diáfise sem contato, desvio no perfil, tuberosidade acima de
     10 mm, DTI e calcar bons); se algum muda o papel, a opção sai como DISCUTIR, com o que falta medir. */
  function semVeto(E, nivel, ops) {
    if (!ops.some(function (o) { return o.papel === 'E'; })) return ops;
    var m = E.m, f = E.f, th = E.th, p34 = f.partes === '3' || f.partes === '4', grupos = [], pf = {};
    if (!has(m.nsa)) grupos.push({ nome: 'o ângulo', v: [{ nsa: 85 }, { nsa: 111 }] });
    if (!has(m.translPct) && E.osso !== 'tm') grupos.push({ nome: 'a translação no AP', v: [{ translPct: 110, translDir: 'medial' }, { translPct: 60, translDir: 'lateral' }] });
    if (f.v_y && !has(m.pfAng)) pf.pfAng = 60;
    if (f.v_y && !has(m.pfTranslPct)) pf.pfTranslPct = 110;
    if (Object.keys(pf).length) grupos.push({ nome: 'o desvio no perfil', v: [pf] });
    if (f.fx_tm && !has(m.gtMm)) grupos.push({ nome: 'o desvio da tuberosidade maior', v: [{ gtMm: 12 }] });
    else if (has(m.gtFora) && m.gtFora > th.tmCirurgia) grupos.push({ nome: 'o desvio da tuberosidade maior, a conferir', v: [{ gtMm: 12 }] });
    if (p34 && !has(m.dti)) grupos.push({ nome: 'o DTI', v: [{ dti: th.dti }] });
    if (p34 && (!has(m.calcarMm) || !has(m.hingeMm))) grupos.push({ nome: 'o calcar e a dobradiça medial', v: [{ calcarMm: th.calcar, hingeMm: th.dobradica }] });
    if (E.res.estado !== 'sem_medidas') grupos = grupos.filter(function (g) { return g.nome.indexOf('a conferir') > 0; });   /* com o mínimo medido, só a tuberosidade a conferir */
    if (!grupos.length) return ops;
    function papeisCom(us, k) {
      var mm = Object.assign({}, m, { escalaAviso: undefined }), r, o = {};
      us.forEach(function (g) { Object.assign(mm, g.v[Math.min(k, g.v.length - 1)]); });
      r = evaluate({ m: mm, f: f, c: E.c, T: th });
      opcoesDoEstrato(Object.assign({}, E, { res: r, m: mm, marcas: marcasDoEstrato(r, E.c) }), nivel).forEach(function (q) { o[q.id] = q.papel; });
      return o;
    }
    var todos = [0, 1].map(function (k) { return papeisCom(grupos, k); });
    /* sem cada grupo, e só com cada grupo: diz quais medidas pesam em cada opção */
    var sem = grupos.map(function (g) { var r = grupos.filter(function (x) { return x !== g; }); return [0, 1].map(function (k) { return papeisCom(r, k); }); });
    var so = grupos.map(function (g) { return [0, 1].map(function (k) { return papeisCom([g], k); }); });
    ops.forEach(function (o) {
      /* 0.31: no idoso frágil só a lesão arterial (ou a diáfise sem contato, que põe a artéria em risco) muda o papel da fixação: fica em EVITAR, com a exceção escrita */
      if (nivel === 'fragil' && o.papel === 'E' && (o.id === 'placa' || o.id === 'fix' || o.id === 'fixtm')) {
        if (todos.concat.apply(todos, so).some(function (p) { return p[o.id] !== 'E'; })) { o.linhas = o.linhas.slice(0, 1).concat([LN.excArterial], o.linhas.slice(1)).slice(0, 3); o.detalhes = o.detalhes.slice(0, 1).concat([LN.excArterial], o.detalhes.slice(1)); }
        return;
      }
      if (o.papel !== 'E' || !todos.concat.apply(todos, so).some(function (p) { return p[o.id] !== 'E'; })) return;
      var pesa = grupos.filter(function (g, i) { return so[i].some(function (p) { return p[o.id] !== 'E'; }) || sem[i].every(function (p) { return p[o.id] === 'E'; }); });
      if (!pesa.length) pesa = grupos;
      o.papel = 'D'; o.papelNome = PAPEIS.D; o.depende = true;
      var l = LE('Depende do que falta medir (' + listaE2(pesa.map(function (g) { return g.nome; })) + '): com as medidas, esta opção pode passar a “Evitar”.', [], 'Regra do app', '');
      o.linhas = [l].concat(o.linhas).slice(0, 3); o.detalhes = [l].concat(o.detalhes);
    });
    return ops;
  }
  function listaE2(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : (l[0] || ''); }
  /* 0.31: o degrau de cada opção na lista, em palavras: a ordem é a do apoio na literatura, e no mesmo degrau estão empatadas */
  function degrausDe(ops) {
    ops = ops || []; var topo = ['P', 'A'].filter(function (p) { return ops.some(function (o) { return o.papel === p; }); })[0], n = ops.filter(function (o) { return o.papel === topo; }).length;
    return ops.map(function (o) { return !o.papel ? '' : (o.papel === 'E' ? 'Evitar' : (o.papel === topo ? (o.semEnsaio ? (o.papel === 'P' || n === 1 ? 'Primeira opção, sem ensaio' : 'Sem ensaio: a discutir') : (n > 1 ? 'Mais apoiada, empatada' : 'Mais apoiada')) : (o.id === 'artro' ? 'Último recurso' : o.papel === 'A' ? 'Alternativa' : (o.depende ? 'Depende de medir' : 'Só em caso escolhido')))); });
  }
  /* 0.31: as frases que a lista mostra sem tocar. Fora de "Evitar", a primeira é a que sustenta o degrau (nas do meio, o motivo para discutir); a que pesa contra vem embaixo, também à vista */
  function frasesDe(o) {
    var l = (o.detalhes && o.detalhes.length ? o.detalhes : o.linhas) || [], acha = function (re, nao) { return l.filter(function (x) { return re.test(x.texto) !== !!nao; })[0]; }, contra = acha(/^Pesa contra/), exc = acha(/^Exceção/);
    if (!o.papel || !l.length) return l.slice(0, 1);
    if (o.papel === 'E') return [l[0], exc && exc !== l[0] ? exc : null].filter(Boolean);
    var a = (o.papel === 'D' ? acha(/^(Motivo para discutir|Depende do que)/) : null) || acha(/^Pesa contra/, true) || l[0];
    return [a, contra && contra !== a ? contra : null].filter(Boolean);
  }
  function papeisTexto(ops) { return (ops || []).map(function (o) { return o.id + ':' + (o.papel || '-'); }).join(';'); }
  /* o estrato do caso. Devolve null onde a caixa não lista opções (urgência, dado faltando, TC pendente, partes e medidas que não batem, varo não excluído),
     sem as partes de Neer, ou com 1 parte e medida que atinge desvio. */
  function estratoDo(res, ctx) {
    if (!res || !ctx) return null;
    var f = ctx.f || {}, c = ctx.c || {}, m = ctx.m || {}, th = ctx.T || T, age = c.idade;
    if (m.escalaAviso) m = Object.assign({}, m, { gtMm: undefined, calcarMm: undefined, hingeMm: undefined });
    if (res.estado === 'head_split') {
      var hs = [{ id: 'reversa', linhas: [LN.hsReversa, LN.hsFora] }, { id: 'fix', linhas: [LN.hsPeters, LN.hsPrazo] }, { id: 'hemi', linhas: [LN.hsFora] }, { id: 'naoop', linhas: [LN.hsCons, LN.hsFora] }];
      hs.forEach(function (o) { o.nome = OPCOES_ESTRATO[o.id]; o.papel = null; o.papelNome = ''; o.detalhes = o.linhas.slice(); });
      return { versao: ESTRATO_VERSAO, id: 'fora_headsplit', nome: 'Fora dos estratos · head-split ou traço articular confirmado na TC', intro: 'Os ensaios randomizados e a posição canadense não cobrem head-split: a ordem da lista não é preferência.',
        osso: 'fora', paciente: null, reserva: { completa: reservaDo(c).completa, faltam: [] }, marcas: [], marcasVisiveis: [], atencao: [], calculadora: null, semPapeis: true, pedir: [], opcoes: hs,
        nota: 'Nenhuma é o padrão, e a ordem da lista não é preferência: decisão com ombrista.' };
    }
    /* 0.29: 'sem_medidas' deixa de calar o estrato: com as partes de Neer, ele sai pela classificação, sem padrão (a caixa não é verde) e com a marcação 'sem medidas' */
    var semMed = res.estado === 'sem_medidas';
    if (res.estado === 'urgente' || SEM_SUGESTAO.indexOf(res.estado) >= 0 || (/^sem_/.test(res.estado || '') && !semMed) || !has(age)) return null;
    var partes = f.partes, osso;
    if (PARTES_NEER.indexOf(partes) < 0) return null;
    if (semMed && partes === '1' && (res.desvio || []).length) return null;   /* a caixa diz que achados e medidas não batem: primeiro conferir */
    if (res.soTM) { if (!has(m.gtMm)) return null; osso = 'tm'; }
    else if (partes === '1') { if ((res.desvio || []).length) return null; osso = 'sem_desvio'; }
    else osso = (partes === '2') ? 'p2' : 'p34';
    var jov = age < th.idadeECR, rv = reservaDo(c), marcas = marcasDoEstrato(res, c);
    var E = { res: res, f: f, c: c, m: m, th: th, osso: osso, marcas: marcas, reserva: rv };
    var opcoesE = function (n) { var o = opcoesDoEstrato(E, n); return semMed || (has(m.gtFora) && m.gtFora > th.tmCirurgia) ? semVeto(E, n, o) : o; };
    var NP = { 1: '1 parte', 2: '2 partes', 3: '3 partes', 4: '4 partes' }, RT = { com: 'com reserva', leve: 'baixa reserva, leve', fragil: 'baixa reserva, fragilidade' };
    var valgo = osso === 'p34' && f.impac === 'valgo', ops = null, id, nome, intro = '', paciente = jov ? 'jovem' : null, semPapeis = false, pedir = [];
    var bandaTx = osso === 'tm' ? (m.gtMm < th.tmDesvio ? 'desvio abaixo de 5 mm' : (m.gtMm <= th.tmCirurgia ? 'desvio de 5 a 10 mm' : 'desvio acima de 10 mm')) : '';
    if (osso === 'sem_desvio') { id = 'sem_desvio'; nome = 'Sem desvio · 1 parte'; ops = opcoesE(rv.nivel || 'com'); paciente = jov ? 'jovem' : (rv.nivel || 'a_informar'); }
    else if (jov) {
      ops = opcoesE('com');
      if (osso === 'tm') { id = 'tm_jovem'; nome = 'Tubérculo maior isolado · ' + bandaTx + ' · abaixo de 60 anos'; intro = 'Os ensaios randomizados não cobrem o tubérculo maior isolado: a ordem vem de séries e da opinião de especialistas.'; }
      else { id = 'jovem'; nome = 'Jovem desviada · ' + NP[partes] + (valgo ? ', impactada em valgo' : ''); intro = 'Abaixo de 60 anos nenhum ensaio decide: eles incluíram poucos pacientes dessa idade. A lista vem da opinião de especialistas.' + (partes === '2' ? ' Por isso o empate: 98% deles operariam, mas nenhum ensaio mostrou vantagem.' : ''); }
    } else {
      var nivel = rv.nivel;
      if (!nivel) {
        /* reserva a informar: os papéis só aparecem se a resposta que falta não mudar nenhum deles */
        var vs = rv.niveis.map(opcoesE), t0 = papeisTexto(vs[0]);
        if (vs.every(function (v) { return papeisTexto(v) === t0; })) ops = vs[0];
        /* 0.29: no caso sem as medidas, a lista vem daqui (a de regras fica vazia): as opções saem sem papel, em vez de não sair nenhuma */
        else { semPapeis = true; ops = semMed ? opcoesDoEstrato(E, rv.niveis[0]).map(function (o) { return Object.assign({}, o, { papel: null, papelNome: '' }); }) : []; }
        pedir = rv.faltam.slice(); paciente = 'a_informar';
        id = (osso === 'tm' ? 'tm_' : '') + 'reserva_a_informar';
        nome = (osso === 'tm' ? 'Tubérculo maior isolado · ' + bandaTx : '60+ · ' + NP[partes] + (valgo ? ', impactada em valgo' : '')) + ' · reserva a informar';
        intro = semPapeis ? 'Para ver a ordem de apoio, responda no passo do paciente: ' + pedir.join(', ') + '.'
          : 'Falta responder sobre o paciente (' + pedir.join(', ') + '), mas a resposta não mudaria a ordem abaixo.';
      } else {
        ops = opcoesE(nivel); paciente = nivel;
        if (osso === 'tm') { id = 'tm_' + nivel; nome = 'Tubérculo maior isolado · ' + bandaTx + ' · ' + RT[nivel]; intro = 'Os ensaios randomizados não cobrem o tubérculo maior isolado: a ordem vem de séries e da opinião de especialistas.'; }
        else if (nivel === 'com') {
          id = osso === 'p2' ? 'simples' : (valgo ? 'valgo' : 'complexa');
          nome = (osso === 'p2' ? '60+ simples · ' : '60+ complexa · ') + NP[partes] + (valgo ? ', impactada em valgo' : '') + ' · com reserva';
          if (valgo) intro = 'Os ensaios da reversa não separaram a impactada em valgo: aqui o não operatório é a única alternativa sem ressalva.';
        } else {
          id = 'baixa_' + nivel; nome = '60+ baixa reserva · ' + (nivel === 'leve' ? 'leve' : 'fragilidade') + ' · ' + NP[partes] + (valgo ? ', impactada em valgo' : '');
          intro = 'Nenhum ensaio mostrou que a reserva muda o efeito do tratamento: ela entra por prognóstico e por consenso de especialistas.';
        }
      }
    }
    var vis = marcas.slice(0, 2), atencao = marcas.slice(2).map(function (k) { return MARCA_TEXTO[k]; });
    var calc = (!jov && has(age) && age >= 65 && (paciente === 'leve' || paciente === 'fragil')) ? { n: SRC.mennesM.n, u: SRC.mennesM.u, pmid: SRC.mennesM.pmid } : null;
    if (calc) atencao.push('Para pesar o risco: existe uma calculadora externa de mortalidade em 1 ano, validada a partir de 65 anos. O app não calcula nem mostra esse número; o artigo traz o endereço.');
    return { versao: ESTRATO_VERSAO, id: id, nome: nome, intro: intro, osso: osso === 'p34' && valgo ? 'p34_valgo' : osso, paciente: paciente, reserva: { completa: rv.completa, faltam: rv.faltam }, marcas: marcas, marcasVisiveis: vis,
      atencao: atencao, calculadora: calc, semPapeis: semPapeis, semMedidas: semMed, pedir: pedir, opcoes: ops,
      nota: semPapeis ? (ops && ops.length ? 'Até lá, a ordem da lista não é preferência.' : '') : (res.level === 'ok' ? (ops.some(function (o) { return o.semEnsaio && o.papel === 'P'; }) ? 'A primeira é o padrão do app; não há ensaio para este quadro.' : 'A primeira é a que a evidência apoia para este quadro.') : (degrausDe(ops).some(function (g) { return /empatada|Sem ensaio/.test(g); }) ? 'Entre as opções ' + (ops.some(function (o) { return o.semEnsaio; }) ? 'sem ensaio' : 'empatadas') + ', a ordem não é preferência.' : '')) };
  }
  /* o papel que o estrato dá a uma conduta (a marcada antes pelo residente, ou a feita pelo serviço): 'P', 'A', 'D', 'E', 'nao_listada', ou null sem estrato com papéis */
  function papelDe(conduta, est) {
    var ops = est && !est.semPapeis ? (est.opcoes || []) : null;
    if (!ops || !ops.length || !conduta || conduta === 'nao_sei' || conduta === 'outra') return null;
    if (typeof ops === 'string') { var l = []; ops.split(';').forEach(function (s) { var q = s.split(':'); if (q[0]) l.push({ id: q[0], papel: q[1] }); }); ops = l; }
    var alvo = conduta === 'nao_operatorio' ? ['naoop'] : (conduta === 'fixacao_tuberosidade' ? ['fixtm', 'fix', 'placa'] : ((conduta === 'placa' || conduta === 'haste' || conduta === 'percutanea' || conduta === 'fixacao') ? ['fix', 'placa', 'fixtm']
      : (conduta === 'hemiartroplastia' ? ['hemi', 'artro'] : (conduta === 'reversa' ? ['reversa', 'artro'] : []))));
    for (var i = 0; i < alvo.length; i++) for (var j = 0; j < ops.length; j++) if (ops[j].id === alvo[i]) return (ops[j].papel && ops[j].papel !== '-') ? ops[j].papel : null;
    return alvo.length ? 'nao_listada' : null;
  }
  /* o que fica gravado no caso quando o resultado abre (versão congelada da tabela) */
  function estratoCompacto(est, hora) {
    if (!est) return { versao: ESTRATO_VERSAO, id: 'sem_estrato', marcas: [], opcoes: '', riscoCompleto: null, hora: hora || null };
    return { versao: est.versao, id: est.id, marcas: est.marcas.slice(), opcoes: papeisTexto(est.opcoes), riscoCompleto: est.reserva ? est.reserva.completa === true : null, hora: hora || null,
      semEnsaio: est.opcoes.some(function (o) { return o.semEnsaio === true; }) || undefined };   /* para o painel dizer o mesmo rótulo que a tela mostrou */
  }
  function estratoLimpo(e) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    var curto = function (s, n) { return typeof s === 'string' ? s.slice(0, n) : null; };
    var d = (e.discordo && typeof e.discordo === 'object' && !Array.isArray(e.discordo)) ? e.discordo : null;
    return { versao: curto(e.versao, 8), id: curto(e.id, 40), marcas: (Array.isArray(e.marcas) ? e.marcas : []).filter(function (k) { return PRIORIDADE_MARCAS.indexOf(k) >= 0; }),
      opcoes: curto(e.opcoes, 120) || '', riscoCompleto: e.riscoCompleto === true ? true : (e.riscoCompleto === false ? false : null), hora: isoOuNada(e.hora),
      discordo: d ? { motivo: umDe(d.motivo, DISCORDO_MOTIVOS), hora: isoOuNada(d.hora) } : null, semEnsaio: e.semEnsaio === true || undefined };
  }

  /* Algoritmo de St. Gallen, versão de 2019, lido do fluxograma reproduzido em Moosmann 2026. */
  function sga2019(m, f, c, th) {
    th = th || T;
    if (m.escalaAviso) m = Object.assign({}, m, { gtMm: undefined });   // escala em dúvida: o desvio da tuberosidade conta como não medido
    f = Object.assign({}, f, { partes: f.partes === '4' ? '3' : f.partes });   // a árvore trata três e quatro partes juntas
    var age = c.idade;
    if (c.menor === true || (has(age) && age < 18 && c.fise !== 'fechada')) return { naoVale: 'St. Gallen 2019 não se aplica: é um algoritmo de adulto' + (c.menor === true ? '.' : c.fise === 'aberta' ? ', e a placa de crescimento está aberta.' : ', e falta confirmar se a placa de crescimento está fechada.'), falta: ['placa de crescimento fechada'] };
    if (!has(age)) return { falta: ['idade'] };
    var lux = f.lux === 'anterior' || f.lux === 'posterior', hs = (f.headsplit === 'suspeita' && f.tc !== 'sem_headsplit') || f.tc === 'com_headsplit';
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
    ['Ângulo e pseudartrose', 'acima de 140°; até 90° com translação de 50%', 'Prognóstico: Goudie & Robinson 2021', 'não conferido'],
    ['Varo com pior função', 'abaixo de 119° no AP em rotação interna', 'Prognóstico: Jacxsens 2025, lido só no resumo', 'AP em rotação interna (lido só no resumo)'],
    ['Varo e perda de redução com placa', 'abaixo de 110° antes da cirurgia', 'Prognóstico: Jung 2015', 'não conferido'],
    ['Desvio grave do ensaio DelPhi', '45° de valgo, 30° de varo, 45° no perfil ou 50% de desvio', 'População de ensaio: DelPhi 2020', 'não conferido'],
    ['Varo', 'ângulo abaixo de 120°', 'Limiar de trabalho, a definir no consenso', 'sem fonte de medida (limiar de trabalho)'],
    ['Varo acentuado', 'ângulo até 100°', 'Característica avaliada em Spek 2024', 'não conferido'],
    ['Valgo', 'ângulo acima de 150°', 'Limiar de trabalho, a definir no consenso', 'sem fonte de medida (limiar de trabalho)'],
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
    ['Inclinação da foto', 'lados opostos com até 10% de diferença', 'Limite provisório, de simulação'],
    ['Diâmetro presumido da cabeça', '45 mm (feminino) e 52 mm (masculino), faixa de ±5 mm; sem o sexo, 48 mm com faixa de ±7 mm', 'Limiar de trabalho: base de Utah, 391 úmeros em tomografia (anatômico, sem ampliação radiográfica)'],
    ['Diâmetro medido no visor', 'valor digitado, de 36 a 66 mm, com faixa de ±1 mm', 'Limiar de trabalho; o milímetro do visor inclui a ampliação radiográfica'],
    ['Checagem do círculo da cabeça', 'diâmetro de 1,5 a 2,6 vezes a largura da diáfise; corda H1–H2 com 75% do diâmetro ou mais', 'Limiar de trabalho, a calibrar com os casos'],
    ['Resolução no osso', 'até 0,25 mm por pixel pela cabeça', 'Limiar de trabalho, a calibrar com os casos'],
    ['Valgo do ensaio DelPhi', 'ângulo de 180° ou mais (45° de valgo em relação a 135°), medido com sinal', 'População de ensaio: DelPhi 2020', 'não conferido'],
    ['Ângulo em tipoia ou rotação interna', '13 a 19° a mais que em neutro; o app mostra a faixa equivalente em neutro (13 a 19° a menos)', 'Limiar de trabalho, de dois estudos de medida: 145° na tipoia contra 132° em neutro em ombros sem fratura; em fraturas com placa, 26,4° a mais em rotação interna e 7,6° a mais em neutro, sobre a rotação externa de 30°', 'tipoia ou rotação interna contra neutro'],
    ['Valgo em tipoia ou posição não informada', 'só conta como desvio quando a faixa em neutro inteira passa de 150° (ângulo medido acima de 169°)', 'Limiar de trabalho, a definir no consenso', 'sem fonte de medida (limiar de trabalho)'],
    ['Erro de marcação presumido', '1 mm em cada ponto; 500 sorteios, intervalo de 95%, rotulado "só marcação"', 'Limiar de trabalho, a trocar pelo erro medido com dupla marcação; não muda nenhuma regra']
  ];

  /* 4º item de cada linha de LIMIARES, quando existe: a posição do braço em que o corte de ângulo foi medido na fonte ('não conferido' = a auditoria de 06/12/2026 não conferiu). */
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
    { n: 'BLAB, Genebra 2026 (medido pelo app)', u: 'https://zenodo.org/records/25039697', quem: '33 fraturas de 3 ou 4 partes, AP marcado por 3 observadores, um deles de novo depois de uma semana (32 casos na remarcação). Medida feita pelo núcleo do app.', achado: 'Ângulo cervicodiafisário: ICC 0,97 entre observadores. No par que mais divergiu, os limites de concordância foram de −12,3° a +4,2°, e num caso a diferença chegou a 18,5°. O mesmo observador, remarcando, variou de −5,6° a +5,2°. É a fonte da faixa limítrofe de ±12°. Marcar duas vezes e usar a média reduz o erro de marcação em cerca de 30%.' },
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
    { n: 'Lopiz 2026 (critérios para reversa)', u: SRC.lopiz26crit.u, quem: '117 artroplastias reversas em pacientes de 75 anos ou mais com 3 ou 4 partes, coorte retrospectiva.', achado: 'Pesam contra: comprometimento cognitivo grave, dependência, falta de apoio social e Charlson acima de 5.' },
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
    { n: 'Green 2022', u: SRC.green22.u, quem: 'Fratura-luxação do úmero proximal com tentativa de redução fechada no PS.', achado: 'Com traço no colo sem desvio, a redução no PS desviou o traço em 6 de 8 casos. Não reduzir no PS com traço no colo; TC antes.' },
    { n: 'Mackenzie 2021', u: SRC.mackenzie21.u, quem: 'Luxação glenoumeral com fratura da tuberosidade associada, reduzida no PS só depois de duas incidências adequadas.', achado: 'Redução no PS bem-sucedida em 162 de 188 (86%), com propagação do traço para o colo em 0,5%. O resumo não separa a luxação anterior da posterior.' },
    { n: 'Kriechling 2024', u: SRC.kriechling24.u, quem: 'Lesão arterial em fratura do úmero proximal.', achado: 'Diáfise medializada com separação completa: razão de chances de 39,5; fratura-luxação: 5,0. Os sinais clássicos de isquemia distal muitas vezes faltam.' },
    { n: 'Matheron 2024', u: SRC.matheron24.u, quem: 'Fraturas de 3 ou 4 partes tratadas sem cirurgia.', achado: 'Varo abaixo de 115° e tuberosidade maior desviada mais de 5 mm associados a pior Oxford Shoulder Score.' },
    { n: 'Miquel 2024 e Hanisch 2026', u: SRC.miquel24.u, quem: 'Dois ensaios randomizados: reversa contra não operatório em 3 ou 4 partes (acima de 70 anos; de 60 a 90 anos).', achado: 'Constant de 61,2 contra 52,4 (diferença de 8,8); WOOS de 76,9 contra 56,2, com 3 pseudartroses e 5 migrações para cirurgia no não operatório. O segundo é pequeno.' },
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
     São duas perguntas por incidência. A primeira vê a foto inteira e devolve os achados, as caixas e onde está o úmero proximal.
     A segunda vê só o recorte ampliado do úmero proximal, lê a fratura de novo e devolve os pontos; iaJunta une as duas leituras.
     Coordenadas de 0 a 1000. */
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
  /* o que a segunda pergunta manda conferir antes de dizer que não há fratura. Só a lista do AP foi medida (README, Limites). */
  var IA_CONFERE = {
    ap: '1) a cortical medial do colo (degrau, dobra, interrupção); 2) a cortical lateral logo abaixo da tuberosidade maior; 3) o contorno da tuberosidade maior; 4) uma faixa densa atravessando o colo (impacção); 5) o ângulo entre a cabeça e a diáfise; 6) a cabeça muito arredondada, com a cortical da diáfise projetada dentro dela.',
    pf: '1) a cortical anterior e a posterior do colo (degrau, dobra, interrupção); 2) o contorno das tuberosidades; 3) uma faixa densa atravessando o colo (impacção); 4) o ângulo entre a cabeça e a diáfise; 5) a cabeça centrada no Y da escápula.',
    ax: '1) a cortical anterior e a posterior do colo (degrau, dobra, interrupção); 2) o contorno da tuberosidade menor e o da maior; 3) a superfície articular da cabeça; 4) o ângulo entre a cabeça e a diáfise; 5) a cabeça centrada na glenoide.'
  };
  function iaPergunta2(v) {
    var linhas = [
      'Você ajuda um cirurgião de ombro numa pesquisa sobre fratura do úmero proximal. A imagem é um recorte ampliado do úmero proximal, tirado da foto de uma radiografia do ombro na incidência ' + IA_VISTA[v] + '. Primeiro responda se há fratura e quais traços vê; depois marque os pontos anatômicos pedidos. É uma primeira sugestão, que o cirurgião vai conferir e corrigir.',
      'Responda SOMENTE com um objeto JSON, sem texto antes nem depois, neste formato:',
      '{"fratura_umero_proximal": "sim" | "nao" | "duvida",',
      ' "tracos": [{"traco": "colo_cirurgico" | "tuberosidade_maior" | "tuberosidade_menor" | "colo_anatomico" | "head_split", "caixa": [x1, y1, x2, y2], "confianca": 0.0 a 1.0}],',
      ' "partes_neer": "1" | "2" | "3" | "4" | null, "impaccao": "valgo" | "varo" | "nao" | null,',
      ' "luxacao": "nao" | "anterior" | "posterior" | "nao_avaliavel" | null, "cominuicao_medial": true | false | null,',
      ' "comentario": "até 200 caracteres, em português",',
      ' "pontos": {"ID": [x, y], ...}, ' + (v === 'ap' ? '"contorno_cabeca": [[x, y], ...], ' : '') + '"nao_visiveis": ["ID", ...]}',
      IA_COORD + ' As coordenadas são relativas a este recorte.',
      'Fratura sem desvio ou impactada é a que mais passa. Antes de responder "nao", confira nesta ordem: ' + IA_CONFERE[v],
      '"sim": você vê traço, degrau, fragmento ou desvio. "nao": os itens estão todos visíveis e normais. "duvida": há um sinal suspeito que não dá para afirmar, ou o osso está coberto, cortado ou pequeno demais para ver a cortical; diga qual no comentário.',
      'Em "tracos", cada caixa envolve um traço de fratura que você vê, justa em volta do traço e dos fragmentos vizinhos. Não marque traço que você não vê; na dúvida, use confiança baixa. Sem fratura, devolva "tracos": [].',
      'Partes de Neer: conte só os segmentos desviados mais de 1 cm ou 45 graus. Quando a resposta for "sim", dê o número mais provável.',
      'Pontos:'
    ];
    iaPontosDaVista(v).forEach(function (l) { linhas.push('- ' + l.id + ': ' + l.nome + '. ' + l.como); });
    if (v === 'ap') linhas.push('"contorno_cabeca": de 6 a 10 pontos espalhados ao longo da superfície articular da cabeça do úmero (a borda arredondada voltada para a glenoide), de uma margem articular à outra.');
    linhas.push('Coloque cada ponto exatamente sobre a borda do osso. Um ponto que não se aplica (por exemplo, os da tuberosidade quando ela não está fraturada ou desviada) ou que não aparece no recorte vai em "nao_visiveis": não invente posição.');
    return linhas.join('\n');
  }
  /* ---------- 0.30: o leitor do úmero proximal que roda no próprio aparelho (ml/umero_regioes.py) ----------
     Duas etapas, as mesmas do teste: a foto inteira acha o úmero proximal; o recorte ampliado dele diz se há fratura, em que região, e a caixa.
     info: o info.json do modelo (nomes das saídas, cortes medidos em radiografias que ele não viu). Aqui só há conta: quem roda a rede é a tela. */
  var RE_MODELO = /^umero_[a-z0-9_]{1,34}$/;
  function leitorValido(i) {
    var c = i && i.cortes, r = c && c.regiao, p01 = function (x) { return typeof x === 'number' && x > 0 && x < 1; };
    return !!i && typeof i === 'object' && Number.isInteger(i.partes) && i.partes >= 1 && i.partes <= 20 && /^[0-9a-f]{64}$/.test(i.sha256 || '') && i.lado === 448 && i.lote === 1 && Number.isInteger(i.grade) && i.grade >= 28 && i.grade <= 112 &&
      typeof i.media === 'number' && typeof i.desvio === 'number' && i.bytes > 0 && i.bytes < 60e6 && Array.isArray(i.mapas) && i.mapas[0] === 'umero' && i.mapas.length >= 2 &&
      i.mapas.slice(1).every(function (k) { return REGIOES.some(function (d) { return d.id === k; }); }) && !!c && p01(c.duvida) && p01(c.sim) && c.duvida <= c.sim && !!r && typeof r === 'object' &&
      i.mapas.slice(1).every(function (k) { return r[k] === null || p01(r[k]); }) && typeof i.margem === 'number' && i.margem >= 0 && i.margem <= 0.5;
  }
  /* onde o pedaço ret da imagem fica no quadrado de entrada de lado L: escala e deslocamento (a mesma conta de quadrado(), no treino) */
  function encaixe(ret, L) {
    var k = L / Math.max(ret.w, ret.h);
    return { k: k, ox: Math.floor((L - Math.max(1, Math.round(ret.w * k))) / 2), oy: Math.floor((L - Math.max(1, Math.round(ret.h * k))) / 2) };
  }
  /* 0.33: a redução da foto é do próprio app, com a média por área usada no treino. A do navegador muda de aparelho para aparelho, e a mesma foto dava
     notas diferentes no iPhone e no Android. */
  function cinza(px) {   /* pixels da tela (vermelho, verde, azul e opacidade) em tons de cinza de 0 a 255 */
    var n = px.length >> 2, g = new Uint8Array(n), i, j;
    for (i = 0, j = 0; j < n; i += 4, j++) g[j] = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    return g;
  }
  /* g: cinza de 8 bits, W por H, linha a linha; devolve w por h. Média por área ao reduzir, bilinear ao ampliar (INTER_AREA e INTER_LINEAR, no treino) */
  function reduzArea(g, W, H, w, h) {
    if (w === W && h === H) return g;
    var pesos = function (N, n) {
      var e = N / n, l = [], i, a, b, p, k, s;
      for (i = 0; i < n; i++) {
        if (e < 1) { p = (i + 0.5) * e - 0.5; a = Math.max(0, Math.min(N - 1, Math.floor(p))); b = Math.min(N - 1, a + 1); s = Math.max(0, Math.min(1, p - a)); l.push([a, b > a ? [1 - s, s] : [1]]); continue; }
        a = i * e; b = Math.min(N, (i + 1) * e); k = Math.floor(a); p = [];
        for (s = k; s < b - 1e-9; s++) p.push((Math.min(b, s + 1) - Math.max(a, s)) / e);
        l.push([k, p]);
      }
      return l;
    };
    var px = pesos(W, w), py = pesos(H, h), t = new Float32Array(w * H), o = new Uint8Array(w * h), x, y, k, s, q, d;
    for (y = 0; y < H; y++) for (x = 0; x < w; x++) { q = px[x][1]; d = y * W + px[x][0]; s = 0; for (k = 0; k < q.length; k++) s += q[k] * g[d + k]; t[y * w + x] = s; }
    for (y = 0; y < h; y++) { q = py[y][1]; d = py[y][0]; for (x = 0; x < w; x++) { s = 0; for (k = 0; k < q.length; k++) s += q[k] * t[(d + k) * w + x]; o[y * w + x] = Math.max(0, Math.min(255, Math.round(s))); } }
    return o;
  }
  /* a foto grande, em cor e em faixas de linhas, para não abrir a imagem inteira de uma vez no celular. faixa(y, n): os pixels de n linhas inteiras, a partir da linha y */
  function reduzFoto(W, H, w, h, faixa) {
    var ex = W / w, ey = H / h, s = new Float32Array(w * h * 3), l = new Float32Array(w * 3), o = new Uint8ClampedArray(w * h * 4), ini = [], pes = [], N = 256, x, y, k, i, j, a, b, q;
    for (x = 0; x < w; x++) { a = x * ex; b = Math.min(W, a + ex); ini.push(Math.floor(a)); q = []; for (k = Math.floor(a); k < b - 1e-9; k++) q.push((Math.min(b, k + 1) - Math.max(a, k)) / ex); pes.push(q); }
    for (var y0 = 0; y0 < H; y0 += N) {
      var n = Math.min(N, H - y0), f = faixa(y0, n);
      for (y = 0; y < n; y++) {
        for (x = 0; x < w; x++) { var r = 0, v = 0, u = 0, p; q = pes[x]; i = (y * W + ini[x]) * 4; for (k = 0; k < q.length; k++, i += 4) { p = q[k]; r += p * f[i]; v += p * f[i + 1]; u += p * f[i + 2]; } l[3 * x] = r; l[3 * x + 1] = v; l[3 * x + 2] = u; }
        a = (y0 + y) / ey; b = (y0 + y + 1) / ey;
        for (j = Math.floor(a); j < h && j < b - 1e-9; j++) { p = Math.min(b, j + 1) - Math.max(a, j); for (k = j * w * 3, i = 0; i < l.length; i++) s[k + i] += p * l[i]; }
      }
    }
    for (i = 0, j = 0; i < s.length; i += 3, j += 4) { o[j] = Math.round(s[i]); o[j + 1] = Math.round(s[i + 1]); o[j + 2] = Math.round(s[i + 2]); o[j + 3] = 255; }
    return o;
  }
  /* a caixa de um mapa de n por n: a mancha que contém o ponto mais quente, acima de corte x máximo. De 0 a 1 no quadrado; null com o mapa frio (caixa_do_mapa, no treino) */
  function caixaDoMapa(v, n, corte, piso) {
    var p = 0, i, m; for (i = 1; i < n * n; i++) if (v[i] > v[p]) p = i;
    m = v[p]; if (!(m >= piso)) return null;
    var lim = corte * m, vis = new Uint8Array(n * n), pilha = [p], x1 = p % n, x2 = x1, y1 = Math.floor(p / n), y2 = y1; vis[p] = 1;
    while (pilha.length) {
      var q = pilha.pop(), x = q % n, y = (q - x) / n;
      if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) { var a = x + d[0], b = y + d[1], j = b * n + a; if (a >= 0 && a < n && b >= 0 && b < n && !vis[j] && v[j] >= lim) { vis[j] = 1; pilha.push(j); } });
    }
    return { x1: x1 / n, y1: y1 / n, x2: (x2 + 1) / n, y2: (y2 + 1) / n, v: m };
  }
  /* caixa de 0 a 1 no quadrado -> pixels da imagem inteira; ret: o pedaço dela que entrou */
  function voltaCaixa(b, ret, L) {
    var e = encaixe(ret, L), lx = function (q) { return ret.x + Math.min(Math.max(0, (q * L - e.ox) / e.k), ret.w); }, ly = function (q) { return ret.y + Math.min(Math.max(0, (q * L - e.oy) / e.k), ret.h); };
    return { x1: lx(b.x1), y1: ly(b.y1), x2: lx(b.x2), y2: ly(b.y2) };
  }
  /* etapa 1: o recorte do úmero proximal; achou: false quando o modelo não o encontra (aí a etapa 2 lê a foto inteira) */
  function leitorRecorte(mapaUmero, info, w, h) {
    var c = caixaDoMapa(mapaUmero, info.grade, 0.5, 0.25), todo = { x: 0, y: 0, w: w, h: h }, b;
    if (c) { b = voltaCaixa(c, todo, info.lado); if (b.x2 - b.x1 < 0.04 * w || b.y2 - b.y1 < 0.04 * h) c = null; }
    if (!c) return { achou: false, caixa: null, ret: todo };
    var m = info.margem * Math.max(b.x2 - b.x1, b.y2 - b.y1), x1 = Math.floor(Math.max(0, b.x1 - m)), y1 = Math.floor(Math.max(0, b.y1 - m)), x2 = Math.floor(Math.min(w, b.x2 + m)), y2 = Math.floor(Math.min(h, b.y2 + m));
    if (x2 - x1 < 16 || y2 - y1 < 16) return { achou: false, caixa: null, ret: todo };
    return { achou: true, caixa: b, ret: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } };
  }
  /* o corte que a pessoa fez deixou fora boa parte do úmero proximal que o modelo acha na foto inteira? rec: leitorRecorte da foto inteira; c: o corte, em pixels dela */
  function leitorCorteFora(rec, c) {
    if (!rec || !rec.achou || !c) return false;
    var b = rec.caixa, w = Math.min(b.x2, c.x + c.w) - Math.max(b.x1, c.x), h = Math.min(b.y2, c.y + c.h) - Math.max(b.y1, c.y);
    return (w <= 0 || h <= 0 ? 0 : w * h) < 0.7 * (b.x2 - b.x1) * (b.y2 - b.y1);
  }
  /* etapa 2: a leitura, no formato das outras (iaLe1). r: { notas: [fratura, regiões...], partes: [4], mapas: [um por região] }; rec: a saída de leitorRecorte.
     Confiança do traço: 0,5 no corte medido da região (daí para cima ele conta como região fraturada); de 0,3 a 0,5, só a caixa. */
  function leitorLe(r, rec, info, w, h) {
    var c = info.cortes, p = r.notas[0], fr = p >= c.sim ? 'sim' : (p >= c.duvida ? 'duvida' : 'nao'), tr = [], melhor = null;
    info.mapas.slice(1).forEach(function (k, i) {
      var q = r.notas[1 + i], lim = c.regiao[k]; if (lim === null || fr === 'nao') return;   /* região sem corte: o modelo não a mede */
      var m = caixaDoMapa(r.mapas[i], info.grade, 0.5, 0.15), b = m ? voltaCaixa(m, rec.ret, info.lado) : null; if (!b) return;
      var n = normRegiao({ x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }, w, h); if (!n) return;
      var t = { t: k, x1: n.x1, y1: n.y1, x2: n.x2, y2: n.y2, conf: q >= lim ? 0.5 + 0.5 * (q - lim) / (1 - lim) : 0.49 * q / lim, p: q };
      if (q >= lim) tr.push(t); else if (!melhor || t.conf > melhor.conf) melhor = t;
    });
    if (fr !== 'nao' && !tr.length && melhor) { melhor.conf = Math.max(0.3, melhor.conf); tr.push(melhor); }   /* vê fratura, mas nenhuma região passou do corte: só a caixa mais provável, sem dizer a região */
    if (fr === 'duvida') tr.forEach(function (t) { t.conf = Math.min(0.49, Math.max(0.3, t.conf)); });
    var pt = r.partes, im = 0, j; for (j = 1; j < 4; j++) if (pt[j] > pt[im]) im = j;
    return { ombro: true, fratura: fr, lado: null, recorte: rec.caixa, tracos: tr, partes: fr === 'sim' && c.partes === true ? String(im + 1) : null, impac: null, lux: null, comMed: null, comentario: '', nota: p, achou: rec.achou };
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
  /* Junta a leitura da foto inteira (l1) com a do recorte ampliado (o2, a resposta crua da segunda pergunta; rec, o recorte em pixels).
     Fratura: vale a mais grave das duas (sim > dúvida > não). Traços, partes, impacção, cominuição e comentário: os da leitura que
     deu essa resposta, com preferência para a do recorte. Luxação: a direção que uma delas vir; duas direções diferentes, sem valor.
     Sem leitura válida no recorte, fica a da foto inteira. */
  function iaJunta(l1, o2, rec, w, h) {
    var o = (o2 && typeof o2 === 'object') ? o2 : {}, l2 = iaLe1(o, rec.w, rec.h), G = { nao: 1, duvida: 2, sim: 3 };
    if (!l2.fratura) return l1;
    l2.tracos.forEach(function (t) { t.x1 = Math.max(0, t.x1 + rec.x); t.x2 = Math.min(w, t.x2 + rec.x); t.y1 = Math.max(0, t.y1 + rec.y); t.y2 = Math.min(h, t.y2 + rec.y); });
    var a = (G[l1.fratura] || 0) > G[l2.fratura] ? l1 : l2, b = a === l1 ? l2 : l1, d = [l1.lux, l2.lux].filter(function (x) { return x === 'anterior' || x === 'posterior'; });
    return { ombro: l1.ombro, fratura: a.fratura, lado: l1.lado, recorte: l1.recorte, tracos: a.tracos,
      partes: a.partes || (b.fratura === a.fratura ? b.partes : null), impac: a.impac || (b.fratura === a.fratura ? b.impac : null),
      lux: d.length ? (d.length === 2 && d[0] !== d[1] ? null : d[0]) : (a.lux || b.lux), comMed: a.comMed !== null ? a.comMed : (b.fratura === a.fratura ? b.comMed : null),
      comentario: a.comentario || (b.fratura === a.fratura ? b.comentario : '') };
  }
  /* O que a resposta da IA pode preencher nos achados: só campo ainda vazio, e nunca luxação nem head-split.
     Nesses dois a IA só sugere, ao lado do campo, e a resposta é do médico. */
  function iaPreenche(f, l1) {
    f = (f && typeof f === 'object') ? f : {}; l1 = (l1 && typeof l1 === 'object') ? l1 : {};
    var p = {}, s = { lux: iaUm(l1.lux, ['nao', 'anterior', 'posterior', 'nao_avaliavel']), headsplit: null };
    (Array.isArray(l1.tracos) ? l1.tracos : []).forEach(function (t) {
      if (!t || !(t.conf >= 0.5)) return;
      REGIOES.forEach(function (d) { if (d.id !== t.t) return; if (!d.campo) s.headsplit = 'suspeita'; else if (f[d.campo] !== true) p[d.campo] = true; });
    });
    if (iaUm(l1.lado, ['direito', 'esquerdo']) && !f.lado) p.lado = l1.lado;
    /* 0.29: quem respondeu onde está a fratura não recebe acréscimo da IA (f.ondeRespondido); e sem fratura não há partes a preencher */
    if (f.ondeRespondido || f.fratura === 'nao' || f.fratura === 'duvida') IA_CAMPOS.forEach(function (k) { if (/^fx_/.test(k)) delete p[k]; });
    if (l1.fratura === 'nao' || l1.fratura === 'duvida' || f.fratura === 'nao' || f.fratura === 'duvida') return { preenche: (p.lado ? { lado: p.lado } : {}), sugere: s };
    if (iaUm(l1.partes, ['1', '2', '3', '4']) && !f.partes) p.partes = l1.partes;
    if (iaUm(l1.impac, ['valgo', 'varo', 'nao']) && !f.impac) p.impac = l1.impac;
    if (l1.comMed === true && f.com_med !== true) p.com_med = true;
    return { preenche: p, sugere: s };
  }
  var IA_CAMPOS = ['lado', 'partes', 'impac', 'com_med', 'fx_cc', 'fx_tm', 'fx_tme', 'fx_ca'];
  /* 0.29: a leitura automática guardada no caso (sugestaoIA de uma incidência) de volta ao formato que iaPreenche recebe */
  function iaL1Guardado(a) {
    a = (a && typeof a === 'object') ? a : {};
    return { fratura: iaUm(a.fratura, ['sim', 'nao', 'duvida']), lado: iaUm(a.lado, ['direito', 'esquerdo']), partes: iaUm(a.partes, ['1', '2', '3', '4']), impac: iaUm(a.impaccao, ['valgo', 'varo', 'nao']),
      lux: iaUm(a.luxacao, ['nao', 'anterior', 'posterior', 'nao_avaliavel']), comMed: a.cominuicaoMedial === true ? true : (a.cominuicaoMedial === false ? false : null),
      tracos: (Array.isArray(a.regioes) ? a.regioes : []).filter(function (r) { return r && typeof r === 'object'; }).map(function (r) { var c = +r.confianca; return { t: r.traco, conf: isFinite(c) ? c : 0 }; }) };
  }
  /* 0.29: a leitura automática do caso, juntando as incidências lidas. Fratura: "sim" se alguma vê. Traços: os de confiança 0,5 ou mais.
     Partes: as do AP; sem elas, as da primeira incidência que disser. Luxação: a direção, se alguma incidência a vê (duas direções: conflito, sem valor);
     senão "não" só se o perfil ou a axilar disser não, porque o AP não exclui a luxação posterior; senão "não avaliável".
     Head-split: suspeita se alguma incidência marcou o traço articular, mesmo com confiança baixa (0,3, a mesma da caixa desenhada): é o achado que pede TC.
     Impacção e cominuição medial: do AP, ou da primeira incidência que disser. */
  /* 0.29: o que a leitura automática acertou no teste de 24/12/2026 (40 radiografias públicas novas, sem ver o gabarito); aparece junto dela na tela */
  var IA_NOTA = 'Leitura automática por IA. Num ensaio fora do app, com 40 radiografias públicas, apontou 22 de 24 fraturas (4 só como dúvida) e acertou 15 de 16 normais e o número de partes em 1 de cada 3. Ainda não foi testada com foto de celular: confira.';
  /* 0.30: o que o leitor do aparelho acertou nas radiografias que ele não viu no treino (info.acerto, medido por ml/mede_umero_regioes.py) */
  function leitorNota(a) {
    var n = function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= 1; }, de100 = function (x) { return String(Math.round(100 * x)); };
    if (!a || typeof a !== 'object' || !n(a.sens) || !n(a.espec) || !(a.n > 0)) return 'Leitura automática, feita neste aparelho. Ela erra: confira na imagem.';
    var reg = n(a.cc) && n(a.tm) ? ' A região erra mais: nas fraturas do colo cirúrgico, apontou o colo em ' + de100(a.cc) + ' de cada 100; nas da tuberosidade maior, ' + de100(a.tm) + '.' : '';
    return 'Leitura automática, feita neste aparelho. Em ' + a.n + ' radiografias públicas que ela não conhecia, uma de cada vez e as fraturas quase todas em AP' + (a.tela === true ? ', com foto de tela simulada' : '') + ', apontou ' + de100(a.sens) + ' de cada 100 fraturas (como fratura ou suspeita) e deu alerta em ' + de100(1 - a.espec) + ' de cada 100 ombros sem fratura. Com duas ou três radiografias do mesmo paciente, o alerta falso aumenta.' + reg +
      ' Em criança e adolescente acerta menos. A resposta certa dessas radiografias foi lida por IA, não por cirurgiões, e o app ainda não foi testado com fotos de celular de verdade: confira na imagem.';
  }
  /* 0.29: as medidas que entram na conduta. O desvio da tuberosidade maior tirado de ponto marcado pelo app só entra se a resposta do caso diz que
     ela está fraturada; senão sai das regras, do limítrofe e do estrato, e fica em gtFora, para a tela pedir conferência. Ponto marcado à mão vale. */
  function medidasDaConduta(m, f, sug) {
    f = f || {}; var doApp = !!(sug && (sug.T1 || sug.T2)), respondeu = f.fratura === 'nao' || f.fx_cc || f.fx_tm || f.fx_tme || f.fx_ca;
    if (!m || !has(m.gtMm) || !doApp || f.fx_tm || !respondeu) return m;
    return Object.assign({}, m, { gtMm: undefined, gtFora: m.gtMm });
  }
  function gtForaTexto(mm) { return has(mm) && mm >= T.tmDesvio ? 'Os pontos do app dão ' + fmt(mm, 1) + ' mm de desvio na tuberosidade maior, que não está marcada como fraturada. A medida ficou fora da conduta.' : ''; }
  /* o local marcado comporta o número de partes? E a tuberosidade medida? Devolve a frase do aviso, ou ''. Não trava nada: é para conferir. */
  function coerencia(f, m) {
    f = f || {}; var n = f.partes, tubs = (f.fx_tm ? 1 : 0) + (f.fx_tme ? 1 : 0), colo = !!(f.fx_cc || f.fx_ca), algum = colo || tubs > 0;
    if (n === '4' && algum && !(colo && tubs === 2)) return 'Quatro partes pede o colo e as duas tuberosidades desviados, e o local marcado não tem os três. Confira o local ou as partes.';
    if (n === '3' && algum && !(colo && tubs >= 1)) return 'Três partes pede o colo e uma tuberosidade desviados, e o local marcado não tem os dois. Confira o local ou as partes.';
    if (m && n === '3' && f.fx_tm && !f.fx_tme && has(m.gtMm) && m.gtMm < T.tmCirurgia) return 'Três partes, mas a tuberosidade maior mede ' + fmt(m.gtMm, 1) + ' mm de desvio, menos que 1 cm. Confira as partes: o critério é 1 cm ou 45°.';
    return '';
  }
  /* 0.30: em que incidências o app viu fratura (ou suspeita) e em quais não viu. A que ele viu com mais certeza vem primeiro. */
  function iaVistas(ia) {
    var o = { viu: [], naoViu: [] }, f = {};
    ['ap', 'pf', 'ax'].forEach(function (v) {
      if (!ia || typeof ia !== 'object' || !ia[v] || typeof ia[v] !== 'object') return;
      f[v] = iaL1Guardado(ia[v]).fratura; if (f[v] === 'nao') o.naoViu.push(v); else if (f[v]) o.viu.push(v);
    });
    o.viu.sort(function (a, b) { return (f[a] === 'sim' ? 0 : 1) - (f[b] === 'sim' ? 0 : 1); });
    return o;
  }
  function iaLeitura(ia) {
    var out = { vistas: [], fratura: null, tracos: [], partes: null, impac: null, comMed: null, lux: null, luxConflito: false, headsplit: null, comentario: '', motor: null, nota: null, leLux: false }, dirs = [], nao = false, nav = false, hs = false;
    ['ap', 'pf', 'ax'].forEach(function (v) {
      var a = (ia && typeof ia === 'object') ? ia[v] : null; if (!a || typeof a !== 'object') return;
      var l = iaL1Guardado(a); out.vistas.push(v);
      if (l.fratura === 'sim' || (l.fratura === 'duvida' && out.fratura !== 'sim') || (l.fratura === 'nao' && !out.fratura)) out.fratura = l.fratura;
      l.tracos.forEach(function (t) { if (t.conf >= 0.5 && out.tracos.indexOf(t.t) < 0 && REGIOES.some(function (d) { return d.id === t.t; })) out.tracos.push(t.t); });
      /* 0.30: o leitor do aparelho não olha luxação nem head-split: o silêncio dele não é "não" */
      if (a.motor === 'aparelho') { out.motor = out.motor || 'aparelho'; if (isFinite(+a.nota) && a.nota !== null) out.nota = Math.max(out.nota || 0, Math.round(+a.nota * 1000) / 1000); } else { out.motor = 'ia'; out.leLux = true; }
      if (l.partes && !out.partes) out.partes = l.partes;
      if (l.impac && !out.impac) out.impac = l.impac;
      if (l.comMed !== null && out.comMed === null) out.comMed = l.comMed;
      if (l.tracos.some(function (t) { return t.t === 'hs' && t.conf >= 0.3; })) hs = true;
      if (l.lux === 'anterior' || l.lux === 'posterior') { if (dirs.indexOf(l.lux) < 0) dirs.push(l.lux); } else if (l.lux === 'nao' && v !== 'ap') nao = true; else if (l.lux) nav = true;
      if (!out.comentario && typeof a.comentario === 'string') out.comentario = a.comentario.replace(/\s+/g, ' ').trim().slice(0, 300);
    });
    if (!out.vistas.length) return out;
    /* 0.30: o acerto do leitor do aparelho foi medido quase só em AP: só o AP afirma. O que ele vê no perfil ou na axilar, sem o AP dizer "sim", é suspeita */
    if (out.motor === 'aparelho' && out.fratura === 'sim' && !(ia.ap && iaL1Guardado(ia.ap).fratura === 'sim')) out.fratura = 'duvida';
    if (dirs.length === 1) out.lux = dirs[0]; else if (dirs.length > 1) out.luxConflito = true; else out.lux = nao ? 'nao' : (nav ? 'nao_avaliavel' : null);
    out.headsplit = hs ? 'suspeita' : (out.leLux ? 'nao' : null);
    out.partesFaixa = neerSugerido(out);
    return out;
  }
  /* a ressalva de quando o leitor do aparelho só vê fratura fora do AP; '' nos outros casos. Sai na leitura e de novo no resultado */
  function iaSoForaDoAP(ia) {
    var L = iaLeitura(ia), q = iaVistas(ia), N = { pf: 'no perfil', ax: 'na axilar' };
    if (L.motor !== 'aparelho' || !q.viu.length) return '';
    if (q.viu.indexOf('ap') >= 0) {
      var fora = iaL1Guardado(ia.ap).fratura === 'sim' ? [] : q.viu.filter(function (v) { return v !== 'ap' && iaL1Guardado(ia[v]).fratura === 'sim'; });
      return fora.length ? 'No AP o app só suspeita. O sinal de fratura mais claro ele viu ' + fora.map(function (v) { return N[v]; }).join(' e ') + ', e o acerto dele fora do AP não foi medido: confira na imagem.' : '';
    }
    return 'O app viu sinal de fratura só ' + q.viu.map(function (v) { return N[v]; }).join(' e ') + (q.naoViu.indexOf('ap') >= 0 ? '; no AP, não' : ', sem ter lido o AP') + '. O acerto dele fora do AP não foi medido: confira na imagem.';
  }
  /* a partir do que ficou guardado da IA no caso (sugestaoIA, por incidência): o que ela sugeriu para luxação e head-split */
  function iaSugere(ia) {
    var out = { lux: [], headsplit: [] };
    ['ap', 'pf', 'ax'].forEach(function (v) {
      var a = (ia && typeof ia === 'object') ? ia[v] : null; if (!a || typeof a !== 'object') return;
      var lx = iaUm(a.luxacao, ['nao', 'anterior', 'posterior', 'nao_avaliavel']);
      if (lx) out.lux.push({ v: v, valor: lx });
      if ((Array.isArray(a.regioes) ? a.regioes : []).some(function (r) { return r && r.traco === 'hs' && r.confianca >= 0.5; })) out.headsplit.push({ v: v, valor: 'suspeita' });
    });
    return out;
  }
  function versaoAntes(v, ref) {
    var a = /^(\d+)\.(\d+)$/.exec(typeof v === 'string' ? v : ''), b = /^(\d+)\.(\d+)$/.exec(ref);
    if (!a) return true;   /* sem versão legível: trata como antiga */
    return +a[1] < +b[1] || (+a[1] === +b[1] && +a[2] < +b[2]);
  }
  /* Caso salvo antes da 0.21: a IA podia preencher luxação e head-split. Se a resposta guardada coincide com a sugestão
     da IA, o app não sabe quem respondeu e pede a confirmação do médico. Devolve os campos a confirmar. */
  function iaConfirmar(d) {
    d = (d && typeof d === 'object') ? d : {};
    var a = (d.achados && typeof d.achados === 'object') ? d.achados : {};
    var out = (Array.isArray(a.confirmar) ? a.confirmar : []).filter(function (k, i, l) { return (k === 'lux' || k === 'headsplit') && l.indexOf(k) === i; });
    if (!versaoAntes(d.versao, '0.21')) return out;
    var s = iaSugere(d.sugestaoIA);
    if (a.lux && out.indexOf('lux') < 0 && s.lux.some(function (x) { return x.valor === a.lux; })) out.push('lux');
    if (a.headsplit === 'suspeita' && out.indexOf('headsplit') < 0 && s.headsplit.length) out.push('headsplit');
    return out;
  }
  /* área que vai ampliada para a segunda pergunta: a caixa do úmero proximal com folga; sem caixa que preste, a imagem inteira */
  /* folga: fração do maior lado da caixa, igual dos quatro lados (é o recorte que vai para a IA); sem ela, 12% de cada lado (o da tela) */
  function iaRecorte(r, w, h, folga) {
    if (!r || (r.x2 - r.x1) < w * 0.08 || (r.y2 - r.y1) < h * 0.08) return { x: 0, y: 0, w: w, h: h };
    var mx = (r.x2 - r.x1) * 0.12, my = (r.y2 - r.y1) * 0.12; if (folga > 0) mx = my = folga * Math.max(r.x2 - r.x1, r.y2 - r.y1);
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

  function iaTxt(x, k) { return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, k) : ''; }
  /* ---------- tela Treino: casos de bases externas, separados dos casos do serviço ---------- */
  var TREINO_PREFIXOS = ['RBF', 'MUR'];
  var RE_TREINO = new RegExp('^(' + TREINO_PREFIXOS.join('|') + ')-\\d{4}$', 'i');
  var RE_IMG_TREINO = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/]+=*$/;
  var TREINO_TRACOS = [{ id: 'cc', nome: 'Colo cirúrgico' }, { id: 'tm', nome: 'Tuberosidade maior' }, { id: 'tme', nome: 'Tuberosidade menor' }, { id: 'ca', nome: 'Colo anatômico' }];
  /* Esquema 2 da leitura (0.21), gravado em cada resposta. O esquema 1 (até a 0.20: fratura sim ou não, traços, Neer obrigatório, luxação sem
     "não avaliável" e um "não serve" só) continua legível e fica como foi gravado. Só se coleta o que se lê a olho como presente ou ausente:
     desvio em milímetros, ângulo e translação saem dos pontos, não desta tela. */
  var TREINO_ESQUEMA = 2;
  /* motivo no lugar do "não serve": os que excluem tiram o caso do treino; "outra doença" é caso sem fratura que vale */
  var TREINO_MOTIVOS = [
    { id: 'sintese', nome: 'Não: síntese ou prótese', exclui: true },
    { id: 'crianca', nome: 'Não: criança ou fise aberta', exclui: true },
    { id: 'nao_ombro', nome: 'Não: não é ombro nem úmero proximal', exclui: true },
    { id: 'ilegivel', nome: 'Não: ilegível', exclui: true },
    { id: 'outra_doenca', nome: 'Outra doença, sem fratura (artrose, calcificação, tumor)', exclui: false }];
  var TREINO_LUX = [{ id: 'nao', nome: 'Não' }, { id: 'anterior', nome: 'Anterior' }, { id: 'posterior', nome: 'Posterior' }, { id: 'nao_avaliavel', nome: 'Não avaliável nestas incidências' }];
  var TREINO_INCID = [{ id: 'ap', nome: 'AP' }, { id: 'perfil', nome: 'Perfil escapular' }, { id: 'axilar', nome: 'Axilar' }, { id: 'outra', nome: 'Outra ou não sei' }];
  /* no modo arquivo o leitor sai desta lista, a mesma dos códigos do servidor: nome livre virava dois leitores a cada grafia */
  var TREINO_LEITORES = ['leitor01', 'leitor02', 'leitor03', 'leitor04', 'leitor05', 'leitor06', 'leitor07', 'leitor08', 'leitor09', 'leitor10'];
  /* releitura cega, para a concordância do leitor com ele mesmo: 1 em cada 10 casos, depois de pelo menos 14 dias */
  var TREINO_RELER = { dias: 14, umEm: 10 };
  function treinoIds(l) { return l.map(function (x) { return x.id; }); }
  function treinoExclui(motivo) { return TREINO_MOTIVOS.some(function (m) { return m.id === motivo && m.exclui; }); }
  /* número de 32 bits a partir de um texto (FNV-1a com mistura final): é a semente do sorteio, igual em qualquer aparelho */
  function treinoHash(t) {
    var h = 2166136261, i;
    t = String(t);
    for (i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return h >>> 0;
  }
  /* Ordem dos casos sorteada por leitor: a semente é leitor + lote + código, então cada leitor vê uma ordem própria, sempre a mesma
     (a releitura pode ser comparada). Cada base (RBF, MUR) tem a sua fila. Sem lote informado, o lote é o prefixo do código. */
  function treinoOrdem(itens, leitor) {
    leitor = String(leitor || '');
    return (Array.isArray(itens) ? itens : []).map(function (it) {
      var cod = String((it && it.codigo) || '').toUpperCase(), fila = cod.split('-')[0];
      return { it: it, cod: cod, fila: fila, h: treinoHash(leitor + '|' + ((it && typeof it.lote === 'string' && it.lote) || fila) + '|' + cod) };
    }).sort(function (a, b) { return a.fila < b.fila ? -1 : (a.fila > b.fila ? 1 : ((a.h - b.h) || (a.cod < b.cod ? -1 : (a.cod > b.cod ? 1 : 0)))); })
      .map(function (x) { return x.it; });
  }
  /* 0.32: a ordem dos residentes. Os casos vão em blocos de 20, os mesmos para todos (assim quem para no primeiro bloco já pode ser comparado com os outros);
     dentro do bloco, a ordem é sorteada para cada um. Um lote novo ("criado" mais tarde) entra depois dos antigos: o bloco já respondido não muda. */
  var TREINO_BLOCO = 20;
  function treinoBlocos(itens, leitor) {
    var ord = function (k) { return function (a, b) { return (a[k] - b[k]) || (a.cod < b.cod ? -1 : (a.cod > b.cod ? 1 : 0)); }; }, h = ord('h');
    var l = (Array.isArray(itens) ? itens : []).map(function (it) { var cod = String((it && it.codigo) || '').toUpperCase(); return { it: it, cod: cod, d: String((it && it.criado) || ''), g: treinoHash('bloco|' + cod), h: treinoHash(String(leitor || '') + '|bloco|' + cod) }; })
      .sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : ord('g')(a, b)); });
    l.forEach(function (x, i) { x.b = Math.floor(i / TREINO_BLOCO); });
    return l.sort(function (a, b) { return (a.b - b.b) || h(a, b); }).map(function (x) { return x.it; });
  }
  /* 0.32: o treino visto pelo responsável. itens: o que /api/treino/respostas devolve; chefe: o nome do código dele. A referência é a leitura dele;
     radiografia que ele ainda não leu conta como respondida, e fica fora do acerto. "Não sei" entra no total, sem contar como certo. */
  function treinoResumo(itens, chefe) {
    var ref = {}, abertas = 0, por = {}, lidos = {}, fxDe = function (l) { return l.motivo === 'outra_doenca' && !l.fratura ? 'nao' : l.fratura; }, zero = function () { return { certo: 0, parcial: 0, naoSabe: 0, total: 0 }; };
    /* v: true, false, 'parcial' ou 'nao_sabe' */
    var conta = function (q, v) { q.total++; if (v === true) q.certo++; else if (v === 'parcial') q.parcial++; else if (v === 'nao_sabe') q.naoSabe++; return v; };
    itens = (Array.isArray(itens) ? itens : []).filter(function (i) { return i && i.conferido === true && typeof i.codigo === 'string' && typeof i.leitor === 'string'; })
      .map(function (i) { return { cod: i.codigo, leitor: i.leitor, nome: i.nome, ano: i.ano, alterado: i.alterado, restrito: i.restrito === true, l: treinoLeitura(i.leitura) }; });
    itens.forEach(function (i) { if (i.leitor === chefe && !i.l.descartar) { ref[i.cod] = i.l; if (!i.restrito) abertas++; } });   /* a restrita (só o responsável a vê) não é referência de ninguém */
    itens.forEach(function (i) {
      if (!/^r:\d+$/.test(i.leitor)) return;
      var p = por[i.leitor] = por[i.leitor] || { leitor: i.leitor, id: +i.leitor.slice(2), nome: i.nome || '', ano: i.ano || '', n: 0, comRef: 0, ultima: '', fratura: zero(), onde: zero(), partes: zero(), luxacao: zero(), lista: [] }, R = ref[i.cod], l = i.l, e, v = {};
      p.n++; lidos[i.cod] = (lidos[i.cod] || 0) + 1; if (String(i.alterado || '') > p.ultima) p.ultima = String(i.alterado || '');
      if (!R || l.descartar || !fxDe(R) || fxDe(R) === 'duvida') return;
      p.comRef++; v.fratura = conta(p.fratura, fxDe(l) === fxDe(R) ? true : (fxDe(l) === 'duvida' ? 'nao_sabe' : false));
      if (fxDe(R) === 'sim') {
        if (R.tracos.length) { e = acertoOnde(l.tracos, R.tracos); v.onde = conta(p.onde, l.tracos.length ? e : (l.ondeNaoSabe || fxDe(l) === 'duvida' ? 'nao_sabe' : false)); }
        if (R.partes) v.partes = conta(p.partes, l.partes === R.partes ? true : (!l.partes && (l.partesNaoSabe || fxDe(l) === 'duvida') ? 'nao_sabe' : false));
      }
      if (R.lux && R.lux !== 'nao_avaliavel') v.luxacao = conta(p.luxacao, l.lux === R.lux ? true : (l.lux === 'nao_avaliavel' ? 'nao_sabe' : false));
      p.lista.push({ cod: i.cod, dele: l, sua: R, v: v, difere: Object.keys(v).filter(function (k) { return v[k] !== true; }) });
    });
    return { residentes: Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) { return (b.n - a.n) || (a.nome < b.nome ? -1 : 1); }), minhas: abertas, lidas: Object.keys(lidos).length, comDois: Object.keys(lidos).filter(function (c) { return lidos[c] >= 2; }).length };
  }
  /* a leitura do treino em uma linha, para o painel */
  function treinoTexto(l) {
    l = treinoLeitura(l); var fx = l.motivo === 'outra_doenca' && !l.fratura ? 'nao' : l.fratura, o = [{ sim: 'há fratura', nao: 'sem fratura', duvida: 'não sabe se há fratura' }[fx] || ''];
    if (fx === 'sim') { o.push(l.tracos.map(function (t) { return REG_TX[t]; }).join(' + ') || (l.ondeNaoSabe ? 'não sabe onde' : '')); o.push(l.partes ? (l.partes === '1' ? '1 parte' : l.partes + ' partes') : (l.partesNaoSabe ? 'não sabe as partes' : '')); }
    o.push(l.lux === 'nao_avaliavel' ? 'luxação não avaliável' : (LUX_TX[l.lux] || '')); return o.filter(Boolean).join(', ');
  }
  /* a planilha do treino: uma linha por radiografia e leitor, com a leitura do responsável ao lado e, quando a pessoa mudou, a primeira resposta dela */
  function planilhaTreino(itens, chefe) {
    var ref = {}, NOM = { cc: 'colo cirúrgico', tm: 'tuberosidade maior', tme: 'tuberosidade menor', ca: 'colo anatômico' }, FX = { sim: 'sim', nao: 'não', duvida: 'não sei' }, LX = { nao: 'não', anterior: 'anterior', posterior: 'posterior', nao_avaliavel: 'não avaliável ou não sei' };
    var onde = function (l) { return l.tracos.map(function (t) { return NOM[t]; }).join(' + ') || (l.ondeNaoSabe ? 'não sei' : ''); }, partes = function (l) { return l.partes || (l.partesNaoSabe ? 'não sei' : ''); }, linhas;
    itens = (Array.isArray(itens) ? itens : []).filter(function (i) { return i && i.conferido === true && typeof i.codigo === 'string'; }).map(function (i) { return Object.assign({}, i, { l: treinoLeitura(i.leitura) }); });
    itens.forEach(function (i) { if (i.leitor === chefe && !i.l.descartar) ref[i.codigo] = i.l; });
    linhas = itens.map(function (i) {
      var l = i.l, R = i.leitor === chefe ? null : ref[i.codigo], h0 = Array.isArray(i.historico) && i.historico[0] && i.historico[0].leitura ? treinoLeitura(i.historico[0].leitura) : null, m = TREINO_MOTIVOS.filter(function (x) { return x.id === l.motivo; })[0];
      return [i.codigo, /^r:\d+$/.test(i.leitor) ? 'residente' : (i.leitor === chefe ? 'responsável' : 'especialista'), i.nome || i.leitor, i.ano || '', i.alterado ? horaLocal(i.alterado) || '' : '', l.segundos === null || l.segundos === undefined ? '' : l.segundos, m ? m.nome : '',
        FX[l.fratura] || '', onde(l), partes(l), LX[l.lux] || '', R ? FX[R.fratura] || '' : '', R ? onde(R) : '', R ? partes(R) : '', R ? LX[R.lux] || '' : '',
        h0 ? 'sim' : 'não', h0 ? FX[h0.fratura] || '' : '', h0 ? onde(h0) : '', h0 ? partes(h0) : '', h0 ? LX[h0.lux] || '' : ''];
    });
    return [['radiografia', 'quem', 'nome', 'ano', 'hora', 'segundos', 'fora do treino', 'fratura', 'onde', 'partes de Neer', 'luxacao', 'fratura (responsavel)', 'onde (responsavel)', 'partes (responsavel)', 'luxacao (responsavel)', 'mudou a resposta', 'primeira: fratura', 'primeira: onde', 'primeira: partes', 'primeira: luxacao']].concat(linhas).map(function (l) { return l.map(celula).join(';'); }).join('\r\n') + '\r\n';
  }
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
      var cego = t.cego === true;   // lote cego: nada da origem do caso chega à tela (nem a classe da base, nem a observação, nem a nota do modelo)
      out.push({ id: cod, codigo: cod, base: cego ? '' : iaTxt(t.base, 80), classeBase: cego ? null : treinoClasse(t.classeBase), nota: cego ? '' : iaTxt(t.obs, 160), cego: cego, lote: iaTxt(t.lote, 40), img: img });
    });
    return out;
  }
  /* leitura do médico, só com valores válidos. Sem "esquema: 2" é resposta do formulário antigo e fica no esquema 1. */
  function treinoLeitura(r) {
    r = (r && typeof r === 'object') ? r : {};
    var tr = Array.isArray(r.tracos) ? r.tracos : [], tracos = TREINO_TRACOS.map(function (t) { return t.id; }).filter(function (id) { return tr.indexOf(id) >= 0; }), fx, mot, comFx, inc = [], i;
    if (r.esquema !== TREINO_ESQUEMA) {
      fx = iaUm(r.fratura, ['sim', 'nao']);
      return { esquema: 1, fratura: fx, partes: fx === 'sim' ? iaUm(r.partes, ['1', '2', '3', '4']) : null, tracos: fx === 'sim' ? tracos : [],
        lux: iaUm(r.lux, ['nao', 'anterior', 'posterior']), descartar: r.descartar === true };
    }
    fx = iaUm(r.fratura, ['sim', 'nao', 'duvida']); mot = iaUm(r.motivo, treinoIds(TREINO_MOTIVOS)); comFx = fx === 'sim' || fx === 'duvida';
    if (Array.isArray(r.incid)) for (i = 0; i < Math.min(r.incid.length, 20); i++) inc.push(iaUm(r.incid[i], treinoIds(TREINO_INCID)));
    var o = { esquema: TREINO_ESQUEMA, motivo: mot, fratura: fx, tracos: comFx ? tracos : [], cominuicao: comFx && r.cominuicao === true,
      partes: fx === 'sim' ? iaUm(r.partes, ['1', '2', '3', '4']) : null, lux: iaUm(r.lux, treinoIds(TREINO_LUX)),
      sintese: r.sintese === true || mot === 'sintese', antiga: r.antiga === true, foraUP: r.foraUP === true, incid: inc,
      rodada: (typeof r.rodada === 'number' && r.rodada >= 1 && r.rodada <= 9) ? Math.floor(r.rodada) : 1,
      segundos: (typeof r.segundos === 'number' && isFinite(r.segundos) && r.segundos >= 0) ? Math.min(7200, Math.round(r.segundos)) : null,
      descartar: treinoExclui(mot) };
    /* 0.32: "Não sei" é resposta (o residente responde as mesmas perguntas do app); só entra quando verdadeiro, e as respostas antigas ficam iguais */
    if (fx === 'sim' && !tracos.length && r.ondeNaoSabe === true) o.ondeNaoSabe = true;
    if (fx === 'sim' && !o.partes && r.partesNaoSabe === true) o.partesNaoSabe = true;
    return o;
  }
  /* o que falta para a classificação valer; lista vazia = completa. No esquema 2 as partes de Neer são opcionais e o caso que não entra no treino só precisa do motivo.
     0.32: para o residente, onde e quantas partes são pedidos sempre, e "Não sei" vale. */
  function treinoFalta(r, residente) {
    var l = treinoLeitura(r), f = [];
    if (l.descartar) return f;
    if (!l.fratura) f.push('se há fratura');
    if (residente === true) {
      if (l.fratura === 'sim' && !l.tracos.length && !l.ondeNaoSabe) f.push('onde está o traço');
      if (l.fratura === 'sim' && !l.partes && !l.partesNaoSabe) f.push('quantas partes');
      if (!l.lux) f.push('se há luxação');
      return f;
    }
    if (l.fratura === 'sim' && !l.tracos.length && !l.ondeNaoSabe) f.push('quais partes estão fraturadas');
    if ((l.esquema === 1 || residente === 'chefe') && l.fratura === 'sim' && !l.partes && !l.partesNaoSabe) f.push('as partes de Neer');   /* 0.32: a leitura do responsável é a referência: sem as partes, a do residente não teria com que comparar */
    if (l.esquema !== 1 && l.motivo === 'outra_doenca' && l.fratura && l.fratura !== 'nao') f.push('rever "outra doença, sem fratura" (a fratura não está marcada como não)');
    if (!l.lux) f.push('a luxação');
    return f;
  }
  /* ponto de partida: a classe que veio da base, sem luxação nem traços */
  function treinoPreenche(classeBase) {
    var c = treinoClasse(classeBase);
    return treinoLeitura({ esquema: TREINO_ESQUEMA, fratura: c === 'NORMAL' ? 'nao' : (c ? 'sim' : null), partes: (c && c !== 'NORMAL') ? c : null });
  }
  /* leitura no formato do formulário atual. Resposta do esquema 1 vira ponto de partida, com a marca do que não dá para converter:
     o "não serve" antigo não dizia o motivo. */
  function treinoForm(r) {
    var l = treinoLeitura(r), f;
    if (l.esquema !== 1) return l;
    f = treinoLeitura({ esquema: TREINO_ESQUEMA, fratura: l.fratura, partes: l.partes, tracos: l.tracos, lux: l.lux });
    f.antigo = true; f.antigoDescartar = l.descartar;
    return f;
  }
  /* duas leituras iguais? O tempo gasto não conta. */
  function treinoIgual(a, b) {
    a = treinoLeitura(a); b = treinoLeitura(b); a.segundos = null; b.segundos = null;
    return JSON.stringify(a) === JSON.stringify(b);
  }
  /* respostas anteriores do mesmo leitor para o mesmo caso: a resposta nova nunca apaga a antiga */
  function treinoHistorico(h) {
    return (Array.isArray(h) ? h : []).filter(function (x) { return x && typeof x === 'object' && x.leitura && typeof x.leitura === 'object'; }).slice(-20)
      .map(function (x) { return { leitura: treinoLeitura(x.leitura), alterado: iaTxt(x.alterado, 40) || null }; });
  }
  /* casos que voltam para a releitura cega: já classificados na rodada 1 há pelo menos TREINO_RELER.dias, 1 em cada TREINO_RELER.umEm, sorteados pela semente do leitor */
  function treinoReler(itens, leitor, agora) {
    var limite = agora - TREINO_RELER.dias * 864e5;
    return (Array.isArray(itens) ? itens : []).filter(function (it) {
      if (!it || it.conferido !== true || typeof it.alterado !== 'string') return false;
      var l = treinoLeitura(it.leitura), t = Date.parse(it.alterado);
      if ((l.rodada || 1) !== 1 || !isFinite(t) || t > limite) return false;
      return treinoHash('reler|' + String(leitor || '') + '|' + String(it.codigo).toUpperCase()) % TREINO_RELER.umEm === 0;
    }).map(function (it) { return it.codigo; });
  }
  /* exportação: só a classificação e quem leu, sem imagem */
  function treinoSaida(itens, quando, leitor) {
    leitor = iaTxt(leitor, 40);
    return { app: 'umero-proximal-rx', tipo: 'treino', versao: VERSAO, esquema: TREINO_ESQUEMA, exportado: quando, leitor: leitor || null,
      itens: (itens || []).map(function (i) { return { codigo: i.codigo, base: i.base || '', lote: iaTxt(i.lote, 40) || null, classeBase: treinoClasse(i.classeBase), leitor: iaTxt(i.leitor, 40) || leitor || null,
        conferido: i.conferido === true, alterado: i.alterado || null, leitura: treinoLeitura(i.leitura), historico: treinoHistorico(i.historico) }; }) };
  }

  /* ---------- foto nova, rascunho no aparelho e fila de envio: a lógica fica aqui, sem DOM, para o teste ---------- */
  var VISTA_ORDEM = ['ap', 'pf', 'ax'];
  /* 0.29: várias fotos escolhidas de uma vez vão, na ordem em que vieram, para as incidências ainda sem imagem (AP, perfil, axilar).
     Devolve as incidências que recebem foto e quantas imagens sobraram. No exemplo, as três estão livres. */
  function fotosDestinos(tem, n, exemplo) {
    tem = (tem && typeof tem === 'object') ? tem : {};
    var livres = VISTA_ORDEM.filter(function (v) { return exemplo || !tem[v]; });
    n = Math.max(0, Math.floor(+n) || 0);
    return { para: livres.slice(0, n), sobra: Math.max(0, n - livres.length) };
  }
  /* Foto nova: para onde vai. tem = { ap, pf, ax } diz onde já há imagem. Com imagem na incidência selecionada, o app pergunta antes. */
  function fotoDestino(tem, cur, exemplo, guiado) {
    tem = (tem && typeof tem === 'object') ? tem : {};
    if (VISTA_ORDEM.indexOf(cur) < 0) cur = 'ap';
    if (exemplo || !tem[cur]) return { perguntar: false, v: cur, opcoes: [] };
    /* 0.28: no passo a passo o botão já diz de qual incidência é a foto ("Fotografar de novo" o AP): só troca ou mantém.
       Oferecer "Guardar como Perfil" em destaque levava o AP refeito para o perfil e prendia o passo 1 */
    if (guiado) return { perguntar: true, v: null, opcoes: [{ acao: 'substituir', v: cur, rotulo: 'Trocar a foto do ' + VIEWS[cur].nome, principal: true }, { acao: 'cancelar', v: null, rotulo: 'Manter a foto atual' }] };
    var op = [{ acao: 'substituir', v: cur, rotulo: 'Substituir o ' + VIEWS[cur].nome }], livre = false;
    VISTA_ORDEM.forEach(function (v) {
      if (v === cur) return;
      var o = { acao: tem[v] ? 'substituir' : 'guardar', v: v, rotulo: (tem[v] ? 'Substituir o ' : 'Guardar como ') + VIEWS[v].nome };
      if (!tem[v] && !livre) { o.principal = true; livre = true; }   /* a primeira saída que não apaga nada é a destacada */
      op.push(o);
    });
    op.push({ acao: 'cancelar', v: null, rotulo: 'Cancelar' });
    return { perguntar: true, v: null, opcoes: op };
  }
  /* depois de uma foto: a próxima incidência ainda sem imagem, ou null */
  function fotoProxima(tem) {
    var i; tem = (tem && typeof tem === 'object') ? tem : {};
    for (i = 0; i < VISTA_ORDEM.length; i++) if (!tem[VISTA_ORDEM[i]]) return VISTA_ORDEM[i];
    return null;
  }
  /* Incidências de um caso guardado. Caso da 0.21 em diante em que a foto foi desfeita traz a incidência como null nos dados:
     a imagem que tenha sobrado no banco não volta. Caso mais antigo abre com todas as imagens que tiver. */
  function vistasDoCaso(d, tem) {
    d = (d && typeof d === 'object') ? d : {}; tem = (tem && typeof tem === 'object') ? tem : {};
    var info = (d.imagens && typeof d.imagens === 'object') ? d.imagens : null, novo = !versaoAntes(d.versao, '0.21');
    return VISTA_ORDEM.filter(function (v) { return !!tem[v] && !(novo && info && info[VISTA_SAIDA[v]] === null); });
  }
  /* Fila de envio. O rascunho fica sempre no aparelho; a marca "fila" no registro diz que ele ainda tem de ir para o banco
     (destino 'central' = banco do projeto; 'nuvem' = banco da página) e de quem é. Registro sem a marca nunca é enviado:
     é o caso guardado no aparelho pela 0.20 ou no modo local. */
  var FILA = { esperaMin: 15000, esperaMax: 300000, definitivos: ['proibido', 'pedido_invalido', 'grande_demais', 'sem_imagem', 'sem_declaracao', 'retirado'] };
  function filaVistas(l) { return VISTA_ORDEM.filter(function (v) { return Array.isArray(l) && l.indexOf(v) >= 0; }); }
  function filaDoCtx(rec, ctx) {
    var f = rec && rec.fila;
    return !!(f && typeof f === 'object' && ctx && typeof ctx.destino === 'string' && ctx.destino && f.destino === ctx.destino && f.dono === ctx.dono);
  }
  /* marca nova a cada gravação no aparelho. destino null (modo local): só mantém a marca que o caso já tinha. vistasNovas: imagens que ainda não chegaram ao banco. */
  function filaMarca(ant, destino, dono, vistasNovas, agora) {
    ant = (ant && typeof ant === 'object' && typeof ant.destino === 'string') ? ant : null;
    if (!destino) { if (!ant) return null; destino = ant.destino; dono = ant.dono; }
    else if (ant && (ant.destino !== destino || ant.dono !== dono)) ant = null;
    return { destino: destino, dono: dono, pendente: true, seq: ((ant && +ant.seq) || 0) + 1,
      imgs: filaVistas((ant ? filaVistas(ant.imgs) : []).concat(filaVistas(vistasNovas))),
      desde: (ant && ant.pendente && ant.desde) || agora, enviado: (ant && ant.enviado) || null, tentativas: 0, erro: null, seqErro: null };
  }
  /* pode subir agora? Só com a marca, para o mesmo banco e a mesma pessoa, e com a declaração de que as imagens não identificam o paciente. */
  function filaPodeEnviar(rec, ctx) {
    if (!filaDoCtx(rec, ctx) || rec.fila.pendente !== true) return false;
    var d = rec.dados;
    if (!d || typeof d !== 'object' || d.semIdentificacao !== true) return false;
    if (ehTreino(rec)) return false;
    if (rec.fila.erro && FILA.definitivos.indexOf(rec.fila.erro) >= 0 && rec.fila.seqErro === rec.fila.seq) return false;   /* o servidor recusou esta versão: espera o médico mexer no caso */
    return true;
  }
  /* depois de uma tentativa. Só sai da fila se o caso não mudou durante o envio (mesmo seq); senão vai de novo, e o servidor grava por cima pelo mesmo id. */
  function filaDepois(fila, seqEnviado, ok, agora, erro) {
    if (!fila || typeof fila !== 'object') return null;
    var f = Object.assign({}, fila);
    if (ok) { f.enviado = agora; f.erro = null; f.seqErro = null; f.tentativas = 0; if (f.seq === seqEnviado) { f.pendente = false; f.imgs = []; f.desde = null; } }
    else { f.tentativas = (+f.tentativas || 0) + 1; f.erro = (typeof erro === 'string' && erro) ? erro.slice(0, 30) : 'rede'; f.seqErro = seqEnviado; }
    return f;
  }
  function filaEspera(tentativas) { return Math.min(FILA.esperaMax, FILA.esperaMin * Math.pow(2, Math.max(0, (+tentativas || 1) - 1))); }
  function filaErro(c) {
    var t = { rede: 'sem conexão com o servidor.', indisponivel: 'o servidor está fora do ar.', codigo_invalido: 'o código de acesso não foi aceito.', sessao: 'a sua sessão de residente terminou. Saia e entre de novo com o seu nome e senha.', limite_casos: 'o limite de casos novos do dia foi atingido. O app tenta de novo depois.',
      limite_fotos: 'o limite de imagens do dia foi atingido. O app tenta de novo depois.', aguarde: 'muitos códigos errados vindos desta rede; o app tenta de novo em até 10 minutos.',
      retirado: 'este caso foi retirado da sua lista no banco do projeto e não sobe mais. Exporte-o se quiser guardar a cópia deste aparelho.',
      proibido: 'o banco diz que este caso é de outra pessoa. Exporte o caso e avise o responsável pelo projeto.',
      pedido_invalido: 'o servidor não aceitou este caso. Exporte o caso e avise o responsável pelo projeto.',
      sem_imagem: 'o servidor não recebeu a imagem. Exporte o caso e avise o responsável pelo projeto.',
      grande_demais: 'o caso ou a imagem é grande demais para o servidor. Exporte o caso e avise o responsável pelo projeto.',
      sem_declaracao: 'o servidor só aceita o caso com a declaração de que as imagens não identificam o paciente. Marque a declaração junto da foto.' };
    return { texto: t[c] || 'o envio falhou (' + String(c || 'erro').slice(0, 30) + ').', definitivo: FILA.definitivos.indexOf(c) >= 0 };
  }
  /* cópia no aparelho de um caso que já está inteiro no banco e não está aberto: pode sair do aparelho */
  function filaDescartavel(rec, abertoId) {
    var f = rec && rec.fila;
    return !!(f && typeof f === 'object' && f.pendente === false && f.enviado && rec.id !== abertoId);
  }
  /* lista de casos nos modos com banco: os do banco mais os rascunhos deste aparelho que ainda não chegaram lá (o rascunho vale sobre a linha do banco) */
  function filaJunta(remotos, locais, ctx) {
    var out = [], ids = {};
    (Array.isArray(locais) ? locais : []).forEach(function (r) {
      if (!r || typeof r.id !== 'string' || !filaDoCtx(r, ctx) || r.fila.pendente !== true || ids[r.id]) return;
      ids[r.id] = true;
      out.push(Object.assign({}, r, { soAqui: true, faltaDeclaracao: !(r.dados && r.dados.semIdentificacao === true), nuncaEnviado: !r.fila.enviado }));
    });
    (Array.isArray(remotos) ? remotos : []).forEach(function (r) { if (r && typeof r.id === 'string' && !ids[r.id]) { ids[r.id] = true; out.push(r); } });
    return out.sort(function (a, b) { return a.alterado < b.alterado ? 1 : -1; });
  }
  /* quantos casos existem só neste aparelho. Modo local: os que ainda não foram exportados (ou mudaram depois). Com banco: os rascunhos na fila;
     "outros" são casos guardados no aparelho fora desse banco, que o app não envia. O rascunho de outro residente neste aparelho não entra na conta
     de ninguém (só ele o vê e o envia, quando entrar de novo). agora (ms, opcional): o rascunho na espera normal do envio só conta depois de 30 s ou se o envio falhou,
     para a faixa não aparecer e sumir a cada toque. */
  function rascunhoDeOutroResidente(r, ctx) {
    var f = r && r.fila;
    return !!(f && typeof f === 'object' && typeof f.dono === 'string' && f.dono.indexOf('r:') === 0 && !(ctx && f.dono === ctx.dono));
  }
  /* rascunho de residente com a leitura de antes já travada: não se apaga do aparelho antes de chegar ao banco (lá ele vira "retirado" e continua na conta do responsável) */
  function travadoDeResidente(r) {
    var f = r && r.fila, d = r && r.dados, e = (d && typeof d === 'object') ? d.estudo : null;
    return !!(f && typeof f === 'object' && typeof f.dono === 'string' && f.dono.indexOf('r:') === 0 && e && typeof e === 'object' && ((e.leituraAntes && typeof e.leituraAntes === 'object') || (e.leituraPrevia && typeof e.leituraPrevia === 'object')));
  }
  function soAqui(recs, modo, ctx, agora) {
    var s = { n: 0, semDeclaracao: 0, recusados: 0, outros: 0, esperando: 0 };
    (Array.isArray(recs) ? recs : []).forEach(function (r) {
      if (!r || typeof r !== 'object' || rascunhoDeOutroResidente(r, ctx)) return;
      if (modo === 'local') { if (!r.exportado || r.exportado < r.alterado) s.n++; return; }
      if (filaDoCtx(r, ctx)) {
        if (r.fila.pendente !== true) return;
        var semDecl = !(r.dados && r.dados.semIdentificacao === true), desde = Date.parse(r.fila.desde);
        if (typeof agora === 'number' && !semDecl && !r.fila.erro && !isNaN(desde) && agora - desde < 30000) { s.esperando++; return; }
        s.n++;
        if (!(r.dados && r.dados.semIdentificacao === true)) s.semDeclaracao++;
        else if (!filaPodeEnviar(r, ctx)) s.recusados++;
      } else if (!filaDescartavel(r, null)) s.outros++;
    });
    return s;
  }
  /* persistido: true, false ou null (o navegador não informou), de navigator.storage.persisted(); residente: o acesso é de residente (sem código) */
  function soAquiTexto(s, modo, persistido, residente) {
    if (!s || (!s.n && !(modo === 'central' && s.outros))) return '';
    var banco = modo === 'nuvem' ? 'banco de casos desta página' : 'banco de casos do projeto', um = s.n === 1, t = '';
    if (s.n) {
      t = (um ? '1 caso só neste aparelho' : s.n + ' casos só neste aparelho') + (modo === 'local' ? ', ainda sem exportar.' : ': ainda não ' + (um ? 'foi' : 'foram') + ' para o ' + banco + '.');
      if (modo !== 'local' && s.semDeclaracao) t += ' Em ' + s.semDeclaracao + (um ? '' : ' deles') + ' falta marcar que as imagens não identificam o paciente; sem isso nada é enviado.';
      if (modo !== 'local' && s.recusados) t += ' O servidor recusou ' + s.recusados + ': abra o caso e veja o aviso.';
    }
    if (modo === 'central' && s.outros) t += (t ? ' ' : '') + (s.outros === 1 ? 'Há 1 caso guardado' : 'Há ' + s.outros + ' casos guardados') + ' neste aparelho fora do ' + banco + ': o app não envia; ' + (residente ? 'são casos feitos sem o seu cadastro. Para vê-los e exportá-los, toque em Sair.' : 'saia do código de acesso para ver e exportar.');
    var saida = modo === 'local' ? 'exporte os casos.' : (modo === 'nuvem' ? 'mantenha a página aberta com internet até o envio.' : 'mantenha o app aberto com internet até o envio, ou exporte os casos.');
    if (!s.n) saida = 'exporte esses casos.';   /* só há casos fora do banco: o app não vai enviar */
    if (persistido === true) t += ' O navegador informou que não apaga estes dados sozinho.';
    else if (persistido === false) t += ' O navegador pode apagar estes dados se faltar espaço no aparelho: ' + saida;
    else t += ' O navegador não informou se protege estes dados: ' + saida;
    return t;
  }
  /* abas e o botão voltar: o endereço de cada aba e a aba de um endereço. #treino continua valendo; o antigo #fratura
     (a triagem "Tem fratura?", que virou app separado) cai na Imagem do úmero proximal. */
  var ABAS = ['pontos', 'achados', 'paciente', 'resultado', 'casos'];
  function abaEndereco(tab) { return tab === 'treino' ? '#treino' : ''; }
  function abaDoEndereco(hash, estado) {
    if (hash === '#treino') return 'treino';
    var t = (estado && typeof estado === 'object') ? estado.uprx : null;
    return ABAS.indexOf(t) >= 0 ? t : 'pontos';
  }

  return { fotoDestino: fotoDestino, fotosDestinos: fotosDestinos, fotoProxima: fotoProxima, vistasDoCaso: vistasDoCaso, FILA: FILA, filaDoCtx: filaDoCtx, filaMarca: filaMarca, filaPodeEnviar: filaPodeEnviar, filaDepois: filaDepois, filaEspera: filaEspera, filaErro: filaErro,
    filaDescartavel: filaDescartavel, filaJunta: filaJunta, rascunhoDeOutroResidente: rascunhoDeOutroResidente, travadoDeResidente: travadoDeResidente, soAqui: soAqui, soAquiTexto: soAquiTexto, abaEndereco: abaEndereco, abaDoEndereco: abaDoEndereco,
    versaoAntes: versaoAntes, iaPergunta1: iaPergunta1, iaPergunta2: iaPergunta2, iaPreenche: iaPreenche, iaSugere: iaSugere, iaL1Guardado: iaL1Guardado, iaLeitura: iaLeitura, iaVistas: iaVistas, iaSoForaDoAP: iaSoForaDoAP, coerencia: coerencia, medidasDaConduta: medidasDaConduta, gtForaTexto: gtForaTexto, IA_NOTA: IA_NOTA, LEAD_SEM_FX: LEAD_SEM_FX, iaConfirmar: iaConfirmar, IA_CAMPOS: IA_CAMPOS, versaoAntes: versaoAntes, sgaLinha: sgaLinha,
    TREINO_TRACOS: TREINO_TRACOS, ehTreino: ehTreino, treinoEntrada: treinoEntrada, treinoLeitura: treinoLeitura, treinoFalta: treinoFalta, treinoPreenche: treinoPreenche, treinoSaida: treinoSaida,
    TREINO_ESQUEMA: TREINO_ESQUEMA, TREINO_MOTIVOS: TREINO_MOTIVOS, TREINO_LUX: TREINO_LUX, TREINO_INCID: TREINO_INCID, TREINO_LEITORES: TREINO_LEITORES, TREINO_RELER: TREINO_RELER,
    treinoExclui: treinoExclui, treinoHash: treinoHash, neerSugerido: neerSugerido, txFaixa: txFaixa, acertoApp: acertoApp, treinoOrdem: treinoOrdem, treinoBlocos: treinoBlocos, TREINO_BLOCO: TREINO_BLOCO, treinoResumo: treinoResumo, treinoTexto: treinoTexto, planilhaTreino: planilhaTreino, treinoForm: treinoForm, treinoIgual: treinoIgual, treinoHistorico: treinoHistorico, treinoReler: treinoReler,
    RE_MODELO: RE_MODELO, leitorValido: leitorValido, encaixe: encaixe, cinza: cinza, reduzArea: reduzArea, reduzFoto: reduzFoto, caixaDoMapa: caixaDoMapa, voltaCaixa: voltaCaixa, leitorRecorte: leitorRecorte, leitorCorteFora: leitorCorteFora, leitorLe: leitorLe, leitorNota: leitorNota, propostaSe: propostaSe, propostaCompacta: propostaCompacta, PARTES_SE: PARTES_SE, TIT_DUV_FX: TIT_DUV_FX, LEAD_DUV_FX: LEAD_DUV_FX,
    iaLe1: iaLe1, iaLe2: iaLe2, iaRecorte: iaRecorte, iaJunta: iaJunta, circuloAjustado: circuloAjustado,
    REGIOES: REGIOES, normRegiao: normRegiao, regioesSaida: regioesSaida, regioesEntrada: regioesEntrada, regioesFaltando: regioesFaltando,
    VERSAO: VERSAO, VIEWS: VIEWS, GROUPS: GROUPS, LANDMARKS: LANDMARKS, SAMPLE_PTS: SAMPLE_PTS, T: T, QT: QT, SRC: SRC, LIMIARES: LIMIARES, EVID: EVID,
    ESCALA: ESCALA, escala: escala, DEFINICOES: DEFINICOES, ROT: ROT, ERRO_MED: ERRO_MED, SEM_SUGESTAO: SEM_SUGESTAO, opcoesConduta: opcoesConduta, opcoesNota: opcoesNota, sgaLinha: sgaLinha, anguloNeutro: anguloNeutro, MC: MC, incerteza: incerteza, computeMeasures: computeMeasures, interpret: interpret, evaluate: evaluate, sga2019: sga2019, photoQuality: photoQuality, moirePico: moirePico, moireNota: moireNota, fmt: fmt, has: has, circle3: circle3, DUPLA_IDS: DUPLA_IDS, mediaPontos: mediaPontos, marcacaoDupla: marcacaoDupla, segundosEntre: segundosEntre, NIVEIS: NIVEIS, CONDUTA_ANTES: CONDUTA_ANTES,
    ANOS_RES: ANOS_RES, PARTES_NEER: PARTES_NEER, LUX_CONF: LUX_CONF, CONDUTAS_FEITAS: CONDUTAS_FEITAS, FONTES_RES: FONTES_RES, VIU_APP: VIU_APP, grupoConduta: grupoConduta,
    notasComparacao: notasComparacao, degrausDe: degrausDe, iaAteTrava: iaAteTrava, antesDe: antesDe, efeitoDe: efeitoDe, foiParaOApp: foiParaOApp, foraDaConta: foraDaConta, textoFora: textoFora, mesmaConduta: mesmaConduta, soEspecialista: soEspecialista, frasesDe: frasesDe, ITENS_COMPARA: ITENS_COMPARA, ITEM_NOME: ITEM_NOME, desfechoTexto: desfechoTexto, previaLimpa: previaLimpa, depoisLimpo: depoisLimpo, condutaAppLimpa: condutaAppLimpa, condutaDepoisLimpa: condutaDepoisLimpa, comparaLeitura: comparaLeitura, decisaoLeitura: decisaoLeitura, condutaDoApp: condutaDoApp, comparaCaso: comparaCaso,
    resumoEfeito: resumoEfeito, textoEfeito: textoEfeito, marcadosPorVoce: marcadosPorVoce, linhasComparacao: linhasComparacao, planilhaComparacao: planilhaComparacao, COMPARACAO_COLUNAS: COMPARACAO_COLUNAS, desfechoLimpo: desfechoLimpo, estudoCompacto: estudoCompacto, acertoCaso: acertoCaso, resumoAcertos: resumoAcertos, textoAcertos: textoAcertos, marcadosPorVoce: marcadosPorVoce,
    PLANILHA_COLUNAS: PLANILHA_COLUNAS, planilhaResidentes: planilhaResidentes, horaLocal: horaLocal,
    estratoDo: estratoDo, ESTRATO_VERSAO: ESTRATO_VERSAO, PAPEIS: PAPEIS, papelDe: papelDe, estratoCompacto: estratoCompacto, estratoLimpo: estratoLimpo, reservaDo: reservaDo,
    MARCA_NOME: MARCA_NOME, MARCA_TEXTO: MARCA_TEXTO, DISCORDO_MOTIVOS: DISCORDO_MOTIVOS, TC_STATUS: TC_STATUS, HS_RES: HS_RES };
})();
if (typeof module !== 'undefined') module.exports = Core;

})(m);
export const iaPergunta1 = m.exports.iaPergunta1;
export const iaPergunta2 = m.exports.iaPergunta2;
export const VERSAO = m.exports.VERSAO;
export const treinoLeitura = m.exports.treinoLeitura;
export const treinoFalta = m.exports.treinoFalta;
export const treinoOrdem = m.exports.treinoOrdem;
export const treinoBlocos = m.exports.treinoBlocos;
export const TREINO_BLOCO = m.exports.TREINO_BLOCO;
export const treinoResumo = m.exports.treinoResumo;
export const planilhaTreino = m.exports.planilhaTreino;
export const ANOS_RES = m.exports.ANOS_RES;
export const desfechoLimpo = m.exports.desfechoLimpo;
export const estudoCompacto = m.exports.estudoCompacto;
export const versaoAntes = m.exports.versaoAntes;
