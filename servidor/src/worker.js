// Úmero Proximal RX na Cloudflare: o site, a sugestão da IA e o banco de casos do projeto num endereço só.
//
// O site (pasta docs/) é servido como arquivos estáticos. Este código atende só os endereços /api/:
//   GET  /api/estado          o que este servidor oferece (sem código)
//   POST /api/entrar          confere o código de acesso
//   POST /api/sugestao        foto + etapa -> sugestão da IA (a pergunta é montada aqui, com o núcleo do app);
//                             com tipo "triagem", região e idade: a leitura da tela "Tem fratura?"
//   POST /api/casos/salvar    grava um caso: dados no D1, imagens no KV
//   POST /api/casos/listar    casos de quem pediu (o administrador vê todos)
//   POST /api/casos/abrir     um caso com as imagens
//   POST /api/casos/apagar
//   POST /api/casos/marcar    marca casos como exportados para o banco do HD
//   POST /api/treino/lista    casos de treino (bases externas) e as respostas de quem pediu
//   POST /api/treino/imagem   a imagem de um caso de treino
//   POST /api/treino/responder grava a classificação de quem pediu para um caso de treino
//   POST /api/treino/respostas todas as respostas (administrador) ou as suas, no formato da tela Treino
//   POST /api/modelo/info      dados do modelo que roda no aparelho (tamanho, partes, corte)
//   POST /api/modelo/parte     um pedaço do arquivo do modelo (resposta binária)
// O código de acesso vai sempre no corpo do pedido, nunca no endereço.
// Os casos de treino entram pelo wrangler (tools/base_externa.py para-cloudflare), não por este código.
//
// Segredos (npx wrangler secret put):  ANTHROPIC_API_KEY  chave da API da Anthropic
//                                      CODIGOS            "nome:codigo, nome:codigo" de quem usa o site
//                                      CODIGO_ADMIN       "nome:codigo" de quem vê e exporta todos os casos
// Ligações (wrangler.toml):            DB (D1) e FOTOS (KV)
// Variáveis (wrangler.toml):           ORIGENS (outros endereços do site, como o do GitHub), ESFORCO
import Anthropic from "@anthropic-ai/sdk";
import { iaPergunta1, iaPergunta2, iaPerguntaTriagem, TRIAGEM_REGIOES, VERSAO, treinoLeitura, treinoFalta } from "./nucleo.js";

const MODELO = "claude-opus-5-5";
const VISTAS = ["ap", "pf", "ax"];
const ESFORCOS = ["low", "medium", "high"];
const IDADES = ["crianca", "adulto", "idoso"];
const MAX_IMAGEM = 4_000_000; // caracteres de base64, cerca de 3 MB de JPEG
const MAX_PEDIDO = 25_000_000;
const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const RE_NOME = /^[A-Za-z0-9._-]{1,32}$/;
const RE_JPEG64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const RE_TREINO = /^[A-Z]{2,5}-\d{4}$/;
// tabelas dos casos de treino; as mesmas vão no começo do .sql de tools/base_externa.py para-cloudflare
// vistas: quantas imagens o caso tem; pacote = 1: as imagens vão juntas num valor só do KV (ver desempacota);
// restrito = 1: só o administrador vê (por exemplo, o MURA, cujo termo não deixa repassar as imagens)
const SQL_TREINO = [
  "CREATE TABLE IF NOT EXISTS treino_casos (codigo TEXT PRIMARY KEY, base TEXT, obs TEXT, largura INTEGER, altura INTEGER, chave TEXT NOT NULL, criado TEXT, " +
    "vistas INTEGER NOT NULL DEFAULT 1, pacote INTEGER NOT NULL DEFAULT 0, restrito INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS treino_respostas (caso TEXT NOT NULL, leitor TEXT NOT NULL, leitura TEXT NOT NULL, conferido INTEGER NOT NULL DEFAULT 0, alterado TEXT, PRIMARY KEY (caso, leitor))",
];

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

async function quem(env, codigo) {
  if (typeof codigo !== "string") return null;
  const c = codigo.trim();
  if (c.length < 6 || c.length > 64) return null;
  for (const e of entradas(env.CODIGO_ADMIN)) if (e.codigo === c) return { nome: RE_NOME.test(e.nome) ? e.nome : "admin", admin: true };
  for (const e of entradas(env.CODIGOS)) if (e.codigo === c) return { nome: RE_NOME.test(e.nome) ? e.nome : "u-" + (await hash8(c)), admin: false };
  return null;
}

