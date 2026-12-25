// Úmero Proximal RX na Cloudflare: o site, a sugestão da IA e o banco de casos do projeto num endereço só.
//
// O site (pasta docs/) é servido como arquivos estáticos. Este código atende só os endereços /api/:
//   GET  /api/estado          o que este servidor oferece (sem código)
//   POST /api/entrar          confere o código de acesso
//   POST /api/sugestao        foto + etapa + semIdentificacao: true -> sugestão da IA (a pergunta é montada aqui, com o núcleo do app);
//                             sem a declaração de que a foto não identifica o paciente: 400 "sem_declaracao", e nada vai à IA;
//                             pedido com "tipo" (o antigo "triagem" da tela "Tem fratura?"): 400, e nada vai à IA
//   POST /api/casos/salvar    grava um caso: dados no D1, imagens no KV (só com dados.semIdentificacao: true)
//   POST /api/casos/listar    casos de quem pediu (o administrador vê todos)
//   POST /api/casos/abrir     um caso com as imagens
//   POST /api/casos/apagar    caso de residente com a leitura já travada não some: sai da lista dele, as imagens e os dados saem do banco,
//                             e a leitura e o resultado ficam no painel, marcados como retirados
//   POST /api/casos/marcar    marca casos como exportados para o banco do HD (o residente não marca)
//   POST /api/treino/lista    casos de treino (bases externas), na ordem sorteada para quem pediu, e as respostas dele
//   POST /api/treino/imagem   a imagem de um caso de treino
//   POST /api/treino/responder grava a classificação de quem pediu para um caso de treino; a resposta anterior fica no histórico
//   POST /api/treino/respostas todas as respostas (administrador, com o nome e o ano dos residentes) ou as suas, no formato da tela Treino
//   POST /api/treino/liberar  (0.32) o residente digita uma vez o código do treino que o responsável passou; daí em diante a sessão dele abre
//                             lista, imagem e responder, só dos casos sem restrição, sem o código da base nem a observação
// Residentes (0.26), com nome e senha próprios em vez de código (só com o banco ligado):
//   POST /api/residente/entrar   nome e senha; no primeiro acesso cria o residente (com o ano); depois de a senha ser zerada,
//                                a nova só é criada com o código de troca que o administrador recebeu
//   POST /api/residente/eu       confere a sessão guardada no aparelho
//   POST /api/residente/sair     encerra a sessão deste aparelho
//   POST /api/residente/desfecho o resultado confirmado (TC, cirurgia ou staff) de um caso do próprio residente; só depois da leitura
//                                de antes travada ("sem_leitura") e nunca por cima do que o responsável marcou ("corrigido_pelo_responsavel")
//   Com a sessão ("token" no lugar de "codigo"), o residente usa /api/casos/* só para os próprios casos e, desde a 0.29, /api/sugestao
//   (a leitura automática), dentro do teto diário; o Treino só depois de liberado com o código do treino (0.32); painel, não.
// Tetos da leitura automática (0.29, só com o banco ligado): IA_DIA_PESSOA pedidos por pessoa, IA_DIA_RESIDENTES de todos os residentes juntos e IA_DIA_TOTAL no servidor todo, por dia (UTC).
//   Cada radiografia gasta 2 pedidos (a foto inteira; o recorte ampliado, com a fratura de novo e os pontos). Estourou: 429 "limite_dia", e nada vai à IA. Só o pedido que não chega a ser respondido (IA fora do ar, limite da conta) é devolvido; o que a IA recusa como inválido, não.
//   A leitura de antes da caixa, depois de travada, não muda mais: vale a primeira que chegou ao banco, e o administrador nunca a regrava.
// Painel do responsável (só com o código de administrador):
//   POST /api/painel/dados       residentes e casos deles, com a leitura de antes da caixa e o resultado (sem imagem, senha nem sessão)
//   POST /api/painel/fotos       só as radiografias de um caso, sem a resposta do residente nem a do app (o responsável dá a opinião antes de ver as duas)
//   POST /api/painel/viu         anota a hora em que as respostas de um caso (ou de todos os que faltam marcar, ao baixar a planilha) ficaram à vista do responsável
//   POST /api/painel/desfecho    marca, confirma ou corrige o resultado de um caso de residente (o do responsável prevalece)
//   POST /api/painel/zerar       zera a senha de um residente e devolve o código de troca, de uso único, para passar só a ele
//   POST /api/painel/ano         corrige o ano de um residente (os casos já gravados ficam com o ano do dia do caso)
//   POST /api/painel/treino        (0.32) o código do treino, quem já entrou com ele e quantas radiografias cada um respondeu
//   POST /api/painel/treino_codigo cria um código novo (o antigo deixa de valer para quem ainda não entrou) ou fecha a entrada
//   POST /api/painel/treino_acesso tira ou devolve o acesso de um residente ao treino (as respostas dele ficam)
//   POST /api/painel/apagar_residente  apaga o residente, os casos e as imagens dele, e tira o nome do registro (pedido de exclusão, LGPD)
// Esperas. Senha ou código de troca errado, por rede e nome: 5 erros seguidos dão 10 minutos, que dobram a cada erro seguinte, até um dia.
// Código de acesso errado, por rede, em janelas fixas de 10 minutos: com 10 erros na janela, os pedidos com código dessa rede (também os de
// código certo) esperam a janela acabar, nunca mais que 10 minutos, e a espera não dobra. Nos dois casos o pedido é contado antes de ser
// conferido: pedidos ao mesmo tempo não furam a conta. Para destravar à mão:
//   npx.cmd wrangler d1 execute umero-proximal-rx-casos --remote --command "DELETE FROM tentativas"
// 0.30: o leitor do úmero proximal roda no próprio celular; daqui só sai o arquivo dele, em partes guardadas no KV (ligação MODELOS), sem código:
//   GET  /api/modelo/info                      qual é o modelo atual e como usá-lo
//   GET  /api/modelo/parte?nome=&n=&de=        uma parte do arquivo; "de" = bytes que o celular já tem desta parte (a internet caiu e continua de onde parou)
// O arquivo entra pelo wrangler (tools/envia_modelo.py), não por este código. A radiografia não vem para cá: quem lê é o aparelho.
// O código de acesso, a senha e a sessão vão sempre no corpo do pedido, nunca no endereço.
// Os casos de treino entram pelo wrangler (tools/base_externa.py para-cloudflare), não por este código.
//
// Segredos (npx wrangler secret put):  ANTHROPIC_API_KEY  chave da API da Anthropic
//                                      CODIGOS            "nome:codigo, nome:codigo" de quem usa o site
//                                      CODIGO_ADMIN       "nome:codigo" de quem vê e exporta todos os casos
// Ligações (wrangler.toml):            DB (D1), FOTOS (KV) e MODELOS (KV, o leitor que roda no celular)
// Variáveis (wrangler.toml):           ORIGENS (outros endereços do site, como o do GitHub), ESFORCO, IA_DIA_PESSOA, IA_DIA_RESIDENTES, IA_DIA_TOTAL
import Anthropic from "@anthropic-ai/sdk";
import { iaPergunta1, iaPergunta2, VERSAO, treinoLeitura, treinoFalta, treinoOrdem, treinoBlocos, TREINO_BLOCO, ANOS_RES, desfechoLimpo, estudoCompacto, versaoAntes } from "./nucleo.js";

const MODELO = "claude-opus-5-5";
const VISTAS = ["ap", "pf", "ax"];
const ESFORCOS = ["low", "medium", "high"];
const MAX_IMAGEM = 4_000_000; // caracteres de base64, cerca de 3 MB de JPEG
const MAX_PEDIDO = 25_000_000;  // só salvar e sugestão levam imagem
const LIMITE_MARCAR = 200_000;  // marcar leva até 1.000 identificadores
const LIMITE_PEQUENO = 16_000;  // o resto (entrar, listar, abrir, resultado, painel, treino) é pequeno; o corpo é lido com contador, antes de virar JSON
const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const RE_NOME = /^[A-Za-z0-9._-]{1,32}$/;
const RE_JPEG64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const RE_TREINO = /^[A-Z]{2,5}-\d{4}$/;
const RE_MODELO = /^[a-z0-9_]{1,40}$/;
// tabelas dos casos de treino; as mesmas vão no começo do .sql de tools/base_externa.py para-cloudflare
// vistas: quantas imagens o caso tem; pacote = 1: as imagens vão juntas num valor só do KV (ver desempacota);
// restrito = 1: só o administrador vê (por exemplo, o MURA, cujo termo não deixa repassar as imagens)
// Esquema 2 da leitura (app 0.21), sem mudar as tabelas: a coluna leitura (JSON) guarda a resposta que vale, com "esquema", "rodada" e
// "segundos", e dentro dela "historico", a lista das respostas anteriores do mesmo leitor para o mesmo caso (nada é apagado).
// Respostas do esquema 1 continuam legíveis e ficam como foram gravadas. Lote cego: obs começa com "[cego]" (ver treinoLista).
const MARCA_CEGO = "[cego]";
const MAX_HISTORICO = 20;
const SQL_TREINO = [
  "CREATE TABLE IF NOT EXISTS treino_casos (codigo TEXT PRIMARY KEY, base TEXT, obs TEXT, largura INTEGER, altura INTEGER, chave TEXT NOT NULL, criado TEXT, " +
    "vistas INTEGER NOT NULL DEFAULT 1, pacote INTEGER NOT NULL DEFAULT 0, restrito INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS treino_respostas (caso TEXT NOT NULL, leitor TEXT NOT NULL, leitura TEXT NOT NULL, conferido INTEGER NOT NULL DEFAULT 0, alterado TEXT, PRIMARY KEY (caso, leitor))",
  // 0.32: o treino dos residentes. Um código só, que o responsável cria no painel e passa a quem ele quer; ele precisa poder ver o código de novo, e
  // o que o código abre são radiografias públicas: por isso fica escrito, e não só o resumo. treino_acesso: quem já entrou (ativo = 0: o responsável tirou).
  "CREATE TABLE IF NOT EXISTS treino_codigo (id INTEGER PRIMARY KEY CHECK (id = 1), codigo TEXT NOT NULL, criado TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS treino_acesso (residente_id INTEGER PRIMARY KEY, desde TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1)",
];
const MAX_TREINO_RES_DIA = 600;         // respostas do treino por residente por dia

/* Residentes (0.26): o mesmo desenho do Tem fratura? (servidor 0.8). Senha em PBKDF2-SHA256; sessão de 180 dias guardada só em SHA-256;
   espera depois de senhas erradas, por rede e nome; tetos do dia para contas novas, casos e imagens; código de troca de uso único. */
