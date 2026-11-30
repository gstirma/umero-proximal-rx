# O app na Cloudflare: site, IA e banco de casos num endereço só

Este é o endereço para entregar aos colegas. Fica tudo na Cloudflare:

| Parte | Onde fica | Custo |
|---|---|---|
| Site (os mesmos arquivos da pasta `docs/`) | Cloudflare Workers | Grátis |
| Banco de casos: dados de cada caso | Cloudflare D1 | Grátis até 5 GB |
| Banco de casos: imagens | Cloudflare KV | Grátis até 1 GB (cerca de mil casos) |
| Sugestão da IA | API da Anthropic, pela chave do projeto | Pago por uso |

O GitHub continua guardando o código. A conta gratuita da Cloudflare não pede cartão.

## Como funciona para quem usa

1. O colega abre o endereço no celular e escolhe "Adicionar à tela de início".
2. Digita uma vez o código de acesso que recebeu.
3. Fotografa, toca em "Sugestão da IA", corrige e marca que as imagens não identificam o paciente. A partir daí o caso é salvo sozinho no banco de casos do projeto.
4. Cada colega vê só os casos que salvou. Quem tem o código de administrador vê os casos de todos, com o nome de quem salvou, e exporta para o banco do HD.

Sem código, o site funciona como antes: sem IA, com os casos guardados só no aparelho.

## Segurança

- A chave da IA fica só no servidor. O site nunca a recebe.
- Cada pessoa tem o seu código. Tirar o acesso de alguém é apagar o código dela da lista.
- Os códigos vão sempre no corpo do pedido, nunca no endereço.
- O banco recusa caso de outro médico: ninguém lê, altera ou apaga caso que não salvou, a não ser o administrador.
- Use códigos longos e sorteados (16 caracteres ou mais). O servidor não limita tentativas.

## Testar neste computador, sem conta e sem custo

    npm install
    npm run teste                       40 testes do servidor, com IA, D1 e KV simulados
    node teste_local.mjs --serve        o site e o servidor em http://localhost:8770 (códigos de teste no próprio arquivo)

Também foi conferido no simulador oficial da Cloudflare (`npx wrangler dev`) e com `npx wrangler deploy --dry-run`.

## Publicar (uma vez, uns 15 minutos)

O que só o responsável pelo projeto pode fazer:

1. **Conta na Cloudflare** (dash.cloudflare.com), gratuita.
2. **Chave da IA** no Console da Anthropic (platform.claude.com): pôr crédito, criar a chave e definir um **limite de gasto mensal**. A chave é um segredo: não vai para o repositório, para o site nem para conversas.
3. **Códigos de acesso**: um para cada colega, no formato `nome:codigo`, e um de administrador.

Depois, nesta pasta:

    npx wrangler login                          abre o navegador para autorizar a conta da Cloudflare
    npx wrangler deploy                         cria o banco e as imagens, publica e mostra o endereço
    npx wrangler secret put ANTHROPIC_API_KEY   cole a chave quando o programa pedir
    npx wrangler secret put CODIGOS             ana:codigo1, bruno:codigo2, ...
    npx wrangler secret put CODIGO_ADMIN        seu-nome:codigo-de-administrador

O endereço sai no formato `https://umero-proximal-rx.<sua-conta>.workers.dev`. Um domínio próprio pode ser ligado depois, no painel da Cloudflare.

Se o `deploy` não criar o banco sozinho, crie com `npx wrangler d1 create umero-proximal-rx-casos` e `npx wrangler kv namespace create FOTOS` e copie os identificadores que aparecerem para o `wrangler.toml`.

## Dia a dia

- **Atualizar o app:** depois de mudar o app e rodar `node tools/build.js`, publicar de novo com `npx wrangler deploy`. Os casos salvos ficam.
- **Dar ou tirar acesso:** regravar a lista inteira com `npx wrangler secret put CODIGOS`.
- **Levar os casos para o banco do HD:** entrar no site com o código de administrador, aba Casos, "Exportar os novos". O arquivo vai para `D:\UmeroProximalRX\casos\_entrada` e o importador faz o resto: `python tools/importa_casos.py D:/UmeroProximalRX/casos`.
- **Custo da IA:** duas chamadas por incidência. O Console da Anthropic mostra o gasto, e o limite mensal impede surpresa.
- **Esforço da IA:** `ESFORCO` no `wrangler.toml` (low, medium ou high). Mais esforço custa mais e demora mais.
- **Site do GitHub:** continua no ar, sem IA. Para ele também usar este servidor, ponha o endereço da Cloudflare em `site.config.json` (`"iaUrl"`) e rode `node tools/build.js`.

## Antes de entregar a colegas

Imagens de pacientes de outros médicos num banco central são dado de saúde (LGPD). Para pesquisa, o uso depende da aprovação do comitê de ética, com o termo e o protocolo de anonimização. Para entregar como produto a clientes, um software que sugere conduta é dispositivo médico e passa pela ANVISA. O app mostra "Protótipo de pesquisa · não validado" e deve continuar assim até lá.