/* ---------- utilidades ---------- */
function deBase64(b64) {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

function paraBase64(buf) {
  const a = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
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
  };
}

async function salvar(env, q, p) {
  const c = p.caso;
  if (!c || typeof c !== "object" || !RE_ID.test(c.id) || !c.dados || typeof c.dados !== "object" || Array.isArray(c.dados)) return [400, { ok: false, erro: "pedido_invalido" }];
  const dados = JSON.stringify(c.dados);
  if (dados.length > 1_000_000) return [413, { ok: false, erro: "grande_demais" }];
  const novas = p.imagens && typeof p.imagens === "object" ? p.imagens : {};
  for (const v of VISTAS) if (novas[v] != null && !imagemValida(novas[v])) return [400, { ok: false, erro: "pedido_invalido" }];
  const mini = typeof c.mini === "string" && c.mini.startsWith("data:image/jpeg;base64,") && c.mini.length <= 80_000 ? c.mini : null;

  await preparaBanco(env);
  const atual = await env.DB.prepare("SELECT dono, imagens FROM casos WHERE id = ?").bind(c.id).first();
  if (atual && atual.dono !== q.nome && !q.admin) return [403, { ok: false, erro: "proibido" }];
  if (!atual && !VISTAS.some((v) => novas[v])) return [400, { ok: false, erro: "sem_imagem" }];

  const imagens = atual ? lerJson(atual.imagens, {}) : {};
  const velhas = [];
  for (const v of VISTAS) {
    if (!novas[v]) continue;
    const chave = `img/${c.id}/${v}/${crypto.randomUUID()}`;
    await env.FOTOS.put(chave, deBase64(novas[v]));
    if (imagens[v]) velhas.push(imagens[v]);
    imagens[v] = chave;
  }
  const vistas = VISTAS.filter((v) => imagens[v]);
  const agora = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO casos (id, dono, codigo, criado, alterado, exportado, conferido, vistas, n_pontos, n_caixas, mini, dados, imagens) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?) " +
    "ON CONFLICT (id) DO UPDATE SET codigo = excluded.codigo, alterado = excluded.alterado, conferido = excluded.conferido, vistas = excluded.vistas, n_pontos = excluded.n_pontos, " +
    "n_caixas = excluded.n_caixas, mini = COALESCE(excluded.mini, casos.mini), dados = excluded.dados, imagens = excluded.imagens",
  ).bind(c.id, atual ? atual.dono : q.nome, texto(c.codigo, 24) || "", texto(c.criado, 40) || agora, texto(c.alterado, 40) || agora, c.conferido === true ? 1 : 0,
    JSON.stringify(vistas), inteiro(c.nPontos), inteiro(c.nCaixas), mini, dados, JSON.stringify(imagens)).run();
  for (const k of velhas) await env.FOTOS.delete(k); // a imagem trocada (por exemplo, depois da tarja) sai do banco
  return [200, { ok: true, vistas }];
}

async function listar(env, q) {
  await preparaBanco(env);
  const sql = "SELECT id, dono, codigo, criado, alterado, exportado, conferido, vistas, n_pontos, n_caixas, mini FROM casos" + (q.admin ? "" : " WHERE dono = ?") + " ORDER BY alterado DESC LIMIT 1000";
  const st = env.DB.prepare(sql);
  const r = await (q.admin ? st : st.bind(q.nome)).all();
  return [200, { ok: true, casos: (r.results || []).map(resumo) }];
}

async function umCaso(env, q, id) {
  if (!RE_ID.test(id)) return null;
  await preparaBanco(env);
  const x = await env.DB.prepare("SELECT * FROM casos WHERE id = ?").bind(id).first();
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
  return [200, { ok: true, caso: { ...resumo(x), dados: lerJson(x.dados, {}) }, imagens }];
}

async function apagar(env, q, p) {
  const x = await umCaso(env, q, p.id);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  await env.DB.prepare("DELETE FROM casos WHERE id = ?").bind(x.id).run();
  for (const k of Object.values(lerJson(x.imagens, {}))) if (typeof k === "string") await env.FOTOS.delete(k);
  return [200, { ok: true }];
}