const DIAS_SESSAO = 180;
const ITERACOES = 100_000;              // PBKDF2-SHA256 da senha (o máximo que o Worker aceita)
const MAX_CONTAS_REDE_DIA = 30;         // contas novas por dia vindas da mesma rede (o hospital inteiro sai por um endereço só)
const MAX_CONTAS_DIA = 60;              // contas novas por dia, no total
const MAX_CASOS_RES_DIA = 40;           // casos novos por residente por dia
const MAX_CASOS_RES_TOTAL_DIA = 200;    // casos novos de residentes por dia, no total (o cadastro é livre: muitas contas não enchem o banco num dia)
const MAX_FOTOS_RES_DIA = 160;          // imagens gravadas por residente por dia (a mesma imagem reenviada pela fila não conta; a foto com tarja conta)
const MAX_FOTOS_RES_TOTAL_DIA = 600;    // imagens de residentes por dia, no total (o KV grátis aceita 1.000 gravações por dia)
const MAX_BASE64_RES_DIA = 80_000_000;  // tamanho das imagens gravadas por residente por dia, em sinais de base64 (cerca de 60 MB)
const MAX_BASE64_RES_TOTAL_DIA = 270_000_000;   // o mesmo para todos os residentes juntos (cerca de 200 MB; o KV grátis guarda 1 GB)
const MAX_DADOS_RES = 200_000;          // dados de um caso de residente, sem as imagens, em bytes (o app manda dezenas de KB)
const ERROS_ATE_ESPERA = 5;             // senhas erradas seguidas, da mesma rede e para o mesmo nome, até a primeira espera
const MIN_ESPERA = 10;                  // a primeira espera da senha, em minutos; dobra a cada erro seguinte, até um dia
const ERROS_CODIGO = 10;                // códigos de acesso errados da mesma rede que cabem numa janela; passou disso, a rede espera a janela acabar
const JANELA_CODIGO = 600_000;          // a janela do código de acesso, em milissegundos (10 minutos); a espera não dobra nem passa do fim da janela
const HORAS_TROCA = 72;                 // validade do código de troca
const LETRAS_TROCA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sem 0, O, 1 e I, que se confundem ao ditar
const RE_NOME_RES = /^\p{L}[\p{L} .'-]{1,58}[\p{L}.]$/u;
const MIN_SENHA = 8;                    // senha nova (cadastro e troca); a entrada aceita a partir de 6, o mínimo de antes
// senhas que se adivinham primeiro: recusadas no cadastro e na troca, como a senha igual ao nome e a de um sinal só repetido
const SENHAS_COMUNS = new Set(["12345678", "123456789", "1234567890", "87654321", "12341234", "12121212", "11223344", "123123123", "password", "password1",
  "senha123", "senha1234", "senhasenha", "qwertyui", "qwerty123", "qwertyuiop", "abcd1234", "abc12345", "abcdefgh", "asdfghjk", "iloveyou", "residente",
  "residencia", "ortopedia", "ortopedista", "hospital", "medicina", "ombro123", "brasil123", "flamengo", "palmeiras", "corinthians", "saopaulo", "fluminense",
  "botafogo", "cruzeiro", "internacional"]);
const SQL_RES = [
  "CREATE TABLE IF NOT EXISTS residentes (id INTEGER PRIMARY KEY AUTOINCREMENT, chave TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, ano TEXT NOT NULL DEFAULT '', sal TEXT NOT NULL DEFAULT '', hash TEXT NOT NULL DEFAULT '', criado TEXT NOT NULL, troca TEXT NOT NULL DEFAULT '', troca_ate INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, residente_id INTEGER NOT NULL, criado INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS tentativas (chave TEXT PRIMARY KEY, falhas INTEGER NOT NULL DEFAULT 0, bloqueado_ate INTEGER NOT NULL DEFAULT 0, visto INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS limites (chave TEXT NOT NULL, dia TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (chave, dia))",
  "CREATE TABLE IF NOT EXISTS registro (id INTEGER PRIMARY KEY AUTOINCREMENT, quando TEXT NOT NULL, quem TEXT NOT NULL, acao TEXT NOT NULL, n TEXT)",
];
// colunas da tabela casos que vieram com os residentes (a tabela existe desde 30/11/2026): acrescentadas se faltarem.
// antes_em: hora do servidor em que a leitura de antes chegou travada (a do aparelho fica em estudo.antes.hora);
// apagado_em e apagado_por ("residente" ou "responsavel"): o caso foi retirado da lista depois da leitura travada
const COLUNAS_CASOS = [["residente_id", "INTEGER"], ["ano_no_caso", "TEXT"], ["estudo", "TEXT"], ["desfecho", "TEXT"], ["desfecho_em", "TEXT"], ["desfecho_quem", "TEXT"],
  ["desfecho_trocas", "INTEGER NOT NULL DEFAULT 0"], ["antes_em", "TEXT"], ["apagado_em", "TEXT"], ["apagado_por", "TEXT"],
  // 0.31: quando as respostas do caso ficaram à vista do responsável; o resultado que o residente tinha marcado; a primeira opinião do responsável, dada às cegas e depois trocada;
  // e as chaves das imagens (o resumo do conteúdo) do caso retirado, para achar a mesma radiografia refeita
  ["visto_em", "TEXT"], ["desfecho_residente", "TEXT"], ["desfecho_cego", "TEXT"], ["sha_fotos", "TEXT"]];

function lista(v) {
  return String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
}

function cabecalhos(req, env) {
  const origem = req.headers.get("Origin") || "";
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Origin" };
  if (origem && lista(env.ORIGENS).includes(origem)) {
    h["Access-Control-Allow-Origin"] = origem;
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function responde(req, env, status, corpo) {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(req, env) });
}

/* ---------- quem está pedindo ---------- */
async function hash8(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function entradas(v) {
  return lista(v).map((e) => {
    const i = e.indexOf(":");
    return i > 0 ? { nome: e.slice(0, i).trim(), codigo: e.slice(i + 1).trim() } : { nome: "", codigo: e };
  }).filter((e) => e.codigo.length >= 6);
}

// comparação em tempo constante (igual); curto: o código de administrador tem menos de 20 sinais, e o painel avisa para trocar
async function quem(env, codigo) {
  if (typeof codigo !== "string") return null;
  const c = codigo.trim();
  if (c.length < 6 || c.length > 64) return null;
  for (const e of entradas(env.CODIGO_ADMIN)) if (igual(e.codigo, c)) return { nome: RE_NOME.test(e.nome) ? e.nome : "admin", admin: true, curto: c.length < 20 };
  for (const e of entradas(env.CODIGOS)) if (igual(e.codigo, c)) return { nome: RE_NOME.test(e.nome) ? e.nome : "u-" + (await hash8(c)), admin: false };
  return null;
}

/* ---------- utilidades ---------- */
// base64 -> bytes pelo decodificador nativo, que lança erro em caractere inválido
function deBase64(b64) {
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(b64);
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

function paraBase64(buf) {
  const a = new Uint8Array(buf);
  if (typeof a.toBase64 === "function") return a.toBase64();
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
}

// o corpo do pedido, lido com contador: passou do limite da rota, para de ler e devolve null (413), sem montar o JSON
async function lerCorpo(req, max) {
  if (Number(req.headers.get("Content-Length") || 0) > max) return null;
  if (!req.body) return "";
  const leitor = req.body.getReader(), dec = new TextDecoder();
  let total = 0, s = "";
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      try { await leitor.cancel(); } catch { /* já fechado */ }
      return null;
    }
    s += dec.decode(value, { stream: true });
  }
  return s + dec.decode();
}

function lerJson(t, padrao) {
  try {
    const o = JSON.parse(t);
    return o == null ? padrao : o;
  } catch {
    return padrao;
  }
}

function imagemValida(b) {
  return typeof b === "string" && b.length > 1000 && b.length <= MAX_IMAGEM && RE_JPEG64.test(b);
}

// Imagem de um caso: confere o tamanho e o começo ("/9j/"), decodifica e confere os 3 primeiros bytes do JPEG. Devolve os bytes, ou null.
// Não passa expressão regular pela imagem inteira (era a maior parte do tempo de CPU do salvar); caractere inválido quem recusa é o decodificador.
function jpegDoPedido(b) {
  if (typeof b !== "string" || b.length <= 1000 || b.length > MAX_IMAGEM || !b.startsWith("/9j/")) return null;
  try {
    const a = deBase64(b);
    return a.length > 3 && a[0] === 0xff && a[1] === 0xd8 && a[2] === 0xff ? a : null;
  } catch {
    return null;
  }
}

function texto(x, n) {
  return typeof x === "string" ? x.slice(0, n) : null;
}

function inteiro(x) {
  return Number.isFinite(x) ? Math.max(0, Math.min(1000, Math.round(x))) : 0;
}

// A IA responde com um objeto JSON; se vier texto em volta, fica só o objeto.
function extraiJson(t) {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  const o = lerJson(t.slice(a, b + 1), null);
  return o && typeof o === "object" && !Array.isArray(o) ? o : null;
}

/* ---------- banco de casos ---------- */
const prontos = new WeakMap();
function preparaBanco(env) {
  let p = prontos.get(env.DB);
  if (!p) {
    p = (async () => {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS casos (id TEXT PRIMARY KEY, dono TEXT NOT NULL, codigo TEXT, criado TEXT, alterado TEXT, exportado TEXT, conferido INTEGER NOT NULL DEFAULT 0, vistas TEXT NOT NULL DEFAULT '[]', n_pontos INTEGER NOT NULL DEFAULT 0, n_caixas INTEGER NOT NULL DEFAULT 0, mini TEXT, dados TEXT NOT NULL, imagens TEXT NOT NULL DEFAULT '{}')").run();
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS casos_dono ON casos (dono, alterado)").run();
      for (const s of SQL_TREINO) await env.DB.prepare(s).run();
      // tabela criada antes destas colunas existirem: acrescenta
      const cols = new Set(((await env.DB.prepare("PRAGMA table_info(treino_casos)").all()).results || []).map((c) => c.name));
      for (const [c, def] of [["vistas", "INTEGER NOT NULL DEFAULT 1"], ["pacote", "INTEGER NOT NULL DEFAULT 0"], ["restrito", "INTEGER NOT NULL DEFAULT 0"]]) {
        if (!cols.has(c)) await env.DB.prepare(`ALTER TABLE treino_casos ADD COLUMN ${c} ${def}`).run();
      }
      // 0.26: residentes. As colunas novas de casos entram por ALTER, no banco antigo e no novo (o mesmo caminho nos testes e no publicado).
      const colsCasos = new Set(((await env.DB.prepare("PRAGMA table_info(casos)").all()).results || []).map((c) => c.name));
      for (const [c, def] of COLUNAS_CASOS) {
        if (colsCasos.has(c)) continue;
        try {
          await env.DB.prepare(`ALTER TABLE casos ADD COLUMN ${c} ${def}`).run();
        } catch (e) {
          if (!/duplicate column/i.test(String(e && e.message))) throw e;   // outro pedido acrescentou ao mesmo tempo
        }
      }
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS casos_residente ON casos (residente_id)").run();
      for (const s of SQL_RES) await env.DB.prepare(s).run();
      // o que já não serve: esperas vencidas há mais de 2 dias, os tetos de mais de uma semana e as sessões vencidas (180 dias)
      await env.DB.prepare("DELETE FROM tentativas WHERE visto < ?").bind(Date.now() - 2 * 864e5).run();
      await env.DB.prepare("DELETE FROM limites WHERE dia < ?").bind(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).run();
      await env.DB.prepare("DELETE FROM sessoes WHERE criado < ?").bind(Date.now() - DIAS_SESSAO * 864e5).run();
    })();
    p.catch(() => prontos.delete(env.DB));
    prontos.set(env.DB, p);
  }
  return p;
}

function resumo(x) {
  return {
    id: x.id, dono: x.dono, codigo: x.codigo || "", criado: x.criado, alterado: x.alterado, exportado: x.exportado || null,
    conferido: x.conferido === 1, vistas: lerJson(x.vistas, []), nPontos: x.n_pontos, nCaixas: x.n_caixas, mini: x.mini || null,
    // 0.26: de qual residente é (nome só para o administrador), a leitura de antes da caixa e o resultado confirmado
    residente: x.residente_nome || null, estudo: lerJson(x.estudo, null), desfecho: lerJson(x.desfecho, null), desfechoEm: x.desfecho_em || null,
    desfechoQuem: x.desfecho_quem || null, desfechoTrocas: x.desfecho_trocas || 0, anoNoCaso: x.ano_no_caso || null, antesEm: x.antes_em || null,
  };
}
/* o residente só vê o resultado depois da própria leitura travada (o servidor já recusa marcar antes; isto cobre dado antigo).
   0.29: a leitura do app, que vai no resumo do estudo, também só volta para ele depois da trava */
function semResultadoAntesDaLeitura(x) {
  if (!(x.estudo && x.estudo.antes)) { x.desfecho = null; x.desfechoEm = null; x.desfechoQuem = null; if (x.estudo && x.estudo.ia) x.estudo = { ...x.estudo, ia: null }; }
  // 0.31: só o responsável vê acertos e erros: do resultado marcado por ele, o residente recebe apenas que existe
  if (x.desfechoQuem === "responsavel") { x.desfecho = null; x.desfechoEm = null; x.desfechoTrocas = 0; }
  return x;
}

const diaDeHoje = () => new Date().toISOString().slice(0, 10);
/* Tetos do dia. Cada item é [chave, teto, quanto somar]. Soma todos numa instrução só e diz qual não coube (null: couberam todos);
   se algum não coube, devolve tudo o que somou (pedido recusado não gasta o teto). */
async function cabem(DB, itens, dia = diaDeHoje()) {
  const r = await DB.prepare("INSERT INTO limites (chave, dia, n) VALUES " + itens.map(() => "(?, ?, ?)").join(", ") + " ON CONFLICT (chave, dia) DO UPDATE SET n = n + excluded.n RETURNING chave, n")
    .bind(...itens.flatMap(([chave, , n]) => [chave, dia, n])).all();
  const somado = new Map(((r && r.results) || []).map((x) => [x.chave, x.n]));
  const estourou = itens.find(([chave, max]) => !(somado.get(chave) <= max));
  if (!estourou) return null;
  await devolvem(DB, itens, dia);
  return estourou[0];
}
const devolvem = (DB, itens, dia = diaDeHoje()) => DB.prepare("UPDATE limites SET n = MAX(0, n - CASE chave " + itens.map(() => "WHEN ? THEN ? ").join("") + "ELSE 0 END) " +
  "WHERE dia = ? AND chave IN (" + itens.map(() => "?").join(", ") + ")").bind(...itens.flatMap(([chave, , n]) => [chave, n]), dia, ...itens.map(([chave]) => chave)).run();
const cabe = async (DB, chave, max, n = 1) => !(await cabem(DB, [[chave, max, n]]));
/* quem zerou uma senha, abriu o painel, trocou ou confirmou um resultado, retirou ou apagou um caso de residente, e quando
   (para ler: npx.cmd wrangler d1 execute umero-proximal-rx-casos --remote --command "SELECT * FROM registro").
   O residente entra no registro como "r:<número> <nome>": ao apagar o residente, o nome sai e fica só o número.
   nota: a instrução pronta, para ir no mesmo lote do banco que a ação (a exclusão fica registrada junto, ou nenhuma das duas acontece). */
const nota = (env, quem, acao, n) => env.DB.prepare("INSERT INTO registro (quando, quem, acao, n) VALUES (?, ?, ?, ?)").bind(new Date().toISOString(), String(quem).slice(0, 60), acao, n == null ? null : String(n).slice(0, 60));
const anota = (env, quem, acao, n) => nota(env, quem, acao, n).run();
const quemRes = (r) => "r:" + r.id + " " + r.nome;
/* as chaves das imagens (KV) guardadas em linhas da tabela casos */
const chavesDe = (linhas) => linhas.flatMap((x) => Object.values(lerJson(x.imagens, {}))).filter((k) => typeof k === "string");
/* Apagar imagens: primeiro o KV, depois o banco. Apagar chave que já não existe não dá erro; então, se o KV falhar no meio, o banco fica
   como estava e é só repetir o pedido (antes, o caso saía do banco, as imagens ficavam sem dono e a nova tentativa dava "não encontrado"). */
async function tiraDoKv(env, chaves) {
  for (const k of chaves) await env.FOTOS.delete(k);
}
/* O lote do banco começa lendo as imagens de novo ("lidas"): a que um salvar pôs enquanto as outras saíam do KV sai em seguida. */
function tiraAsQueChegaram(env, lidas, jaTiradas) {
  const ja = new Set(jaTiradas);
  return tiraDoKv(env, chavesDe((lidas && lidas.results) || []).filter((k) => !ja.has(k)));
}
// o que, na leitura de antes, é a resposta do residente (a hora e o uso da IA não contam para dizer que ela mudou)
const CAMPOS_LEITURA = ["conduta", "certeza", "partes", "luxacao", "headSplit"];
// 0.29: haver fratura e o local do traço contam também; leitura travada antes da 0.29 não tem os dois e só é comparada no que tem
const CAMPOS_LEITURA_029 = ["fratura", "tracos"];
const previaMudou = (a, b) => Boolean(a && b) && DA_PREVIA.some((k) => comoTexto(a[k]) !== comoTexto(b[k]));
const comoTexto = (v) => (Array.isArray(v) ? v.slice().sort().join() : v ?? null);
const leituraMudou = (a, b) => Boolean(a && b) && (CAMPOS_LEITURA.some((k) => (a[k] ?? null) !== (b[k] ?? null)) ||
  (Boolean(a.fratura) && CAMPOS_LEITURA_029.some((k) => comoTexto(a[k]) !== comoTexto(b[k]))));
async function shaBytes(b) { return hex(await crypto.subtle.digest("SHA-256", b)); }

/* O salvar grava o caso numa instrução só, e as regras que não podem depender do que foi lido antes vão dentro dela
   (valem também com dois pedidos ao mesmo tempo). ?17 é quem está gravando. A instrução devolve a coluna estudo como ficou, ou nada:
   - caso retirado da lista não é regravado (nada muda, nada é devolvido);
   - caso de residente gravado por outra pessoa (o administrador): estudo, antes_em e o estudo de dentro dos dados ficam como estão no banco;
   - caso de residente com a leitura de antes já travada: a leitura, o nível e os segundos que valem são os do banco, na coluna e nos dados. */
const SQL_ALHEIO = "casos.residente_id IS NOT NULL AND casos.dono <> ?17";
const SQL_TRAVADA = "casos.residente_id IS NOT NULL AND json_extract(casos.estudo, '$.antes') IS NOT NULL";
/* 0.30: a resposta do residente trava antes de ele ver a leitura do app (previa), e a conduta vem depois. Daí em diante a previa que vale é a do banco,
   e a leitura de antes que chegar leva dela a fratura, os traços, as partes, a luxação e o head-split. */
const SQL_PREVIA = "casos.residente_id IS NOT NULL AND json_type(casos.estudo, '$.previa') = 'object'";
const DA_PREVIA = ["fratura", "tracos", "partes", "luxacao", "headSplit"];
const sqlComPrevia = (doc, previa, antes) => { const p = `json_set(${doc}, '$.${previa}', json_extract(casos.estudo, '$.previa'))`;
  return `CASE WHEN json_type(${doc}, '$.${antes}') = 'object' THEN json_set(${p}, ${DA_PREVIA.map((k) => `'$.${antes}.${k}', json_extract(casos.estudo, '$.previa.${k}')`).join(", ")}) ELSE ${p} END`; };
const sqlDaTrava = (antes, nivel, segundos) => `'$.${antes}', json_extract(casos.estudo, '$.antes'), '$.${nivel}', json_extract(casos.estudo, '$.nivel'), '$.${segundos}', json_extract(casos.estudo, '$.segundos')`;
/* 0.31: com a leitura de antes travada, a resposta de depois do app (depois) também é a do banco, e a leitura do app que valeu na conferência também (ia).
   A conduta do app é a primeira que listou alguma opção. A conduta de depois segue mudando até o resultado ser marcado; marcado, vale a que está no banco.
   Campo que não veio no pedido (o app aberto em outro aparelho, por exemplo) não apaga o que já estava guardado. */
const sqlPosTrava = (doc, depois, novo, comIA) => {
  const banco = (k) => `json_extract(casos.estudo, '$.${k}')`;
  // a conduta e a certeza de depois andam juntas: só travam quando as duas já estavam no banco (sem fratura, só a certeza é perguntada)
  const livre = `(casos.desfecho IS NULL OR ${banco("certezaDepois")} IS NULL OR (${banco("condutaDepois")} IS NULL AND COALESCE(${banco("fratura")}, '') <> 'nao'))`;
  // o residente que marcou ele mesmo o resultado já sabe a resposta: daí em diante a conduta e a certeza de depois são só as que já estavam no banco, mesmo em branco
  const sabe = "(casos.desfecho_quem = 'residente' OR casos.desfecho_residente IS NOT NULL)";
  return `json_set(${doc}, '$.${depois}', ${banco("depois")}, ` +
    `'$.condutaApp', json(CASE WHEN COALESCE(json_array_length(casos.estudo, '$.condutaApp.topo'), 0) > 0 THEN ${banco("condutaApp")} ELSE COALESCE(${novo("condutaApp")}, ${banco("condutaApp")}) END), ` +
    `'$.condutaDepois', json(CASE WHEN ${sabe} THEN ${banco("condutaDepois")} WHEN ${livre} THEN COALESCE(${novo("condutaDepois")}, ${banco("condutaDepois")}) ELSE COALESCE(${banco("condutaDepois")}, ${novo("condutaDepois")}) END), ` +
    `'$.certezaDepois', CASE WHEN ${sabe} THEN ${banco("certezaDepois")} WHEN ${livre} THEN COALESCE(${novo("certezaDepois")}, ${banco("certezaDepois")}) ELSE COALESCE(${banco("certezaDepois")}, ${novo("certezaDepois")}) END` +
    (comIA ? `, '$.ia', json(COALESCE(${banco("ia")}, ${novo("ia")}))` : "") + ")";
};
const SQL_SALVAR =
  "INSERT INTO casos (id, dono, codigo, criado, alterado, exportado, conferido, vistas, n_pontos, n_caixas, mini, dados, imagens, residente_id, ano_no_caso, estudo, antes_em) " +
  "VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16) " +
  "ON CONFLICT (id) DO UPDATE SET codigo = excluded.codigo, alterado = excluded.alterado, conferido = excluded.conferido, vistas = excluded.vistas, n_pontos = excluded.n_pontos, " +
  "n_caixas = excluded.n_caixas, mini = COALESCE(excluded.mini, casos.mini), imagens = excluded.imagens, " +
  `dados = CASE WHEN ${SQL_ALHEIO} THEN CASE WHEN json_type(casos.dados, '$.estudo') IS NULL THEN json_remove(excluded.dados, '$.estudo') ELSE json_set(excluded.dados, '$.estudo', json_extract(casos.dados, '$.estudo')) END ` +
  `WHEN ${SQL_TRAVADA} THEN json_set(excluded.dados, '$.estudo', json(${sqlPosTrava(`json_set(CASE WHEN json_type(excluded.dados, '$.estudo') = 'object' THEN json_extract(excluded.dados, '$.estudo') ELSE '{}' END, ` +
    `${sqlDaTrava("leituraAntes", "nivelLeitor", "segundosAteResultado")}, '$.leituraPrevia', json_extract(casos.estudo, '$.previa'))`, "leituraDepois", (k) => `json_extract(excluded.dados, '$.estudo.${k}')`, false)})) ` +
  `WHEN ${SQL_PREVIA} THEN json_set(excluded.dados, '$.estudo', json(${sqlComPrevia("(CASE WHEN json_type(excluded.dados, '$.estudo') = 'object' THEN json_extract(excluded.dados, '$.estudo') ELSE '{}' END)", "leituraPrevia", "leituraAntes")})) ELSE excluded.dados END, ` +
  `estudo = CASE WHEN ${SQL_ALHEIO} THEN casos.estudo WHEN ${SQL_TRAVADA} THEN ${sqlPosTrava(`json_set(COALESCE(excluded.estudo, '{}'), ${sqlDaTrava("antes", "nivel", "segundos")}, '$.previa', json_extract(casos.estudo, '$.previa'))`, "depois", (k) => `json_extract(excluded.estudo, '$.${k}')`, true)} WHEN ${SQL_PREVIA} THEN ${sqlComPrevia("COALESCE(excluded.estudo, '{}')", "previa", "antes")} ELSE excluded.estudo END, ` +
  `antes_em = CASE WHEN ${SQL_ALHEIO} THEN casos.antes_em ELSE COALESCE(casos.antes_em, excluded.antes_em) END ` +
  "WHERE casos.apagado_em IS NULL RETURNING estudo, desfecho_quem, desfecho_residente";

async function salvar(env, q, p) {
  const c = p.caso;
  if (!c || typeof c !== "object" || !RE_ID.test(c.id) || !c.dados || typeof c.dados !== "object" || Array.isArray(c.dados)) return [400, { ok: false, erro: "pedido_invalido" }];
  const res = q.residente || null;
  const dados = JSON.stringify(c.dados);
  // o teto dos dados do residente conta bytes, não sinais: um sinal acentuado ou de fora do alfabeto ocupa 2 ou 3 bytes no banco
  if (res ? dados.length > MAX_DADOS_RES || new TextEncoder().encode(dados).length > MAX_DADOS_RES : dados.length > 1_000_000) return [413, { ok: false, erro: "grande_demais" }];
  // 0.22: nada entra no banco sem a declaração de que as imagens não mostram nome, registro nem data de nascimento (o app só envia com ela)
  if (c.dados.semIdentificacao !== true) return [400, { ok: false, erro: "sem_declaracao", mensagem: "Atualize o app (feche e abra de novo) e marque que as imagens não mostram nome, registro nem data de nascimento do paciente antes de salvar no banco do projeto." }];
  const novas = p.imagens && typeof p.imagens === "object" ? p.imagens : {};
  const bytes = {};   // tudo é decodificado e conferido antes de qualquer gravação
  for (const v of VISTAS) {
    if (novas[v] == null) continue;
    bytes[v] = jpegDoPedido(novas[v]);
    if (!bytes[v]) return [400, { ok: false, erro: "pedido_invalido" }];
  }
  const mini = typeof c.mini === "string" && c.mini.startsWith("data:image/jpeg;base64,") && c.mini.length <= 80_000 ? c.mini : null;

  await preparaBanco(env);
  const atual = await env.DB.prepare("SELECT dono, imagens, apagado_em FROM casos WHERE id = ?").bind(c.id).first();
  if (atual && atual.dono !== q.nome && !q.admin) return [403, { ok: false, erro: "proibido" }];
  if (atual && atual.apagado_em) return [409, { ok: false, erro: "retirado" }];   // retirado da lista depois da leitura travada: não volta
  if (!atual && !VISTAS.some((v) => bytes[v])) return [400, { ok: false, erro: "sem_imagem" }];

  // a chave da imagem no KV sai do conteúdo: a mesma imagem enviada de novo (a fila do aparelho reenvia) não é gravada nem conta no teto
  const imagens = atual ? lerJson(atual.imagens, {}) : {};
  const trocar = {};
  let tamanho = 0;   // sinais de base64 das imagens que este pedido grava de fato
  for (const v of VISTAS) {
    if (!bytes[v]) continue;
    const chave = `img/${c.id}/${v}/${(await shaBytes(bytes[v])).slice(0, 32)}`;
    if (imagens[v] !== chave) { trocar[v] = chave; tamanho += novas[v].length; }
  }
  const nNovas = Object.keys(trocar).length;
  // 0.26: o cadastro do residente é livre; os tetos do dia impedem que um estranho encha o banco e o KV: caso novo e imagem gravada, por residente
  // e de todos os residentes juntos, e a imagem conta também pelo tamanho (uma conta com poucas imagens enormes não enche o KV).
  const tetos = [];
  if (res && !atual) tetos.push(["casos:r" + res.id, MAX_CASOS_RES_DIA, 1], ["casos:residentes", MAX_CASOS_RES_TOTAL_DIA, 1]);
  if (res && nNovas) {
    tetos.push(["fotos:r" + res.id, MAX_FOTOS_RES_DIA, nNovas], ["fotos:residentes", MAX_FOTOS_RES_TOTAL_DIA, nNovas],
      ["tam:r" + res.id, MAX_BASE64_RES_DIA, tamanho], ["tam:residentes", MAX_BASE64_RES_TOTAL_DIA, tamanho]);
  }
  const estourou = tetos.length ? await cabem(env.DB, tetos) : null;
  if (estourou) return [429, { ok: false, erro: estourou.startsWith("casos:") ? "limite_casos" : "limite_fotos" }];

  const velhas = [];
  for (const v of Object.keys(trocar)) {
    await env.FOTOS.put(trocar[v], bytes[v]);
    if (imagens[v]) velhas.push(imagens[v]);
    imagens[v] = trocar[v];
  }
  const vistas = VISTAS.filter((v) => imagens[v]);
  const agora = new Date().toISOString();
  const estudo = estudoCompacto(c.dados);
  // residente_id e ano_no_caso ficam como o caso nasceu (o ano no dia do caso, para a análise por ano); antes_em, a primeira vez que a leitura chegou travada
  const gravado = await env.DB.prepare(SQL_SALVAR).bind(c.id, atual ? atual.dono : q.nome, texto(c.codigo, 24) || "", texto(c.criado, 40) || agora, texto(c.alterado, 40) || agora, c.conferido === true ? 1 : 0,
    JSON.stringify(vistas), inteiro(c.nPontos), inteiro(c.nCaixas), mini, dados, JSON.stringify(imagens),
    !atual && res ? res.id : null, !atual && res ? res.ano : null, estudo == null ? null : JSON.stringify(estudo), estudo && estudo.antes ? agora : null, q.nome).first();
  if (!gravado) {
    // o caso foi retirado da lista enquanto este pedido andava: nada foi gravado; as imagens que ele acabou de pôr no KV saem, e os tetos voltam
    await tiraDoKv(env, Object.values(trocar));
    if (tetos.length) await devolvem(env.DB, tetos);
    return [409, { ok: false, erro: "retirado" }];
  }
  // a leitura de antes já estava travada e o residente mandou outra: vale a do banco, e a tentativa fica no registro
  const ficou = lerJson(gravado.estudo, null) || {};
  if (res && (leituraMudou(ficou.antes, estudo && estudo.antes) || previaMudou(ficou.previa, estudo && estudo.previa))) await anota(env, quemRes(res), "tentou_trocar_leitura", c.id);
  for (const k of velhas) await env.FOTOS.delete(k); // a imagem trocada (por exemplo, depois da tarja) sai do banco
  // 0.31: o app do residente fica sabendo que o resultado já foi marcado (nunca qual é) e qual conduta de depois vale
  // fechado: o par já não muda (as mesmas regras do sqlPosTrava); enquanto não está, o app deixa a pessoa corrigir
  const marcado = res && ficou.antes && typeof gravado.desfecho_quem === "string" ? { marcado: gravado.desfecho_quem, condutaDepois: ficou.condutaDepois || null, certezaDepois: ficou.certezaDepois ?? null,
    fechado: gravado.desfecho_quem === "residente" || gravado.desfecho_residente != null || (ficou.certezaDepois != null && Boolean(ficou.condutaDepois || ficou.fratura === "nao")) } : {};
  return [200, { ok: true, vistas, ...marcado }];
}

async function listar(env, q) {
  await preparaBanco(env);
  const sql = "SELECT c.id, c.dono, c.codigo, c.criado, c.alterado, c.exportado, c.conferido, c.vistas, c.n_pontos, c.n_caixas, c.mini, c.estudo, c.desfecho, c.desfecho_em, c.desfecho_quem, " +
    "c.desfecho_trocas, c.ano_no_caso, c.antes_em" +
    (q.admin ? ", r.nome AS residente_nome FROM casos c LEFT JOIN residentes r ON r.id = c.residente_id WHERE c.apagado_em IS NULL" : " FROM casos c WHERE c.dono = ? AND c.apagado_em IS NULL") +
    " ORDER BY c.alterado DESC LIMIT 1000";
  const st = env.DB.prepare(sql);
  const r = await (q.admin ? st : st.bind(q.nome)).all();
  const out = { ok: true, casos: (r.results || []).map(resumo) };
  if (q.residente) {
    out.casos.forEach(semResultadoAntesDaLeitura);
    // retirados da lista continuam na conta do responsável: o app diz quantos são
    out.retirados = ((await env.DB.prepare("SELECT COUNT(*) AS n FROM casos WHERE dono = ? AND apagado_em IS NOT NULL").bind(q.nome).first()) || {}).n || 0;
  }
  return [200, out];
}

async function umCaso(env, q, id) {
  if (!RE_ID.test(id)) return null;
  await preparaBanco(env);
  const x = await env.DB.prepare("SELECT * FROM casos WHERE id = ? AND apagado_em IS NULL").bind(id).first();
  return x && (x.dono === q.nome || q.admin) ? x : null;
}

async function abrir(env, q, p) {
  const x = await umCaso(env, q, p.id);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  const chaves = lerJson(x.imagens, {});
  const imagens = {};
  for (const v of VISTAS) {
    if (!chaves[v]) continue;
    const b = await env.FOTOS.get(chaves[v], { type: "arrayBuffer" });
    if (b) imagens[v] = paraBase64(b);
  }
  // 0.31: o caso aberto mostra a resposta do residente e a do app: a hora fica no banco (a exportação para o HD não é leitura de caso)
  if (q.admin && x.residente_id != null && p.exportar !== true) await env.DB.prepare("UPDATE casos SET visto_em = COALESCE(visto_em, ?) WHERE id = ?").bind(new Date().toISOString(), x.id).run();
  const caso = { ...resumo(x), dados: lerJson(x.dados, {}) };
  return [200, { ok: true, caso: q.residente ? semResultadoAntesDaLeitura(caso) : caso, imagens }];
}

async function apagar(env, q, p) {
  const x = await umCaso(env, q, p.id);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  const chaves = chavesDe([x]);
  const quemFoi = q.residente ? quemRes(q.residente) : q.nome, agora = new Date().toISOString();
  await tiraDoKv(env, chaves);   // primeiro as imagens; o banco só muda depois (ver tiraDoKv)
  // 0.26: depois da leitura travada, o caso do residente não sai do estudo. Sai da lista dele; as imagens, a miniatura e os dados saem do banco;
  // a leitura, o resultado e o ano ficam no painel e na planilha, marcados como retirados (quem tirou e quando).
  // Caso sem a leitura travada (ou de médico) sai de vez. Quem decide entre retirar e apagar é o próprio lote, pelo que está no banco naquela hora:
  // a leitura que trava enquanto o pedido anda não se perde. O caso de residente fica no registro, no mesmo lote.
  const lote = [
    env.DB.prepare("SELECT imagens FROM casos WHERE id = ?").bind(x.id),
    env.DB.prepare("UPDATE casos SET apagado_em = ?, apagado_por = ?, sha_fotos = imagens, imagens = '{}', mini = NULL, dados = '{}' WHERE id = ? AND apagado_em IS NULL AND residente_id IS NOT NULL AND (json_extract(estudo, '$.antes') IS NOT NULL OR json_extract(estudo, '$.previa') IS NOT NULL)")
      .bind(agora, q.residente ? "residente" : "responsavel", x.id),
    env.DB.prepare("DELETE FROM casos WHERE id = ? AND apagado_em IS NULL").bind(x.id),
  ];
  if (x.residente_id != null) {
    lote.push(env.DB.prepare("INSERT INTO registro (quando, quem, acao, n) SELECT ?1, ?2, CASE WHEN EXISTS (SELECT 1 FROM casos WHERE id = ?4) THEN 'retirar_caso' ELSE ?3 END, ?4")
      .bind(agora, quemFoi.slice(0, 60), x.desfecho ? "apagar_caso_com_resultado" : "apagar_caso", x.id));
  }
  const r = await env.DB.batch(lote);
  await tiraAsQueChegaram(env, r[0], chaves);
  return [200, r[1] && r[1].meta && r[1].meta.changes ? { ok: true, retirado: true } : { ok: true }];
}

async function marcar(env, q, p) {
  // "exportado" é a marca do banco do HD, que o responsável usa para ver o que falta exportar. O residente não marca: o pedido dele não muda nada.
  if (q.residente) return [200, { ok: true, marcados: 0 }];
  const ids = Array.isArray(p.ids) ? p.ids.filter((i) => typeof i === "string" && RE_ID.test(i)).slice(0, 1000) : [];
  // a hora tem de ser uma data de verdade e não pode estar no futuro (5 minutos de folga para o relógio do aparelho); senão, vale a de agora
  const t = typeof p.quando === "string" && p.quando.length <= 40 ? Date.parse(p.quando) : NaN;
  const quando = new Date(Number.isFinite(t) && t <= Date.now() + 5 * 60000 ? t : Date.now()).toISOString();
  await preparaBanco(env);
  if (ids.length) {
    await env.DB.batch(ids.map((i) => env.DB.prepare("UPDATE casos SET exportado = ? WHERE id = ? AND (? = 1 OR dono = ?)").bind(quando, i, q.admin ? 1 : 0, q.nome)));
  }
  return [200, { ok: true, marcados: ids.length }];
}

/* ---------- casos de treino: cada leitor classifica os mesmos casos ---------- */
// respostas anteriores guardadas dentro da coluna leitura
function historicoDe(o) {
  return (o && Array.isArray(o.historico) ? o.historico : []).filter((h) => h && typeof h === "object" && h.leitura && typeof h.leitura === "object")
    .slice(-MAX_HISTORICO).map((h) => ({ leitura: treinoLeitura(h.leitura), alterado: texto(h.alterado, 40) }));
}

// duas leituras iguais, sem contar o tempo gasto
function mesmaLeitura(a, b) {
  return JSON.stringify({ ...a, segundos: null }) === JSON.stringify({ ...b, segundos: null });
}

async function treinoLista(env, q) {
  await preparaBanco(env);
  const c = await env.DB.prepare("SELECT codigo, base, obs, largura, altura, vistas, restrito, criado FROM treino_casos WHERE restrito = 0 OR ? = 1 ORDER BY codigo LIMIT 5000").bind(q.admin ? 1 : 0).all();
  const r = await env.DB.prepare("SELECT caso, leitura, conferido, alterado FROM treino_respostas WHERE leitor = ?").bind(q.nome).all();
  // 0.32: o residente lê tudo às cegas (nem o nome da base, nem a observação, nem o tamanho do lote), em blocos comuns a todos
  // O responsável recebe primeiro as que os residentes leem, nos mesmos blocos (a leitura dele é a referência); as restritas, que só ele vê, vão no fim
  const res = Boolean(q.residente), todos = c.results || [], livre = (x) => x.restrito !== 1;
  // Antes de tudo vêm as que algum residente já respondeu: sem a leitura do responsável nelas, o painel não tem com o que comparar
  const lidas = q.admin ? new Set(((await env.DB.prepare("SELECT DISTINCT caso FROM treino_respostas WHERE conferido = 1 AND leitor LIKE 'r:%'").all()).results || []).map((x) => x.caso)) : null;
  const primeiro = (l) => (lidas ? [...l.filter((x) => lidas.has(x.codigo)), ...l.filter((x) => !lidas.has(x.codigo))] : l);
  const ordem = res ? treinoBlocos(todos, q.nome) : q.admin ? [...primeiro(treinoBlocos(todos.filter(livre), q.nome)), ...treinoOrdem(todos.filter((x) => !livre(x)), q.nome)] : treinoOrdem(todos, q.nome);
  // Ordem sorteada para cada leitor (semente: leitor, base e código), a mesma conta do app: a ordem dos códigos deixava ver a classe da base.
  // Lote cego: a observação (que pode trazer o rótulo da origem ou a nota do modelo) e o nome da base não saem do servidor.
  const casos = ordem.map((x) => {
    const cego = res || String(x.obs || "").startsWith(MARCA_CEGO);
    return { codigo: x.codigo, base: cego ? "" : x.base || "", obs: cego ? "" : x.obs || "", largura: x.largura || 0, altura: x.altura || 0, vistas: Math.max(1, x.vistas || 1), cego, ...(q.admin && !livre(x) ? { restrito: true } : {}) };
  });
  return [200, {
    ok: true, leitor: q.nome, casos, ...(res ? { residente: true, bloco: TREINO_BLOCO } : {}),
    respostas: (r.results || []).map((x) => {
      const o = lerJson(x.leitura, {});
      return { caso: x.caso, leitura: treinoLeitura(o), conferido: x.conferido === 1, alterado: x.alterado || null, historico: historicoDe(o) };
    }),
  }];
}

// pacote de imagens de um caso: "UPRX", quantidade (uint16), tamanho de cada uma (uint32), e as imagens em sequência
function desempacota(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 6 || v.getUint32(0, false) !== 0x55505258) return null;
  const n = v.getUint16(4, true);
  let pos = 6 + 4 * n;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = v.getUint32(6 + 4 * i, true);
    if (pos + t > buf.byteLength) return null;
    out.push(buf.slice(pos, pos + t));
    pos += t;
  }
  return out;
}

