// Testa o servidor neste computador, sem chave e sem gastar nada: uma IA de mentira responde no lugar da Anthropic.
// Uso: node teste_local.mjs            roda os testes e sai
//      node teste_local.mjs --serve    fica no ar em http://localhost:8770 para o teste do site no navegador
//      (com --serve, RESPOSTAS=<pasta com r1_ap.json, r2_ap.json, ...> faz a IA de mentira devolver esses arquivos)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import worker from "./src/worker.js";

const pedidos = [];
let modo = "ok";
const pasta = process.env.RESPOSTAS || "";
const FIXA = { 1: { radiografia_de_ombro: true, fratura_umero_proximal: "sim", lado: "direito", umero_proximal: [100, 200, 600, 800], tracos: [{ traco: "colo_cirurgico", caixa: [200, 400, 500, 600], confianca: 0.8 }], partes_neer: "2", impaccao: "varo", luxacao: "nao", cominuicao_medial: null, comentario: "teste" },
  2: { pontos: { H1: [400, 200], H2: [420, 600] }, nao_visiveis: ["T1", "T2"] } };

function respostaDaIa(corpo) {
  const texto = corpo.messages[0].content.find((b) => b.type === "text").text;
  const etapa = texto.includes("recorte ampliado") ? 2 : 1;
  const vista = texto.includes("perfil escapular") ? "pf" : texto.includes("incidência axilar") ? "ax" : "ap";
  const arq = pasta ? path.join(pasta, `r${etapa}_${vista}.json`) : "";
  const json = arq && fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : JSON.stringify(FIXA[etapa]);
  return "Segue a resposta.\n" + json;
}

