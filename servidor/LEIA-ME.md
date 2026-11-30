# Servidor da sugestão da IA

O site público não tem o Claude por trás. Para o botão "Sugestão da IA" funcionar nele, o site chama este pequeno servidor, que guarda a chave da IA, monta a pergunta e devolve a resposta.

- Não guarda nada: a foto passa por ele e pela IA só para gerar a sugestão.
- Só atende quem tem um código de acesso e só responde a pedidos vindos do endereço do site.
- A pergunta é montada no servidor (`src/nucleo.js`, gerado por `tools/build.js`), então ele não serve de atalho para outros usos da IA.
- Usa o modelo `claude-opus-5-5` pelo kit oficial da Anthropic. Se o modelo recusar um pedido, a própria API tenta num modelo substituto (`fallbacks: "default"`).

## Testar neste computador, sem chave e sem custo

    npm install
    npm run teste

Uma IA de mentira responde no lugar da Anthropic. Os 18 testes conferem o que o servidor envia e como ele trata código errado, imagem inválida e falhas da IA.

## Publicar (uma vez)

O que só o responsável pelo projeto pode fazer:

1. **Chave da IA.** Criar a conta no Console da Anthropic (platform.claude.com), pôr crédito, criar uma chave de API e definir um **limite de gasto mensal**. A chave é um segredo: não vai para o repositório, para o site nem para conversas.
2. **Hospedagem.** Criar uma conta gratuita na Cloudflare (dash.cloudflare.com).

Depois, nesta pasta:

    npx wrangler login                          abre o navegador para autorizar a conta da Cloudflare
    npx wrangler deploy                         publica o servidor e mostra o endereço (https://umero-proximal-rx-ia.<conta>.workers.dev)
    npx wrangler secret put ANTHROPIC_API_KEY   cole a chave quando o programa pedir
    npx wrangler secret put CODIGOS             códigos de acesso, separados por vírgula, com 6 caracteres ou mais

Por fim, ligar o site ao servidor: pôr o endereço em `site.config.json`, na raiz do repositório,

    { "iaUrl": "https://umero-proximal-rx-ia.<conta>.workers.dev" }

rodar `node tools/build.js` e enviar ao GitHub. Se o site mudar de endereço, acrescente o novo em `ORIGENS`, no `wrangler.toml`, e publique de novo.

## Dia a dia

- **Dar acesso a um colega:** acrescentar um código em `CODIGOS` (`npx wrangler secret put CODIGOS`, com a lista inteira) e passar o código a ele. No site, ele digita o código uma vez.
- **Tirar o acesso:** regravar `CODIGOS` sem aquele código.
- **Custo:** cada sugestão são duas chamadas à IA por incidência. O servidor devolve os tokens de cada chamada (`uso`), e o Console da Anthropic mostra o gasto. O limite mensal definido lá é a proteção contra surpresa.
- **Esforço da IA:** `ESFORCO` no `wrangler.toml` (low, medium ou high). Mais esforço custa mais e demora mais.

## O que este servidor não faz

Não recebe nem guarda casos. No site, cada caso fica no aparelho de quem marcou e sai por arquivo exportado. Um banco central alimentado por vários médicos pede armazenamento, login por pessoa e aprovação do comitê de ética.