async function casoTreino(env, q, caso) {
  if (typeof caso !== "string" || !RE_TREINO.test(caso)) return null;
  await preparaBanco(env);
  const x = await env.DB.prepare("SELECT codigo, chave, vistas, pacote, restrito FROM treino_casos WHERE codigo = ?").bind(caso).first();
  return x && (x.restrito !== 1 || q.admin) ? x : null;   // caso restrito: para quem não é administrador, ele não existe
}

async function treinoImagem(env, q, p) {
  if (typeof p.caso !== "string" || !RE_TREINO.test(p.caso)) return [400, { ok: false, erro: "pedido_invalido" }];
  const vista = p.vista == null ? 0 : p.vista;
  if (!Number.isInteger(vista) || vista < 0 || vista > 20) return [400, { ok: false, erro: "pedido_invalido" }];
  const x = await casoTreino(env, q, p.caso);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  const b = await env.FOTOS.get(x.chave, { type: "arrayBuffer" });
  if (!b) return [404, { ok: false, erro: "nao_encontrado" }];
  const imgs = x.pacote === 1 ? desempacota(b) : [b];
  if (!imgs || vista >= imgs.length) return [404, { ok: false, erro: "nao_encontrado" }];
  return [200, { ok: true, imagem: paraBase64(imgs[vista]), vistas: imgs.length }];
}

