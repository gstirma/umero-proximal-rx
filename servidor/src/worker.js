// Servidor da sugestão da IA para o site do Úmero Proximal RX (Cloudflare Worker).
//
// O site manda a foto da radiografia e a etapa; o servidor monta a pergunta, chama o Claude com a chave
// que só ele conhece e devolve a resposta em JSON. Nada é guardado: a imagem só passa por aqui.
//
// Segredos (wrangler secret put):  ANTHROPIC_API_KEY  chave da API da Anthropic
//                                  CODIGOS            códigos de acesso aceitos, separados por vírgula
// Variáveis (wrangler.toml):       ORIGENS            endereços do site que podem chamar, separados por vírgula
//                                  ESFORCO            low | medium | high (opcional; padrão medium)
import Anthropic from "@anthropic-ai/sdk";
import { iaPergunta1, iaPergunta2 } from "./nucleo.js";

const MODELO = "claude-opus-5-5";
const VISTAS = ["ap", "pf", "ax"];
const ESFORCOS = ["low", "medium", "high"];
const MAX_IMAGEM = 3_000_000; // caracteres de base64, cerca de 2,2 MB de JPEG

function lista(v) {
  return String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
}

function cabecalhos(req, env) {
  const origem = req.headers.get("Origin") || "";
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Vary: "Origin" };
  if (origem && lista(env.ORIGENS).includes(origem)) {
    h["Access-Control-Allow-Origin"] = origem;
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function responde(req, env, status, corpo) {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(req, env) });
}

function codigoValido(env, codigo) {
  return typeof codigo === "string" && codigo.trim().length >= 6 && lista(env.CODIGOS).includes(codigo.trim());
}

// A IA responde com um objeto JSON; se vier texto em volta, fica só o objeto.
function extraiJson(texto) {
  const a = texto.indexOf("{");
  const b = texto.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    const o = JSON.parse(texto.slice(a, b + 1));
    return o && typeof o === "object" && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(req, env) });
    if (url.pathname === "/" && req.method === "GET") {
      return responde(req, env, 200, { ok: true, servico: "umero-proximal-rx", ia: Boolean(env.ANTHROPIC_API_KEY) });
    }
    if (url.pathname !== "/sugestao" || req.method !== "POST") return responde(req, env, 404, { ok: false, erro: "nao_encontrado" });
    if (!env.ANTHROPIC_API_KEY || !lista(env.CODIGOS).length) return responde(req, env, 503, { ok: false, erro: "indisponivel" });

    let p;
    try {
      p = await req.json();
    } catch {
      return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    }
    if (!p || typeof p !== "object") return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    if (!codigoValido(env, p.codigo)) return responde(req, env, 401, { ok: false, erro: "codigo_invalido" });
    const imagemOk = typeof p.imagem === "string" && p.imagem.length > 1000 && p.imagem.length <= MAX_IMAGEM && p.imagem.startsWith("/9j/") && /^[A-Za-z0-9+/]+=*$/.test(p.imagem);
    if (!VISTAS.includes(p.vista) || (p.etapa !== 1 && p.etapa !== 2) || !imagemOk) {
      return responde(req, env, 400, { ok: false, erro: "pedido_invalido" });
    }

    const pergunta = p.etapa === 1 ? iaPergunta1(p.vista) : iaPergunta2(p.vista);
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
      if (r.stop_reason === "refusal") return responde(req, env, 200, { ok: false, erro: "recusado" });
      const texto = r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const resposta = extraiJson(texto);
      if (!resposta) return responde(req, env, 200, { ok: false, erro: "formato" });
      return responde(req, env, 200, { ok: true, resposta, modelo: r.model, uso: { entrada: r.usage.input_tokens, saida: r.usage.output_tokens } });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return responde(req, env, 429, { ok: false, erro: "limite" });
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return responde(req, env, 503, { ok: false, erro: "chave" });
      if (e instanceof Anthropic.BadRequestError) return responde(req, env, 400, { ok: false, erro: "pedido_recusado" });
      if (e instanceof Anthropic.APIError) return responde(req, env, 502, { ok: false, erro: "indisponivel" });
      return responde(req, env, 502, { ok: false, erro: "indisponivel" });
    }
  },
};
