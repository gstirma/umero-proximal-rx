// Testa o servidor neste computador, sem conta, sem chave e sem gastar nada.
// No lugar da Anthropic responde uma IA de mentira; no lugar do D1 e do KV da Cloudflare, um SQLite em memória e um mapa.
// Uso: node teste_local.mjs            roda os testes e sai
//      node teste_local.mjs --serve    fica no ar em http://localhost:8770 com o site (pasta docs) e a API, para testar no navegador
//      (com --serve, RESPOSTAS=<pasta com r1_ap.json, r2_ap.json, ...> faz a IA de mentira devolver esses arquivos)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import worker from "./src/worker.js";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const pedidosIa = [];
let modo = "ok";
const pasta = process.env.RESPOSTAS || "";
const FIXA = {
  1: { radiografia_de_ombro: true, fratura_umero_proximal: "sim", lado: "direito", umero_proximal: [100, 200, 600, 800], tracos: [{ traco: "colo_cirurgico", caixa: [200, 400, 500, 600], confianca: 0.8 }], partes_neer: "2", impaccao: "varo", luxacao: "nao", cominuicao_medial: null, comentario: "teste" },
  2: { pontos: { H1: [400, 200], H2: [420, 600] }, nao_visiveis: ["T1", "T2"] },
  tri: { radiografia: true, regiao_vista: "punho", incidencia: "PA", qualidade: "boa", motivo_qualidade: "", fratura: "duvida", achados: [{ tipo: "fratura", descricao: "possível traço no colo do escafoide", caixa: [420, 380, 560, 470], confianca: 0.45 }, { tipo: "sinal_indireto", descricao: "apagamento da faixa de gordura do escafoide", caixa: [380, 360, 600, 500], confianca: 0.3 }], conferir: ["cortical do colo do escafoide"], incidencias_a_mais: ["incidências de escafoide"], comentario: "teste" },
};

/* ---------- Anthropic de mentira ---------- */
function respostaDaIa(corpo) {
  const t = corpo.messages[0].content.find((b) => b.type === "text").text;
  if (t.includes("residentes de ortopedia")) return "Segue.\n" + JSON.stringify(FIXA.tri);
  const etapa = t.includes("recorte ampliado") ? 2 : 1;
  const vista = t.includes("perfil escapular") ? "pf" : t.includes("incidência axilar") ? "ax" : "ap";
  const arq = pasta ? path.join(pasta, `r${etapa}_${vista}.json`) : "";
  return "Segue a resposta.\n" + (arq && fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : JSON.stringify(FIXA[etapa]));
}
const anthropicDeMentira = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (c) => (dados += c));
  req.on("end", () => {
    const corpo = dados ? JSON.parse(dados) : {};
    pedidosIa.push({ url: req.url, beta: req.headers["anthropic-beta"], chave: req.headers["x-api-key"] || String(req.headers.authorization || "").replace(/^Bearer /, ""), corpo });
    res.setHeader("Content-Type", "application/json");
    if (modo === "limite") { res.statusCode = 429; res.end(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "teste" } })); return; }
    if (modo === "chave") { res.statusCode = 401; res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "teste" } })); return; }
    const recusa = modo === "recusa";
    res.end(JSON.stringify({ id: "msg_teste", type: "message", role: "assistant", model: corpo.model, stop_reason: recusa ? "refusal" : "end_turn", stop_sequence: null,
      content: recusa ? [] : [{ type: "text", text: modo === "formato" ? "não sei responder" : respostaDaIa(corpo) }], usage: { input_tokens: 2500, output_tokens: 900 } }));
  });
});
await new Promise((ok) => anthropicDeMentira.listen(0, "127.0.0.1", ok));

/* ---------- D1 e KV de mentira ---------- */
function d1() {
  const db = new DatabaseSync(":memory:");
  const limpa = (a) => a.map((v) => (v === undefined ? (() => { throw new Error("D1 não aceita undefined"); })() : typeof v === "boolean" ? (() => { throw new Error("D1 de teste: use 0 ou 1"); })() : v));
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Stmt(this.sql, limpa(a)); }
    async first(col) { const r = db.prepare(this.sql).get(...this.args); return r ? (col ? r[col] : { ...r }) : null; }
    async all() { return { success: true, results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })) }; }
    async run() { const i = db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: Number(i.changes) } }; }
  }
  return { db, prepare: (sql) => new Stmt(sql), batch: async (sts) => { const out = []; for (const s of sts) out.push(await s.run()); return out; } };
}
function kv() {
  const m = new Map();
  return {
    m,
    async get(k, o) { const v = m.get(k); if (!v) return null; const t = typeof o === "string" ? o : o && o.type; return t === "arrayBuffer" ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : new TextDecoder().decode(v); },
    async put(k, v) { m.set(k, new Uint8Array(v instanceof ArrayBuffer ? v : v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))); },
    async delete(k) { m.delete(k); },
  };
}