async function treinoResponder(env, q, p) {
  if (typeof p.caso !== "string" || !RE_TREINO.test(p.caso) || !p.leitura || typeof p.leitura !== "object") return [400, { ok: false, erro: "pedido_invalido" }];
  const l = treinoLeitura(p.leitura);
  const conferido = p.conferido === true;
  if (conferido && treinoFalta(l, Boolean(q.residente)).length) return [400, { ok: false, erro: "incompleto" }];
  const x = await casoTreino(env, q, p.caso);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  if (q.residente && !(await cabe(env.DB, "treino:" + q.nome, MAX_TREINO_RES_DIA))) return [429, { ok: false, erro: "limite_dia", de: "voce" }];
  // A resposta nova não apaga a antiga: a que já valia (conferida) e é diferente vai para o histórico, dentro da mesma coluna.
  const atual = await env.DB.prepare("SELECT leitura, conferido, alterado FROM treino_respostas WHERE caso = ? AND leitor = ?").bind(p.caso, q.nome).first();
  let historico = [];
  if (atual) {
    const o = lerJson(atual.leitura, {});
    const velha = treinoLeitura(o);
    historico = historicoDe(o);
    if (atual.conferido === 1 && !mesmaLeitura(velha, l)) historico.push({ leitura: velha, alterado: atual.alterado || null });
  }
  // 0.32: a resposta que esperou no aparelho vale pela hora em que foi dada; se já há aqui uma mais nova (dada em outro aparelho), fica a mais nova
  const atraso = Number.isFinite(p.atraso) && p.atraso > 60000 ? Math.min(p.atraso, 400 * 864e5) : 0, agora = new Date(Date.now() - atraso).toISOString();
  if (atraso && atual && atual.conferido === 1 && String(atual.alterado || "") > agora) return [200, { ok: true, alterado: atual.alterado, anteriores: historico.length, antiga: true }];
  await env.DB.prepare(
    "INSERT INTO treino_respostas (caso, leitor, leitura, conferido, alterado) VALUES (?, ?, ?, ?, ?) " +
    "ON CONFLICT (caso, leitor) DO UPDATE SET leitura = excluded.leitura, conferido = excluded.conferido, alterado = excluded.alterado",
  ).bind(p.caso, q.nome, JSON.stringify({ ...l, historico: historico.slice(-MAX_HISTORICO) }), conferido ? 1 : 0, agora).run();
  return [200, { ok: true, alterado: agora, anteriores: historico.length }];
}

