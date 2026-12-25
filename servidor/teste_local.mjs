// Testa o servidor neste computador, sem conta, sem chave e sem gastar nada.
// No lugar da Anthropic responde uma IA de mentira; no lugar do D1 e do KV da Cloudflare, um SQLite em memória e um mapa.
// Uso: node teste_local.mjs            roda os testes e sai
//      node teste_local.mjs --serve    fica no ar em http://localhost:8770 com o site (pasta docs) e a API, para testar no navegador
//      (com --serve, RESPOSTAS=<pasta com r1_ap.json, r2_ap.json, ...> faz a IA de mentira devolver esses arquivos,
//       ATRASO_IA=<milissegundos> faz cada resposta dela demorar, MODELO=<pasta> põe o leitor do celular, PORTA=<número> troca a porta 8770 e TETO_IA=<número> sobe o teto do dia)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import worker from "./src/worker.js";
import { treinoResumo, planilhaTreino } from "./src/nucleo.js";
const nucleo = { treinoResumo, planilhaTreino };

const aqui = path.dirname(fileURLToPath(import.meta.url));
const pedidosIa = [];
let modo = "ok";
const pasta = process.env.RESPOSTAS || "", atrasoIa = parseInt(process.env.ATRASO_IA, 10) || 0, porta = parseInt(process.env.PORTA, 10) || 8770;
const FIXA = {
  1: { radiografia_de_ombro: true, fratura_umero_proximal: "sim", lado: "direito", umero_proximal: [100, 200, 600, 800], tracos: [{ traco: "colo_cirurgico", caixa: [200, 400, 500, 600], confianca: 0.8 }], partes_neer: "2", impaccao: "varo", luxacao: "nao", cominuicao_medial: null, comentario: "teste" },
  2: { pontos: { H1: [400, 200], H2: [420, 600] }, nao_visiveis: ["T1", "T2"] },
};

/* ---------- Anthropic de mentira ---------- */
function respostaDaIa(corpo) {
  const t = corpo.messages[0].content.find((b) => b.type === "text").text;
  const etapa = t.includes("recorte ampliado") ? 2 : 1;
  const vista = t.includes("perfil escapular") ? "pf" : t.includes("incidência axilar") ? "ax" : "ap";
  const arq = pasta ? path.join(pasta, `r${etapa}_${vista}.json`) : "";
  return "Segue a resposta.\n" + (arq && fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : JSON.stringify(FIXA[etapa]));
}
const anthropicDeMentira = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (c) => (dados += c));
  req.on("end", async () => {
    const corpo = dados ? JSON.parse(dados) : {};
    if (atrasoIa) await new Promise((ok) => setTimeout(ok, atrasoIa));
    pedidosIa.push({ url: req.url, beta: req.headers["anthropic-beta"], chave: req.headers["x-api-key"] || String(req.headers.authorization || "").replace(/^Bearer /, ""), corpo });
    res.setHeader("Content-Type", "application/json");
    if (modo === "limite") { res.statusCode = 429; res.end(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "teste" } })); return; }
    if (modo === "chave") { res.statusCode = 401; res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "teste" } })); return; }
    if (modo === "invalido") { res.statusCode = 400; res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "teste" } })); return; }
    const recusa = modo === "recusa";
    res.end(JSON.stringify({ id: "msg_teste", type: "message", role: "assistant", model: corpo.model, stop_reason: recusa ? "refusal" : "end_turn", stop_sequence: null,
      content: recusa ? [] : [{ type: "text", text: modo === "formato" ? "não sei responder" : respostaDaIa(corpo) }], usage: { input_tokens: 2500, output_tokens: 900 } }));
  });
});
await new Promise((ok) => anthropicDeMentira.listen(0, "127.0.0.1", ok));

/* ---------- D1 e KV de mentira ---------- */
// ms: atraso de cada ida ao banco, para pedidos ao mesmo tempo se cruzarem como no D1 de verdade.
// antes: gancho chamado antes de cada ida ao banco, para pôr um pedido inteiro no meio de outro (ver noMeio, nos testes de corrida).
function d1(ms = 0) {
  const db = new DatabaseSync(":memory:");
  const limpa = (a) => a.map((v) => (v === undefined ? (() => { throw new Error("D1 não aceita undefined"); })() : typeof v === "boolean" ? (() => { throw new Error("D1 de teste: use 0 ou 1"); })() : v));
  const o = { db, ms, antes: null };
  const ida = async (sql, args) => { if (o.antes) await o.antes(sql, args); if (o.ms) await new Promise((ok) => setTimeout(ok, o.ms)); };
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Stmt(this.sql, limpa(a)); }
    async first(col) { await ida(this.sql, this.args); const r = db.prepare(this.sql).get(...this.args); return r ? (col ? r[col] : { ...r }) : null; }
    async all() { await ida(this.sql, this.args); return { success: true, results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })) }; }
    async run() { await ida(this.sql, this.args); const i = db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: Number(i.changes) } }; }
    noLote() {   // dentro do lote: a consulta devolve as linhas; a gravação, quantas linhas mudou
      if (/^\s*SELECT\b/i.test(this.sql)) return { success: true, results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })), meta: { changes: 0 } };
      const i = db.prepare(this.sql).run(...this.args);
      return { success: true, results: [], meta: { changes: Number(i.changes) } };
    }
  }
  o.prepare = (sql) => new Stmt(sql);
  // como no D1, o lote é uma transação só: ou tudo, ou nada, e nenhum outro pedido entra no meio
  o.batch = async (sts) => {
    await ida(sts.map((s) => s.sql).join("; "), []);
    db.exec("BEGIN");
    try { const out = sts.map((s) => s.noLote()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; }
  };
  return o;
}
// falhaDel: função que diz se esta exclusão falha (a cota de exclusões do dia do KV grátis acabou)
function kv() {
  const m = new Map();
  const o = {
    m, falhaDel: null,
    async get(k, op) { const v = m.get(k); if (!v) return null; const t = typeof op === "string" ? op : op && op.type; return t === "arrayBuffer" ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : new TextDecoder().decode(v); },
    async put(k, v) { m.set(k, new Uint8Array(v instanceof ArrayBuffer ? v : v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))); },
    async delete(k) { if (o.falhaDel && o.falhaDel(k)) throw new Error("KV de teste: a exclusão falhou"); m.delete(k); },
  };
  return o;
}

const base = `http://127.0.0.1:${anthropicDeMentira.address().port}`;
const env = { ANTHROPIC_API_KEY: "chave-de-teste", ANTHROPIC_BASE_URL: base, CODIGOS: "ana:codigo-teste-1, bruno:codigo-teste-2, codigo-sem-nome", CODIGO_ADMIN: "chefe:admin-teste-9",
  ORIGENS: "https://gstirma.github.io", ESFORCO: "medium", DB: d1(), FOTOS: kv() };
const imagem = "/9j/" + "A".repeat(2000);
const imagem2 = "/9j/" + "B".repeat(2400);