const base = `http://127.0.0.1:${anthropicDeMentira.address().port}`;
const env = { ANTHROPIC_API_KEY: "chave-de-teste", ANTHROPIC_BASE_URL: base, CODIGOS: "ana:codigo-teste-1, bruno:codigo-teste-2, codigo-sem-nome", CODIGO_ADMIN: "chefe:admin-teste-9",
  ORIGENS: "https://gstirma.github.io", ESFORCO: "medium", DB: d1(), FOTOS: kv() };
const imagem = "/9j/" + "A".repeat(2000);
const imagem2 = "/9j/" + "B".repeat(2400);

if (process.argv.includes("--serve")) {
  const docs = path.join(aqui, "..", "docs");
  /* como no servidor publicado: SEM_IA=1 tira a chave da IA; MODELO=<pasta com info.json> põe o modelo de verdade no KV, em partes */
  if (process.env.SEM_IA) env.ANTHROPIC_API_KEY = "";
  if (process.env.MODELO_ABERTO) env.MODELO_ABERTO = process.env.MODELO_ABERTO;
  if (process.env.MODELO) {
    const info = JSON.parse(fs.readFileSync(path.join(process.env.MODELO, "info.json"), "utf8"));
    const dados = fs.readFileSync(path.join(process.env.MODELO, info.arquivo)), PARTE = 20e6, partes = Math.ceil(dados.length / PARTE);
    for (let k = 0; k < partes; k++) await env.FOTOS.put(`modelo/${info.nome}/parte${k + 1}`, dados.subarray(k * PARTE, (k + 1) * PARTE));
    const { resultados, ...infoApp } = info;
    await env.FOTOS.put(`modelo/${info.nome}/info`, new TextEncoder().encode(JSON.stringify({ ...infoApp, partes })));
    console.log(`modelo ${info.nome} no KV de teste: ${partes} partes`);
  }
  const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
  http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://localhost:8770");
    // FOTO_TESTE=<arquivo>: uma foto de fora do repositório, servida só aqui, para testar a tela "Tem fratura?" com ela
    if (u.pathname === "/_foto_teste.jpg" && process.env.FOTO_TESTE) {
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
      fs.createReadStream(process.env.FOTO_TESTE).pipe(res);
      return;
    }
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
  }).listen(8770, "127.0.0.1", () => console.log("site e servidor de teste em http://localhost:8770 (códigos: codigo-teste-1, admin-teste-9)"));
} else {
  let falhas = 0;
  const confere = (nome, ok, obtido) => { if (!ok) falhas++; console.log((ok ? "ok  " : "FAIL") + " " + nome + " -> " + obtido); };
  const pede = async (rota, corpo, extra = {}) => {
    const metodo = extra.metodo || (corpo === undefined ? "GET" : "POST");
    const r = await worker.fetch(new Request("https://servidor" + rota, { method: metodo, headers: { "Content-Type": "application/json", Origin: extra.origem || "https://umero-proximal-rx.exemplo.workers.dev" },
      body: metodo === "POST" ? JSON.stringify(corpo) : undefined }), extra.env || env);
    return { status: r.status, cors: r.headers.get("Access-Control-Allow-Origin"), json: r.status === 204 ? null : await r.json() };
  };
  const bom = { codigo: "codigo-teste-1", vista: "ap", etapa: 1, imagem };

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
  const nIa = pedidosIa.length;
  r = await pede("/api/sugestao", { codigo: "codigo-teste-1", tipo: "triagem", regiao: "punho", idade: "crianca", imagem });
  const pt = pedidosIa[nIa] && pedidosIa[nIa].corpo.messages[0].content[1].text;
  confere("Tem fratura?: a pergunta é montada no servidor com a região e a idade", r.json.ok && r.json.resposta.fratura === "duvida" && pt.includes("Região informada: Punho") && pt.includes("Escafoide") && pt.includes("Fise"), r.json.resposta && r.json.resposta.fratura);
  for (const [nome, corpo] of [["região inválida", { regiao: "lua", idade: "adulto" }], ["idade inválida", { regiao: "punho", idade: "bebe" }]]) {
    r = await pede("/api/sugestao", { codigo: "codigo-teste-1", tipo: "triagem", imagem, ...corpo });
    confere("Tem fratura?: " + nome + " é recusada sem chamar a IA", r.status === 400 && pedidosIa.length === nIa + 1, r.json.erro);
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
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, id: "caso-sem-imagem" }, imagens: {} });
  confere("salvar: caso novo sem imagem é recusado", r.status === 400 && r.json.erro === "sem_imagem", r.json.erro);
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, id: "../x" }, imagens: { ap: imagem } });
  confere("salvar: identificador estranho é recusado", r.status === 400, r.json.erro);
  r = await pede("/api/casos/salvar", { codigo: "codigo-teste-1", caso: { ...caso, dados: { lixo: "x".repeat(1_000_001) } }, imagens: {} });
  confere("salvar: dados grandes demais são recusados", r.status === 413, r.json.erro);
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
  confere("treino: lista os casos, sem imagem e sem resposta ainda", r.json.casos.length === 2 && r.json.casos[1].obs === "orientação incerta" && r.json.respostas.length === 0 && !JSON.stringify(r.json).includes("/9j/"), r.json.casos.map((c) => c.codigo).join(","));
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
  /* modelo que roda no aparelho, em partes, só para quem tem código */
  await env.FOTOS.put("modelo/tem_fratura_v2/info", new TextEncoder().encode(JSON.stringify({ partes: 2, bytes: 5, corte_triagem: 0.023 })));
  await env.FOTOS.put("modelo/tem_fratura_v2/parte1", Uint8Array.from([1, 2, 3]));
  await env.FOTOS.put("modelo/tem_fratura_v2/parte2", Uint8Array.from([4, 5]));
  r = await pede("/api/modelo/info", { codigo: "codigo-teste-1", nome: "tem_fratura_v2" });
  confere("modelo: informações para quem tem código", r.status === 200 && r.json.info.partes === 2 && r.json.info.corte_triagem === 0.023, JSON.stringify(r.json));
  const parte = async (corpo) => { const x = await worker.fetch(new Request("https://servidor/api/modelo/parte", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }), env); return { status: x.status, tipo: x.headers.get("Content-Type"), bytes: [...new Uint8Array(await x.arrayBuffer())] }; };
  const p1 = await parte({ codigo: "codigo-teste-1", nome: "tem_fratura_v2", parte: 1 }), p2 = await parte({ codigo: "codigo-teste-1", nome: "tem_fratura_v2", parte: 2 });
  confere("modelo: as partes chegam em binário, na ordem", p1.status === 200 && p1.tipo === "application/octet-stream" && p1.bytes.join() === "1,2,3" && p2.bytes.join() === "4,5", p1.bytes.join() + "|" + p2.bytes.join());
  const sem = await parte({ codigo: "errado-123", nome: "tem_fratura_v2", parte: 1 }), p9 = await parte({ codigo: "codigo-teste-1", nome: "tem_fratura_v2", parte: 9 }), pr = await parte({ codigo: "codigo-teste-1", nome: "../x", parte: 1 });
  r = await pede("/api/modelo/info", { codigo: "codigo-teste-1", nome: "nao_existe" });
  confere("modelo: sem código, parte inexistente, nome estranho ou modelo inexistente", sem.status === 401 && p9.status === 404 && pr.status === 404 && r.status === 404, [sem.status, p9.status, pr.status, r.status].join(","));
  // MODELO_ABERTO: só o modelo sai sem código; o resto continua fechado
  const envAberto = { ...env, MODELO_ABERTO: "sim" };
  const e0 = await pede("/api/estado"), e1 = await pede("/api/estado", undefined, { env: envAberto });
  const iA = await pede("/api/modelo/info", { codigo: "", nome: "tem_fratura_v2" }, { env: envAberto });
  const pA = await worker.fetch(new Request("https://servidor/api/modelo/parte", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome: "tem_fratura_v2", parte: 1 }) }), envAberto);
  const tA = await pede("/api/treino/lista", { codigo: "" }, { env: envAberto }), cA = await pede("/api/casos/listar", { codigo: "errado-123" }, { env: envAberto });
  confere("modelo aberto: estado avisa, modelo sai sem código, treino e casos seguem fechados",
    e0.json.modelo_aberto === false && e1.json.modelo_aberto === true && iA.status === 200 && iA.json.info.partes === 2 && pA.status === 200 && tA.status === 401 && cA.status === 401,
    [e0.json.modelo_aberto, e1.json.modelo_aberto, iA.status, pA.status, tA.status, cA.status].join(","));
  // banco criado antes das colunas novas: elas são acrescentadas sozinhas
  const envVelho = { ...env, DB: d1(), FOTOS: kv() };
  envVelho.DB.db.exec("CREATE TABLE treino_casos (codigo TEXT PRIMARY KEY, base TEXT, obs TEXT, largura INTEGER, altura INTEGER, chave TEXT NOT NULL, criado TEXT)");
  envVelho.DB.db.prepare("INSERT INTO treino_casos (codigo, base, obs, largura, altura, chave, criado) VALUES ('RBF-0001', 'b', '', 1, 1, 'treino/RBF-0001', 'x')").run();
  r = await pede("/api/treino/lista", { codigo: "codigo-teste-1" }, { env: envVelho });
  confere("banco antigo: colunas novas acrescentadas, caso antigo continua visível", r.json.ok && r.json.casos.length === 1 && r.json.casos[0].vistas === 1, JSON.stringify(r.json.casos));
  console.log(falhas ? falhas + " FALHAS" : "TUDO OK");
  anthropicDeMentira.close();
  process.exitCode = falhas ? 1 : 0;
}