async function treinoRespostas(env, q) {
  await preparaBanco(env);
  const sql = "SELECT r.caso, r.leitor, r.leitura, r.conferido, r.alterado, c.base, c.restrito, s.nome, s.ano FROM treino_respostas r LEFT JOIN treino_casos c ON c.codigo = r.caso " +
    "LEFT JOIN residentes s ON s.id = CAST(substr(r.leitor, 3) AS INTEGER) AND r.leitor LIKE 'r:%'" +
    (q.admin ? "" : " WHERE r.leitor = ?") + " ORDER BY r.caso, r.leitor";
  const st = env.DB.prepare(sql);
  const r = await (q.admin ? st : st.bind(q.nome)).all();
  return [200, {
    ok: true, app: "umero-proximal-rx", tipo: "treino", versao: VERSAO, exportado: new Date().toISOString(),
    itens: (r.results || []).map((x) => {
      const o = lerJson(x.leitura, {});
      return { codigo: x.caso, leitor: x.leitor, base: x.base || "", conferido: x.conferido === 1, alterado: x.alterado || null, leitura: treinoLeitura(o), historico: historicoDe(o), ...(x.restrito === 1 ? { restrito: true } : {}), ...(x.nome ? { nome: x.nome, ano: x.ano || "" } : {}) };
    }),
  }];
}

/* 0.32: o treino dos residentes. O código abre uma vez; depois vale a sessão. */
async function acessoTreino(env, id) {
  await preparaBanco(env);
  const a = await env.DB.prepare("SELECT ativo FROM treino_acesso WHERE residente_id = ?").bind(id).first();
  return a ? a.ativo === 1 : null;   // null: nunca entrou; false: o responsável tirou
}
async function treinoLiberar(env, q, p) {
  if (!q.residente) return [404, { ok: false, erro: "nao_encontrado" }];
  const id = q.residente.id, ja = await acessoTreino(env, id);
  if (ja) return [200, { ok: true }];
  if (ja === false) return [403, { ok: false, erro: "treino_tirado" }];
  const dado = trocaLimpa(p.codigo_treino), agora = Date.now();
  if (dado.length !== 8) return [400, { ok: false, erro: "codigo_treino" }];
  const kt = (await sha("treino|" + id)).slice(0, 32), espera = await reserva(env.DB, kt, agora);   // a mesma espera da senha: 5 erros seguidos, 10 minutos
  if (espera) return [429, { ok: false, erro: "aguarde", minutos: espera }];
  const c = await env.DB.prepare("SELECT codigo FROM treino_codigo WHERE id = 1").first();
  if (!c || !igual(trocaLimpa(c.codigo), dado)) return [403, { ok: false, erro: "codigo_treino" }];
  await env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(kt).run();
  await env.DB.prepare("INSERT OR IGNORE INTO treino_acesso (residente_id, desde) VALUES (?, ?)").bind(id, new Date(agora).toISOString()).run();
  await anota(env, quemRes(q.residente), "entrar_treino", id);
  return [200, { ok: true }];
}
/* o que o painel mostra do treino */
async function painelTreino(env) {
  const [c, a, n, k] = await env.DB.batch([
    env.DB.prepare("SELECT codigo, criado FROM treino_codigo WHERE id = 1"),
    env.DB.prepare("SELECT residente_id, desde, ativo FROM treino_acesso"),
    env.DB.prepare("SELECT leitor, COUNT(*) AS n, MAX(alterado) AS ultima FROM treino_respostas WHERE conferido = 1 GROUP BY leitor"),
    env.DB.prepare("SELECT COUNT(*) AS n FROM treino_casos WHERE restrito = 0"),
  ]);
  const cod = (c.results || [])[0], conta = new Map((n.results || []).map((x) => [x.leitor, x]));
  return [200, { ok: true, codigo: cod ? cod.codigo : null, criado: cod ? cod.criado : null, casos: ((k.results || [])[0] || {}).n || 0,
    acessos: (a.results || []).map((x) => { const r = conta.get("r:" + x.residente_id) || {}; return { residente: x.residente_id, desde: x.desde, ativo: x.ativo === 1, respostas: r.n || 0, ultima: r.ultima || null }; }) }];
}

/* ---------- residentes (0.26): nome e senha próprios; cada um guarda os seus casos e marca o resultado ---------- */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const deHex = (s) => Uint8Array.from(s.match(/../g).map((h) => parseInt(h, 16)));
const aleatorio = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function sha(s) { return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
async function derivaSenha(senha, sal) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deHex(sal), iterations: ITERACOES }, k, 256));
}
function igual(a, b) {   // comparação em tempo constante
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
/* o nome como foi digitado, arrumado: letras compostas juntas (NFC), apóstrofo curvo do celular (’) vira o reto, espaços simples */
const nomeLimpo = (n) => String(n || "").normalize("NFC").replace(/[\u2018\u2019\u02BC\u00B4\u0060]/g, "'").replace(/\s+/g, " ").trim();
/* "Ána  Silva" e "ana silva" são o mesmo residente; letras de fora do português (ç, ñ, ł, ø) continuam distinguindo nomes */
const chaveNome = (n) => nomeLimpo(n).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/* de onde vem o pedido: a Cloudflare põe o endereço em CF-Connecting-IP; no teste local não há. Só o resumo vai ao banco.
   IPv6 conta pelo bloco /64 (o que um aparelho ou uma casa recebe inteiro): trocar de endereço dentro do bloco não dá rede nova. */
function redeDe(req) {
  const ip = String(req.headers.get("CF-Connecting-IP") || "local").trim().toLowerCase().slice(0, 64).replace(/%.*$/, "");
  const m4 = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);   // IPv4 escrito como IPv6
  if (m4) return m4[1];
  if (!ip.includes(":")) return ip;
  const [cab, cauda] = ip.includes("::") ? ip.split("::", 2) : [ip, null];
  const a = cab ? cab.split(":") : [], b = cauda ? cauda.split(":") : [];
  const n = (l) => l.reduce((s, g) => s + (g.includes(".") ? 2 : 1), 0);
  const grupos = cauda === null ? a : [...a, ...Array(Math.max(0, 8 - n(a) - n(b))).fill("0"), ...b];
  return grupos.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}
/* Conta um erro (senha ou código de troca do residente) para aquela chave: a partir de "erros" seguidos, espera "espera" minutos, que dobram
   a cada erro seguinte, até um dia. soLivre: só conta se a chave não estiver esperando, e devolve false se estiver. Um pedido só ao banco. */
async function contaErro(DB, kt, agora, erros, espera, soLivre) {
  const r = await DB.prepare(
    "INSERT INTO tentativas (chave, falhas, bloqueado_ate, visto) VALUES (?, 1, 0, ?) ON CONFLICT (chave) DO UPDATE SET falhas = falhas + 1, " +
    `bloqueado_ate = CASE WHEN falhas + 1 >= ${erros} THEN ? + MIN(1440, ${espera} * (1 << MIN(8, falhas + 1 - ${erros}))) * 60000 ELSE bloqueado_ate END, visto = ?` +
    (soLivre ? " WHERE bloqueado_ate <= ?" : "") + " RETURNING falhas",
  ).bind(...(soLivre ? [kt, agora, agora, agora, agora] : [kt, agora, agora, agora])).first();
  return Boolean(r);
}
/* Antes de conferir a senha ou o código de troca, a tentativa já entra como erro (a reserva). Pedidos ao mesmo tempo não passam da espera,
   porque cada um soma antes de conferir. Devolve 0 (pode conferir; se acertar, a linha é apagada) ou os minutos que faltam da espera.
   A espera vale para a rede que errou e para aquele nome: um estranho, de outra rede, não tranca a conta do residente. */