const anthropicDeMentira = http.createServer((req, res) => {
  let dados = "";
  req.on("data", (c) => (dados += c));
  req.on("end", () => {
    const corpo = dados ? JSON.parse(dados) : {};
    pedidos.push({ url: req.url, beta: req.headers["anthropic-beta"], chave: req.headers["x-api-key"] || String(req.headers["authorization"] || "").replace(/^Bearer /, ""), corpo });
    res.setHeader("Content-Type", "application/json");
    if (modo === "limite") { res.statusCode = 429; res.end(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "teste" } })); return; }
    if (modo === "chave") { res.statusCode = 401; res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "teste" } })); return; }
    const recusa = modo === "recusa";
    res.end(JSON.stringify({ id: "msg_teste", type: "message", role: "assistant", model: corpo.model, stop_reason: recusa ? "refusal" : "end_turn", stop_sequence: null,
      content: recusa ? [] : [{ type: "text", text: modo === "formato" ? "não sei responder" : respostaDaIa(corpo) }], usage: { input_tokens: 2500, output_tokens: 900 } }));
  });
});
await new Promise((ok) => anthropicDeMentira.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${anthropicDeMentira.address().port}`;
const env = { ANTHROPIC_API_KEY: "chave-de-teste", ANTHROPIC_BASE_URL: base, CODIGOS: "codigo-teste-1, outro-codigo", ORIGENS: "https://gstirma.github.io,http://localhost:8769", ESFORCO: "medium" };
const imagem = "/9j/" + "A".repeat(2000);

if (process.argv.includes("--serve")) {
  http.createServer(async (req, res) => {
    const partes = [];
    for await (const c of req) partes.push(c);
    const r = await worker.fetch(new Request("http://localhost:8770" + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(partes) }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  }).listen(8770, "127.0.0.1", () => console.log("servidor de teste em http://localhost:8770 (código: codigo-teste-1)"));
} else {
  let falhas = 0;
  const confere = (nome, ok, obtido) => { if (!ok) falhas++; console.log((ok ? "ok  " : "FAIL") + " " + nome + " -> " + obtido); };
  const pede = async (corpo, extra = {}) => {
    const r = await worker.fetch(new Request("https://servidor/sugestao", { method: extra.metodo || "POST", headers: { "Content-Type": "application/json", Origin: extra.origem || "https://gstirma.github.io" }, body: extra.metodo === "OPTIONS" ? undefined : JSON.stringify(corpo) }), extra.env || env);
    return { status: r.status, cors: r.headers.get("Access-Control-Allow-Origin"), json: r.status === 204 ? null : await r.json() };
  };
  const bom = { codigo: "codigo-teste-1", vista: "ap", etapa: 1, imagem };

  let r = await pede(bom);
  const p0 = pedidos[0];
  confere("pedido certo devolve a resposta da IA em JSON", r.status === 200 && r.json.ok === true && r.json.resposta.fratura_umero_proximal === "sim" && r.json.uso.entrada === 2500, JSON.stringify(r.json).slice(0, 90));
  confere("chamada à IA: modelo, esforço e modelo substituto em caso de recusa", p0.corpo.model === "claude-opus-5-5" && p0.corpo.output_config.effort === "medium" && p0.corpo.fallbacks === "default" && String(p0.beta).includes("server-side-fallback-2026-07-01") && p0.corpo.max_tokens === 16000, `${p0.corpo.model} | ${p0.beta} | ${JSON.stringify(p0.corpo.fallbacks)}`);
  const blocos = p0.corpo.messages[0].content;
  confere("chamada à IA: a imagem vai antes da pergunta, que é montada no servidor", p0.url.startsWith("/v1/messages") && blocos[0].type === "image" && blocos[0].source.media_type === "image/jpeg" && blocos[0].source.data === imagem && blocos[1].text.includes("umero_proximal") && p0.chave === "chave-de-teste", blocos.map((b) => b.type).join(" + "));
  confere("endereço do site autorizado recebe permissão do navegador", r.cors === "https://gstirma.github.io", String(r.cors));
  r = await pede({ ...bom, etapa: 2, vista: "pf" });
  confere("etapa 2 usa a pergunta dos pontos do perfil", pedidos[1].corpo.messages[0].content[1].text.includes("- L1:") && r.json.ok, "pergunta com L1");
  r = await pede(bom, { origem: "https://outro.site" });
  confere("outro site não recebe permissão do navegador", r.cors === null, String(r.cors));
  r = await pede(bom, { metodo: "OPTIONS" });
  confere("consulta prévia do navegador", r.status === 204 && r.cors === "https://gstirma.github.io", String(r.status));
  const antes = pedidos.length;
  r = await pede({ ...bom, codigo: "errado-123" });
  confere("código errado é barrado antes de chamar a IA", r.status === 401 && r.json.erro === "codigo_invalido" && pedidos.length === antes, r.json.erro);
  for (const [nome, corpo] of [["vista inválida", { ...bom, vista: "xx" }], ["etapa inválida", { ...bom, etapa: 3 }], ["imagem que não é JPEG", { ...bom, imagem: "AAAA" + "A".repeat(2000) }], ["imagem grande demais", { ...bom, imagem: "/9j/" + "A".repeat(3_000_001) }]]) {
    r = await pede(corpo);
    confere(nome + " é recusada sem chamar a IA", r.status === 400 && r.json.erro === "pedido_invalido" && pedidos.length === antes, r.json.erro);
  }
  r = await pede(bom, { env: { ...env, ANTHROPIC_API_KEY: "" } });
  confere("sem chave configurada, o servidor avisa que está indisponível", r.status === 503 && r.json.erro === "indisponivel", r.json.erro);
  for (const [m, status, erro] of [["limite", 429, "limite"], ["chave", 503, "chave"], ["recusa", 200, "recusado"], ["formato", 200, "formato"]]) {
    modo = m; r = await pede(bom);
    confere(`IA responde "${m}" -> o site recebe "${erro}"`, r.status === status && r.json.ok === false && r.json.erro === erro, `${r.status} ${r.json.erro}`);
  }
  modo = "ok";
  const g = await worker.fetch(new Request("https://servidor/"), env);
  confere("página inicial do servidor responde sem mostrar a chave", g.status === 200 && !(await g.text()).includes("chave-de-teste"), String(g.status));
  console.log(falhas ? falhas + " FALHAS" : "TUDO OK");
  anthropicDeMentira.close();
  process.exitCode = falhas ? 1 : 0;
}