if (process.argv.includes("--serve")) {
  const docs = path.join(aqui, "..", "docs");
  /* como no servidor publicado: SEM_IA=1 tira a chave da IA */
  if (process.env.SEM_IA) env.ANTHROPIC_API_KEY = "";
  /* TETO_IA=<número> sobe o teto do dia da leitura automática, para repetir testes */
  if (process.env.TETO_IA) { env.IA_DIA_PESSOA = process.env.TETO_IA; env.IA_DIA_RESIDENTES = process.env.TETO_IA; env.IA_DIA_TOTAL = process.env.TETO_IA; }
  /* 0.30: MODELO=<pasta com info.json e o .onnx, a de ml/exporta_umero_regioes.py> põe o leitor do celular no ar, como tools/envia_modelo.py faz no servidor */
  if (process.env.MODELO) {
    const info = JSON.parse(fs.readFileSync(path.join(process.env.MODELO, "info.json"), "utf8")), dados = fs.readFileSync(path.join(process.env.MODELO, info.arquivo)), P = 20e6, n = Math.ceil(dados.length / P), txt = (s) => new TextEncoder().encode(s);
    env.MODELOS = kv(); delete info.resultados;
    for (let k = 0; k < n; k++) await env.MODELOS.put(`modelo/${info.nome}/parte${k + 1}`, new Uint8Array(dados.subarray(k * P, (k + 1) * P)));
    await env.MODELOS.put(`modelo/${info.nome}/info`, txt(JSON.stringify({ ...info, partes: n }))); await env.MODELOS.put("modelo/atual", txt(info.nome));
  }
  /* 0.32: TREINO=<pasta com imagens .jpg de base pública> põe casos de treino no ar, para testar a tela Treino no navegador */
  if (process.env.TREINO) {
    await worker.fetch(new Request("http://localhost/api/treino/lista", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo: "codigo-teste-1" }) }), env);   // cria as tabelas
    const fotos = fs.readdirSync(process.env.TREINO).filter((f) => /\.jpe?g$/i.test(f)).sort().slice(0, +process.env.TREINO_N || 45);
    for (const [k, f] of fotos.entries()) {
      const cod = "RBF-" + String(k + 1).padStart(4, "0");
      env.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado, vistas, pacote, restrito) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 0)").run(cod, "Base de teste", "", 640, 640, "treino/" + cod, new Date().toISOString());
      await env.FOTOS.put("treino/" + cod, new Uint8Array(fs.readFileSync(path.join(process.env.TREINO, f))));
    }
  }
  const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
  http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://" + (req.headers.host || "localhost:" + porta));
    if (u.pathname.startsWith("/api/")) {
      const partes = [];
      for await (const c of req) partes.push(c);
      const r = await worker.fetch(new Request(u.href, { method: req.method, headers: req.headers, body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(partes) }), env);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const arq = path.join(docs, path.normalize(decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname)).replace(/^([/\\])+/, ""));
    if (!arq.startsWith(docs) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); res.end("não encontrado"); return; }
    res.writeHead(200, { "Content-Type": tipos[path.extname(arq)] || "application/octet-stream" });
    fs.createReadStream(arq).pipe(res);
  }).listen(porta, "127.0.0.1", () => console.log("site e servidor de teste em http://localhost:" + porta + " (códigos: codigo-teste-1, admin-teste-9)"));
} else {
  let falhas = 0;
  const confere = (nome, ok, obtido) => { if (!ok) falhas++; console.log((ok ? "ok  " : "FAIL") + " " + nome + " -> " + obtido); };
  const pede = async (rota, corpo, extra = {}) => {
    const metodo = extra.metodo || (corpo === undefined ? "GET" : "POST");
    // extra.ip: a rede de onde o pedido vem (o cabeçalho que a Cloudflare põe); sem ele, todos vêm da mesma rede "local"
    const r = await worker.fetch(new Request("https://servidor" + rota, { method: metodo, headers: { "Content-Type": "application/json", Origin: extra.origem || "https://umero-proximal-rx.exemplo.workers.dev", ...(extra.ip ? { "CF-Connecting-IP": extra.ip } : {}) },
      body: metodo === "POST" ? JSON.stringify(corpo) : undefined }), extra.env || env);
    return { status: r.status, cors: r.headers.get("Access-Control-Allow-Origin"), json: r.status === 204 ? null : await r.json() };
  };
  const bom = { codigo: "codigo-teste-1", vista: "ap", etapa: 1, semIdentificacao: true, imagem };

  /* estado e entrada */
  let r = await pede("/api/estado");
  confere("estado: diz que tem IA e banco, sem pedir código", r.status === 200 && r.json.servico === "umero-proximal-rx" && r.json.ia === true && r.json.banco === true && typeof r.json.versao === "string", JSON.stringify(r.json));
  r = await pede("/api/entrar", { codigo: "codigo-teste-1" });
  confere("entrar: código de médico", r.status === 200 && r.json.nome === "ana" && r.json.admin === false, JSON.stringify(r.json));
  r = await pede("/api/entrar", { codigo: "admin-teste-9" });
  confere("entrar: código de administrador", r.json.nome === "chefe" && r.json.admin === true, JSON.stringify(r.json));
  r = await pede("/api/entrar", { codigo: "codigo-sem-nome" });
  confere("entrar: código sem nome ganha um nome que não revela o código", /^u-[0-9a-f]{8}$/.test(r.json.nome) && !r.json.nome.includes("codigo"), r.json.nome);
  r = await pede("/api/entrar", { codigo: "errado-123" });
  confere("entrar: código errado", r.status === 401 && r.json.erro === "codigo_invalido", r.json.erro);

  /* sugestão da IA */
  r = await pede("/api/sugestao", bom);
  const p0 = pedidosIa[0];
  confere("IA: pedido certo devolve a resposta em JSON", r.status === 200 && r.json.ok === true && r.json.resposta.fratura_umero_proximal === "sim" && r.json.uso.entrada === 2500, JSON.stringify(r.json).slice(0, 80));
  confere("IA: modelo, esforço e modelo substituto em caso de recusa", p0.corpo.model === "claude-opus-5-5" && p0.corpo.output_config.effort === "medium" && p0.corpo.fallbacks === "default" && String(p0.beta).includes("server-side-fallback-2026-07-01"), `${p0.corpo.model} | ${p0.beta}`);
  const blocos = p0.corpo.messages[0].content;
  confere("IA: a imagem vai antes da pergunta, que é montada no servidor", p0.url.startsWith("/v1/messages") && blocos[0].type === "image" && blocos[0].source.data === imagem && blocos[1].text.includes("umero_proximal") && p0.chave === "chave-de-teste", blocos.map((b) => b.type).join(" + "));
  r = await pede("/sugestao", { ...bom, etapa: 2, vista: "pf" });
  confere("IA: endereço antigo /sugestao e etapa 2 do perfil", r.json.ok && pedidosIa[1].corpo.messages[0].content[1].text.includes("- L1:"), "pergunta com L1");
  r = await pede("/api/sugestao", bom, { origem: "https://gstirma.github.io" });
  confere("o site do GitHub, listado em ORIGENS, recebe permissão do navegador", r.cors === "https://gstirma.github.io", String(r.cors));
  r = await pede("/api/sugestao", bom, { origem: "https://outro.site" });
  confere("outro site não recebe permissão do navegador", r.cors === null, String(r.cors));
  r = await pede("/api/sugestao", undefined, { metodo: "OPTIONS", origem: "https://gstirma.github.io" });
  confere("consulta prévia do navegador", r.status === 204 && r.cors === "https://gstirma.github.io", String(r.status));
  const antes = pedidosIa.length;
  r = await pede("/api/sugestao", { ...bom, codigo: "errado-123" });
  confere("IA: código errado é barrado antes de chamar a IA", r.status === 401 && pedidosIa.length === antes, r.json.erro);
  for (const [nome, corpo] of [["vista inválida", { ...bom, vista: "xx" }], ["etapa inválida", { ...bom, etapa: 3 }], ["imagem que não é JPEG", { ...bom, imagem: "AAAA" + "A".repeat(2000) }], ["imagem grande demais", { ...bom, imagem: "/9j/" + "A".repeat(4_000_001) }]]) {
    r = await pede("/api/sugestao", corpo);
    confere("IA: " + nome + " é recusada sem chamar a IA", r.status === 400 && r.json.erro === "pedido_invalido" && pedidosIa.length === antes, r.json.erro);
  }
  /* declaração de não identificação: sem ela, a foto do úmero proximal não chega à IA */
  for (const [nome, corpo] of [["sem a declaração (app antigo)", { codigo: bom.codigo, vista: "ap", etapa: 1, imagem }], ["com a declaração falsa", { ...bom, semIdentificacao: false }], ["com a declaração em texto", { ...bom, semIdentificacao: "true" }], ["na etapa 2, sem a declaração", { codigo: bom.codigo, vista: "pf", etapa: 2, imagem }]]) {
    r = await pede("/api/sugestao", corpo);
    confere("IA: pedido " + nome + " é recusado sem chamar a IA", r.status === 400 && r.json.ok === false && r.json.erro === "sem_declaracao" && typeof r.json.mensagem === "string" && r.json.mensagem.length > 20 && pedidosIa.length === antes, `${r.status} ${r.json.erro}`);
  }
  r = await pede("/sugestao", { codigo: bom.codigo, vista: "ap", etapa: 1, imagem });
  confere("IA: o endereço antigo /sugestao também exige a declaração", r.status === 400 && r.json.erro === "sem_declaracao" && pedidosIa.length === antes, `${r.status} ${r.json.erro}`);
  r = await pede("/api/sugestao", { ...bom, vista: "xx", semIdentificacao: undefined });
  confere("IA: sem a declaração, a recusa vem antes de olhar o resto do pedido", r.status === 400 && r.json.erro === "sem_declaracao" && pedidosIa.length === antes, r.json.erro);
  /* a triagem "Tem fratura?" virou app separado: pedido com tipo "triagem" é recusado com 400 sem chamar a IA */
  for (const [nome, corpo] of [["com região e idade", { regiao: "punho", idade: "adulto", imagem }], ["com a declaração e os campos do úmero", { vista: "ap", etapa: 1, semIdentificacao: true, imagem }]]) {
    r = await pede("/api/sugestao", { codigo: "codigo-teste-1", tipo: "triagem", ...corpo });
    confere("triagem (" + nome + ") é recusada com 400 sem chamar a IA", r.status === 400 && r.json.ok === false && r.json.erro === "pedido_invalido" && pedidosIa.length === antes, `${r.status} ${r.json.erro}`);
  }
  r = await pede("/api/sugestao", bom, { env: { ...env, ANTHROPIC_API_KEY: "" } });
  confere("IA: sem chave configurada, avisa que está indisponível", r.status === 503 && r.json.erro === "indisponivel", r.json.erro);
  for (const [m, status, erro] of [["limite", 429, "limite"], ["chave", 503, "chave"], ["recusa", 200, "recusado"], ["formato", 200, "formato"]]) {
    modo = m; r = await pede("/api/sugestao", bom);
    confere(`IA responde "${m}" -> o site recebe "${erro}"`, r.status === status && r.json.ok === false && r.json.erro === erro, `${r.status} ${r.json.erro}`);
  }
  modo = "ok";

  /* banco de casos */
  const caso = { id: "caso-ana-1", codigo: "AP-01", criado: "2026-11-30T10:00:00.000Z", alterado: "2026-11-30T10:00:00.000Z", conferido: false, nPontos: 11, nCaixas: 2, mini: "data:image/jpeg;base64,/9j/AAAA",
    dados: { app: "umero-proximal-rx", pontos: { H1: { x: 1, y: 2 } }, semIdentificacao: true } };
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso, imagens: { ap: imagem, pf: imagem2 } });
  confere("salvar: caso novo com AP e perfil", r.status === 200 && r.json.ok && r.json.vistas.join(",") === "ap,pf" && env.FOTOS.m.size === 2, JSON.stringify(r.json) + " | imagens no KV: " + env.FOTOS.m.size);
  r = await pede("/api/casos/listar", { codigo: "codigo-teste-1" });
  const c0 = r.json.casos[0];
  confere("listar: a dona vê o caso, sem imagens no resumo", r.json.casos.length === 1 && c0.id === "caso-ana-1" && c0.dono === "ana" && c0.nPontos === 11 && c0.conferido === false && c0.vistas.join(",") === "ap,pf" && c0.exportado === null && !("dados" in c0), JSON.stringify(c0).slice(0, 120));
  r = await pede("/api/casos/listar", { codigo: "codigo-teste-2" });
  confere("listar: outro médico não vê o caso da colega", r.json.casos.length === 0, String(r.json.casos.length));
  r = await pede("/api/casos/listar", { codigo: "admin-teste-9" });
  confere("listar: o administrador vê todos, com o nome de quem salvou", r.json.casos.length === 1 && r.json.casos[0].dono === "ana", r.json.casos.map((x) => x.dono).join(","));
  r = await pede("/api/casos/abrir", { codigo: "codigo-teste-1", id: "caso-ana-1" });
  confere("abrir: devolve os dados e as imagens iguais às enviadas", r.status === 200 && r.json.caso.dados.pontos.H1.x === 1 && r.json.imagens.ap === imagem && r.json.imagens.pf === imagem2 && !r.json.imagens.ax, Object.keys(r.json.imagens).join(","));
  r = await pede("/api/casos/abrir", { codigo: "codigo-teste-2", id: "caso-ana-1" });
  confere("abrir: outro médico não abre o caso da colega", r.status === 404 && r.json.erro === "nao_encontrado", r.json.erro);
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-2", caso: { ...caso, codigo: "invasao" }, imagens: {} });
  confere("salvar: outro médico não sobrescreve o caso da colega", r.status === 403 && r.json.erro === "proibido", r.json.erro);
  const chaveAntiga = [...env.FOTOS.m.keys()].find((k) => k.includes("/ap/"));
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, conferido: true, alterado: "2026-11-30T11:00:00.000Z", mini: null }, imagens: { ap: imagem2 } });
  const chaveNova = [...env.FOTOS.m.keys()].find((k) => k.includes("/ap/"));
  r = await pede("/api/casos/abrir", { codigo: "codigo-teste-1", id: "caso-ana-1" });
  confere("salvar de novo: troca só o AP, apaga a imagem antiga e guarda o conferido", env.FOTOS.m.size === 2 && chaveNova !== chaveAntiga && !env.FOTOS.m.has(chaveAntiga) && r.json.imagens.ap === imagem2 && r.json.caso.conferido === true && r.json.caso.mini === caso.mini, `KV ${env.FOTOS.m.size} | conferido ${r.json.caso.conferido}`);
  { /* 0.22: o banco exige a declaração de não identificação dentro dos dados do caso */
    const kv0 = env.FOTOS.m.size;
    for (const [nome, dados] of [["sem a declaração", { app: "umero-proximal-rx", pontos: {} }], ["com a declaração falsa", { ...caso.dados, semIdentificacao: false }], ["com a declaração em texto", { ...caso.dados, semIdentificacao: "true" }]]) {
      r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, id: "caso-sem-declaracao", dados }, imagens: { ap: imagem } });
      confere("salvar: caso " + nome + " é recusado, sem gravar imagem", r.status === 400 && r.json.erro === "sem_declaracao" && typeof r.json.mensagem === "string" && env.FOTOS.m.size === kv0, r.status + " " + r.json.erro);
    }
    r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, dados: { app: "umero-proximal-rx" } }, imagens: {} });
    confere("salvar: caso já gravado também não é sobrescrito sem a declaração", r.status === 400 && r.json.erro === "sem_declaracao", r.status + " " + r.json.erro);
  }
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, id: "caso-sem-imagem" }, imagens: {} });
  confere("salvar: caso novo sem imagem é recusado", r.status === 400 && r.json.erro === "sem_imagem", r.json.erro);
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, id: "../x" }, imagens: { ap: imagem } });
  confere("salvar: identificador estranho é recusado", r.status === 400, r.json.erro);
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, dados: { lixo: "x".repeat(1_000_001) } }, imagens: {} });
  confere("salvar: dados grandes demais são recusados", r.status === 413, r.json.erro);
  /* 0.21 (WP4): o salvar confere a imagem sem expressão regular sobre ela inteira, e o app manda uma imagem por pedido */
  {
    const fonte = fs.readFileSync(path.join(aqui, "src", "worker.js"), "utf8"), corpoSalvar = fonte.slice(fonte.indexOf("async function salvar("), fonte.indexOf("async function listar("));
    confere("salvar: não passa expressão regular pela imagem inteira (confere o começo e deixa o decodificador recusar)", !/imagemValida|RE_JPEG64/.test(corpoSalvar) && corpoSalvar.includes("jpegDoPedido(") && /b\.startsWith\("\/9j\/"\)/.test(fonte), "jpegDoPedido");
    const antesKv = env.FOTOS.m.size, novo = { ...caso, id: "caso-ana-2", codigo: "AP-02" };
    const linhas = () => env.DB.db.prepare("SELECT COUNT(*) AS n FROM casos WHERE id = 'caso-ana-2'").get().n;
    r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ap: imagem.slice(0, 2000) + "*" + imagem.slice(2001) } });
    confere("salvar: caractere inválido no meio da imagem é recusado, sem gravar nada", r.status === 400 && r.json.erro === "pedido_invalido" && env.FOTOS.m.size === antesKv && linhas() === 0, r.status + " " + r.json.erro);
    r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ap: imagem, pf: "AAAA" + imagem.slice(4) } });
    confere("salvar: imagem que não começa como JPEG é recusada, e a outra imagem do pedido também não é gravada", r.status === 400 && env.FOTOS.m.size === antesKv && linhas() === 0, r.status + " " + r.json.erro);
    r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ap: imagem } });
    const r2 = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { pf: imagem2 } });
    let ab = await pede("/api/casos/abrir", { codigo: "codigo-teste-1", id: "caso-ana-2" });
    confere("salvar: uma imagem por pedido (AP, depois perfil) dá o mesmo caso, com as duas imagens iguais às enviadas", r.status === 200 && r.json.vistas.join(",") === "ap" && r2.status === 200 && r2.json.vistas.join(",") === "ap,pf" && linhas() === 1 && ab.json.imagens.ap === imagem && ab.json.imagens.pf === imagem2 && env.FOTOS.m.size === antesKv + 2, r.json.vistas + " | " + r2.json.vistas);
    r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ap: imagem, pf: imagem2 } });
    confere("salvar: o mesmo caso enviado de novo (fila do aparelho) não duplica: uma linha só e as mesmas duas imagens", r.status === 200 && linhas() === 1 && env.FOTOS.m.size === antesKv + 2, linhas() + " linha, " + (env.FOTOS.m.size - antesKv) + " imagens");
    // sem o decodificador nativo novo (Uint8Array.fromBase64 / toBase64), o caminho antigo dá o mesmo resultado
    const f1 = Uint8Array.fromBase64, f2 = Uint8Array.prototype.toBase64;
    try {
      Uint8Array.fromBase64 = undefined; Uint8Array.prototype.toBase64 = undefined;
      r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ax: imagem2 } });
      ab = await pede("/api/casos/abrir", { codigo: "codigo-teste-1", id: "caso-ana-2" });
      const ruim = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: novo, imagens: { ax: imagem.slice(0, 2000) + "*" + imagem.slice(2001) } });
      confere("salvar e abrir sem o decodificador nativo novo: imagem igual na ida e na volta, e caractere inválido recusado", r.status === 200 && ab.json.imagens.ax === imagem2 && ab.json.imagens.ap === imagem && ruim.status === 400, r.status + " " + ruim.status);
    } finally { Uint8Array.fromBase64 = f1; Uint8Array.prototype.toBase64 = f2; }
    ab = await pede("/api/casos/abrir", { codigo: "codigo-teste-1", id: "caso-ana-2" });
    confere("abrir com o decodificador nativo: as três imagens voltam iguais às enviadas", ab.json.imagens.ap === imagem && ab.json.imagens.pf === imagem2 && ab.json.imagens.ax === imagem2, Object.keys(ab.json.imagens).join(","));
    await pede("/api/casos/apagar", { codigo: "codigo-teste-1", id: "caso-ana-2" });
    confere("apagar o caso de teste: nenhuma imagem fica para trás", env.FOTOS.m.size === antesKv && linhas() === 0, String(env.FOTOS.m.size - antesKv));
  }
  r = await pede("/api/casos/marcar", { codigo: "codigo-teste-2", ids: ["caso-ana-1"], quando: "2026-11-30T12:00:00.000Z" });
  let l = await pede("/api/casos/listar", { codigo: "admin-teste-9" });
  confere("marcar: outro médico não marca o caso da colega", l.json.casos[0].exportado === null, String(l.json.casos[0].exportado));
  r = await pede("/api/casos/marcar", { codigo: "admin-teste-9", ids: ["caso-ana-1", "../y"], quando: "2026-11-30T12:00:00.000Z" });
  l = await pede("/api/casos/listar", { codigo: "codigo-teste-1" });
  confere("marcar: o administrador marca o caso como exportado", r.json.marcados === 1 && l.json.casos[0].exportado === "2026-11-30T12:00:00.000Z", String(l.json.casos[0].exportado));
  r = await pede("/api/casos/apagar", { codigo: "codigo-teste-2", id: "caso-ana-1" });
  confere("apagar: outro médico não apaga o caso da colega", r.status === 404 && env.FOTOS.m.size === 2, r.json.erro);
  r = await pede("/api/casos/apagar", { codigo: "codigo-teste-1", id: "caso-ana-1" });
  l = await pede("/api/casos/listar", { codigo: "admin-teste-9" });
  confere("apagar: a dona apaga o caso e as imagens", r.json.ok && l.json.casos.length === 0 && env.FOTOS.m.size === 0, `casos ${l.json.casos.length} | KV ${env.FOTOS.m.size}`);
  r = await pede("/api/casos/listar", { codigo: "errado-123" });
  confere("banco: sem código válido não lista nada", r.status === 401, r.json.erro);
  r = await pede("/api/casos/listar", { codigo: "codigo-teste-1" }, { env: { ...env, DB: undefined } });
  confere("banco: sem D1 ligado, avisa que está indisponível", r.status === 503 && r.json.erro === "indisponivel", r.json.erro);
  r = await pede("/api/casos/listar", { codigo: "codigo-teste-1" }, { env: { ...env, CODIGOS: "", CODIGO_ADMIN: "" } });
  confere("sem nenhum código configurado, nada funciona", r.status === 503, r.json.erro);

  /* casos de treino: os mesmos casos para todos, uma resposta por leitor */
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" });
  confere("treino: sem casos carregados, lista vazia", r.status === 200 && r.json.ok && r.json.casos.length === 0 && r.json.leitor === "ana", JSON.stringify(r.json));
  for (const [cod, img] of [["RBF-0001", imagem], ["RBF-0002", imagem2]]) {
    env.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado) VALUES (?, ?, ?, ?, ?, ?, ?)").run(cod, "Base de teste", cod === "RBF-0002" ? "orientação incerta" : "", 640, 800, "treino/" + cod, "2026-11-30");
    await env.FOTOS.put("treino/" + cod, Buffer.from(img, "base64"));
  }
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" });
  confere("treino: lista os casos, sem imagem e sem resposta ainda", r.json.casos.length === 2 && r.json.casos.find((c) => c.codigo === "RBF-0002").obs === "orientação incerta" && r.json.casos.find((c) => c.codigo === "RBF-0001").obs === "" && r.json.respostas.length === 0 && !JSON.stringify(r.json).includes("/9j/"), [...r.json.casos.map((c) => c.codigo)].sort().join(","));   // a ordem agora é sorteada por leitor (teste mais abaixo): o caso é achado pelo código
  r = await pede("/api/treino/imagem", { codigo: "codigo-teste-2", caso: "RBF-0002" });
  confere("treino: imagem do caso volta igual", r.status === 200 && r.json.imagem === imagem2, r.json.imagem && r.json.imagem.slice(0, 8));
  r = await pede("/api/treino/imagem", { codigo: "codigo-teste-2", caso: "../x" });
  const r2 = await pede("/api/treino/imagem", { codigo: "codigo-teste-2", caso: "RBF-0099" });
  confere("treino: caso inválido ou inexistente", r.status === 400 && r2.status === 404, r.json.erro + " | " + r2.json.erro);
  r = await pede("/api/treino/imagem", { codigo: "errado-123", caso: "RBF-0001" });
  confere("treino: sem código não vê imagem", r.status === 401, r.json.erro);
  const leituraA = { fratura: "sim", partes: "3", tracos: ["cc", "tm", "zz"], lux: "nao" };
  r = await pede("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0001", leitura: leituraA, conferido: true });
  const rb = await pede("/api/treino/responder", { codigo: "codigo-teste-2", caso: "RBF-0001", leitura: { fratura: "sim", partes: "4", tracos: ["cc", "tm", "tme"], lux: "anterior" }, conferido: true });
  confere("treino: duas leitoras respondem o mesmo caso", r.json.ok && rb.json.ok, JSON.stringify(r.json));
  r = await pede("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0002", leitura: { fratura: "sim", partes: "2" }, conferido: true });
  confere("treino: resposta incompleta não vale como conferida", r.status === 400 && r.json.erro === "incompleto", r.json.erro);
  r = await pede("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0099", leitura: leituraA, conferido: true });
  confere("treino: caso que não existe", r.status === 404, r.json.erro);
  r = await pede("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0001", leitura: { ...leituraA, partes: "2" }, conferido: true });
  const la = await pede("/api/treino/lista", { codigo: "codigo-teste-1" });
  confere("treino: responder de novo troca a resposta; cada um vê só a sua", la.json.respostas.length === 1 && la.json.respostas[0].leitura.partes === "2" && la.json.respostas[0].leitura.tracos.join(",") === "cc,tm", JSON.stringify(la.json.respostas));
  r = await pede("/api/treino/respostas", { codigo: "codigo-teste-2" });
  const radm = await pede("/api/treino/respostas", { codigo: "admin-teste-9" });
  confere("treino: leitor baixa só as suas; administrador baixa todas, no formato da tela Treino", r.json.itens.length === 1 && r.json.itens[0].leitor === "bruno" && radm.json.tipo === "treino" && radm.json.app === "umero-proximal-rx" && radm.json.itens.length === 2 && radm.json.itens.map((i) => i.leitor).join(",") === "ana,bruno" && radm.json.itens[0].base === "Base de teste", radm.json.itens.map((i) => i.codigo + ":" + i.leitor + ":" + i.leitura.partes).join(" "));
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" }, { env: { ...env, FOTOS: undefined } });
  confere("treino: sem KV ligado, avisa que está indisponível", r.status === 503, r.json.erro);

  /* casos restritos ao administrador (MURA) com várias imagens num pacote só */
  const empacota = (b64s) => {
    const bs = b64s.map((s) => Buffer.from(s, "base64"));
    const cab = Buffer.alloc(6 + 4 * bs.length);
    cab.write("UPRX", 0, "ascii"); cab.writeUInt16LE(bs.length, 4);
    bs.forEach((b, i) => cab.writeUInt32LE(b.length, 6 + 4 * i));
    return Buffer.concat([cab, ...bs]);
  };
  env.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado, vistas, pacote, restrito) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run("MUR-0001", "MURA", "ombro", 0, 0, "treino/MUR-0001", "2026-11-30", 2, 1, 1);
  await env.FOTOS.put("treino/MUR-0001", empacota([imagem, imagem2]));
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" });
  const radmL = await pede("/api/treino/lista", { codigo: "admin-teste-9" });
  const mur = (radmL.json.casos || []).find((c) => c.codigo === "MUR-0001");
  confere("restrito: o leitor não vê o caso; o administrador vê, com 2 imagens", !r.json.casos.some((c) => c.codigo === "MUR-0001") && mur && mur.vistas === 2 && r.json.casos.every((c) => c.vistas === 1), JSON.stringify(mur));
  r = await pede("/api/treino/imagem", { codigo: "codigo-teste-1", caso: "MUR-0001" });
  const r1 = await pede("/api/treino/imagem", { codigo: "admin-teste-9", caso: "MUR-0001", vista: 1 });
  const r0 = await pede("/api/treino/imagem", { codigo: "admin-teste-9", caso: "MUR-0001" });
  const r3 = await pede("/api/treino/imagem", { codigo: "admin-teste-9", caso: "MUR-0001", vista: 2 });
  const rx = await pede("/api/treino/imagem", { codigo: "admin-teste-9", caso: "MUR-0001", vista: "1" });
  confere("restrito: imagem negada ao leitor; o administrador recebe cada imagem do pacote", r.status === 404 && r0.json.imagem === imagem && r1.json.imagem === imagem2 && r1.json.vistas === 2 && r3.status === 404 && rx.status === 400, [r.status, r3.status, rx.status].join(","));
  r = await pede("/api/treino/responder", { codigo: "codigo-teste-1", caso: "MUR-0001", leitura: leituraA, conferido: true });
  const ra = await pede("/api/treino/responder", { codigo: "admin-teste-9", caso: "MUR-0001", leitura: leituraA, conferido: true });
  confere("restrito: só o administrador responde", r.status === 404 && ra.json.ok === true, r.status + " | " + JSON.stringify(ra.json));
  /* 0.30: o leitor que roda no celular sai daqui em partes, por GET e sem código; sem a ligação MODELOS, 404 */
  {
    const envM = { ...env, MODELOS: kv() }, arq = Uint8Array.from({ length: 5000 }, (_, i) => i % 251), txt = (s) => new TextEncoder().encode(s);
    const cru = async (rota, e = envM, metodo = "GET", origem = "https://gstirma.github.io") => { const x = await worker.fetch(new Request("https://servidor" + rota, { method: metodo, headers: { Origin: origem } }), e); return { status: x.status, tipo: x.headers.get("Content-Type"), de: x.headers.get("X-De"), cors: x.headers.get("Access-Control-Allow-Origin"), bytes: new Uint8Array(await x.arrayBuffer()) }; };
    const js = (x) => JSON.parse(new TextDecoder().decode(x.bytes));
    const vazio = await cru("/api/modelo/info"), semLig = await cru("/api/modelo/info", env);
    await envM.MODELOS.put("modelo/atual", txt("umero_v1")); await envM.MODELOS.put("modelo/umero_v1/info", txt(JSON.stringify({ partes: 2, bytes: 5000 })));
    await envM.MODELOS.put("modelo/umero_v1/parte1", arq.slice(0, 3000)); await envM.MODELOS.put("modelo/umero_v1/parte2", arq.slice(3000));
    const inf = await cru("/api/modelo/info"), e1 = await pede("/api/estado", undefined, { env: envM }), e0 = await pede("/api/estado");
    confere("modelo: o estado diz se há leitor; a informação sai sem código; sem modelo ou sem a ligação, 404",
      vazio.status === 404 && semLig.status === 404 && inf.status === 200 && js(inf).nome === "umero_v1" && js(inf).info.partes === 2 && e1.json.modelo === true && e0.json.modelo === false && inf.cors === "https://gstirma.github.io", [vazio.status, semLig.status, inf.status].join(","));
    const p1 = await cru("/api/modelo/parte?nome=umero_v1&n=1"), p2 = await cru("/api/modelo/parte?nome=umero_v1&n=2&de=500");
    confere("modelo: as partes saem inteiras e continuam de onde pararam", p1.status === 200 && p1.bytes.length === 3000 && p1.de === "0" && p2.bytes.length === 1500 && p2.de === "500" && p2.bytes[0] === arq[3500] && p2.tipo === "application/octet-stream", p1.bytes.length + "+" + p2.bytes.length);
    const ruins = [];
    for (const q of ["nome=umero_v1&n=3", "nome=umero_v1&n=0", "nome=umero_v1&n=1.5", "nome=../atual&n=1", "nome=umero_v1&n=1&de=9999", "nome=umero_v1&n=1&de=-1", "n=1", "nome=umero_v1"]) ruins.push((await cru("/api/modelo/parte?" + q)).status);
    ruins.push((await cru("/api/modelo/outra")).status, (await cru("/api/modelo/parte?nome=umero_v1&n=1", envM, "POST")).status);
    confere("modelo: pedido torto ou por POST dá 404, e nada fora de modelo/ sai", ruins.every((s) => s === 404), ruins.join(","));
  }
  // banco criado antes das colunas novas: elas são acrescentadas sozinhas
  const envVelho = { ...env, DB: d1(), FOTOS: kv() };
  envVelho.DB.db.exec("CREATE TABLE treino_casos (codigo TEXT PRIMARY KEY, base TEXT, obs TEXT, largura INTEGER, altura INTEGER, chave TEXT NOT NULL, criado TEXT)");
  envVelho.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado) VALUES ('RBF-0001', 'b', '', 1, 1, 'treino/RBF-0001', 'x')").run();
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" }, { env: envVelho });
  confere("banco antigo: colunas novas acrescentadas, caso antigo continua visível", r.json.ok && r.json.casos.length === 1 && r.json.casos[0].vistas === 1, JSON.stringify(r.json.casos));

  /* 0.21 (WP5): formulário novo (esquema 2), ordem sorteada por leitor, lote cego e histórico de respostas, sem mudar as tabelas */
  {
    const envT = { ...env, DB: d1(), FOTOS: kv() };
    const t = (rota, corpo) => pede(rota, corpo, { env: envT });
    await t("/api/treino/lista", { codigo: "codigo-teste-1" });   // cria as tabelas
    const ins = envT.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado, vistas, pacote, restrito) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    for (let i = 1; i <= 60; i++) ins.run("RBF-" + String(i).padStart(4, "0"), "Base de teste", i <= 30 ? "classe da base: normal" : "classe da base: 2 partes", 1, 1, "treino/x", "2026-12-06", 1, 0, 0);
    for (let i = 1; i <= 5; i++) ins.run("MUR-" + String(i).padStart(4, "0"), "MURA validação", "[cego] MURA, exame de ombro marcado como anormal por Stanford; nota 0,93", 1, 1, "treino/y", "2026-12-06", 1, 0, 0);
    const lA = await t("/api/treino/lista", { codigo: "codigo-teste-1" }), lA2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" }), lB = await t("/api/treino/lista", { codigo: "codigo-teste-2" });
    const oA = lA.json.casos.map((c) => c.codigo), oB = lB.json.casos.map((c) => c.codigo), rbfA = oA.filter((c) => c.startsWith("RBF"));
    const normaisNoComeco = rbfA.slice(0, 30).filter((c) => +c.slice(4) <= 30).length;
    confere("treino 0.21: a lista vem em ordem sorteada, não na ordem dos códigos", oA.length === 65 && rbfA.join() !== [...rbfA].sort().join() && normaisNoComeco > 6 && normaisNoComeco < 24, normaisNoComeco + " dos 30 primeiros códigos nas 30 primeiras posições");
    confere("treino 0.21: a ordem é estável para o leitor e diferente para outro leitor; cada base na sua fila", oA.join() === lA2.json.casos.map((c) => c.codigo).join() && oA.join() !== oB.join() && [...oA].sort().join() === [...oB].sort().join() && oA.slice(0, 5).every((c) => c.startsWith("MUR")), oA.slice(5, 9).join(",") + " | " + oB.slice(5, 9).join(","));
    const cegos = lA.json.casos.filter((c) => c.codigo.startsWith("MUR")), comuns = lA.json.casos.filter((c) => c.codigo.startsWith("RBF"));
    confere("treino 0.21: lote cego não manda a observação nem a base; o lote comum continua mandando", cegos.length === 5 && cegos.every((c) => c.cego === true && c.obs === "" && c.base === "") && !JSON.stringify(lA.json).includes("Stanford") && comuns.every((c) => c.cego === false && c.base === "Base de teste" && c.obs.startsWith("classe da base")), JSON.stringify(cegos[0]));

    const nova = { esquema: 2, motivo: null, fratura: "sim", tracos: ["tm"], cominuicao: true, partes: null, lux: "nao_avaliavel", sintese: false, antiga: true, foraUP: false, incid: ["ap"], rodada: 1, segundos: 33 };
    let x = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0001", leitura: nova, conferido: true });
    let la2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" });
    let r1 = la2.json.respostas.find((q) => q.caso === "RBF-0001");
    confere("treino 0.21: resposta do esquema 2 vale sem Neer, com luxação não avaliável e os campos novos", x.status === 200 && x.json.ok && r1 && r1.leitura.esquema === 2 && r1.leitura.partes === null && r1.leitura.lux === "nao_avaliavel" && r1.leitura.cominuicao === true && r1.leitura.antiga === true && r1.leitura.segundos === 33 && r1.leitura.incid[0] === "ap" && r1.historico.length === 0, JSON.stringify(r1 && r1.leitura));
    x = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0002", leitura: { esquema: 2, fratura: "sim", tracos: ["cc"] }, conferido: true });
    const x2 = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0002", leitura: { esquema: 2, motivo: "ilegivel" }, conferido: true });
    const x3 = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0003", leitura: { esquema: 2, fratura: "duvida", lux: "nao" }, conferido: true });
    confere("treino 0.21: esquema 2 incompleto (sem luxação) não vale; motivo que exclui e fratura em dúvida valem", x.status === 400 && x.json.erro === "incompleto" && x2.json.ok === true && x3.json.ok === true, x.status + " | " + JSON.stringify(x2.json));
    // releitura: a resposta nova não apaga a antiga
    x = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0001", leitura: { ...nova, tracos: ["tm", "cc"], rodada: 2, segundos: 20 }, conferido: true });
    la2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" });
    r1 = la2.json.respostas.find((q) => q.caso === "RBF-0001");
    confere("treino 0.21: a releitura fica valendo e a primeira resposta continua guardada", x.json.ok && x.json.anteriores === 1 && r1.leitura.rodada === 2 && r1.leitura.tracos.join() === "cc,tm" && r1.historico.length === 1 && r1.historico[0].leitura.rodada === 1 && r1.historico[0].leitura.tracos.join() === "tm" && typeof r1.historico[0].alterado === "string", JSON.stringify(r1.historico));
    x = await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0001", leitura: { ...nova, tracos: ["tm", "cc"], rodada: 2, segundos: 55 }, conferido: true });
    la2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" });
    r1 = la2.json.respostas.find((q) => q.caso === "RBF-0001");
    confere("treino 0.21: salvar de novo a mesma resposta não enche o histórico", x.json.anteriores === 1 && r1.historico.length === 1 && r1.leitura.segundos === 55, r1.historico.length);
    // resposta do formulário antigo (esquema 1) continua valendo e legível; ao ser relida no formulário novo, fica no histórico
    x = await t("/api/treino/responder", { codigo: "codigo-teste-2", caso: "RBF-0001", leitura: { fratura: "sim", partes: "3", tracos: ["cc"], lux: "nao" }, conferido: true });
    let lb2 = await t("/api/treino/lista", { codigo: "codigo-teste-2" });
    const velha = lb2.json.respostas[0];
    await t("/api/treino/responder", { codigo: "codigo-teste-2", caso: "RBF-0001", leitura: { ...nova, segundos: 9 }, conferido: true });
    lb2 = await t("/api/treino/lista", { codigo: "codigo-teste-2" });
    confere("treino 0.21: resposta do esquema 1 continua aceita e legível, e não se perde ao ser refeita no esquema 2", x.json.ok && velha.leitura.esquema === 1 && velha.leitura.partes === "3" && lb2.json.respostas[0].leitura.esquema === 2 && lb2.json.respostas[0].historico.length === 1 && lb2.json.respostas[0].historico[0].leitura.esquema === 1 && lb2.json.respostas[0].historico[0].leitura.partes === "3", JSON.stringify(lb2.json.respostas[0].historico));
    const adm = await t("/api/treino/respostas", { codigo: "admin-teste-9" });
    const ia = adm.json.itens.find((i) => i.codigo === "RBF-0001" && i.leitor === "ana");
    confere("treino 0.21: a exportação do administrador leva o esquema e as respostas anteriores de cada leitor", ia && ia.leitura.esquema === 2 && ia.historico.length === 1 && adm.json.itens.filter((i) => i.codigo === "RBF-0001").length === 2 && !("historico" in ia.leitura), JSON.stringify(ia && ia.historico));
    const colsR = envT.DB.db.prepare("PRAGMA table_info(treino_respostas)").all().map((c) => c.name).join(), colsC = envT.DB.db.prepare("PRAGMA table_info(treino_casos)").all().map((c) => c.name).join();
    const bruto = JSON.parse(envT.DB.db.prepare("SELECT leitura FROM treino_respostas WHERE caso = 'RBF-0001' AND leitor = 'ana'").get().leitura);
    confere("treino 0.21: as tabelas não mudam; esquema e histórico vão dentro da coluna leitura", colsR === "caso,leitor,leitura,conferido,alterado" && colsC === "codigo,base,obs,largura,altura,chave,criado,vistas,pacote,restrito" && bruto.esquema === 2 && Array.isArray(bruto.historico) && bruto.historico.length === 1, colsR);
    // linha gravada pelo servidor antigo (sem esquema, sem histórico) continua legível e ganha histórico ao ser trocada
    envT.DB.db.prepare("INSERT INTO treino_respostas (caso, leitor, leitura, conferido, alterado) VALUES ('RBF-0010', 'ana', ?, 1, '2026-11-30T10:00:00Z')").run(JSON.stringify({ fratura: "nao", partes: null, tracos: [], lux: "nao", descartar: false }));
    la2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" });
    const antiga = la2.json.respostas.find((q) => q.caso === "RBF-0010");
    await t("/api/treino/responder", { codigo: "codigo-teste-1", caso: "RBF-0010", leitura: { esquema: 2, fratura: "nao", lux: "nao_avaliavel" }, conferido: true });
    la2 = await t("/api/treino/lista", { codigo: "codigo-teste-1" });
    const trocada = la2.json.respostas.find((q) => q.caso === "RBF-0010");
    confere("treino 0.21: linha do banco gravada antes da 0.21 abre como esquema 1 e vai para o histórico quando é trocada", antiga.leitura.esquema === 1 && antiga.leitura.fratura === "nao" && antiga.conferido === true && antiga.historico.length === 0 && trocada.leitura.esquema === 2 && trocada.historico.length === 1 && trocada.historico[0].alterado === "2026-11-30T10:00:00Z" && trocada.historico[0].leitura.lux === "nao", JSON.stringify(trocada.historico));
  }
  { /* 0.32: o treino dos residentes: o responsável cria o código, o residente entra uma vez com ele, e o que ele responde fica no nome dele */
    const envT = { ...env, DB: d1(), FOTOS: kv() };
    const t = (rota, corpo) => pede(rota, corpo, { env: envT }), A = { codigo: "admin-teste-9" };
    const entra = async (nome) => (await t("/api/residente/entrar", { nome, senha: "segredo-1", criar: true, ano: "R2" })).json;
    const ra = await entra("Rita Alves"), rb = await entra("Davi Costa"), rc = await entra("Lia Prado");
    const ins = envT.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado, vistas, pacote, restrito) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    for (let i = 1; i <= 45; i++) ins.run("RBF-" + String(i).padStart(4, "0"), "Base de teste", "classe da base: 2 partes", 1, 1, "treino/RBF-" + String(i).padStart(4, "0"), "2026-12-06", 1, 0, 0);
    ins.run("MUR-0001", "MURA", "ombro", 0, 0, "treino/MUR-0001", "2026-12-06", 1, 0, 1);
    for (const c of ["RBF-0001", "MUR-0001"]) await envT.FOTOS.put("treino/" + c, Buffer.from(imagem, "base64"));
    let x = await t("/api/treino/lista", { token: ra.token }), y = await t("/api/treino/imagem", { token: ra.token, caso: "RBF-0001" }), z = await t("/api/treino/responder", { token: ra.token, caso: "RBF-0001", leitura: { esquema: 2, fratura: "nao", lux: "nao" }, conferido: true });
    confere("treino 0.32: residente sem o código não vê a lista, nem a imagem, nem responde", [x, y, z].every((q) => q.status === 403 && q.json.erro === "sem_treino"), [x.status, y.status, z.status].join());
    x = await t("/api/painel/treino", A); y = await t("/api/treino/liberar", { token: ra.token, codigo_treino: "AAAA-AAAA" });
    confere("treino 0.32: sem código criado, o painel diz que não há e nenhum código abre", x.json.ok && x.json.codigo === null && x.json.casos === 45 && x.json.acessos.length === 0 && y.status === 403 && y.json.erro === "codigo_treino", JSON.stringify(x.json));
    const novo = await t("/api/painel/treino_codigo", { ...A, acao: "novo" }), cod = novo.json.codigo;
    confere("treino 0.32: o responsável cria o código, no formato XXXX-XXXX, e pode vê-lo de novo", /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cod) && (await t("/api/painel/treino", A)).json.codigo === cod, "código com " + String(cod).length + " sinais");
    const semAdm = [];
    for (const [rota, extra] of [["treino", {}], ["treino_codigo", { acao: "novo" }], ["treino_acesso", { residente: 1, ativo: true }]]) for (const q of [{ codigo: "codigo-teste-1" }, { token: ra.token }]) semAdm.push((await t("/api/painel/" + rota, { ...q, ...extra })).status);
    confere("treino 0.32: só o código de administrador cria, vê ou fecha o treino", semAdm.every((s) => s === 403 || s === 404), semAdm.join());
    x = await t("/api/treino/liberar", { token: ra.token, codigo_treino: cod.toLowerCase().replace("-", " ") }); y = await t("/api/treino/liberar", { token: rb.token, codigo_treino: cod });
    const la = await t("/api/treino/lista", { token: ra.token }), lb = await t("/api/treino/lista", { token: rb.token }), txt = JSON.stringify(la.json);
    confere("treino 0.32: com o código o residente entra uma vez e vê os casos às cegas (sem base, sem observação, sem os restritos)", x.json.ok && y.json.ok && la.json.casos.length === 45 && la.json.residente === true && !/Base de teste|classe da base|MUR-/.test(txt) && la.json.casos.every((c) => c.cego === true), la.json.casos.length);
    const bl = (l, k) => l.json.casos.slice(20 * k, 20 * k + 20).map((c) => c.codigo), so = (l) => [...l].sort().join();
    confere("treino 0.32: os blocos de 20 são os mesmos para todos, em ordem própria de cada um", la.json.bloco === 20 && [0, 1, 2].every((k) => so(bl(la, k)) === so(bl(lb, k))) && bl(la, 0).join() !== bl(lb, 0).join() && bl(la, 0).join() !== so(bl(la, 0)), "3 blocos");
    x = await t("/api/treino/imagem", { token: ra.token, caso: "RBF-0001" }); y = await t("/api/treino/imagem", { token: ra.token, caso: "MUR-0001" }); z = await t("/api/treino/responder", { token: ra.token, caso: "MUR-0001", leitura: { esquema: 2, fratura: "nao", lux: "nao" }, conferido: true });
    confere("treino 0.32: a imagem abre; o caso restrito não existe para o residente", x.status === 200 && x.json.imagem === imagem && y.status === 404 && z.status === 404, [x.status, y.status, z.status].join());
    const resp = (tok, caso, l) => t("/api/treino/responder", { token: tok, caso, leitura: { esquema: 2, ...l }, conferido: true });
    x = await resp(ra.token, "RBF-0001", { fratura: "sim", lux: "nao" }); y = await resp(ra.token, "RBF-0001", { fratura: "sim", tracos: ["cc"], lux: "nao" });
    confere("treino 0.32: para o residente, onde e quantas partes são pedidos", x.status === 400 && y.status === 400 && x.json.erro === "incompleto", x.json.erro);
    x = await resp(ra.token, "RBF-0001", { fratura: "sim", ondeNaoSabe: true, partesNaoSabe: true, lux: "nao_avaliavel" }); y = await resp(ra.token, "RBF-0002", { fratura: "sim", tracos: ["cc", "tm"], partes: "3", lux: "nao" }); z = await resp(rb.token, "RBF-0002", { fratura: "sim", tracos: ["cc"], partes: "2", lux: "nao" });
    confere("treino 0.32: \"Não sei\" é resposta e fica gravado", x.json.ok && y.json.ok && z.json.ok && (await t("/api/treino/lista", { token: ra.token })).json.respostas.find((q) => q.caso === "RBF-0001").leitura.ondeNaoSabe === true, "gravado");
    await t("/api/treino/responder", { ...A, caso: "RBF-0002", leitura: { esquema: 2, fratura: "sim", tracos: ["cc", "tm"], partes: "3", lux: "nao" }, conferido: true });
    const todas = await t("/api/treino/respostas", A), deA = todas.json.itens.filter((i) => i.leitor === "r:" + ra.id || i.nome === "Rita Alves");
    confere("treino 0.32: o responsável baixa todas as respostas, com o nome e o ano de cada residente", todas.json.itens.length === 4 && deA.length === 2 && deA.every((i) => i.nome === "Rita Alves" && i.ano === "R2" && /^r:\d+$/.test(i.leitor)) && !todas.json.itens.find((i) => i.leitor === "chefe").nome, todas.json.itens.length);
    const res = nucleo.treinoResumo(todas.json.itens, "chefe"), sa = res.residentes.find((q) => q.nome === "Rita Alves"), sb = res.residentes.find((q) => q.nome === "Davi Costa");
    confere("treino 0.32: o resumo compara com a leitura do responsável, e o que ele não leu fica fora do acerto", sa.n === 2 && sa.comRef === 1 && sa.fratura.certo === 1 && sa.onde.certo === 1 && sa.partes.certo === 1 && sb.onde.parcial === 1 && sb.onde.certo === 0 && sb.partes.certo === 0 && res.minhas === 1 && res.comDois === 1, JSON.stringify(sb));
    const pl = nucleo.planilhaTreino(todas.json.itens, "chefe").trim().split("\r\n");
    confere("treino 0.32: a planilha sai com uma linha por radiografia e leitor", pl.length === 5 && pl[0].startsWith("radiografia;quem;nome;ano") && pl.some((l) => /^RBF-0002;residente;Davi Costa;R2;.*colo cirúrgico;2;.*colo cirúrgico \+ tuberosidade maior;3;não;não;/.test(l)) && pl.some((l) => /não sei;não sei/.test(l)), pl[0]);
    { /* a leitura do responsável é a referência: ele lê primeiro o que os residentes leem, nos mesmos blocos; a restrita vem no fim e não conta */
      const lc = await t("/api/treino/lista", A), cc = lc.json.casos;
      const lidasR = ["RBF-0001", "RBF-0002"], semLidas = (l) => l.filter((c) => !lidasR.includes(c)), fila = cc.map((c) => c.codigo).slice(2, 45), b0 = semLidas(bl(la, 0)), b1 = semLidas(bl(la, 1));
      confere("treino 0.32: o responsável recebe primeiro as que os residentes já leram, depois os mesmos blocos de 20, e as restritas no fim", so(cc.slice(0, 2).map((c) => c.codigo)) === so(lidasR) && so(fila.slice(0, b0.length)) === so(b0) && so(fila.slice(b0.length, b0.length + b1.length)) === so(b1) && cc.length === 46 && cc[45].codigo === "MUR-0001" && cc[45].restrito === true && cc.slice(0, 45).every((c) => c.restrito === undefined), cc.slice(0, 3).map((c) => c.codigo).join());
      await t("/api/treino/responder", { ...A, caso: "MUR-0001", leitura: { esquema: 2, fratura: "nao", lux: "nao" }, conferido: true });
      const tr = await t("/api/treino/respostas", A), rm = nucleo.treinoResumo(tr.json.itens, "chefe");
      confere("treino 0.32: a leitura restrita do responsável não entra em \"Você leu\"", tr.json.itens.find((q) => q.codigo === "MUR-0001").restrito === true && rm.minhas === 1, rm.minhas);
      envT.DB.db.prepare("DELETE FROM treino_respostas WHERE caso = 'MUR-0001'").run();
      /* lote novo: os blocos já respondidos não mudam */
      for (let i = 46; i <= 60; i++) ins.run("RBF-" + String(i).padStart(4, "0"), "Base de teste", "", 1, 1, "treino/x", "2026-12-28", 1, 0, 0);
      const l2 = await t("/api/treino/lista", { token: ra.token });
      confere("treino 0.32: um lote novo não embaralha os blocos antigos", l2.json.casos.length === 60 && so(bl(l2, 0)) === so(bl(la, 0)) && so(bl(l2, 1)) === so(bl(la, 1)), l2.json.casos.length);
      envT.DB.db.prepare("DELETE FROM treino_casos WHERE criado = '2026-12-28'").run();
      /* resposta que esperou no aparelho */
      const manda = (fr, atraso) => t("/api/treino/responder", { token: rb.token, caso: "RBF-0003", leitura: { esquema: 2, fratura: fr, lux: "nao" }, conferido: true, atraso }), le = async () => (await t("/api/treino/lista", { token: rb.token })).json.respostas.find((q) => q.caso === "RBF-0003");
      await manda("nao", 0); const velha = await manda("duvida", 3600000), v1 = await le(); const nova = await manda("duvida", 0), v2 = await le();
      confere("treino 0.32: a resposta antiga que ficou no aparelho não troca a mais nova", velha.json.ok && velha.json.antiga === true && v1.leitura.fratura === "nao" && nova.json.ok && !nova.json.antiga && v2.leitura.fratura === "duvida" && v2.historico.length === 1, [v1.leitura.fratura, v2.leitura.fratura].join());
      envT.DB.db.prepare("DELETE FROM treino_respostas WHERE caso = 'RBF-0003'").run();
      await manda("nao", 7200000); const h = Date.now() - Date.parse((await le()).alterado);
      confere("treino 0.32: a resposta que esperou guarda a hora em que foi dada", h > 7100000 && h < 7300000, Math.round(h / 60000) + " min");
      envT.DB.db.prepare("DELETE FROM treino_respostas WHERE caso = 'RBF-0003'").run();
    }
    x = await t("/api/painel/treino", A); const idA = x.json.acessos.find((q) => q.respostas === 2).residente;
    confere("treino 0.32: o painel diz quem entrou e quantas cada um respondeu", x.json.acessos.length === 2 && x.json.acessos.map((q) => q.respostas).sort().join() === "1,2" && x.json.acessos.every((q) => q.ativo), JSON.stringify(x.json.acessos));
    await t("/api/painel/treino_acesso", { ...A, residente: idA, ativo: false }); x = await t("/api/treino/lista", { token: ra.token }); y = await t("/api/treino/liberar", { token: ra.token, codigo_treino: cod });
    await t("/api/painel/treino_acesso", { ...A, residente: idA, ativo: true }); z = await t("/api/treino/lista", { token: ra.token });
    confere("treino 0.32: o responsável tira e devolve o acesso; o código não devolve sozinho, e as respostas ficam", x.status === 403 && x.json.erro === "treino_tirado" && y.status === 403 && y.json.erro === "treino_tirado" && z.json.respostas.length === 2, [x.json.erro, y.json.erro].join());
    const outro = (await t("/api/painel/treino_codigo", { ...A, acao: "novo" })).json.codigo; x = await t("/api/treino/liberar", { token: rc.token, codigo_treino: cod }); await t("/api/painel/treino_codigo", { ...A, acao: "fechar" }); y = await t("/api/treino/liberar", { token: rc.token, codigo_treino: outro }); z = await t("/api/treino/lista", { token: rb.token });
    confere("treino 0.32: código novo cancela o antigo; fechado, ninguém mais entra, e quem já entrou continua", outro !== cod && x.status === 403 && y.status === 403 && z.status === 200, [x.status, y.status, z.status].join());
    for (let i = 0; i < 4; i++) x = await t("/api/treino/liberar", { token: rc.token, codigo_treino: "BBBB-BBB" + (i + 2) });
    confere("treino 0.32: código errado tem espera, como a senha", x.status === 429 && x.json.erro === "aguarde" && x.json.minutos > 0, x.status);
    await t("/api/painel/apagar_residente", { ...A, residente: idA, confirmar: true }); x = await t("/api/treino/respostas", A); y = await t("/api/painel/treino", A);
    confere("treino 0.32: apagar o residente leva as respostas e o acesso ao treino", x.json.itens.every((i) => i.leitor !== "r:" + idA) && x.json.itens.length === 2 && y.json.acessos.length === 1, x.json.itens.length);
  }
  { /* 0.26: residente com cadastro (nome, senha e ano), resultado confirmado e painel do responsável */
    const envR = { ...env, DB: d1(), FOTOS: kv() };
    const t = (rota, corpo, e) => pede(rota, corpo, { env: e || envR });
    const antesIa = pedidosIa.length;
    let x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "segredo-1" });
    confere("residente: nome novo sem 'criar' pede o primeiro acesso", x.status === 404 && x.json.erro === "nao_cadastrado", x.status + " " + x.json.erro);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "segredo-1", criar: true });
    confere("residente: primeiro acesso sem o ano é recusado", x.status === 400 && x.json.erro === "dados_invalidos", x.json.erro);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "segredo-1", criar: true, ano: "R2" });
    const tokA = x.json.token, idA = x.json.id;
    confere("residente: primeiro acesso cria o cadastro e devolve a sessão", x.status === 200 && x.json.novo === true && /^[0-9a-f]{64}$/.test(tokA) && x.json.ano === "R2" && x.json.nome === "Ana Souza" && Number.isInteger(idA), JSON.stringify({ ...x.json, token: "…" }));
    x = await t("/api/residente/entrar", { nome: "  ána   souza ", senha: "segredo-1" });
    confere("residente: acento, maiúscula e espaço não criam outro cadastro", x.status === 200 && x.json.novo === false && x.json.id === idA, x.status + " " + x.json.id);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "outra-senha" });
    confere("residente: senha errada", x.status === 401 && x.json.erro === "senha_errada", x.json.erro);
    for (const [nome, corpo] of [["nome com número", { nome: "Ana 2", senha: "segredo-1" }], ["senha curta", { nome: "Ana Souza", senha: "12345" }], ["sem senha", { nome: "Ana Souza" }]]) {
      x = await t("/api/residente/entrar", corpo);
      confere("residente: " + nome + " é recusado", x.status === 400 && x.json.erro === "dados_invalidos", x.json.erro);
    }
    const sessBruta = envR.DB.db.prepare("SELECT token FROM sessoes").all().map((s) => s.token);
    const resBruto = envR.DB.db.prepare("SELECT hash, sal FROM residentes WHERE id = ?").get(idA);
    confere("residente: o banco guarda só o resumo da sessão e a senha derivada, nunca o texto", !sessBruta.includes(tokA) && sessBruta.every((s) => /^[0-9a-f]{64}$/.test(s)) && /^[0-9a-f]{64}$/.test(resBruto.hash) && !JSON.stringify(resBruto).includes("segredo"), sessBruta.length + " sessões");
    x = await t("/api/residente/eu", { token: tokA });
    confere("residente: confere a sessão guardada no aparelho", x.status === 200 && x.json.nome === "Ana Souza" && x.json.ano === "R2", JSON.stringify(x.json));
    x = await t("/api/residente/eu", { token: "f".repeat(64) });
    confere("residente: sessão inventada não entra", x.status === 401 && x.json.erro === "sessao", x.json.erro);

    /* espera depois de 5 senhas erradas (outro residente, para não trancar a Ana) */
    await t("/api/residente/entrar", { nome: "Bruno Lima", senha: "senha-bruno", criar: true, ano: "R1" });
    for (let i = 0; i < 5; i++) await t("/api/residente/entrar", { nome: "Bruno Lima", senha: "errada-" + i });
    x = await t("/api/residente/entrar", { nome: "Bruno Lima", senha: "senha-bruno" });
    confere("residente: 5 senhas erradas seguidas dão 10 minutos de espera, mesmo com a senha certa depois", x.status === 429 && x.json.erro === "aguarde" && x.json.minutos === 10, x.status + " " + x.json.erro + " " + x.json.minutos);
    envR.DB.db.prepare("DELETE FROM tentativas").run();
    x = await t("/api/residente/entrar", { nome: "Bruno Lima", senha: "senha-bruno" });
    const tokB = x.json.token, idB = x.json.id;

    /* o caso do residente vai ao banco do projeto com a sessão, como dono "r:<número>", com o ano do dia e a leitura de antes da caixa */
    const casoR = { id: "caso-res-1", codigo: "R-01", criado: "2026-12-24T10:00:00.000Z", alterado: "2026-12-24T10:00:00.000Z", conferido: true, nPontos: 9, nCaixas: 1, mini: null,
      dados: { app: "umero-proximal-rx", semIdentificacao: true, pontos: {}, achados: { partes: "3", lux: "nao" }, banco: { conduta: "placa" }, paciente: { idade: 71 }, sugestao: "Opções equivalentes", estadoCaixa: "limitrofe",
        estudo: { nivelLeitor: "R2", segundosAteResultado: 95, certezaDepois: 4, leituraAntes: { conduta: "fixacao", certeza: 3, partes: "3", luxacao: "nao", headSplit: "nao", iaUsada: false, hora: "2026-12-24T10:01:00Z" }, marcacaoDupla: { diferenca: 4.26 } } } };
    x = await t("/api/casos/salvar", { token: tokA, caso: casoR, imagens: { ap: imagem } });
    const linha = envR.DB.db.prepare("SELECT dono, residente_id, ano_no_caso, estudo FROM casos WHERE id = 'caso-res-1'").get();
    const est = JSON.parse(linha.estudo);
    confere("residente: salva o caso com a sessão; dono r:<número>, ano do dia e leitura de antes guardados à parte", x.status === 200 && linha.dono === "r:" + idA && linha.residente_id === idA && linha.ano_no_caso === "R2" && est.antes.partes === "3" && est.antes.conduta === "fixacao" && est.condutaServico === "placa" && est.dupla === 4.3 && est.segundos === 95, JSON.stringify(linha).slice(0, 160));
    envR.DB.db.prepare("UPDATE residentes SET ano = 'R3' WHERE id = ?").run(idA);
    x = await t("/api/casos/salvar", { token: tokA, caso: { ...casoR, alterado: "2026-12-24T11:00:00.000Z", dados: { ...casoR.dados, banco: { conduta: "reversa" } } }, imagens: {} });
    const linha2 = envR.DB.db.prepare("SELECT ano_no_caso, estudo FROM casos WHERE id = 'caso-res-1'").get();
    confere("residente: gravar de novo atualiza o estudo e mantém o ano do dia do caso", x.status === 200 && linha2.ano_no_caso === "R2" && JSON.parse(linha2.estudo).condutaServico === "reversa", JSON.stringify(linha2).slice(0, 120));
    envR.DB.db.prepare("UPDATE residentes SET ano = 'R2' WHERE id = ?").run(idA);
    x = await t("/api/casos/listar", { token: tokA });
    const cr = x.json.casos[0];
    confere("residente: lista só os próprios casos, com a leitura de antes e sem resultado ainda", x.status === 200 && x.json.casos.length === 1 && cr.id === "caso-res-1" && cr.estudo.antes.partes === "3" && cr.desfecho === null && cr.residente === null, JSON.stringify(cr).slice(0, 140));
    x = await t("/api/casos/listar", { token: tokB });
    confere("residente: outro residente não vê o caso", x.json.casos.length === 0, x.json.casos.length);
    x = await t("/api/casos/listar", { codigo: "codigo-teste-1" });
    confere("residente: médico com código não vê o caso do residente", x.json.casos.every((c) => c.id !== "caso-res-1"), x.json.casos.length);
    x = await t("/api/casos/listar", { codigo: "admin-teste-9" });
    confere("residente: o administrador vê o caso com o nome do residente", x.json.casos.some((c) => c.id === "caso-res-1" && c.residente === "Ana Souza"), JSON.stringify(x.json.casos.map((c) => c.residente)));
    x = await t("/api/casos/abrir", { token: tokB, id: "caso-res-1" });
    confere("residente: outro residente não abre o caso", x.status === 404, x.status);
    x = await t("/api/casos/salvar", { token: tokB, caso: { ...casoR, codigo: "invasao" }, imagens: {} });
    confere("residente: outro residente não sobrescreve o caso", x.status === 403 && x.json.erro === "proibido", x.json.erro);
    for (const [rota, corpo] of [["/api/treino/respostas", { token: tokA }], ["/api/painel/dados", { token: tokA }], ["/api/entrar", { token: tokA }]]) {
      x = await t(rota, corpo);
      confere("residente: " + rota + " não existe para a sessão de residente", x.status === 404 && x.json.erro === "nao_encontrado", x.status + " " + x.json.erro);
    }
    confere("residente: a IA não foi chamada por Treino, painel nem entrar", pedidosIa.length === antesIa, pedidosIa.length - antesIa);
    /* 0.29: a leitura automática vale para o residente, dentro do teto do dia */
    const pedIa = { token: tokA, vista: "ap", etapa: 1, semIdentificacao: true, imagem };
    x = await t("/api/sugestao", pedIa);
    confere("0.29: o residente recebe a leitura automática", x.status === 200 && x.json.ok === true && x.json.resposta.fratura_umero_proximal === "sim" && pedidosIa.length === antesIa + 1, x.status + " " + JSON.stringify(x.json).slice(0, 60));
    x = await t("/api/sugestao", { ...pedIa, semIdentificacao: undefined });
    confere("0.29: sem a declaração, a foto do residente não segue para a IA", x.status === 400 && x.json.erro === "sem_declaracao" && pedidosIa.length === antesIa + 1, x.status + " " + x.json.erro);
    x = await t("/api/sugestao", { ...pedIa, token: "sessao-que-nao-existe" });
    confere("0.29: sessão inválida não chama a IA", x.status === 401 && pedidosIa.length === antesIa + 1, x.status + " " + x.json.erro);
    {
      const envT = { ...envR, IA_DIA_PESSOA: "3" }, tt = (rota, corpo) => pede(rota, corpo, { env: envT });
      const a = await tt("/api/sugestao", pedIa), b = await tt("/api/sugestao", pedIa), nIa = pedidosIa.length, c = await tt("/api/sugestao", pedIa);
      confere("0.29: o teto do dia por pessoa recusa o pedido seguinte sem chamar a IA", a.status === 200 && b.status === 200 && c.status === 429 && c.json.erro === "limite_dia" && c.json.de === "voce" && pedidosIa.length === nIa, `${a.status} ${b.status} ${c.status} ${c.json.erro}`);
      const d = await pede("/api/sugestao", { ...pedIa, token: tokB }, { env: envT });
      confere("0.29: o teto de um residente não trava o outro", d.status === 200 && d.json.ok === true, d.status + " " + d.json.erro);
      const e = await pede("/api/sugestao", { ...pedIa, token: tokB }, { env: { ...envR, IA_DIA_TOTAL: "1" } });
      confere("0.29: o teto do servidor todo recusa com 429", e.status === 429 && e.json.erro === "limite_dia" && e.json.de === "todos", `${e.status} ${e.json.erro} ${e.json.de}`);
      const conta = (k) => envR.DB.prepare("SELECT n FROM limites WHERE chave = ?").bind(k).first("n"), tot0 = await conta("ia:total"), res0 = await conta("ia:residentes");
      const e2 = await pede("/api/sugestao", { ...pedIa, token: tokB }, { env: { ...envR, IA_DIA_RESIDENTES: "1" } });
      confere("0.29: o teto conjunto dos residentes recusa, e não gasta o total nem o da pessoa", e2.status === 429 && e2.json.erro === "limite_dia" && e2.json.de === "residentes" && (await conta("ia:total")) === tot0 && (await conta("ia:residentes")) === res0, `${e2.status} ${e2.json.de} ${tot0} ${await conta("ia:total")}`);
      const nMed = pedidosIa.length, m1 = await pede("/api/sugestao", { ...pedIa, token: undefined, codigo: "codigo-teste-1" }, { env: { ...envR, IA_DIA_RESIDENTES: "1" } });
      confere("0.29: com o teto dos residentes esgotado, quem tem código continua lendo", m1.status === 200 && m1.json.ok === true && pedidosIa.length === nMed + 1 && (await conta("ia:residentes")) === res0, m1.status + " " + m1.json.erro);
      const totP = await conta("ia:total"), c2 = await tt("/api/sugestao", pedIa);
      confere("0.29: quem passou do próprio teto não soma no total", c2.status === 429 && c2.json.de === "voce" && (await conta("ia:total")) === totP, `${c2.status} ${totP} ${await conta("ia:total")}`);
      modo = "invalido"; const i1 = await t("/api/sugestao", { ...pedIa, token: tokB }); modo = "ok";
      confere("0.29: pedido que a IA recusa como inválido gasta o teto", i1.status === 400 && i1.json.erro === "pedido_recusado" && (await conta("ia:total")) === totP + 1, `${i1.status} ${i1.json.erro} ${totP} ${await conta("ia:total")}`);
      modo = "limite"; const nAntes = await envR.DB.prepare("SELECT n FROM limites WHERE chave = ?").bind("ia:total").first("n");
      const f = await t("/api/sugestao", { ...pedIa, token: tokB }); modo = "ok";
      const nDepois = await envR.DB.prepare("SELECT n FROM limites WHERE chave = ?").bind("ia:total").first("n");
      confere("0.29: pedido que falha na IA não gasta o teto do dia", f.status === 429 && f.json.erro === "limite" && nAntes === nDepois, `${f.status} ${f.json.erro} ${nAntes} ${nDepois}`);
      modo = "formato"; const g = await t("/api/sugestao", { ...pedIa, token: tokB }); modo = "recusa"; const h = await t("/api/sugestao", { ...pedIa, token: tokB }); modo = "ok";
      const nCobrado = await envR.DB.prepare("SELECT n FROM limites WHERE chave = ?").bind("ia:total").first("n");
      confere("0.29: resposta fora do formato ou recusada gasta o teto, porque a chamada foi cobrada", g.json.erro === "formato" && h.json.erro === "recusado" && nCobrado === nDepois + 2, `${g.json.erro} ${h.json.erro} ${nDepois} ${nCobrado}`);
    }

    /* resultado confirmado */
    x = await t("/api/residente/desfecho", { token: tokA, id: "caso-res-1", desfecho: { partes: "3", luxacao: "nao", conduta: "placa" } });
    confere("resultado: sem dizer como foi confirmado é recusado", x.status === 400 && x.json.erro === "falta_fonte", x.json.erro);
    x = await t("/api/residente/desfecho", { token: tokA, id: "caso-res-1", desfecho: { fonte: "tc" } });
    confere("resultado: sem partes, luxação nem conduta é recusado", x.status === 400 && x.json.erro === "dados_invalidos", x.json.erro);
    x = await t("/api/residente/desfecho", { token: tokB, id: "caso-res-1", desfecho: { partes: "3", fonte: "tc" } });
    confere("resultado: outro residente não marca o caso", x.status === 404, x.status);
    x = await t("/api/residente/desfecho", { token: tokA, id: "caso-res-1", desfecho: { partes: 3, luxacao: "nao", conduta: "placa", fonte: "tc", viuApp: "nao", lixo: "x" } });
    confere("resultado: o residente marca partes, luxação, conduta feita e como foi confirmado", x.status === 200 && x.json.desfecho.partes === "3" && x.json.desfecho.fonte === "tc" && !("lixo" in x.json.desfecho), JSON.stringify(x.json));
    x = await t("/api/casos/listar", { token: tokA });
    confere("resultado: aparece na lista do residente, com quem marcou", x.json.casos[0].desfecho.conduta === "placa" && x.json.casos[0].desfechoQuem === "residente" && typeof x.json.casos[0].desfechoEm === "string", JSON.stringify(x.json.casos[0].desfecho));
    x = await t("/api/residente/desfecho", { token: tokA, id: "caso-res-1", desfecho: { partes: "4", luxacao: "nao", conduta: "placa", fonte: "tc", viuApp: "nao" } });
    let reg = envR.DB.db.prepare("SELECT quem, acao, n FROM registro").all();
    let trocas = envR.DB.db.prepare("SELECT desfecho_trocas FROM casos WHERE id = 'caso-res-1'").get().desfecho_trocas;
    confere("resultado: trocar um resultado já marcado fica contado e no registro", x.status === 200 && trocas === 1 && reg.some((g) => g.acao === "trocar_resultado" && g.n === "caso-res-1" && g.quem === "r:" + idA + " Ana Souza"), trocas + " | " + JSON.stringify(reg));
    confere("resultado 0.26b: a resposta diz quem marcou", x.json.desfechoQuem === "residente", JSON.stringify(x.json));

    /* painel do responsável */
    x = await t("/api/painel/dados", { codigo: "codigo-teste-1" });
    confere("painel: médico sem código de administrador não abre", x.status === 404, x.status);
    x = await t("/api/painel/dados", { codigo: "admin-teste-9" });
    const pr = x.json.residentes, pc = x.json.casos;
    confere("painel: o administrador recebe residentes e casos com a leitura e o resultado", x.status === 200 && pr.length === 2 && pc.length === 1 && pc[0].residente_id === idA && pc[0].estudo.antes.partes === "3" && pc[0].desfecho.partes === "4" && pc[0].desfecho_trocas === 1 && pc[0].ano_no_caso === "R2", JSON.stringify(pc[0]).slice(0, 160));
    confere("painel: sem senha, sal, código de troca nem sessão", !/hash|"sal"|troca"|token/.test(JSON.stringify(pr)), Object.keys(pr[0]).join(","));
    reg = envR.DB.db.prepare("SELECT acao, quem FROM registro").all();
    confere("painel: abrir o painel fica no registro", reg.some((g) => g.acao === "abrir_painel" && g.quem === "chefe"), JSON.stringify(reg));
    x = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-res-1", desfecho: { partes: "3", luxacao: "nao", conduta: "placa", fonte: "dois_staff", viuApp: "sim" } });
    const dq = envR.DB.db.prepare("SELECT desfecho, desfecho_quem FROM casos WHERE id = 'caso-res-1'").get();
    confere("painel: o responsável corrige o resultado, e a linha diz quem marcou", x.status === 200 && dq.desfecho_quem === "responsavel" && JSON.parse(dq.desfecho).fonte === "dois_staff", JSON.stringify(dq));
    x = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-ana-1", desfecho: { partes: "3", fonte: "tc" } });
    confere("painel: caso que não é de residente não recebe resultado pelo painel", x.status === 404, x.status);

    /* zerar a senha: o código de troca, de uso único */
    x = await t("/api/painel/zerar", { codigo: "admin-teste-9", residente: idA });
    const troca = x.json.codigo_troca;
    confere("zerar: devolve o código de troca XXXX-XXXX e a validade", x.status === 200 && /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(troca) && x.json.horas === 72, troca);
    x = await t("/api/residente/eu", { token: tokA });
    confere("zerar: as sessões abertas do residente caem", x.status === 401, x.status);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "segredo-1" });
    confere("zerar: a senha antiga não entra mais", x.status === 404 && x.json.erro === "senha_zerada", x.json.erro);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "nova-senha", criar: true, codigo_troca: "AAAA-AAAA" });
    confere("zerar: código de troca errado é recusado", x.status === 403 && x.json.erro === "codigo_troca", x.json.erro);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "nova-senha", criar: true, codigo_troca: troca.toLowerCase().replace("-", " ") });
    const tokA2 = x.json.token;
    confere("zerar: com o código certo, a senha nova entra e o ano fica o do cadastro", x.status === 200 && x.json.ano === "R2" && x.json.id === idA, x.status + " " + x.json.ano);
    x = await t("/api/residente/entrar", { nome: "Ana Souza", senha: "outra-nova", criar: true, codigo_troca: troca });
    confere("zerar: o código de troca vale uma vez só (depois de usado, o nome já tem senha: 'primeiro acesso' cai em nome_em_uso)", x.status === 409 && x.json.erro === "nome_em_uso", x.status + " " + x.json.erro);
    x = await t("/api/casos/listar", { token: tokA2 });
    confere("zerar: os casos continuam do residente depois da senha nova", x.json.casos.length === 1, x.json.casos.length);

    /* tetos do dia */
    const dia = new Date().toISOString().slice(0, 10);
    envR.DB.db.prepare("INSERT INTO limites (chave, dia, n) VALUES (?, ?, 40)").run("casos:r" + idB, dia);
    x = await t("/api/casos/salvar", { token: tokB, caso: { ...casoR, id: "caso-res-2" }, imagens: { ap: imagem } });
    confere("tetos: o 41º caso novo do dia do mesmo residente é recusado", x.status === 429 && x.json.erro === "limite_casos" && !envR.DB.db.prepare("SELECT 1 FROM casos WHERE id = 'caso-res-2'").get(), x.status + " " + x.json.erro);

    /* 0.26b: o resultado do responsável prevalece; a leitura de antes travada não muda; o ano muda pelo painel */
    x = await t("/api/residente/desfecho", { token: tokA2, id: "caso-res-1", desfecho: { partes: "2", fonte: "tc" } });
    confere("0.26b resultado: o residente não troca o resultado que o responsável marcou", x.status === 409 && x.json.erro === "corrigido_pelo_responsavel", x.status + " " + x.json.erro);
    x = await t("/api/residente/desfecho", { token: tokA2, id: "caso-res-1", desfecho: null });
    confere("0.26b resultado: nem apaga", x.status === 409 && x.json.erro === "corrigido_pelo_responsavel" && envR.DB.db.prepare("SELECT desfecho_quem FROM casos WHERE id = 'caso-res-1'").get().desfecho_quem === "responsavel", x.status + " " + x.json.erro);
    x = await t("/api/casos/listar", { token: tokA2 });
    confere("0.31 resultado: do que o responsável marcou, o residente só recebe que existe", x.json.casos[0].desfechoQuem === "responsavel" && x.json.casos[0].desfecho === null && x.json.casos[0].desfechoEm === null, JSON.stringify(x.json.casos[0].desfecho));
    const antesEm0 = envR.DB.db.prepare("SELECT antes_em FROM casos WHERE id = 'caso-res-1'").get().antes_em;
    x = await t("/api/casos/salvar", { token: tokA2, caso: { ...casoR, alterado: "2026-12-24T12:00:00.000Z", dados: { ...casoR.dados, estudo: { ...casoR.dados.estudo, leituraAntes: { ...casoR.dados.estudo.leituraAntes, partes: "4", conduta: "reversa" } } } }, imagens: {} });
    const ln3 = envR.DB.db.prepare("SELECT estudo, dados, antes_em FROM casos WHERE id = 'caso-res-1'").get();
    reg = envR.DB.db.prepare("SELECT acao, n FROM registro").all();
    confere("0.26b leitura: depois de travada, vale a primeira (na coluna e nos dados); a tentativa de troca fica no registro; a hora da trava não muda",
      x.status === 200 && JSON.parse(ln3.estudo).antes.partes === "3" && JSON.parse(ln3.dados).estudo.leituraAntes.conduta === "fixacao" && reg.some((g) => g.acao === "tentou_trocar_leitura" && g.n === "caso-res-1") && typeof antesEm0 === "string" && ln3.antes_em === antesEm0, JSON.parse(ln3.estudo).antes.partes + " " + ln3.antes_em);
    /* 0.30: a resposta trava antes de o residente ver a leitura do app; a conduta vem depois */
    {
      const lin = (id) => envR.DB.db.prepare("SELECT estudo, dados, apagado_em FROM casos WHERE id = ?").get(id), J = (s) => JSON.parse(s || "null") || {};
      const P1 = { fratura: "duvida", tracos: [], partes: null, luxacao: null, headSplit: null, partesNaoSabe: true, vistas: ["ap"], hora: "2026-12-24T12:00:00.000Z" };
      const P2 = { fratura: "sim", tracos: ["cc", "tm"], partes: "3", luxacao: "nao", headSplit: null, vistas: ["ap", "pf"], hora: "2026-12-24T12:30:00.000Z" };
      const A2 = { conduta: "reversa", certeza: 4, fratura: "sim", tracos: ["cc", "tm"], partes: "3", luxacao: "nao", headSplit: null, iaUsada: false, iaOculta: true, condutaAposLeitura: true, horaLeitura: P2.hora, hora: "2026-12-24T12:31:00.000Z", versao: "0.30" };
      const A31 = { ...A2, versao: "0.31" };
      const manda = (id, estudo) => t("/api/casos/salvar", { token: tokA2, caso: { ...casoR, id, dados: { ...casoR.dados, estudo } }, imagens: { ap: imagem } });
      const nReg = (acao, n) => envR.DB.db.prepare("SELECT COUNT(*) AS k FROM registro WHERE acao = ? AND n = ?").get(acao, n).k;
      x = await manda("caso-previa-1", { nivelLeitor: "R2", leituraPrevia: P1 });
      let l = lin("caso-previa-1");
      confere("0.30 trava: a resposta dada antes da leitura do app fica na coluna do estudo", x.status === 200 && J(l.estudo).antes === null && J(l.estudo).previa.fratura === "duvida" && J(l.estudo).previa.partesNaoSabe === true && J(l.estudo).previa.vistas.join() === "ap", l.estudo.slice(0, 120));
      x = await manda("caso-previa-1", { nivelLeitor: "R2", leituraPrevia: P2 });
      l = lin("caso-previa-1");
      confere("0.30 trava: outra resposta para o mesmo caso não entra (coluna e dados), e a tentativa fica no registro", x.status === 200 && J(l.estudo).previa.fratura === "duvida" && J(l.dados).estudo.leituraPrevia.fratura === "duvida" && nReg("tentou_trocar_leitura", "caso-previa-1") === 1, J(l.estudo).previa.fratura);
      x = await manda("caso-previa-1", { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A2 });
      l = lin("caso-previa-1");
      confere("0.30 trava: ao abrir o resultado, a leitura de antes leva a resposta travada no banco; a conduta é a que ele marcou", J(l.estudo).antes.fratura === "duvida" && J(l.estudo).antes.partes === null && J(l.estudo).antes.tracos.length === 0 && J(l.estudo).antes.conduta === "reversa" && J(l.dados).estudo.leituraAntes.fratura === "duvida" && J(l.dados).estudo.leituraAntes.conduta === "reversa" && J(l.dados).estudo.nivelLeitor === "R2", JSON.stringify(J(l.estudo).antes).slice(0, 160));
      x = await manda("caso-previa-1", { nivelLeitor: "R2", leituraAntes: { ...A2, conduta: "fixacao" } });
      l = lin("caso-previa-1");
      confere("0.30 trava: depois do resultado aberto, a leitura e a resposta travada continuam as do banco", J(l.estudo).antes.conduta === "reversa" && J(l.estudo).previa.fratura === "duvida" && J(l.dados).estudo.leituraPrevia.fratura === "duvida", J(l.estudo).antes.conduta);
      await manda("caso-previa-2", { nivelLeitor: "R2", leituraPrevia: P2 });
      x = await t("/api/casos/apagar", { token: tokA2, id: "caso-previa-2" });
      l = lin("caso-previa-2");
      const pdP = await t("/api/painel/dados", { codigo: "admin-teste-9" }), cP = pdP.json.casos.find((c) => c.id === "caso-previa-2");
      confere("0.30 trava: caso com a resposta travada e sem resultado, apagado pelo residente, sai da lista dele e continua no painel", x.status === 200 && x.json.retirado === true && !!l && !!l.apagado_em && !!cP && cP.estudo.previa.fratura === "sim" && !!cP.retirado_em, JSON.stringify(x.json));
      await manda("caso-previa-3", { nivelLeitor: "R2" });
      x = await t("/api/casos/apagar", { token: tokA2, id: "caso-previa-3" });
      confere("0.30 trava: caso sem resposta travada continua saindo de vez", x.status === 200 && !x.json.retirado && !lin("caso-previa-3"), JSON.stringify(x.json));
      await t("/api/casos/apagar", { token: tokA2, id: "caso-previa-1" });
      /* resultado guardado por versão anterior, sem o campo "fratura": confirmar o mesmo não conta como troca */
      await manda("caso-previa-4", { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A2 });
      envR.DB.db.prepare("UPDATE casos SET desfecho = ?, desfecho_quem = 'residente', desfecho_em = ? WHERE id = 'caso-previa-4'").run(JSON.stringify({ partes: "3", luxacao: "nao", conduta: null, fonte: "tc", viuApp: null, headSplit: null }), "2026-12-24T13:00:00.000Z");
      x = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-previa-4", desfecho: { partes: "3", luxacao: "nao", fonte: "tc" } });
      const l4 = envR.DB.db.prepare("SELECT desfecho_quem, desfecho_trocas FROM casos WHERE id = 'caso-previa-4'").get();
      confere("0.30 resultado: o responsável que confirma o resultado de uma versão anterior não conta como troca", x.status === 200 && l4.desfecho_quem === "responsavel" && l4.desfecho_trocas === 0, JSON.stringify(l4));
      confere("0.31 às cegas: em caso de versão anterior não se sabe se ele viu as respostas, e o campo fica vazio", x.json.desfecho.viuRespostas === undefined, JSON.stringify(x.json.desfecho));
      /* 0.31: a resposta de depois trava com a de antes; marcado o resultado, a conduta de depois e a do app param de mudar; o responsável marca também quem parou na conferência */
      const D1 = { fratura: "sim", tracos: ["cc"], partes: "2", viu: true, escolha: "muda", hora: "2026-12-25T10:01:00.000Z" }, app = (t) => ({ base: "lista", topo: [t], ordem: "naoop:P", hora: "2026-12-25T10:02:00.000Z" }), cd = (c) => ({ conduta: c, hora: "2026-12-25T10:03:00.000Z" });
      await manda("caso-previa-5", { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A31, leituraDepois: D1, condutaApp: app("nao_operatorio"), condutaDepois: cd("fixacao"), certezaDepois: 3 });
      await manda("caso-previa-5", { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A31, leituraDepois: { ...D1, tracos: ["cc", "tm"], partes: "3" }, condutaApp: app("nao_operatorio"), condutaDepois: cd("nao_operatorio"), certezaDepois: 4 });
      l = lin("caso-previa-5");
      confere("0.31 trava: a resposta de depois do app é a primeira; a conduta de depois ainda muda até o resultado ser marcado", J(l.estudo).depois.partes === "2" && J(l.estudo).depois.tracos.join() === "cc" && J(l.dados).estudo.leituraDepois.partes === "2" && J(l.estudo).condutaDepois.conduta === "nao_operatorio" && J(l.dados).estudo.condutaDepois.conduta === "nao_operatorio" && J(l.estudo).antes.conduta === "reversa", l.estudo.slice(0, 700));
      x = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-previa-5", desfecho: { partes: "2", tracos: ["cc"], conduta: "placa", condutaDe: "especialista", fonte: "tc", viuRespostas: false } });
      confere("0.31 resultado: guarda onde era, a opinião do especialista e se ele abriu as respostas antes", x.status === 200 && x.json.desfecho.tracos.join() === "cc" && x.json.desfecho.condutaDe === "especialista" && x.json.desfecho.viuRespostas === false && x.json.desfecho.fratura === "sim", JSON.stringify(x.json));
      await manda("caso-previa-5", { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A31, leituraDepois: D1, condutaApp: app("fixacao"), condutaDepois: cd("fixacao"), certezaDepois: 5 });
      l = lin("caso-previa-5");
      confere("0.31 trava: com o resultado marcado, a conduta de depois, a certeza e a do app não mudam mais (coluna e dados)", J(l.estudo).condutaDepois.conduta === "nao_operatorio" && J(l.estudo).condutaApp.topo[0] === "nao_operatorio" && J(l.estudo).certezaDepois === 4 && J(l.dados).estudo.condutaDepois.conduta === "nao_operatorio" && J(l.dados).estudo.certezaDepois === 4, l.estudo.slice(0, 700));
      await manda("caso-previa-6", { nivelLeitor: "R2", leituraPrevia: P2 });
      x = await t("/api/residente/desfecho", { token: tokA2, id: "caso-previa-6", desfecho: { partes: "2", fonte: "tc" } });
      const x6 = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-previa-6", desfecho: { partes: "2", fonte: "tc" } }), l6 = await t("/api/casos/listar", { token: tokA2 }), c6 = l6.json.casos.find((c) => c.id === "caso-previa-6");
      confere("0.31 resultado: no caso que parou na conferência o responsável marca, o residente não marca nem vê", x.status === 409 && x.json.erro === "sem_leitura" && x6.status === 200 && !!c6 && c6.desfecho === null, JSON.stringify([x.status, x6.status, c6 && c6.desfecho]));
      /* 0.31, depois da revisão: o que chega tarde ou incompleto, quem viu o quê e quando, e a radiografia repetida */
      {
        const ADM = "admin-teste-9", col = (id, c) => envR.DB.db.prepare(`SELECT ${c} AS v FROM casos WHERE id = ?`).get(id).v, marca = (id, d) => t("/api/painel/desfecho", { codigo: ADM, id, desfecho: d }), caso = async (id) => (await t("/api/painel/dados", { codigo: ADM })).json.casos.find((c) => c.id === id);
        const outra = (n) => imagem.slice(0, 400) + String(n).padStart(4, "A") + imagem.slice(404), mandaImg = (id, estudo, img, extra) => t("/api/casos/salvar", { token: tokA2, caso: { ...casoR, id, ...(extra || {}), dados: { ...casoR.dados, ...((extra && extra.dados) || {}), estudo } }, imagens: { ap: img } });
        const ia = (tr) => ({ ap: { tem_fratura: "sim", modelo: "x" } , marca: tr }), base = { nivelLeitor: "R2", leituraPrevia: P2, leituraAntes: A31, leituraDepois: D1 };
        /* a conduta de depois que chega depois do resultado marcado entra uma vez; campo que faltou não apaga */
        await mandaImg("caso-previa-7", base, outra(7));
        await marca("caso-previa-7", { partes: "2", fonte: "tc" });
        await mandaImg("caso-previa-7", { ...base, condutaApp: app("reversa"), condutaDepois: cd("reversa"), certezaDepois: 4 }, outra(7));
        await mandaImg("caso-previa-7", { ...base, condutaDepois: cd("fixacao"), certezaDepois: 1 }, outra(7));
        l = lin("caso-previa-7");
        confere("0.31 trava: a conduta de depois que chega com o resultado já marcado entra, e a segunda não troca a primeira", J(l.estudo).condutaDepois.conduta === "reversa" && J(l.estudo).certezaDepois === 4 && J(l.dados).estudo.condutaDepois.conduta === "reversa" && J(l.estudo).condutaApp.topo[0] === "reversa", l.estudo.slice(0, 900));
        await mandaImg("caso-previa-8", { ...base, condutaApp: app("reversa"), condutaDepois: cd("reversa"), certezaDepois: 4 }, outra(8));
        await mandaImg("caso-previa-8", base, outra(8));
        l = lin("caso-previa-8");
        confere("0.31 trava: pedido sem a conduta de depois e sem a do app não apaga as guardadas (coluna e dados)", J(l.estudo).condutaDepois.conduta === "reversa" && J(l.estudo).condutaApp.topo[0] === "reversa" && J(l.estudo).certezaDepois === 4 && J(l.dados).estudo.condutaDepois.conduta === "reversa" && typeof J(l.estudo).condutaApp === "object", l.estudo.slice(0, 900));
        await mandaImg("caso-previa-8", { ...base, condutaApp: app("fixacao") }, outra(8));
        confere("0.31 trava: a conduta do app que vale é a primeira que ele listou", J(lin("caso-previa-8").estudo).condutaApp.topo[0] === "reversa", "");
        /* a leitura do app na conferência */
        envR.DB.db.prepare("UPDATE casos SET estudo = json_set(estudo, '$.ia', json(?)) WHERE id = 'caso-previa-8'").run(JSON.stringify({ fratura: "sim", tracos: ["cc"], motor: "aparelho" }));
        await mandaImg("caso-previa-8", base, outra(8));
        confere("0.31 trava: a leitura do app que valeu na conferência não muda depois", J(lin("caso-previa-8").estudo).ia.tracos.join() === "cc", JSON.stringify(J(lin("caso-previa-8").estudo).ia));
        /* às cegas */
        x = await t("/api/painel/fotos", { codigo: ADM, id: "caso-previa-8" });
        const fr = await t("/api/painel/fotos", { token: tokA2, id: "caso-previa-8" });
        confere("0.31 painel: a radiografia vem sozinha, sem resposta nenhuma, não conta como ter visto, e o residente não usa a rota", x.status === 200 && Object.keys(x.json).sort().join() === "imagens,ok" && !!x.json.imagens.ap && col("caso-previa-8", "visto_em") === null && fr.status !== 200, Object.keys(x.json).join() + " " + fr.status);
        x = await marca("caso-previa-8", { partes: "3", conduta: "placa", condutaDe: "especialista", fonte: "tc", viuRespostas: true });
        confere("0.31 às cegas: quem diz se as respostas estavam à vista é o servidor", x.json.desfecho.viuRespostas === false && typeof col("caso-previa-8", "visto_em") === "string", JSON.stringify(x.json.desfecho));
        x = await marca("caso-previa-8", { partes: "2", conduta: "placa", condutaDe: "especialista", fonte: "tc" });
        let c8 = await caso("caso-previa-8");
        confere("0.31 às cegas: a opinião trocada depois de ver não é mais às cegas, e a primeira fica guardada", x.json.desfecho.viuRespostas === true && c8.desfecho.partes === "2" && c8.desfecho_cego.partes === "3" && c8.desfecho_cego.viuRespostas === false, JSON.stringify(c8.desfecho_cego));
        await mandaImg("caso-previa-9", base, outra(9));
        await t("/api/casos/abrir", { codigo: ADM, id: "caso-previa-9", exportar: true });
        const e0 = col("caso-previa-9", "visto_em"); await t("/api/casos/abrir", { token: tokA2, id: "caso-previa-9" }); const e1 = col("caso-previa-9", "visto_em");
        await t("/api/casos/abrir", { codigo: ADM, id: "caso-previa-9" }); const e2 = col("caso-previa-9", "visto_em");
        x = await marca("caso-previa-9", { partes: "2", fonte: "tc" });
        confere("0.31 às cegas: abrir o caso antes de marcar fica anotado (a exportação e o próprio residente não contam)", e0 === null && e1 === null && typeof e2 === "string" && x.json.desfecho.viuRespostas === true, [e0, e1, e2].join());
        /* o que o residente tinha marcado */
        await mandaImg("caso-previa-10", base, outra(10));
        x = await t("/api/residente/desfecho", { token: tokA2, id: "caso-previa-10", desfecho: { partes: "3", conduta: "haste", condutaDe: "especialista", fonte: "cirurgia" } });
        confere("0.31 resultado: o residente não assina opinião de especialista", x.status === 200 && !x.json.desfecho.condutaDe, JSON.stringify(x.json.desfecho));
        x = await marca("caso-previa-10", { partes: "2", conduta: "placa", condutaDe: "especialista", fonte: "tc" });
        let c10 = await caso("caso-previa-10");
        confere("0.31 resultado: o do residente e a conduta do primeiro atendimento ficam guardados à parte", c10.desfecho.conduta === "placa" && c10.desfecho.feita === "haste" && c10.desfecho_residente.partes === "3" && c10.desfecho_quem === "responsavel", JSON.stringify([c10.desfecho, c10.desfecho_residente]));
        x = await marca("caso-previa-10", null); c10 = await caso("caso-previa-10");
        confere("0.31 resultado: apagado o do responsável, volta o do residente", x.status === 200 && x.json.desfechoQuem === "residente" && c10.desfecho.partes === "3" && c10.desfecho_quem === "residente", JSON.stringify(x.json));
        /* a conduta e a certeza de depois andam juntas, e o app do residente fica sabendo que o resultado existe, sem saber qual é */
        await mandaImg("caso-previa-12", { ...base, condutaDepois: cd("fixacao") }, outra(12));
        const s0 = await t("/api/casos/listar", { token: tokA2 });
        await marca("caso-previa-12", { partes: "4", conduta: "reversa", condutaDe: "especialista", fonte: "tc" });
        x = await mandaImg("caso-previa-12", { ...base, condutaDepois: cd("reversa"), certezaDepois: 5 }, outra(12));
        confere("0.31 trava: faltando a certeza quando o resultado foi marcado, a resposta de depois ainda entra inteira, conduta e certeza", J(lin("caso-previa-12").estudo).condutaDepois.conduta === "reversa" && J(lin("caso-previa-12").estudo).certezaDepois === 5 && s0.status === 200, lin("caso-previa-12").estudo.slice(-300));
        x = await mandaImg("caso-previa-12", { ...base, condutaDepois: cd("nao_operatorio"), certezaDepois: 1 }, outra(12));
        confere("0.31 trava: com as duas no banco, nada muda, e a resposta do envio diz que está marcado e o que vale, sem o resultado", x.json.marcado === "responsavel" && x.json.condutaDepois.conduta === "reversa" && x.json.certezaDepois === 5 && x.json.fechado === true && !/desfecho|partes|especialista/.test(JSON.stringify(x.json)) && J(lin("caso-previa-12").dados).estudo.condutaDepois.conduta === "reversa", JSON.stringify(x.json));
        x = await mandaImg("caso-previa-13", { nivelLeitor: "R2", leituraPrevia: P2 }, outra(13)); await marca("caso-previa-13", { partes: "2", fonte: "tc" });
        x = await mandaImg("caso-previa-13", { nivelLeitor: "R2", leituraPrevia: P2 }, outra(13));
        confere("0.31 trava: quem ainda não abriu o resultado não fica sabendo que o caso já foi marcado", x.status === 200 && x.json.marcado === undefined, JSON.stringify(x.json));
        /* o que conta como troca do resultado */
        await mandaImg("caso-previa-14", base, outra(14));
        const d14 = { partes: "3", conduta: "placa", condutaDe: "especialista", fonte: "staff" };
        x = await marca("caso-previa-14", d14); const v1 = x.json.desfecho.viuRespostas;
        x = await marca("caso-previa-14", { ...d14, fonte: "tc" }); let c14 = await caso("caso-previa-14");
        confere("0.31 às cegas: mudar só a fonte (staff e depois TC) não é troca, e a resposta continua às cegas", v1 === false && x.json.desfecho.viuRespostas === false && x.json.desfecho.fonte === "tc" && x.json.trocas === 0 && c14.desfecho.fonte === "tc" && c14.desfecho_trocas === 0 && !c14.desfecho_cego, JSON.stringify(x.json));
        x = await marca("caso-previa-14", { ...d14, fonte: "tc", partes: "4" });
        confere("0.31 às cegas: mudar a resposta é troca, e a primeira fica guardada", x.json.desfecho.viuRespostas === true && x.json.trocas === 1 && x.json.cego && x.json.cego.partes === "3", JSON.stringify(x.json));
        await mandaImg("caso-previa-15", base, outra(15));
        await t("/api/residente/desfecho", { token: tokA2, id: "caso-previa-15", desfecho: { partes: "3", conduta: "placa", fonte: "tc" } });
        envR.DB.db.prepare("UPDATE casos SET desfecho_em = '2026-12-21T10:00:00.000Z' WHERE id = 'caso-previa-15'").run();
        x = await marca("caso-previa-15", { partes: "3", conduta: "placa", condutaDe: "especialista", fonte: "tc" });
        let c15 = await caso("caso-previa-15");
        confere("0.31 resultado: o responsável que confirma o do residente e assina a conduta não conta como troca", c15.desfecho_trocas === 0 && c15.desfecho.condutaDe === "especialista" && c15.desfecho_quem === "responsavel", JSON.stringify([c15.desfecho_trocas, c15.desfecho]));
        x = await marca("caso-previa-15", null); c15 = await caso("caso-previa-15");
        confere("0.31 resultado: apagado o do responsável, o do residente volta com a hora da mudança (para o caso ser exportado de novo), e a data dele fica guardada", c15.desfecho_quem === "residente" && c15.desfecho_em > "2026-12-24" && c15.desfecho_residente.em === "2026-12-21T10:00:00.000Z" && x.json.em === c15.desfecho_em && c15.desfecho.em === undefined, JSON.stringify([c15.desfecho_em, c15.desfecho_residente]));
        await marca("caso-previa-15", { partes: "2", fonte: "tc" }); c15 = await caso("caso-previa-15");
        confere("0.31 resultado: marcado de novo, a data do residente continua a primeira", c15.desfecho_residente.em === "2026-12-21T10:00:00.000Z" && c15.desfecho_residente.partes === "3", JSON.stringify(c15.desfecho_residente));
        await marca("caso-previa-15", null); await t("/api/residente/desfecho", { token: tokA2, id: "caso-previa-15", desfecho: null });
        await marca("caso-previa-15", { partes: "2", fonte: "tc" }); await marca("caso-previa-15", null); c15 = await caso("caso-previa-15");
        confere("0.31 resultado: o que o residente apagou não volta quando o responsável apaga o dele", !c15.desfecho && !c15.desfecho_residente && !c15.desfecho_quem, JSON.stringify([c15.desfecho, c15.desfecho_residente]));
        /* quem marcou o próprio resultado já sabe a resposta */
        await mandaImg("caso-previa-16", { ...base, certezaDepois: 3 }, outra(16));
        await t("/api/residente/desfecho", { token: tokA2, id: "caso-previa-16", desfecho: { partes: "3", conduta: "placa", fonte: "cirurgia" } });
        x = await mandaImg("caso-previa-16", { ...base, condutaDepois: cd("fixacao"), certezaDepois: 5 }, outra(16)); const v16 = J(lin("caso-previa-16").estudo);
        confere("0.31 trava: depois de o residente marcar o próprio resultado, a conduta e a certeza de depois não entram nem mudam", !v16.condutaDepois && v16.certezaDepois === 3 && x.json.fechado === true, JSON.stringify([v16.condutaDepois, v16.certezaDepois, x.json]));
        await marca("caso-previa-16", { partes: "3", conduta: "placa", condutaDe: "especialista", fonte: "tc" });
        x = await mandaImg("caso-previa-16", { ...base, condutaDepois: cd("fixacao"), certezaDepois: 5 }, outra(16)); const w16 = J(lin("caso-previa-16").estudo);
        confere("0.31 trava: e continua assim quando o responsável marca por cima", !w16.condutaDepois && w16.certezaDepois === 3 && x.json.fechado === true, JSON.stringify(w16.condutaDepois));
        /* resultado da 0.30: a conduta era a do primeiro atendimento */
        await mandaImg("caso-previa-17", base, outra(17));
        envR.DB.db.prepare("UPDATE casos SET desfecho = ?, desfecho_quem = 'responsavel', desfecho_em = '2026-12-20T10:00:00.000Z', visto_em = '2026-12-20T10:00:00.000Z' WHERE id = 'caso-previa-17'").run(JSON.stringify({ partes: "3", conduta: "placa", fonte: "staff" }));
        await marca("caso-previa-17", { partes: "3", fonte: "staff" }); let c17 = await caso("caso-previa-17"); const n17 = c17.desfecho_trocas;
        await marca("caso-previa-17", { partes: "3", fonte: "tc" }); c17 = await caso("caso-previa-17"); const m17 = c17.desfecho_trocas;
        await marca("caso-previa-17", { partes: "4", fonte: "tc" }); const k17 = await caso("caso-previa-17");
        confere("0.31 resultado: guardar de novo um resultado da 0.30, com a conduta do especialista ainda em branco, não é troca; mudar as partes é", n17 === 0 && m17 === 0 && c17.desfecho.feita === "placa" && c17.desfecho.fonte === "tc" && k17.desfecho_trocas === 1, JSON.stringify([n17, m17, c17.desfecho, k17.desfecho_trocas]));
        /* planilha com as respostas de todos, e a radiografia repetida */
        await mandaImg("caso-previa-11", base, outra(10), { criado: "2026-12-25T23:00:00.000Z" });
        const a11 = col("caso-previa-11", "visto_em"); await t("/api/painel/viu", { codigo: ADM, todos: true });
        const c11 = await caso("caso-previa-11"), nega = await t("/api/painel/viu", { token: tokA2, todos: true });
        confere("0.31 às cegas: baixar a planilha com os casos sem resultado anota todos eles; o residente não usa a rota", a11 === null && typeof c11.respostas_vistas_em === "string" && nega.status !== 200, String(c11.respostas_vistas_em));
        confere("0.31 repetida: a mesma radiografia em outro caso do mesmo residente aponta o primeiro", c11.repete_de === "caso-previa-10" && (await caso("caso-previa-10")).repete_de === null && (await caso("caso-previa-9")).repete_de === null, String(c11.repete_de));
        await t("/api/casos/apagar", { token: tokA2, id: "caso-previa-10" });
        confere("0.31 repetida: continua apontando depois que o primeiro caso é retirado da lista", (await caso("caso-previa-11")).repete_de === "caso-previa-10", "");
      }
      envR.DB.db.prepare("DELETE FROM casos WHERE id LIKE 'caso-previa-%'").run(); envR.DB.db.prepare("DELETE FROM registro WHERE n LIKE 'caso-previa-%'").run();   // os testes seguintes contam casos e registros
    }
    x = await t("/api/painel/ano", { codigo: "admin-teste-9", residente: idA, ano: "R9" });
    confere("0.26b ano: ano fora da lista é recusado", x.status === 400 && x.json.erro === "dados_invalidos", x.json.erro);
    x = await t("/api/painel/ano", { codigo: "admin-teste-9", residente: idA, ano: "R3" });
    let pd = await t("/api/painel/dados", { codigo: "admin-teste-9" });
    reg = envR.DB.db.prepare("SELECT acao, n FROM registro").all();
    confere("0.26b ano: o responsável troca o ano; o caso antigo fica com o ano do dia do caso", x.status === 200 && pd.json.residentes.find((q) => q.id === idA).ano === "R3" && pd.json.casos.find((c) => c.id === "caso-res-1").ano_no_caso === "R2" && reg.some((g) => g.acao === "trocar_ano"), JSON.stringify(pd.json.residentes.map((q) => q.ano)));
    x = await t("/api/painel/ano", { codigo: "codigo-teste-1", residente: idA, ano: "R1" });
    confere("0.26b ano: médico sem código de administrador não troca", x.status === 404, x.status);
    confere("0.26b painel: avisa que o código de administrador é curto (menos de 20 sinais)", pd.json.avisos && pd.json.avisos.codigoAdminCurto === true && typeof pd.json.casos[0].antes_em === "string", JSON.stringify(pd.json.avisos));

    /* 0.26b: senha fraca e nome repetido no primeiro acesso */
    for (const [nome, senha] of [["sequência comum", "12345678"], ["o próprio nome", "Dora Reis"], ["7 caracteres", "abc12x7"], ["um caractere repetido", "aaaaaaaa"]]) {
      x = await t("/api/residente/entrar", { nome: "Dora Reis", senha, criar: true, ano: "R1" });
      confere("0.26b senha: " + nome + " é recusada como fraca no cadastro", x.status === 400 && x.json.erro === "senha_fraca", x.status + " " + x.json.erro);
    }
    confere("0.26b senha: a senha fraca não cria o cadastro", !envR.DB.db.prepare("SELECT 1 FROM residentes WHERE nome = 'Dora Reis'").get(), "");
    const tent0 = envR.DB.db.prepare("SELECT COUNT(*) AS n FROM tentativas").get().n;
    x = await t("/api/residente/entrar", { nome: "Bruno Lima", senha: "qualquer-uma", criar: true, ano: "R2" });
    confere("0.26b homônimo: 'primeiro acesso' com nome que já tem senha diz nome_em_uso, sem conferir a senha nem contar tentativa", x.status === 409 && x.json.erro === "nome_em_uso" && envR.DB.db.prepare("SELECT COUNT(*) AS n FROM tentativas").get().n === tent0, x.status + " " + x.json.erro);

    /* 0.26b: caso sem a leitura travada não recebe resultado e sai de vez quando apagado */
    x = await t("/api/residente/entrar", { nome: "Carlos Melo", senha: "senha-carlos", criar: true, ano: "R1" });
    const tokC = x.json.token, idC = x.json.id;
    const casoC = { ...casoR, id: "caso-sem-leitura", codigo: "C-01", dados: { ...casoR.dados, estudo: { nivelLeitor: "R1" } } };
    x = await t("/api/casos/salvar", { token: tokC, caso: casoC, imagens: { ap: imagem } });
    const salvouC = x.status === 200;
    x = await t("/api/residente/desfecho", { token: tokC, id: "caso-sem-leitura", desfecho: { partes: "2", fonte: "tc" } });
    const y1 = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-sem-leitura", desfecho: { partes: "2", fonte: "tc" } });
    confere("0.26b resultado: sem a leitura de antes travada, nem o residente nem o responsável marcam o resultado", salvouC && x.status === 409 && x.json.erro === "sem_leitura" && y1.status === 409 && y1.json.erro === "sem_leitura", x.json.erro + " " + y1.json.erro);
    envR.DB.db.prepare("UPDATE casos SET desfecho = ? WHERE id = 'caso-sem-leitura'").run(JSON.stringify({ partes: "2", fonte: "tc" }));   // dado antigo, de antes da regra
    x = await t("/api/casos/listar", { token: tokC });
    const y2 = await t("/api/casos/abrir", { token: tokC, id: "caso-sem-leitura" });
    confere("0.26b resultado: o residente não vê resultado de caso sem a leitura dele (lista e abrir)", x.json.casos[0].desfecho === null && y2.json.caso.desfecho === null, JSON.stringify(x.json.casos[0].desfecho));
    {   /* 0.29: a leitura do app que vai no resumo do estudo só volta ao residente depois da trava; o responsável vê sempre */
      const antesE = envR.DB.db.prepare("SELECT estudo FROM casos WHERE id = 'caso-sem-leitura'").get().estudo, e = { ...(JSON.parse(antesE || "null") || {}), antes: null, ia: { vistas: ["ap"], fratura: "sim", partes: "4" } };
      envR.DB.db.prepare("UPDATE casos SET estudo = ? WHERE id = 'caso-sem-leitura'").run(JSON.stringify(e));
      const l = await t("/api/casos/listar", { token: tokC }), a = await t("/api/casos/abrir", { token: tokC, id: "caso-sem-leitura" }), ad = await t("/api/casos/abrir", { codigo: "admin-teste-9", id: "caso-sem-leitura" });
      confere("0.29 o residente não recebe a leitura do app no resumo do estudo antes de travar a dele (lista e abrir); o responsável recebe", l.json.casos[0].estudo.ia === null && a.json.caso.estudo.ia === null && !!ad.json.caso.estudo.ia && ad.json.caso.estudo.ia.partes === "4", JSON.stringify([l.json.casos[0].estudo.ia, a.json.caso.estudo.ia]));
      envR.DB.db.prepare("UPDATE casos SET estudo = ? WHERE id = 'caso-sem-leitura'").run(antesE);
    }
    const dia0 = new Date().toISOString().slice(0, 10);
    const nCasosC = () => (envR.DB.db.prepare("SELECT n FROM limites WHERE chave = ? AND dia = ?").get("casos:r" + idC, dia0) || {}).n || 0;
    const nAntes = nCasosC();
    envR.DB.db.prepare("INSERT INTO limites (chave, dia, n) VALUES (?, ?, 160) ON CONFLICT (chave, dia) DO UPDATE SET n = 160").run("fotos:r" + idC, dia0);
    x = await t("/api/casos/salvar", { token: tokC, caso: { ...casoC, id: "caso-foto-demais" }, imagens: { ap: imagem } });
    confere("0.26b tetos: passou do teto de imagens do dia, o caso novo é recusado e não gasta o teto de casos", x.status === 429 && x.json.erro === "limite_fotos" && nCasosC() === nAntes && !envR.DB.db.prepare("SELECT 1 FROM casos WHERE id = 'caso-foto-demais'").get(), x.status + " " + x.json.erro + " " + nCasosC() + "/" + nAntes);
    x = await t("/api/casos/apagar", { token: tokC, id: "caso-sem-leitura" });
    reg = envR.DB.db.prepare("SELECT acao, n FROM registro").all();
    confere("0.26b apagar: caso de residente sem a leitura travada sai de vez, e fica no registro", x.status === 200 && x.json.retirado !== true && !envR.DB.db.prepare("SELECT 1 FROM casos WHERE id = 'caso-sem-leitura'").get() && ![...envR.FOTOS.m.keys()].some((k) => k.startsWith("img/caso-sem-leitura/")) && reg.some((g) => g.acao === "apagar_caso_com_resultado" && g.n === "caso-sem-leitura"), JSON.stringify(reg.slice(-1)));

    /* 0.26b: caso com a leitura travada não sai do estudo: é retirado da lista do residente */
    x = await t("/api/casos/apagar", { token: tokA2, id: "caso-res-1" });
    const rt = envR.DB.db.prepare("SELECT apagado_em, apagado_por, imagens, dados, mini, estudo, desfecho FROM casos WHERE id = 'caso-res-1'").get();
    reg = envR.DB.db.prepare("SELECT quem, acao, n FROM registro").all();
    confere("0.26b retirar: apagar o caso travado tira as imagens e os dados, guarda a leitura e o resultado, e fica no registro",
      x.status === 200 && x.json.retirado === true && rt && typeof rt.apagado_em === "string" && rt.apagado_por === "residente" && rt.imagens === "{}" && rt.dados === "{}" && rt.mini === null && JSON.parse(rt.estudo).antes.partes === "3" && JSON.parse(rt.desfecho).partes === "3"
      && ![...envR.FOTOS.m.keys()].some((k) => k.startsWith("img/caso-res-1/")) && reg.some((g) => g.acao === "retirar_caso" && g.n === "caso-res-1" && g.quem === "r:" + idA + " Ana Souza"), JSON.stringify(rt).slice(0, 140));
    x = await t("/api/casos/listar", { token: tokA2 });
    confere("0.26b retirar: sai da lista do residente, que diz quantos foram retirados", x.json.casos.length === 0 && x.json.retirados === 1, x.json.casos.length + " " + x.json.retirados);
    x = await t("/api/casos/salvar", { token: tokA2, caso: casoR, imagens: { ap: imagem } });
    confere("0.26b retirar: a fila do aparelho não faz o caso voltar", x.status === 409 && x.json.erro === "retirado", x.status + " " + x.json.erro);
    x = await t("/api/casos/abrir", { token: tokA2, id: "caso-res-1" });
    const y3 = await t("/api/residente/desfecho", { token: tokA2, id: "caso-res-1", desfecho: { partes: "3", fonte: "tc" } });
    confere("0.26b retirar: o residente não abre nem marca o caso retirado", x.status === 404 && y3.status === 404, x.status + " " + y3.status);
    pd = await t("/api/painel/dados", { codigo: "admin-teste-9" });
    const pcR = pd.json.casos.find((c) => c.id === "caso-res-1");
    x = await t("/api/painel/desfecho", { codigo: "admin-teste-9", id: "caso-res-1", desfecho: { partes: "3", luxacao: "nao", conduta: "placa", fonte: "tc", viuApp: "nao" } });
    confere("0.26b retirar: o caso continua no painel, marcado como retirado, e o responsável ainda marca o resultado", pcR && typeof pcR.retirado_em === "string" && pcR.retirado_por === "residente" && pcR.estudo.antes.partes === "3" && x.status === 200 && x.json.desfechoQuem === "responsavel", JSON.stringify(pcR || {}).slice(0, 140));
    x = await t("/api/residente/sair", { token: tokA2 });
    const depois = await t("/api/residente/eu", { token: tokA2 });
    confere("sair: encerra a sessão deste aparelho", x.status === 200 && depois.status === 401, depois.status);

    /* 0.26b: apagar o residente (pedido de exclusão da conta) */
    x = await t("/api/painel/apagar_residente", { codigo: "admin-teste-9", residente: idA });
    confere("0.26b apagar o residente: sem a confirmação explícita é recusado", x.status === 400 && x.json.erro === "dados_invalidos" && envR.DB.db.prepare("SELECT 1 FROM residentes WHERE id = ?").get(idA), x.json.erro);
    x = await t("/api/painel/apagar_residente", { codigo: "codigo-teste-1", residente: idA, confirmar: true });
    confere("0.26b apagar o residente: médico sem código de administrador não apaga", x.status === 404, x.status);
    x = await t("/api/painel/apagar_residente", { codigo: "admin-teste-9", residente: idA, confirmar: true });
    const regA = envR.DB.db.prepare("SELECT quem FROM registro").all().map((g) => g.quem);
    confere("0.26b apagar o residente: saem o cadastro, as sessões e os casos (também o retirado); no registro, o nome vira só o número",
      x.status === 200 && x.json.casos === 1 && !envR.DB.db.prepare("SELECT 1 FROM residentes WHERE id = ?").get(idA) && !envR.DB.db.prepare("SELECT 1 FROM sessoes WHERE residente_id = ?").get(idA)
      && !envR.DB.db.prepare("SELECT 1 FROM casos WHERE residente_id = ? OR dono = ?").get(idA, "r:" + idA) && !regA.some((q) => /Ana Souza/.test(q)) && regA.includes("r:" + idA + " (excluído)"), JSON.stringify(regA.filter((q) => q.startsWith("r:"))));
    x = await t("/api/painel/dados", { codigo: "admin-teste-9" });
    confere("0.26b apagar o residente: o painel não mostra mais o residente nem os casos dele", x.json.residentes.every((q) => q.id !== idA) && x.json.casos.every((c) => c.residente_id !== idA), x.json.residentes.length);

    /* o código de acesso errado (janela de 10 minutos por rede) está mais abaixo, no bloco da revisão de segurança */

    /* servidor sem nenhum código configurado: o residente entra mesmo assim; o código, não */
    const envS = { ...env, CODIGOS: "", CODIGO_ADMIN: "", DB: d1(), FOTOS: kv() };
    x = await t("/api/residente/entrar", { nome: "Carla Dias", senha: "senha-carla", criar: true, ano: "R3" }, envS);
    const y = await t("/api/casos/listar", { token: x.json.token }, envS);
    const z = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, envS);
    confere("sem códigos no servidor: o residente usa o banco; o pedido com código continua indisponível", x.status === 200 && y.status === 200 && z.status === 503, `${x.status} ${y.status} ${z.status}`);

    /* banco publicado antes da 0.26: a tabela casos ganha as colunas novas sem perder o que tinha */
    const envV = { ...env, DB: d1(), FOTOS: kv() };
    envV.DB.db.exec("CREATE TABLE casos (id TEXT PRIMARY KEY, dono TEXT NOT NULL, codigo TEXT, criado TEXT, alterado TEXT, exportado TEXT, conferido INTEGER NOT NULL DEFAULT 0, vistas TEXT NOT NULL DEFAULT '[]', n_pontos INTEGER NOT NULL DEFAULT 0, n_caixas INTEGER NOT NULL DEFAULT 0, mini TEXT, dados TEXT NOT NULL, imagens TEXT NOT NULL DEFAULT '{}')");
    envV.DB.db.prepare("INSERT INTO casos (id, dono, criado, alterado, dados) VALUES ('velho-1', 'ana', '2026-12-01', '2026-12-01', '{}')").run();
    x = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, envV);
    const colsV = envV.DB.db.prepare("PRAGMA table_info(casos)").all().map((c) => c.name);
    confere("banco antigo: ganha as colunas dos residentes e o caso antigo continua na lista", x.status === 200 && x.json.casos.length === 1 && x.json.casos[0].estudo === null && ["residente_id", "ano_no_caso", "estudo", "desfecho", "desfecho_em", "desfecho_quem", "desfecho_trocas"].every((c) => colsV.includes(c)), colsV.slice(-7).join(","));
  }
  { /* 0.26b, revisão de segurança do servidor: código de acesso por janela, ordem KV -> banco, corridas no resultado e no salvar, tetos em tamanho */
    const t = (rota, corpo, e, ip) => pede(rota, corpo, { env: e, ip });
    const novoEnv = (ms) => ({ ...env, DB: d1(ms), FOTOS: kv() });
    const conta = (lista) => lista.reduce((o, s) => ({ ...o, [s]: (o[s] || 0) + 1 }), {});
    // relógio de mentira, só para as janelas do código de acesso (o servidor lê a hora em Date.now())
    const agoraDeVerdade = Date.now;
    let relogio = null;
    Date.now = () => (relogio == null ? agoraDeVerdade.call(Date) : relogio);
    try {
      const J0 = Date.parse("2026-12-24T13:00:00Z"), MIN = 60000, HOSPITAL = "200.20.20.20";   // 13:00 é começo de janela de 10 minutos
      let e = novoEnv();
      relogio = J0 + 2.5 * MIN;
      const dez = [];
      for (let i = 0; i < 10; i++) dez.push((await t("/api/casos/listar", { codigo: "codigo-errado-" + i }, e, HOSPITAL)).status);
      let x = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, HOSPITAL);
      let y = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, "177.1.1.1");
      confere("seg código: 10 códigos errados na janela e a rede espera até a janela acabar (faltam 8 minutos), mesmo com o código certo; outra rede não espera",
        dez.every((s) => s === 401) && x.status === 429 && x.json.erro === "aguarde" && x.json.minutos === 8 && y.status === 200, JSON.stringify(conta(dez)) + " | " + x.status + " " + x.json.erro + " " + x.json.minutos + " | outra rede " + y.status);
      relogio = J0 + 10 * MIN + 1000;
      x = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, HOSPITAL);
      y = await t("/api/casos/listar", { codigo: "codigo-errado-0" }, e, HOSPITAL);
      const z = await t("/api/painel/dados", { codigo: "admin-teste-9" }, e, HOSPITAL);
      confere("seg código: a espera acaba com a janela e não dobra: na janela seguinte o código certo entra, e um erro novo é só um erro", x.status === 200 && y.status === 401 && z.status === 200, x.status + " " + y.status + " " + z.status);

      e = novoEnv();
      for (let i = 0; i < 9; i++) await t("/api/casos/listar", { codigo: "codigo-errado-" + i }, e, HOSPITAL);
      x = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, HOSPITAL);
      y = await t("/api/casos/listar", { codigo: "codigo-teste-2" }, e, HOSPITAL);
      const erros9 = e.DB.db.prepare("SELECT falhas FROM tentativas").all().map((l) => l.falhas).join();
      const decimo = await t("/api/casos/listar", { codigo: "codigo-errado-9" }, e, HOSPITAL);
      const depois = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, HOSPITAL);
      confere("seg código: um acerto não apaga os erros dos outros (9 erros e 2 acertos: a conta fica em 9; o 10º erro fecha a janela)",
        x.status === 200 && y.status === 200 && erros9 === "9" && decimo.status === 401 && depois.status === 429, x.status + " " + y.status + " | conta " + erros9 + " | " + decimo.status + " " + depois.status);

      // pedidos ao mesmo tempo, com o banco a 2 ms por ida: a conta é feita antes de o código ser conferido
      e = novoEnv(2);
      let rs = await Promise.all(Array.from({ length: 100 }, (_, i) => t("/api/entrar", { codigo: "codigo-errado-" + i }, e, HOSPITAL)));
      let st = conta(rs.map((r) => r.status));
      confere("seg código: 100 códigos errados ao mesmo tempo, da mesma rede: só 10 são conferidos, os outros 90 esperam", st[401] === 10 && st[429] === 90, JSON.stringify(st));
      e = novoEnv(2);
      rs = await Promise.all(Array.from({ length: 8 }, (_, i) => t("/api/entrar", { codigo: i % 2 ? "codigo-teste-1" : "codigo-teste-2" }, e, HOSPITAL)));
      st = conta(rs.map((r) => r.status));
      const sobra = e.DB.db.prepare("SELECT falhas FROM tentativas").all().map((l) => l.falhas).join();
      confere("seg código: 8 pedidos com código certo ao mesmo tempo entram todos, e cada um desfaz a sua reserva (a conta volta a zero)", st[200] === 8 && sobra === "0", JSON.stringify(st) + " | conta " + sobra);

      // aparelho esquecido com código revogado, reenviando como a fila do app (15 s, dobrando até 5 minutos), das 20h às 7h
      e = novoEnv();
      const T0 = Date.parse("2026-12-24T23:00:00Z");
      const noite = [];
      relogio = T0;
      for (let n = 1; relogio < T0 + 11 * 60 * MIN; n++) {
        noite.push((await t("/api/casos/listar", { codigo: "codigo-errado-0" }, e, HOSPITAL)).status);
        relogio += Math.min(5 * MIN, 15000 * 2 ** (n - 1));
      }
      relogio = T0 + 11 * 60 * MIN;
      x = await t("/api/casos/listar", { codigo: "codigo-teste-1" }, e, HOSPITAL);
      y = await t("/api/painel/dados", { codigo: "admin-teste-9" }, e, HOSPITAL);
      confere("seg código: um aparelho esquecido com código revogado, reenviando a noite inteira, não tranca a rede: de manhã a médica e o responsável entram",
        noite.length > 100 && noite.every((s) => s === 401) && x.status === 200 && y.status === 200, noite.length + " pedidos " + JSON.stringify(conta(noite)) + " | 7h: " + x.status + " " + y.status);
      relogio = null;

      /* ---- residentes para os testes seguintes ---- */
      e = novoEnv();
      const banco = e.DB.db, ADM = "admin-teste-9";
      const entra = async (nome) => (await t("/api/residente/entrar", { nome, senha: "segredo-1", criar: true, ano: "R2" }, e)).json;
      let nFoto = 0;
      const foto = () => "/9j/" + ("A" + String(++nFoto).padStart(3, "0")).repeat(500);   // um JPEG de mentira diferente a cada chamada (2.004 sinais)
      const leituraDe = (partes) => ({ conduta: "fixacao", certeza: 3, partes, luxacao: "nao", headSplit: "nao", iaUsada: false, hora: "2026-12-24T10:01:00Z" });
      // caso de residente; "partes" é a leitura de antes já travada (sem ela, o caso ainda não entrou no estudo)
      const casoDe = (id, partes, extra = {}) => ({ id, codigo: id.slice(0, 20), criado: "2026-12-24T10:00:00.000Z", alterado: "2026-12-24T10:00:00.000Z", conferido: true, nPontos: 9, nCaixas: 1, mini: null,
        dados: { app: "umero-proximal-rx", semIdentificacao: true, pontos: {}, achados: { partes: "3", lux: "nao" }, banco: { conduta: "placa" }, paciente: { idade: 71 },
          estudo: partes ? { nivelLeitor: "R2", segundosAteResultado: 95, leituraAntes: leituraDe(partes) } : { nivelLeitor: "R2" }, ...extra } });
      const salva = (tok, caso, imagens = {}) => t("/api/casos/salvar", { token: tok, caso, imagens }, e);
      const linha = (id) => banco.prepare("SELECT * FROM casos WHERE id = ?").get(id);
      const noKv = (id) => [...e.FOTOS.m.keys()].filter((k) => k.startsWith("img/" + id + "/")).length;
      const acoes = (id) => banco.prepare("SELECT acao FROM registro WHERE n = ? ORDER BY id").all(id).map((g) => g.acao).join();
      // o que ficou na linha do caso; null quando a linha ou o campo não existe (uma regressão aparece como FAIL, não como erro do teste)
      const lj = (v) => { try { return JSON.parse(v) || {}; } catch { return {}; } };
      const travada = (l) => (lj(l && l.estudo).antes || {}).partes || null;                       // a leitura de antes na coluna estudo
      const travadaNosDados = (l) => ((lj(l && l.dados).estudo || {}).leituraAntes || {}).partes || null;   // e dentro dos dados
      const achado = (l) => (lj(l && l.dados).achados || {}).partes || null;
      const resultado = (l) => lj(l && l.desfecho).partes || null;
      const campo = (l, c) => (l ? l[c] : undefined);
      // corrida de propósito: logo antes da 1ª ida ao banco de "pedido" que casar com "quando", "outro" roda inteiro (o pedido que chega no meio)
      const noMeio = async (quando, outro, pedido) => {
        let meio = null, entrou = false;
        e.DB.antes = async (sql, args) => { if (!entrou && quando(sql, args)) { entrou = true; meio = await outro(); } };
        try { return [await pedido(), meio, entrou]; } finally { e.DB.antes = null; }
      };

      /* ---- SERVIDOR-02: as imagens saem do KV antes de o banco mudar; se o KV falha no meio, repetir funciona ---- */
      const eva = await entra("Eva Prado");
      for (const id of ["seg-e1", "seg-e2"]) await salva(eva.token, casoDe(id, "3"), { ap: foto(), pf: foto() });
      let exclusoes = 0;
      e.FOTOS.falhaDel = () => ++exclusoes >= 2;   // o KV aceita uma exclusão e passa a falhar
      x = await t("/api/painel/apagar_residente", { codigo: ADM, residente: eva.id, confirmar: true }, e);
      let ficou = banco.prepare("SELECT (SELECT COUNT(*) FROM residentes WHERE id = ?1) AS res, (SELECT COUNT(*) FROM casos WHERE residente_id = ?1) AS casos, (SELECT COUNT(*) FROM sessoes WHERE residente_id = ?1) AS sess, (SELECT COUNT(*) FROM registro WHERE acao = 'apagar_residente') AS reg").get(eva.id);
      confere("seg apagar o residente: o KV falha no meio -> erro, e o banco fica como estava (cadastro, casos e sessão), sem nada no registro", x.status === 500 && ficou.res === 1 && ficou.casos === 2 && ficou.sess === 1 && ficou.reg === 0, x.status + " " + JSON.stringify(ficou));
      e.FOTOS.falhaDel = null;
      x = await t("/api/painel/apagar_residente", { codigo: ADM, residente: eva.id, confirmar: true }, e);
      ficou = banco.prepare("SELECT (SELECT COUNT(*) FROM residentes WHERE id = ?1) AS res, (SELECT COUNT(*) FROM casos WHERE residente_id = ?1) AS casos, (SELECT COUNT(*) FROM sessoes WHERE residente_id = ?1) AS sess, (SELECT COUNT(*) FROM registro WHERE acao = 'apagar_residente') AS reg").get(eva.id);
      confere("seg apagar o residente: a nova tentativa termina o serviço: nada no banco, nenhuma imagem no KV, e a exclusão no registro", x.status === 200 && x.json.casos === 2 && ficou.res === 0 && ficou.casos === 0 && ficou.sess === 0 && ficou.reg === 1 && noKv("seg-e1") + noKv("seg-e2") === 0, x.status + " " + JSON.stringify(ficou) + " | KV " + (noKv("seg-e1") + noKv("seg-e2")));

      const fabio = await entra("Fabio Lima");
      await salva(fabio.token, casoDe("seg-f1", "3"), { ap: foto(), pf: foto() });
      await salva(fabio.token, casoDe("seg-f2", null), { ap: foto() });
      e.FOTOS.falhaDel = () => true;
      x = await t("/api/casos/apagar", { token: fabio.token, id: "seg-f1" }, e);
      y = await t("/api/casos/apagar", { token: fabio.token, id: "seg-f2" }, e);
      let l1 = linha("seg-f1"), l2 = linha("seg-f2");
      confere("seg retirar e apagar caso: com o KV falhando -> erro, e os casos ficam como estavam (não retirado, não apagado, com as imagens), sem registro",
        x.status === 500 && y.status === 500 && l1 && l1.apagado_em === null && l1.dados.length > 2 && noKv("seg-f1") === 2 && l2 && noKv("seg-f2") === 1 && acoes("seg-f1") === "" && acoes("seg-f2") === "", x.status + " " + y.status + " | KV " + noKv("seg-f1") + "+" + noKv("seg-f2") + " | registro '" + acoes("seg-f1") + acoes("seg-f2") + "'");
      e.FOTOS.falhaDel = null;
      x = await t("/api/casos/apagar", { token: fabio.token, id: "seg-f1" }, e);
      y = await t("/api/casos/apagar", { token: fabio.token, id: "seg-f2" }, e);
      l1 = linha("seg-f1"); l2 = linha("seg-f2");
      confere("seg retirar e apagar caso: a nova tentativa funciona (o travado é retirado, o outro sai de vez), sem imagem no KV e com o registro",
        x.status === 200 && x.json.retirado === true && y.status === 200 && y.json.retirado !== true && l1 && typeof l1.apagado_em === "string" && l1.dados === "{}" && l1.imagens === "{}" && travada(l1) === "3" && !l2
        && noKv("seg-f1") + noKv("seg-f2") === 0 && acoes("seg-f1") === "retirar_caso" && acoes("seg-f2") === "apagar_caso", x.status + " " + y.status + " | registro " + acoes("seg-f1") + " " + acoes("seg-f2"));
      // um salvar com imagem nova chega enquanto o caso é retirado (depois de as imagens lidas saírem do KV): a imagem nova também sai
      await salva(fabio.token, casoDe("seg-f3", "3"), { ap: foto() });
      let [a, b, entrou] = await noMeio((sql) => sql.includes("UPDATE casos SET apagado_em"), () => salva(fabio.token, casoDe("seg-f3", "3"), { pf: foto() }), () => t("/api/casos/apagar", { token: fabio.token, id: "seg-f3" }, e));
      l1 = linha("seg-f3");
      confere("seg retirar: a imagem que um salvar pôs no meio do caminho não fica sem dono no KV", entrou && b.status === 200 && a.status === 200 && a.json.retirado === true && campo(l1, "imagens") === "{}" && campo(l1, "dados") === "{}" && noKv("seg-f3") === 0, a.status + " " + b.status + " | KV " + noKv("seg-f3"));
      // a leitura trava enquanto o caso (lido ainda sem leitura) é apagado: o caso é retirado, não apagado
      await salva(fabio.token, casoDe("seg-f4", null), { ap: foto() });
      [a, b, entrou] = await noMeio((sql) => sql.includes("DELETE FROM casos WHERE id"), () => salva(fabio.token, casoDe("seg-f4", "2")), () => t("/api/casos/apagar", { token: fabio.token, id: "seg-f4" }, e));
      l1 = linha("seg-f4");
      confere("seg apagar: a leitura que trava enquanto o caso é apagado não se perde: o caso é retirado, com a leitura, e o registro diz 'retirar'",
        entrou && b.status === 200 && a.status === 200 && a.json.retirado === true && l1 && typeof l1.apagado_em === "string" && travada(l1) === "2" && noKv("seg-f4") === 0 && acoes("seg-f4") === "retirar_caso", a.status + " " + JSON.stringify(a.json) + " | registro " + acoes("seg-f4"));

      /* ---- SERVIDOR-05: residente e responsável marcam o resultado ao mesmo tempo ---- */
      const gil = await entra("Gil Rocha");
      const dRes = { partes: "3", luxacao: "nao", conduta: "placa", fonte: "staff", viuApp: "nao" }, dAdm = { partes: "4", luxacao: "anterior", conduta: "reversa", fonte: "dois_staff", viuApp: "nao" };
      const marcaRes = (id, d) => t("/api/residente/desfecho", { token: gil.token, id, desfecho: d }, e), marcaAdm = (id, d) => t("/api/painel/desfecho", { codigo: ADM, id, desfecho: d }, e);
      await salva(gil.token, casoDe("seg-g1", "3"), { ap: foto() });
      // os dois leem "sem resultado"; o do responsável é gravado primeiro e o do residente chega logo depois
      [a, b, entrou] = await noMeio((sql, args) => sql.startsWith("UPDATE casos SET desfecho = ?, desfecho_em") && args.includes("residente"), () => marcaAdm("seg-g1", dAdm), () => marcaRes("seg-g1", dRes));
      l1 = linha("seg-g1");
      confere("seg resultado: marcados ao mesmo tempo, vale o do responsável, e o residente recebe 'corrigido_pelo_responsavel'",
        entrou && b.status === 200 && a.status === 409 && a.json.erro === "corrigido_pelo_responsavel" && campo(l1, "desfecho_quem") === "responsavel" && resultado(l1) === "4", a.status + " " + a.json.erro + " | ficou o do " + campo(l1, "desfecho_quem"));
      await salva(gil.token, casoDe("seg-g2", "3"), { ap: foto() });
      banco.prepare("UPDATE casos SET desfecho = ?, desfecho_quem = NULL WHERE id = 'seg-g2'").run(JSON.stringify(dAdm));   // dado antigo: resultado sem dizer de quem é
      x = await marcaRes("seg-g2", dRes);
      confere("seg resultado: resultado antigo, sem dizer de quem é, não conta como do responsável: o residente ainda troca", x.status === 200 && campo(linha("seg-g2"), "desfecho_quem") === "residente", x.status + " " + campo(linha("seg-g2"), "desfecho_quem"));
      // o responsável confirma o que viu enquanto o residente troca: vale o que o responsável confirmou
      await salva(gil.token, casoDe("seg-g3", "3"), { ap: foto() });
      await marcaRes("seg-g3", dRes);
      [a, b, entrou] = await noMeio((sql, args) => sql.startsWith("UPDATE casos SET desfecho_residente = CASE") && args.includes("responsavel"), () => marcaRes("seg-g3", { ...dRes, partes: "2" }), () => marcaAdm("seg-g3", dRes));
      l1 = linha("seg-g3");
      confere("seg resultado: o responsável confirma enquanto o residente troca: fica o resultado que o responsável viu e confirmou", entrou && a.status === 200 && campo(l1, "desfecho_quem") === "responsavel" && resultado(l1) === "3", a.status + " " + b.status + " | partes " + resultado(l1) + " do " + campo(l1, "desfecho_quem"));

      /* ---- SERVIDOR-06: salvar ao mesmo tempo que a trava da leitura ou que a retirada ---- */
      const hugo = await entra("Hugo Maia");
      const salvaAdm = (caso) => t("/api/casos/salvar", { codigo: ADM, caso, imagens: {} }, e);
      await salva(hugo.token, casoDe("seg-h1", null), { ap: foto() });
      // o responsável lê o caso ainda sem leitura; a trava do residente chega; só então a gravação do responsável vai ao banco
      [a, b, entrou] = await noMeio((sql) => sql.startsWith("INSERT INTO casos"), () => salva(hugo.token, casoDe("seg-h1", "3")), () => salvaAdm(casoDe("seg-h1", null, { achados: { partes: "4", lux: "nao" } })));
      l1 = linha("seg-h1");
      x = await t("/api/residente/desfecho", { token: hugo.token, id: "seg-h1", desfecho: dRes }, e);
      confere("seg salvar: a gravação do responsável que cruza com a trava do residente não apaga a leitura (coluna e dados), e o resultado pode ser marcado",
        entrou && a.status === 200 && b.status === 200 && travada(l1) === "3" && travadaNosDados(l1) === "3" && achado(l1) === "4" && typeof campo(l1, "antes_em") === "string" && x.status === 200, a.status + " " + b.status + " | antes " + travada(l1) + " | resultado " + x.status);
      // o responsável grava o caso já travado, com outra leitura dentro dos dados (ou sem estudo nenhum): estudo, hora da trava e dados.estudo ficam como estavam
      const antesEm = campo(l1, "antes_em");
      x = await salvaAdm({ ...casoDe("seg-h1", "4", { achados: { partes: "2", lux: "nao" } }), alterado: "2026-12-24T12:00:00.000Z" });
      l1 = linha("seg-h1");
      const semEstudo = casoDe("seg-h1", null); delete semEstudo.dados.estudo;
      y = await salvaAdm(semEstudo);
      const l1b = linha("seg-h1");
      confere("seg salvar: o responsável não mexe no estudo nem no estudo de dentro dos dados do caso de residente; o resto que ele mudou é gravado",
        x.status === 200 && y.status === 200 && travada(l1) === "3" && lj(campo(l1, "estudo")).nivel === "R2" && campo(l1, "antes_em") === antesEm && travadaNosDados(l1) === "3" && achado(l1) === "2" && travadaNosDados(l1b) === "3" && travada(l1b) === "3" && !acoes("seg-h1").includes("tentou_trocar_leitura"), travada(l1) + " " + travadaNosDados(l1) + " " + achado(l1) + " | " + travadaNosDados(l1b));
      // dois aparelhos do mesmo residente travam leituras diferentes ao mesmo tempo: vale a primeira que chegou ao banco
      await salva(hugo.token, casoDe("seg-h2", null), { ap: foto() });
      [a, b, entrou] = await noMeio((sql) => sql.startsWith("INSERT INTO casos"), () => salva(hugo.token, casoDe("seg-h2", "2")), () => salva(hugo.token, casoDe("seg-h2", "4")));
      l1 = linha("seg-h2");
      confere("seg salvar: duas travas ao mesmo tempo: vale a primeira que chegou ao banco (coluna e dados), e a outra fica no registro",
        entrou && a.status === 200 && b.status === 200 && travada(l1) === "2" && travadaNosDados(l1) === "2" && acoes("seg-h2") === "tentou_trocar_leitura", "antes " + travada(l1) + " | dados " + travadaNosDados(l1) + " | " + acoes("seg-h2"));
      // o caso é retirado enquanto um salvar com imagem nova anda: nada é gravado, a imagem nova sai do KV e os tetos voltam
      const dia = new Date().toISOString().slice(0, 10);
      const teto = (chave) => (banco.prepare("SELECT n FROM limites WHERE chave = ? AND dia = ?").get(chave, dia) || {}).n || 0;
      const poeTeto = (chave, n) => banco.prepare("INSERT INTO limites (chave, dia, n) VALUES (?, ?, ?) ON CONFLICT (chave, dia) DO UPDATE SET n = excluded.n").run(chave, dia, n);
      await salva(hugo.token, casoDe("seg-h3", "3"), { ap: foto() });
      const tetosAntes = [teto("fotos:r" + hugo.id), teto("fotos:residentes"), teto("tam:r" + hugo.id), teto("tam:residentes")].join();
      [a, b, entrou] = await noMeio((sql) => sql.startsWith("INSERT INTO casos"), () => t("/api/casos/apagar", { token: hugo.token, id: "seg-h3" }, e), () => salva(hugo.token, casoDe("seg-h3", "3"), { pf: foto() }));
      l1 = linha("seg-h3");
      const tetosDepois = [teto("fotos:r" + hugo.id), teto("fotos:residentes"), teto("tam:r" + hugo.id), teto("tam:residentes")].join();
      confere("seg salvar: o salvar que cruza com a retirada recebe 'retirado', não devolve dados nem imagem ao caso, tira do KV a imagem que acabou de pôr e não gasta os tetos",
        entrou && b.status === 200 && b.json.retirado === true && a.status === 409 && a.json.erro === "retirado" && typeof campo(l1, "apagado_em") === "string" && campo(l1, "dados") === "{}" && campo(l1, "imagens") === "{}" && noKv("seg-h3") === 0 && tetosDepois === tetosAntes, a.status + " " + a.json.erro + " | dados " + campo(l1, "dados") + " | KV " + noKv("seg-h3") + " | tetos " + tetosAntes + " -> " + tetosDepois);

      /* ---- SERVIDOR-03: dados em bytes, imagens também pelo tamanho, e casos novos de todos os residentes ---- */
      const iris = await entra("Iris Leal");
      x = await salva(iris.token, casoDe("seg-i0", "3", { obs: "€".repeat(70_000) }), { ap: foto() });   // 70 mil sinais, 210 mil bytes
      y = await salva(iris.token, casoDe("seg-i1", "3", { obs: "€".repeat(60_000) }), { ap: foto() });   // 180 mil bytes: cabe
      confere("seg tetos: os dados do residente contam em bytes (210 mil bytes em 70 mil sinais são recusados; 180 mil bytes cabem)", x.status === 413 && x.json.erro === "grande_demais" && !linha("seg-i0") && y.status === 200, x.status + " " + x.json.erro + " | " + y.status);
      const tam0 = teto("tam:r" + iris.id), tamTodos0 = teto("tam:residentes"), f1 = foto();
      await salva(iris.token, casoDe("seg-i2", "3"), { ap: f1 });
      await salva(iris.token, casoDe("seg-i2", "3"), { ap: f1 });   // a fila reenvia a mesma imagem: não conta de novo
      confere("seg tetos: cada imagem gravada soma o seu tamanho ao teto do residente e ao de todos; a mesma imagem reenviada não soma", teto("tam:r" + iris.id) - tam0 === f1.length && teto("tam:residentes") - tamTodos0 === f1.length, (teto("tam:r" + iris.id) - tam0) + " de " + f1.length);
      const nFotos = teto("fotos:r" + iris.id), nCasos = teto("casos:r" + iris.id), kvAntes = e.FOTOS.m.size;
      poeTeto("tam:r" + iris.id, 80_000_000 - 1000);
      x = await salva(iris.token, casoDe("seg-i3", "3"), { ap: foto() });
      const naoGastou = teto("fotos:r" + iris.id) === nFotos && teto("casos:r" + iris.id) === nCasos && teto("tam:r" + iris.id) === 80_000_000 - 1000 && e.FOTOS.m.size === kvAntes && !linha("seg-i3");
      confere("seg tetos: passou do tamanho de imagens do dia do residente (80 milhões de sinais): 'limite_fotos', sem gravar e sem gastar os outros tetos", x.status === 429 && x.json.erro === "limite_fotos" && naoGastou, x.status + " " + x.json.erro + " | não gastou: " + naoGastou);
      poeTeto("tam:r" + iris.id, 0);
      poeTeto("tam:residentes", 270_000_000 - 1000);
      x = await salva(iris.token, casoDe("seg-i3", "3"), { ap: foto() });
      confere("seg tetos: passou do tamanho de imagens do dia de todos os residentes (270 milhões de sinais): 'limite_fotos'", x.status === 429 && x.json.erro === "limite_fotos" && !linha("seg-i3") && teto("tam:r" + iris.id) === 0, x.status + " " + x.json.erro);
      poeTeto("tam:residentes", 0);
      poeTeto("casos:residentes", 200);
      x = await salva(iris.token, casoDe("seg-i3", "3"), { ap: foto() });
      y = await salva(iris.token, casoDe("seg-i2", "3", { obs: "caso que já existia" }));
      confere("seg tetos: o 201º caso novo do dia, somando todos os residentes, é recusado com 'limite_casos'; caso que já existia continua sendo gravado",
        x.status === 429 && x.json.erro === "limite_casos" && !linha("seg-i3") && teto("casos:r" + iris.id) === nCasos && teto("casos:residentes") === 200 && y.status === 200, x.status + " " + x.json.erro + " | " + y.status);
      poeTeto("casos:residentes", 0);

      /* o plano grátis conta as idas ao banco: o pedido continua com poucas */
      const idas = async (pedido) => { let n = 0; e.DB.antes = () => { n++; }; try { await pedido(); } finally { e.DB.antes = null; } return n; };
      const nLista = await idas(() => t("/api/casos/listar", { codigo: "codigo-teste-1" }, e));
      const nSalva = await idas(() => salva(iris.token, casoDe("seg-i4", "3"), { ap: foto() }));
      const nApaga = await idas(() => t("/api/casos/apagar", { token: iris.token, id: "seg-i4" }, e));
      confere("seg: poucas idas ao banco por pedido (listar com código: 3; caso novo de residente com imagem: 4; retirar: 3)", nLista === 3 && nSalva === 4 && nApaga === 3, nLista + " " + nSalva + " " + nApaga);
    } finally { Date.now = agoraDeVerdade; }
  }
  console.log(falhas ? falhas + " FALHAS" : "TUDO OK");
  anthropicDeMentira.close();
  process.exitCode = falhas ? 1 : 0;
}