async function reserva(DB, kt, agora) {
  if (await contaErro(DB, kt, agora, ERROS_ATE_ESPERA, MIN_ESPERA, true)) return 0;
  const t = await DB.prepare("SELECT bloqueado_ate FROM tentativas WHERE chave = ?").bind(kt).first();
  return Math.max(1, Math.ceil(((t ? t.bloqueado_ate : agora) - agora) / 60000));
}
/* Código de acesso: a conta é por rede e por janela fixa de 10 minutos (a chave leva o número da janela; a linha velha sai na limpeza do preparaBanco).
   Todo pedido com código soma 1 antes de o código ser conferido (a reserva: pedidos ao mesmo tempo não furam a conta); quem acerta desfaz só a sua,
   e os erros dos outros ficam até a janela acabar. Passou de ERROS_CODIGO na janela: o pedido nem é conferido, e a rede espera o fim da janela.
   Sem dobrar e sem passar do fim da janela: um aparelho esquecido com código revogado, que reenvia a cada 5 minutos, não tranca o hospital.
   Devolve a chave (para desfazer) e os minutos que faltam (0: pode conferir). */
async function reservaCodigo(DB, rede, agora) {
  const janela = Math.floor(agora / JANELA_CODIGO);
  const chave = (await sha("codigo|" + rede + "|" + janela)).slice(0, 32);
  const r = await DB.prepare("INSERT INTO tentativas (chave, falhas, bloqueado_ate, visto) VALUES (?, 1, 0, ?) ON CONFLICT (chave) DO UPDATE SET falhas = falhas + 1, visto = ? RETURNING falhas").bind(chave, agora, agora).first();
  return { chave, minutos: r && r.falhas > ERROS_CODIGO ? Math.max(1, Math.ceil(((janela + 1) * JANELA_CODIGO - agora) / 60000)) : 0 };
}
const desfazCodigo = (DB, chave) => DB.prepare("UPDATE tentativas SET falhas = MAX(0, falhas - 1) WHERE chave = ?").bind(chave).run();
/* senha nova que se adivinha primeiro: curta, da lista das comuns, um sinal só repetido ou o próprio nome */
function senhaFraca(senha, chave) {
  const s = senha.toLowerCase();
  if (senha.length < MIN_SENHA || SENHAS_COMUNS.has(s) || /^(.)\1+$/u.test(senha)) return true;
  return s.normalize("NFD").replace(/\p{M}+/gu, "").replace(/[^\p{L}\p{N}]+/gu, "") === chave.replace(/ /g, "");
}
function codigoTroca() {   // 8 sinais, ditados como XXXX-XXXX
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map((x) => LETRAS_TROCA[x & 31]).join("");
  return s.slice(0, 4) + "-" + s.slice(4);
}
const trocaLimpa = (v) => (typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16) : "");

async function resEntrar(env, p, rede) {
  const nome = nomeLimpo(p.nome), senha = p.senha, agora = Date.now();
  if (!RE_NOME_RES.test(nome) || typeof senha !== "string" || senha.length < 6 || senha.length > 64) return [400, { ok: false, erro: "dados_invalidos" }];
  const chave = chaveNome(nome);
  if (!chave) return [400, { ok: false, erro: "dados_invalidos" }];
  let r = await env.DB.prepare("SELECT * FROM residentes WHERE chave = ?").bind(chave).first();
  const kt = (await sha(rede + "|" + chave)).slice(0, 32);
  let novo = false;
  if (r && r.hash) {
    // "Primeiro acesso" com um nome que já tem senha: é outro residente de mesmo nome, ou engano. Não confere a senha nem gasta tentativa.
    if (p.criar === true) return [409, { ok: false, erro: "nome_em_uso" }];
    const espera = await reserva(env.DB, kt, agora);   // 5 erros seguidos: 10 minutos de espera; cada erro seguinte dobra
    if (espera) return [429, { ok: false, erro: "aguarde", minutos: espera }];
    if (!igual(await derivaSenha(senha, r.sal), r.hash)) return [401, { ok: false, erro: "senha_errada" }];   // a tentativa já foi contada
  } else {   // primeiro acesso com este nome, ou senha zerada pelo administrador
    if (p.criar !== true) return [404, { ok: false, erro: r ? "senha_zerada" : "nao_cadastrado" }];
    if (senhaFraca(senha, chave)) return [400, { ok: false, erro: "senha_fraca" }];
    const ano = ANOS_RES.includes(p.ano) ? p.ano : (r ? r.ano : null);
    if (!ano) return [400, { ok: false, erro: "dados_invalidos" }];
    if (r) {
      /* senha zerada: só cria a nova quem tem o código de troca (saber o nome não basta); o código errado conta como senha errada */
      const dado = trocaLimpa(p.codigo_troca);
      if (!r.troca || r.troca_ate < agora || dado.length !== 8) return [403, { ok: false, erro: "codigo_troca" }];
      // as esperas de antes da senha zerada não valem mais: o responsável acabou de passar o código
      await env.DB.prepare("DELETE FROM tentativas WHERE chave = ? AND visto < ?").bind(kt, r.troca_ate - HORAS_TROCA * 36e5).run();
      const espera = await reserva(env.DB, kt, agora);
      if (espera) return [429, { ok: false, erro: "aguarde", minutos: espera }];
      if (!igual(await sha(dado), r.troca)) return [403, { ok: false, erro: "codigo_troca" }];
    } else if (!(await cabe(env.DB, "contas:" + (await sha(rede)).slice(0, 16), MAX_CONTAS_REDE_DIA)) || !(await cabe(env.DB, "contas", MAX_CONTAS_DIA))) {
      return [429, { ok: false, erro: "limite_contas" }];
    }
    const sal = aleatorio(16), hash = await derivaSenha(senha, sal);
    if (r) {
      // o código de troca vale uma vez: só grava se ele ainda estiver lá (dois pedidos ao mesmo tempo com o mesmo código: um só passa)
      const u = await env.DB.prepare("UPDATE residentes SET sal = ?, hash = ?, ano = ?, troca = '', troca_ate = 0 WHERE id = ? AND troca = ?").bind(sal, hash, ano, r.id, r.troca).run();
      if (!(u && u.meta && u.meta.changes)) return [403, { ok: false, erro: "codigo_troca" }];
    } else {
      try {
        await env.DB.prepare("INSERT INTO residentes (chave, nome, ano, sal, hash, criado) VALUES (?, ?, ?, ?, ?, ?)").bind(chave, nome, ano, sal, hash, new Date(agora).toISOString()).run();
      } catch {
        return [409, { ok: false, erro: "nome_em_uso" }];   // dois primeiros acessos com o mesmo nome ao mesmo tempo
      }
    }
    r = await env.DB.prepare("SELECT * FROM residentes WHERE chave = ?").bind(chave).first();
    novo = true;
  }
  await env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(kt).run();
  const token = aleatorio(32);
  await env.DB.prepare("INSERT INTO sessoes (token, residente_id, criado) VALUES (?, ?, ?)").bind(await sha(token), r.id, agora).run();
  return [200, { ok: true, id: r.id, nome: r.nome, ano: r.ano, token, novo }];
}

/* a sessão guardada no aparelho: só o resumo SHA-256 fica no banco */
async function sessaoRes(env, token) {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return null;
  await preparaBanco(env);
  const s = await env.DB.prepare("SELECT s.residente_id AS id, s.criado AS criado, r.nome AS nome, r.ano AS ano FROM sessoes s JOIN residentes r ON r.id = s.residente_id WHERE s.token = ?").bind(await sha(token)).first();
  if (!s || Date.now() - s.criado > DIAS_SESSAO * 864e5) return null;
  return s;
}
/* o residente nas rotas de casos: dono "r:<número>", que nenhum código pode ter (o nome do código não leva dois-pontos) */
async function quemResidente(env, token) {
  const s = await sessaoRes(env, token);
  return s ? { nome: "r:" + s.id, admin: false, residente: { id: s.id, nome: s.nome, ano: s.ano } } : null;
}

/* Grava o resultado confirmado. null apaga. A troca de um resultado já marcado fica contada e no registro.
   Só depois da leitura de antes travada: marcar antes mostraria o resultado ao residente antes da leitura dele (x precisa de estudo e desfecho_quem).
   0.31: o responsável marca também o caso que parou na conferência com o app (a resposta já travou); o residente só vê esse resultado depois de abrir o dele. */
async function gravaDesfecho(env, x, d, quem, papel) {
  const est = lerJson(x.estudo, null);
  if (!est || !(est.antes || (papel === "responsavel" && est.previa))) return [409, { ok: false, erro: "sem_leitura" }];
  let limpo = null;
  if (d !== null) {
    limpo = desfechoLimpo(d);
    if (!limpo) return [400, { ok: false, erro: "dados_invalidos" }];
    if (!limpo.fonte) return [400, { ok: false, erro: "falta_fonte" }];
  }
  // o guardado passa pela mesma limpeza: resultado marcado numa versão anterior, sem o campo novo, não conta como troca
  const resp = papel === "responsavel", velho = desfechoLimpo(lerJson(x.desfecho, null)), eraDele = resp && x.desfecho_quem === "responsavel";
  // a conduta marcada pelo residente é a do primeiro atendimento, e a do responsável, a opinião dele: a mesma opção, com outro rótulo, não é troca
  const nota = (o) => JSON.stringify({ ...o, viuRespostas: undefined, feita: undefined, condutaDe: undefined });
  const semFonte = (o) => nota({ ...o, fonte: undefined, viuApp: undefined });
  // resultado da 0.30: a conduta era a do primeiro atendimento, e o formulário de hoje abre com a do especialista em branco. Deixar em branco não é trocar.
  const base = eraDele && velho && limpo && !limpo.conduta && velho.condutaDe !== "especialista" ? { ...velho, conduta: null } : velho;
  const soFonte = Boolean(velho && limpo && eraDele && semFonte(base) === semFonte(limpo));   // mudou só "confirmado por" ou "quem confirmou viu": a resposta é a mesma
  const igual = velho && limpo ? nota(base) === nota(limpo) : !limpo && !x.desfecho, assinou = Boolean(velho && limpo && (velho.condutaDe || null) !== (limpo.condutaDe || null));
  if (igual && (!limpo || !resp || (eraDele && !assinou))) return [200, { ok: true, desfecho: limpo ? velho : null, desfechoQuem: limpo ? x.desfecho_quem || papel : null }];
  const hora = new Date().toISOString();
  if (limpo) {
    // 0.31: se o responsável já tinha visto as respostas é o servidor que diz, pela hora em que elas foram abertas. Depois de marcar, elas ficam à vista: resposta trocada não é mais às cegas.
    delete limpo.viuRespostas; delete limpo.feita;
    if (resp) {
      if (eraDele && (igual || soFonte)) { if (velho.viuRespostas !== undefined) limpo.viuRespostas = velho.viuRespostas; }   // a resposta é a mesma: continua às cegas, se era
      else if (eraDele || x.visto_em) limpo.viuRespostas = true;
      else if (!est.antes || !versaoAntes(est.antes.versao, "0.31")) limpo.viuRespostas = false;   // caso de versão anterior: o painel antigo mostrava as respostas e não anotava, então não se sabe
      const feita = velho && (velho.feita || (velho.condutaDe !== "especialista" ? velho.conduta : null));
      if (feita && (!limpo.conduta || limpo.condutaDe === "especialista")) limpo.feita = feita;   // a conduta do primeiro atendimento não se perde
    } else delete limpo.condutaDe;   // opinião de especialista é só a do responsável
  }
  if (!resp) {
    // O resultado do responsável prevalece também quando os dois marcam ao mesmo tempo: a regra vai no próprio UPDATE do residente,
    // que não grava por cima do que o responsável marcou depois de este pedido ter lido o caso. (IS NOT: desfecho_quem pode estar vazio em dado antigo.)
    const u = await env.DB.prepare("UPDATE casos SET desfecho = ?, desfecho_em = ?, desfecho_quem = ?, desfecho_residente = NULL, desfecho_trocas = desfecho_trocas + ? WHERE id = ? AND (desfecho IS NULL OR desfecho_quem IS NOT 'responsavel')")
      .bind(limpo ? JSON.stringify(limpo) : null, limpo ? hora : null, limpo ? papel : null, x.desfecho ? 1 : 0, x.id).run();
    if (!(u && u.meta && u.meta.changes)) return [409, { ok: false, erro: "corrigido_pelo_responsavel" }];
    if (x.desfecho) await anota(env, quem, limpo ? "trocar_resultado" : "apagar_resultado", x.id);
    return [200, { ok: true, desfecho: limpo, desfechoQuem: limpo ? papel : null }];
  }
  // o que o residente tinha marcado fica guardado à parte; a primeira opinião dada às cegas também, quando é trocada
  const trocou = eraDele && !igual && !soFonte;
  const cego = trocou && velho && velho.viuRespostas === false ? x.desfecho : null;
  const doRes = !limpo && eraDele ? lerJson(x.desfecho_residente, null) : null, volta = desfechoLimpo(doRes);   // apagado o do responsável, volta o do residente
  const fica = limpo || volta, em = fica ? hora : null;   // a hora da mudança: é por ela que o caso volta a ser exportado. A data em que o residente marcou segue em desfecho_residente.em
  const u = await env.DB.prepare("UPDATE casos SET desfecho_residente = CASE WHEN desfecho_quem = 'residente' THEN COALESCE(desfecho_residente, json_set(desfecho, '$.em', desfecho_em)) ELSE desfecho_residente END, desfecho_cego = COALESCE(desfecho_cego, ?), visto_em = COALESCE(visto_em, ?), " +
    "desfecho = ?, desfecho_em = ?, desfecho_quem = ?, desfecho_trocas = desfecho_trocas + ? WHERE id = ? RETURNING desfecho_trocas, desfecho_cego")
    .bind(cego, hora, fica ? JSON.stringify(fica) : null, em, limpo ? papel : (volta ? "residente" : null), trocou ? 1 : 0, x.id).first();
  if (x.desfecho) await anota(env, quem, igual || soFonte ? "confirmar_resultado" : (limpo ? "trocar_resultado" : "apagar_resultado"), x.id);
  return [200, { ok: true, desfecho: fica, desfechoQuem: limpo ? papel : (volta ? "residente" : null), em, trocas: (u && u.desfecho_trocas) || 0, cego: lerJson(u && u.desfecho_cego, null) }];
}