async function marcar(env, q, p) {
  const ids = Array.isArray(p.ids) ? p.ids.filter((i) => typeof i === "string" && RE_ID.test(i)).slice(0, 1000) : [];
  const quando = texto(p.quando, 40) || new Date().toISOString();
  await preparaBanco(env);
  if (ids.length) {
    await env.DB.batch(ids.map((i) => env.DB.prepare("UPDATE casos SET exportado = ? WHERE id = ? AND (? = 1 OR dono = ?)").bind(quando, i, q.admin ? 1 : 0, q.nome)));
  }
  return [200, { ok: true, marcados: ids.length }];
}

/* ---------- casos de treino: cada leitor classifica os mesmos casos ---------- */
async function treinoLista(env, q) {
  await preparaBanco(env);
  const c = await env.DB.prepare("SELECT codigo, base, obs, largura, altura, vistas FROM treino_casos WHERE restrito = 0 OR ? = 1 ORDER BY codigo LIMIT 5000").bind(q.admin ? 1 : 0).all();
  const r = await env.DB.prepare("SELECT caso, leitura, conferido, alterado FROM treino_respostas WHERE leitor = ?").bind(q.nome).all();
  return [200, {
    ok: true, leitor: q.nome,
    casos: (c.results || []).map((x) => ({ codigo: x.codigo, base: x.base || "", obs: x.obs || "", largura: x.largura || 0, altura: x.altura || 0, vistas: Math.max(1, x.vistas || 1) })),
    respostas: (r.results || []).map((x) => ({ caso: x.caso, leitura: treinoLeitura(lerJson(x.leitura, {})), conferido: x.conferido === 1, alterado: x.alterado || null })),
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
  if (conferido && treinoFalta(l).length) return [400, { ok: false, erro: "incompleto" }];
  const x = await casoTreino(env, q, p.caso);
  if (!x) return [404, { ok: false, erro: "nao_encontrado" }];
  const agora = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO treino_respostas (caso, leitor, leitura, conferido, alterado) VALUES (?, ?, ?, ?, ?) " +
    "ON CONFLICT (caso, leitor) DO UPDATE SET leitura = excluded.leitura, conferido = excluded.conferido, alterado = excluded.alterado",
  ).bind(p.caso, q.nome, JSON.stringify(l), conferido ? 1 : 0, agora).run();
  return [200, { ok: true, alterado: agora }];
}

async function treinoRespostas(env, q) {
  await preparaBanco(env);
  const sql = "SELECT r.caso, r.leitor, r.leitura, r.conferido, r.alterado, c.base FROM treino_respostas r LEFT JOIN treino_casos c ON c.codigo = r.caso" +
    (q.admin ? "" : " WHERE r.leitor = ?") + " ORDER BY r.caso, r.leitor";
  const st = env.DB.prepare(sql);
  const r = await (q.admin ? st : st.bind(q.nome)).all();
  return [200, {
    ok: true, app: "umero-proximal-rx", tipo: "treino", versao: VERSAO, exportado: new Date().toISOString(),
    itens: (r.results || []).map((x) => ({ codigo: x.caso, leitor: x.leitor, base: x.base || "", conferido: x.conferido === 1, alterado: x.alterado || null, leitura: treinoLeitura(lerJson(x.leitura, {})) })),
  }];
}

/* ---------- modelos que rodam no aparelho (tela "Tem fratura?") ---------- */
// O arquivo do modelo fica no KV em partes (o KV aceita até 25 MiB por valor): modelo/<nome>/info e modelo/<nome>/parte1, parte2...
// Só sai para quem tem código: o modelo foi treinado com bases que não permitem distribuição livre.
const RE_MODELO = /^[a-z0-9_]{1,40}$/;

async function modeloInfo(env, p) {
  const nome = typeof p.nome === "string" ? p.nome : "";
  if (!RE_MODELO.test(nome)) return [400, { ok: false, erro: "pedido_invalido" }];
  const info = lerJson(await env.FOTOS.get(`modelo/${nome}/info`), null);
  if (!info || typeof info !== "object") return [404, { ok: false, erro: "nao_encontrado" }];
  return [200, { ok: true, info }];
}

async function modeloParte(env, p) {
  const nome = typeof p.nome === "string" ? p.nome : "";
  if (!RE_MODELO.test(nome) || !Number.isInteger(p.parte) || p.parte < 1 || p.parte > 20) return null;
  return env.FOTOS.get(`modelo/${nome}/parte${p.parte}`, { type: "arrayBuffer" });
}

/* ---------- sugestão da IA ---------- */
async function sugestao(env, p) {
  if (!env.ANTHROPIC_API_KEY) return [503, { ok: false, erro: "indisponivel" }];
  let pergunta;
  if (p.tipo === "triagem") {
    if (!TRIAGEM_REGIOES.includes(p.regiao) || !IDADES.includes(p.idade) || !imagemValida(p.imagem)) return [400, { ok: false, erro: "pedido_invalido" }];
    pergunta = iaPerguntaTriagem(p.regiao, p.idade);
  } else {
    if (!VISTAS.includes(p.vista) || (p.etapa !== 1 && p.etapa !== 2) || !imagemValida(p.imagem)) return [400, { ok: false, erro: "pedido_invalido" }];
    pergunta = p.etapa === 1 ? iaPergunta1(p.vista) : iaPergunta2(p.vista);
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
    if (r.stop_reason === "refusal") return [200, { ok: false, erro: "recusado" }];
    const resposta = extraiJson(r.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
    if (!resposta) return [200, { ok: false, erro: "formato" }];
    return [200, { ok: true, resposta, modelo: r.model, uso: { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } }];
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return [429, { ok: false, erro: "limite" }];
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return [503, { ok: false, erro: "chave" }];
    if (e instanceof Anthropic.BadRequestError) return [400, { ok: false, erro: "pedido_recusado" }];
    return [502, { ok: false, erro: "indisponivel" }];
  }
}

/* ---------- entrada ---------- */
/* MODELO_ABERTO = "sim" no wrangler.toml: o modelo do aparelho sai sem código (só ele; o resto continua pedindo código) */
const modeloAberto = (env) => /^(1|sim|true)$/i.test(String(env.MODELO_ABERTO || "").trim());

export default {
  async fetch(req, env) {
    const rota = new URL(req.url).pathname.replace(/\/+$/, "");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(req, env) });
    const temBanco = Boolean(env.DB && env.FOTOS);
    if (rota === "/api/estado" && req.method === "GET") {
      return responde(req, env, 200, { ok: true, servico: "umero-proximal-rx", versao: VERSAO, ia: Boolean(env.ANTHROPIC_API_KEY), banco: temBanco, modelo_aberto: modeloAberto(env) });
    }
    if (!rota.startsWith("/api/") && rota !== "/sugestao") {
      return env.ASSETS ? env.ASSETS.fetch(req) : responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    }
    if (req.method !== "POST") return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    if (Number(req.headers.get("Content-Length") || 0) > MAX_PEDIDO) return responde(req, env, 413, { ok: false, erro: "grande_demais" });
    if (!entradas(env.CODIGOS).length && !entradas(env.CODIGO_ADMIN).length) return responde(req, env, 503, { ok: false, erro: "indisponivel" });

    let p;
    try {
      p = await req.json();
    } catch {
      return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    }
    if (!p || typeof p !== "object") return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    const q = await quem(env, p.codigo);
    const livre = (rota === "/api/modelo/info" || rota === "/api/modelo/parte") && modeloAberto(env);
    if (!q && !livre) return responde(req, env, 401, { ok: false, erro: "codigo_invalido" });

    if (rota === "/api/modelo/parte") {   // resposta binária: o pedaço do arquivo do modelo
      try {
        const b = temBanco ? await modeloParte(env, p) : null;
        if (!b) return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
        const h = cabecalhos(req, env);
        h["Content-Type"] = "application/octet-stream";
        return new Response(b, { status: 200, headers: h });
      } catch {
        return responde(req, env, 500, { ok: false, erro: "indisponivel" });
      }
    }
    let r;
    try {
      if (rota === "/api/entrar") r = [200, { ok: true, nome: q.nome, admin: q.admin, banco: temBanco, ia: Boolean(env.ANTHROPIC_API_KEY) }];
      else if (rota === "/api/modelo/info") r = temBanco ? await modeloInfo(env, p) : [503, { ok: false, erro: "indisponivel" }];
      else if (rota === "/api/sugestao" || rota === "/sugestao") r = await sugestao(env, p);
      else if ((rota.startsWith("/api/casos/") || rota.startsWith("/api/treino/")) && !temBanco) r = [503, { ok: false, erro: "indisponivel" }];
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