async function residenteRota(env, rota, p, rede) {
  await preparaBanco(env);
  if (rota === "/api/residente/entrar") return resEntrar(env, p, rede);
  const s = await sessaoRes(env, p.token);
  if (!s) return [401, { ok: false, erro: "sessao" }];
  if (rota === "/api/residente/eu") return [200, { ok: true, id: s.id, nome: s.nome, ano: s.ano }];
  if (rota === "/api/residente/sair") {
    await env.DB.prepare("DELETE FROM sessoes WHERE token = ?").bind(await sha(p.token)).run();
    return [200, { ok: true }];
  }
  if (rota === "/api/residente/desfecho") {
    const x = typeof p.id === "string" && RE_ID.test(p.id)
      ? await env.DB.prepare("SELECT id, desfecho, desfecho_quem, estudo FROM casos WHERE id = ? AND dono = ? AND apagado_em IS NULL").bind(p.id, "r:" + s.id).first() : null;
    if (!x) return [404, { ok: false, erro: "nao_encontrado" }];   // caso de outra pessoa (ou retirado) também cai aqui
    // o resultado que o responsável marcou, confirmou ou corrigiu prevalece: o residente não troca nem apaga
    if (x.desfecho && x.desfecho_quem === "responsavel") return [409, { ok: false, erro: "corrigido_pelo_responsavel" }];
    return gravaDesfecho(env, x, p.desfecho === null ? null : p.desfecho, quemRes(s), "residente");
  }
  return [404, { ok: false, erro: "nao_encontrado" }];
}

/* 0.31: a mesma radiografia (o mesmo conteúdo, byte a byte) em mais de um caso do mesmo residente: na segunda vez ele já viu a leitura do app.
   Devolve o caso repetido -> o primeiro. Só conta caso com a resposta travada. */
function repetidas(linhas) {
  const visto = new Map(), out = new Map();
  for (const x of [...linhas].sort((a, b) => (String(a.criado) < String(b.criado) ? -1 : 1))) {
    const est = lerJson(x.estudo, null); if (!est || !(est.antes || est.previa)) continue;
    const chaves = Object.values({ ...lerJson(x.sha_fotos, {}), ...lerJson(x.imagens, {}) }).filter((k) => typeof k === "string").map((k) => x.residente_id + ":" + k.split("/").pop());
    const primeiro = chaves.map((k) => visto.get(k)).find(Boolean);
    if (primeiro) out.set(x.id, primeiro);
    for (const k of chaves) if (!visto.has(k)) visto.set(k, primeiro || x.id);
  }
  return out;
}

/* ---------- painel do responsável: só o código de administrador ---------- */
async function painelRota(env, q, rota, p) {
  await preparaBanco(env);
  if (rota === "/api/painel/dados") {
    const res = await env.DB.prepare("SELECT id, nome, ano, criado, CASE WHEN hash = '' THEN 1 ELSE 0 END AS zerada FROM residentes ORDER BY nome").all();
    const cs = await env.DB.prepare("SELECT id, codigo, residente_id, ano_no_caso, criado, alterado, conferido, vistas, estudo, desfecho, desfecho_em, desfecho_quem, desfecho_trocas, antes_em, " +
      "apagado_em, apagado_por, visto_em, desfecho_residente, desfecho_cego, imagens, sha_fotos FROM casos WHERE residente_id IS NOT NULL ORDER BY criado DESC LIMIT 5000").all();
    const repete = repetidas(cs.results || []);
    const casos = (cs.results || []).map((x) => ({ id: x.id, codigo: x.codigo || "", residente_id: x.residente_id, ano_no_caso: x.ano_no_caso || null, criado: x.criado, alterado: x.alterado,
      conferido: x.conferido === 1, vistas: lerJson(x.vistas, []), estudo: lerJson(x.estudo, null), desfecho: lerJson(x.desfecho, null), desfecho_em: x.desfecho_em || null,
      desfecho_quem: x.desfecho_quem || null, desfecho_trocas: x.desfecho_trocas || 0, antes_em: x.antes_em || null, retirado_em: x.apagado_em || null, retirado_por: x.apagado_por || null,
      respostas_vistas_em: x.visto_em || null, desfecho_residente: lerJson(x.desfecho_residente, null), desfecho_cego: lerJson(x.desfecho_cego, null), repete_de: repete.get(x.id) || null }));
    await anota(env, q.nome, "abrir_painel", casos.length);
    return [200, { ok: true, versao: VERSAO, gerado: new Date().toISOString(), avisos: { codigoAdminCurto: q.curto === true },
      residentes: (res.results || []).map((r) => ({ id: r.id, nome: r.nome, ano: r.ano, criado: r.criado, senhaZerada: r.zerada === 1 })), casos }];
  }
  if (rota === "/api/painel/fotos") {   // 0.31: só as imagens: nem a resposta do residente, nem a do app, nem caixa desenhada
    const x = typeof p.id === "string" && RE_ID.test(p.id) ? await env.DB.prepare("SELECT imagens FROM casos WHERE id = ? AND residente_id IS NOT NULL AND apagado_em IS NULL").bind(p.id).first() : null;
    if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
    const chaves = lerJson(x.imagens, {}), imagens = {};
    for (const v of VISTAS) { const b = chaves[v] ? await env.FOTOS.get(chaves[v], { type: "arrayBuffer" }) : null; if (b) imagens[v] = paraBase64(b); }
    return [200, { ok: true, imagens }];
  }
  if (rota === "/api/painel/viu") {   // 0.31: as respostas ficaram à vista antes da opinião dele: vale a primeira hora
    const hora = new Date().toISOString(), falta = "residente_id IS NOT NULL AND visto_em IS NULL AND (desfecho IS NULL OR desfecho_quem IS NOT 'responsavel')";
    if (p.todos === true) { const u = await env.DB.prepare(`UPDATE casos SET visto_em = ? WHERE ${falta}`).bind(hora).run(); await anota(env, q.nome, "ver_respostas_de_todos", (u.meta && u.meta.changes) || 0); return [200, { ok: true, em: hora }]; }
    if (typeof p.id !== "string" || !RE_ID.test(p.id)) return [400, { ok: false, erro: "dados_invalidos" }];
    await env.DB.prepare(`UPDATE casos SET visto_em = ? WHERE id = ? AND ${falta}`).bind(hora, p.id).run();
    return [200, { ok: true, em: hora }];
  }
  if (rota === "/api/painel/desfecho") {   // também no caso retirado da lista: ele continua no estudo
    const x = typeof p.id === "string" && RE_ID.test(p.id) ? await env.DB.prepare("SELECT id, desfecho, desfecho_quem, estudo, visto_em, desfecho_residente FROM casos WHERE id = ? AND residente_id IS NOT NULL").bind(p.id).first() : null;
    if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
    return gravaDesfecho(env, x, p.desfecho === null ? null : p.desfecho, q.nome, "responsavel");
  }
  if (rota === "/api/painel/treino") return painelTreino(env);
  if (rota === "/api/painel/treino_codigo") {   // um código novo troca o antigo; quem já entrou continua
    if (p.acao === "fechar") await env.DB.prepare("DELETE FROM treino_codigo").run();
    else if (p.acao === "novo") await env.DB.prepare("INSERT INTO treino_codigo (id, codigo, criado) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET codigo = excluded.codigo, criado = excluded.criado").bind(codigoTroca(), new Date().toISOString()).run();
    else return [400, { ok: false, erro: "dados_invalidos" }];
    await anota(env, q.nome, p.acao === "novo" ? "criar_codigo_treino" : "fechar_treino", "");
    return painelTreino(env);
  }
  if (rota === "/api/painel/treino_acesso") {   // também libera direto quem o responsável escolher, sem código
    if (typeof p.ativo !== "boolean") return [400, { ok: false, erro: "dados_invalidos" }];
    const r = Number.isInteger(p.residente) ? await env.DB.prepare("SELECT id FROM residentes WHERE id = ?").bind(p.residente).first() : null;
    if (!r) return [404, { ok: false, erro: "nao_encontrado" }];
    await env.DB.prepare("INSERT INTO treino_acesso (residente_id, desde, ativo) VALUES (?, ?, ?) ON CONFLICT (residente_id) DO UPDATE SET ativo = excluded.ativo").bind(r.id, new Date().toISOString(), p.ativo ? 1 : 0).run();
    await anota(env, q.nome, p.ativo ? "liberar_treino" : "tirar_do_treino", r.id);
    return painelTreino(env);
  }
  if (rota === "/api/painel/ano") {   // o ano do cadastro; cada caso já gravado guarda o ano do dia em que foi feito
    if (!ANOS_RES.includes(p.ano)) return [400, { ok: false, erro: "dados_invalidos" }];
    const r = Number.isInteger(p.residente) ? await env.DB.prepare("SELECT id, ano FROM residentes WHERE id = ?").bind(p.residente).first() : null;
    if (!r) return [404, { ok: false, erro: "nao_encontrado" }];
    if (r.ano !== p.ano) {
      await env.DB.prepare("UPDATE residentes SET ano = ? WHERE id = ?").bind(p.ano, r.id).run();
      await anota(env, q.nome, "trocar_ano", r.id + " " + r.ano + ">" + p.ano);
    }
    return [200, { ok: true, ano: p.ano }];
  }
  if (rota === "/api/painel/apagar_residente") {
    // pedido de exclusão (LGPD): o residente, os casos dele (também os retirados), as imagens e as sessões saem; no registro, o nome vira só o número
    if (p.confirmar !== true) return [400, { ok: false, erro: "dados_invalidos" }];
    const r = Number.isInteger(p.residente) ? await env.DB.prepare("SELECT id FROM residentes WHERE id = ?").bind(p.residente).first() : null;
    if (!r) return [404, { ok: false, erro: "nao_encontrado" }];
    const dono = "r:" + r.id;
    const imagensDele = () => env.DB.prepare("SELECT imagens FROM casos WHERE residente_id = ? OR dono = ?").bind(r.id, dono);
    const cs = (await imagensDele().all()).results || [];
    const chaves = chavesDe(cs);
    await tiraDoKv(env, chaves);   // primeiro as imagens; o banco só muda depois, de uma vez, com o registro junto (ver tiraDoKv)
    const lote = await env.DB.batch([
      imagensDele(),
      env.DB.prepare("DELETE FROM casos WHERE residente_id = ? OR dono = ?").bind(r.id, dono),
      env.DB.prepare("DELETE FROM sessoes WHERE residente_id = ?").bind(r.id),
      env.DB.prepare("DELETE FROM treino_respostas WHERE leitor = ?").bind(dono),
      env.DB.prepare("DELETE FROM treino_acesso WHERE residente_id = ?").bind(r.id),
      env.DB.prepare("DELETE FROM residentes WHERE id = ?").bind(r.id),
      env.DB.prepare("UPDATE registro SET quem = ? WHERE quem LIKE ?").bind(dono + " (excluído)", dono + " %"),
      nota(env, q.nome, "apagar_residente", r.id + " (" + cs.length + " casos)"),
    ]);
    await tiraAsQueChegaram(env, lote[0], chaves);
    return [200, { ok: true, casos: cs.length }];
  }
  if (rota === "/api/painel/zerar") {   // as sessões abertas caem; o residente cria a senha nova com o código de troca devolvido aqui
    const r = Number.isInteger(p.residente) ? await env.DB.prepare("SELECT id FROM residentes WHERE id = ?").bind(p.residente).first() : null;
    if (!r) return [404, { ok: false, erro: "nao_encontrado" }];
    const codigo = codigoTroca();   // só o resumo fica no banco; o código aparece uma vez
    await env.DB.batch([
      env.DB.prepare("UPDATE residentes SET sal = '', hash = '', troca = ?, troca_ate = ? WHERE id = ?").bind(await sha(trocaLimpa(codigo)), Date.now() + HORAS_TROCA * 36e5, r.id),
      env.DB.prepare("DELETE FROM sessoes WHERE residente_id = ?").bind(r.id),
    ]);
    await anota(env, q.nome, "zerar_senha", r.id);
    return [200, { ok: true, codigo_troca: codigo, horas: HORAS_TROCA }];
  }
  return [404, { ok: false, erro: "nao_encontrado" }];
}

/* ---------- sugestão da IA ---------- */
const tetoDe = (v, padrao) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : padrao; };
async function sugestao(env, p, q, temBanco) {
  // Só há a pergunta do úmero proximal. Pedido com "tipo" (o "triagem" da tela "Tem fratura?", que virou app separado) é recusado sem chamar a IA.
  if (p.tipo !== undefined) return [400, { ok: false, erro: "pedido_invalido" }];
  if (!env.ANTHROPIC_API_KEY) return [503, { ok: false, erro: "indisponivel" }];
  // A foto só segue para a IA com a declaração de que não identifica o paciente. Falha fechada, sem
  // janela para o app antigo: sem a declaração, nada é enviado à IA.
  if (p.semIdentificacao !== true) return [400, { ok: false, erro: "sem_declaracao", mensagem: "Atualize o app (feche e abra de novo) e marque que as imagens não mostram nome, registro nem data de nascimento do paciente antes de pedir a sugestão da IA." }];
  if (!VISTAS.includes(p.vista) || (p.etapa !== 1 && p.etapa !== 2) || !imagemValida(p.imagem)) return [400, { ok: false, erro: "pedido_invalido" }];
  const pergunta = p.etapa === 1 ? iaPergunta1(p.vista) : iaPergunta2(p.vista);
  // 0.29: teto do dia, por pessoa e no total, contado antes de a foto seguir para a IA. O responsável só conta no total.
  // Um de cada vez, do mais estreito ao mais largo: quem já passou do próprio teto não chega a somar no de todos. O dia é o do começo do
  // pedido, para a devolução depois da meia-noite não mexer no dia seguinte. Os residentes têm um teto conjunto, porque o cadastro é aberto:
  // contas novas não esgotam o dia de quem tem código nem o do responsável.
  const tetos = [], dia = diaDeHoje();
  const devolve = async () => { if (tetos.length) { try { await devolvem(env.DB, tetos, dia); } catch { /* o teto fica gasto */ } } };
  if (temBanco && q) {
    await preparaBanco(env);
    const fila = [["ia:total", tetoDe(env.IA_DIA_TOTAL, 200), 1, "todos"]];
    if (q.residente) fila.unshift(["ia:residentes", tetoDe(env.IA_DIA_RESIDENTES, 140), 1, "residentes"]);
    if (!q.admin) fila.unshift(["ia:" + q.nome, tetoDe(env.IA_DIA_PESSOA, 40), 1, "voce"]);
    for (const t of fila) {
      if (await cabem(env.DB, [t], dia)) { await devolve(); return [429, { ok: false, erro: "limite_dia", de: t[3] }]; }
      tetos.push(t);
    }
  }
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1 });
  try {
    // Se o modelo principal recusar o pedido, a própria API tenta de novo num modelo substituto (fallbacks).
    const r = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      output_config: { effort: ESFORCOS.includes(env.ESFORCO) ? env.ESFORCO : "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.imagem } },
            { type: "text", text: pergunta },
          ],
        },
      ],
    });
    // daqui em diante a chamada já foi cobrada: recusa ou resposta fora do formato gastam o teto
    if (r.stop_reason === "refusal") return [200, { ok: false, erro: "recusado" }];
    const resposta = extraiJson(r.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
    if (!resposta) return [200, { ok: false, erro: "formato" }];
    return [200, { ok: true, resposta, modelo: r.model, uso: { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } }];
  } catch (e) {
    // pedido que a IA recusou como inválido gasta o teto: devolvido, a mesma foto poderia ser mandada sem fim
    if (!(e instanceof Anthropic.BadRequestError)) await devolve();
    if (e instanceof Anthropic.RateLimitError) return [429, { ok: false, erro: "limite" }];
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return [503, { ok: false, erro: "chave" }];
    if (e instanceof Anthropic.BadRequestError) return [400, { ok: false, erro: "pedido_recusado" }];
    return [502, { ok: false, erro: "indisponivel" }];
  }
}

/* ---------- 0.30: o leitor que roda no celular, em partes no KV ---------- */
/* há leitor publicado? Retirar "modelo/atual" do KV também o retira dos celulares; falha do KV não conta como retirada */
async function temModelo(env) {
  if (!env.MODELOS) return false;
  try { return Boolean(await env.MODELOS.get("modelo/atual")); } catch { return true; }
}
async function modeloRota(req, env, rota, busca) {
  if (!env.MODELOS) return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
  if (rota === "/api/modelo/info") {
    const nome = String((await env.MODELOS.get("modelo/atual")) || "").trim();
    const info = RE_MODELO.test(nome) ? lerJson(await env.MODELOS.get(`modelo/${nome}/info`), null) : null;
    if (!info || typeof info !== "object" || Array.isArray(info)) return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    return responde(req, env, 200, { ok: true, nome, info });
  }
  const nome = busca.get("nome") || "", n = Number(busca.get("n")), de = Number(busca.get("de") || 0);
  const b = rota === "/api/modelo/parte" && RE_MODELO.test(nome) && Number.isInteger(n) && n >= 1 && n <= 20 && Number.isInteger(de) && de >= 0
    ? await env.MODELOS.get(`modelo/${nome}/parte${n}`, { type: "arrayBuffer" }) : null;
  if (!b || de > b.byteLength) return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
  return new Response(new Uint8Array(b, de), { status: 200, headers: { ...cabecalhos(req, env), "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-De": String(de), "Access-Control-Expose-Headers": "X-De" } });
}

/* ---------- entrada ---------- */
export default {
  async fetch(req, env) {
    const rota = new URL(req.url).pathname.replace(/\/+$/, "");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(req, env) });
    const temBanco = Boolean(env.DB && env.FOTOS);
    if (rota === "/api/estado" && req.method === "GET") {
      return responde(req, env, 200, { ok: true, servico: "umero-proximal-rx", versao: VERSAO, ia: Boolean(env.ANTHROPIC_API_KEY), banco: temBanco, modelo: await temModelo(env) });
    }
    if (rota.startsWith("/api/modelo/") && req.method === "GET") {
      try {
        return await modeloRota(req, env, rota, new URL(req.url).searchParams);
      } catch {
        return responde(req, env, 500, { ok: false, erro: "indisponivel" });
      }
    }
    if (!rota.startsWith("/api/") && rota !== "/sugestao") {
      return env.ASSETS ? env.ASSETS.fetch(req) : responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    }
    if (req.method !== "POST" || rota.startsWith("/api/modelo/")) return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    // cada rota com o seu limite: só salvar e sugestão levam imagem
    const limite = rota === "/api/casos/salvar" || rota === "/api/sugestao" || rota === "/sugestao" ? MAX_PEDIDO : rota === "/api/casos/marcar" ? LIMITE_MARCAR : LIMITE_PEQUENO;
    let p;
    try {
      const corpo = await lerCorpo(req, limite);
      if (corpo === null) return responde(req, env, 413, { ok: false, erro: "grande_demais" });
      p = JSON.parse(corpo);
    } catch {
      return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    }
    if (!p || typeof p !== "object" || Array.isArray(p)) return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    // 0.26: residentes entram com nome e senha, sem código; precisam só do banco
    if (rota.startsWith("/api/residente/")) {
      if (!temBanco) return responde(req, env, 503, { ok: false, erro: "indisponivel" });
      let rr;
      try {
        rr = await residenteRota(env, rota, p, redeDe(req));
      } catch {
        rr = [500, { ok: false, erro: "indisponivel" }];
      }
      return responde(req, env, rr[0], rr[1]);
    }
    const porSessao = p.codigo === undefined && p.token !== undefined;
    if (!porSessao && !entradas(env.CODIGOS).length && !entradas(env.CODIGO_ADMIN).length) return responde(req, env, 503, { ok: false, erro: "indisponivel" });
    let q;
    try {
      // código de acesso: o pedido entra na conta da rede antes de o código ser conferido (só com o banco ligado); ver reservaCodigo
      let rc = null;
      if (!porSessao && temBanco && typeof p.codigo === "string" && p.codigo.trim()) {
        await preparaBanco(env);
        rc = await reservaCodigo(env.DB, redeDe(req), Date.now());
        if (rc.minutos) return responde(req, env, 429, { ok: false, erro: "aguarde", minutos: rc.minutos });
      }
      q = porSessao ? (temBanco ? await quemResidente(env, p.token) : null) : await quem(env, p.codigo);
      if (rc && q) await desfazCodigo(env.DB, rc.chave);   // acertou: desfaz só a própria reserva; um acerto não apaga os erros dos outros
    } catch {
      return responde(req, env, 500, { ok: false, erro: "indisponivel" });
    }
    if (!q) return responde(req, env, 401, { ok: false, erro: porSessao ? "sessao" : "codigo_invalido" });

    let r;
    try {
      // o residente usa as rotas dos próprios casos, a leitura automática (0.29, com teto do dia) e, depois de liberado, o Treino (0.32); as respostas de todos, o painel e /api/entrar ficam com quem tem código
      const doTreino = Boolean(q.residente) && ["/api/treino/liberar", "/api/treino/lista", "/api/treino/imagem", "/api/treino/responder"].includes(rota);
      const abre = doTreino && rota !== "/api/treino/liberar" ? await acessoTreino(env, q.residente.id) : true;
      if (q.residente && !doTreino && !rota.startsWith("/api/casos/") && rota !== "/api/sugestao") r = [404, { ok: false, erro: "nao_encontrado" }];
      else if (!abre) r = [403, { ok: false, erro: abre === false ? "treino_tirado" : "sem_treino" }];
      else if (rota === "/api/entrar") r = [200, { ok: true, nome: q.nome, admin: q.admin, banco: temBanco, ia: Boolean(env.ANTHROPIC_API_KEY) }];
      else if (rota === "/api/sugestao" || rota === "/sugestao") r = await sugestao(env, p, q, temBanco);
      else if ((rota.startsWith("/api/casos/") || rota.startsWith("/api/treino/") || rota.startsWith("/api/painel/")) && !temBanco) r = [503, { ok: false, erro: "indisponivel" }];
      else if (rota.startsWith("/api/painel/")) r = q.admin ? await painelRota(env, q, rota, p) : [404, { ok: false, erro: "nao_encontrado" }];
      else if (rota === "/api/treino/liberar") r = await treinoLiberar(env, q, p);
      else if (rota === "/api/treino/lista") r = await treinoLista(env, q);
      else if (rota === "/api/treino/imagem") r = await treinoImagem(env, q, p);
      else if (rota === "/api/treino/responder") r = await treinoResponder(env, q, p);
      else if (rota === "/api/treino/respostas") r = await treinoRespostas(env, q);
      else if (rota === "/api/casos/salvar") r = await salvar(env, q, p);
      else if (rota === "/api/casos/listar") r = await listar(env, q);
      else if (rota === "/api/casos/abrir") r = await abrir(env, q, p);
      else if (rota === "/api/casos/apagar") r = await apagar(env, q, p);
      else if (rota === "/api/casos/marcar") r = await marcar(env, q, p);
      else r = [404, { ok: false, erro: "nao_encontrado" }];
    } catch {
      r = [500, { ok: false, erro: "indisponivel" }];
    }
    return responde(req, env, r[0], r[1]);
  },
};
