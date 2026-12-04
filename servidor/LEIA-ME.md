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

## Tela Treino: especialistas classificam os mesmos casos

Para ensinar a máquina, os especialistas em ombro (e residentes de ombro) leem os mesmos casos de bases externas (código `RBF-`), cada um sozinho:

1. O especialista abre `https://<endereço>/#treino` e digita o código que recebeu. O código diz quem ele é.
2. Os casos aparecem um a um, sem pré-marcação. Ele responde: fratura sim ou não, quais partes estão fraturadas, partes de Neer e luxação (ou "não serve para treino"), e toca em "Salvar e próximo". A resposta vai na hora para o banco do projeto (D1). Sem internet, fica no aparelho e vai na próxima vez.
3. Pode parar e continuar depois, em qualquer aparelho, com o mesmo código.
4. Cada um vê só as próprias respostas. As imagens dos casos de treino ficam no KV e só saem para quem tem código.

Os casos de treino entram pelo wrangler, deste computador (a pasta do HD tem as imagens já limpas):

    python tools/base_externa.py para-cloudflare D:/UmeroProximalRX/datasets/roboflow_umero_partes/limpa --nome "Roboflow humerus-f8eju"
    npx wrangler kv bulk put "<pasta>/para_cloudflare/imagens_kv.json" --binding FOTOS --remote
    npx wrangler d1 execute umero-proximal-rx-casos --remote --file "<pasta>/para_cloudflare/casos_d1.sql"

As respostas voltam para o HD, e o consenso sai por maioria:

    python tools/base_externa.py baixar D:/UmeroProximalRX/datasets/roboflow_umero_partes/limpa
    python tools/base_externa.py consenso D:/UmeroProximalRX/datasets/roboflow_umero_partes/limpa

A tela Treino não precisa da chave da IA: dá para publicar só com os códigos.

**Modelo no aparelho (tela "Tem fratura?").** O modelo do projeto fica no KV em partes e só sai para quem tem código: `python tools/envia_modelo.py <execucoes>/tem_fratura_v3/onnx` (o app procura a v3 e, se não houver, usa a v2; a v2 continua no KV) (ou `--local --persist-to <pasta>` no simulador). O app baixa uma vez, confere o SHA-256 e roda no celular; a imagem não sai do aparelho. Para testar sem código, `MODELO_ABERTO = "sim"` no `wrangler.toml` e `npx wrangler deploy`: só o modelo sai sem código (Treino e casos continuam pedindo), e a tela "Tem fratura?" deixa de pedir o código. Para fechar, `"nao"` e deploy de novo. Aberto desde 03/12/2026, a pedido do responsável, para teste; o modelo foi treinado com o MURA, de uso só em pesquisa.

**Casos só do administrador (MURA).** O termo do MURA não deixa repassar as imagens, então os estudos do MURA entram com `--restrito`: só o código de administrador os lista, abre e responde; para os leitores eles não existem. Cada estudo tem várias imagens (AP, perfil, axilar), guardadas juntas num valor só do KV (uma gravação por caso, por causa do limite diário de gravações do plano gratuito); o app mostra os botões "Imagem 1", "Imagem 2"... Lotes com `ml/lote_mura_leitura.py` (300 estudos por vez, na ordem da nota do detector) e envio com `base_externa.py para-cloudflare <lote> --nome "MURA (Stanford)" --restrito`. Lote 1 (MUR-0001 a MUR-0300, 779 imagens) enviado em 01/12/2026.

## Segurança

- A chave da IA fica só no servidor. O site nunca a recebe.
- Cada pessoa tem o seu código. Tirar o acesso de alguém é apagar o código dela da lista.
- Os códigos vão sempre no corpo do pedido, nunca no endereço.
- O banco recusa caso de outro médico: ninguém lê, altera ou apaga caso que não salvou, a não ser o administrador.
- Use códigos longos e sorteados (16 caracteres ou mais). O servidor não limita tentativas.

## Testar neste computador, sem conta e sem custo

    npm install
    npm run teste                       testes do servidor (casos, IA e tela Treino), com IA, D1 e KV simulados
    node teste_local.mjs --serve        o site e o servidor em http://localhost:8770 (códigos de teste no próprio arquivo)

Para o servidor de teste ficar como o publicado: `SEM_IA=1` tira a chave da IA e `MODELO=<execucoes>/tem_fratura_v2/onnx` põe o modelo de verdade no KV de teste (no PowerShell, `$env:SEM_IA='1'; $env:MODELO='...'; node teste_local.mjs --serve`).

Também foi conferido no simulador oficial da Cloudflare (`npx wrangler dev`) e com `npx wrangler deploy --dry-run`. A tela Treino foi conferida no simulador com os 239 casos carregados pelo `kv bulk put --local` e `d1 execute --local`: entrada com código, resposta, retomada e `base_externa.py baixar --local`.

## Publicar (uma vez, uns 15 minutos)

O que só o responsável pelo projeto pode fazer:

1. **Conta na Cloudflare** (dash.cloudflare.com), gratuita.
2. **Chave da IA** (opcional; a tela Treino não precisa) no Console da Anthropic (platform.claude.com): pôr crédito, criar a chave e definir um **limite de gasto mensal**. A chave é um segredo: não vai para o repositório, para o site nem para conversas.
3. **Códigos de acesso**: um para cada colega, no formato `nome:codigo`, e um de administrador.

Depois, nesta pasta:

    npx wrangler login                          abre o navegador para autorizar a conta da Cloudflare
    npx wrangler deploy                         cria o banco e as imagens, publica e mostra o endereço
    npx wrangler secret put ANTHROPIC_API_KEY   cole a chave quando o programa pedir
    npx wrangler secret put CODIGOS             ana:codigo1, bruno:codigo2, ...
    npx wrangler secret put CODIGO_ADMIN        seu-nome:codigo-de-administrador

O endereço sai no formato `https://umero-proximal-rx.<sua-conta>.workers.dev`. Um domínio próprio pode ser ligado depois, no painel da Cloudflare.

**Publicado em 30/11/2026.** O banco (D1) e o espaço das imagens (KV) foram criados no primeiro deploy, e os identificadores estão no `wrangler.toml`. Os códigos foram sorteados por um programa e gravados direto no servidor e em `D:\UmeroProximalRX\acesso\codigos_de_acesso.txt` (10 leitores, `leitor01` a `leitor10`, e o administrador); o assistente não os viu. Para trocar ou acrescentar leitores, regrave a lista inteira com `secret put CODIGOS`. Neste computador o PowerShell bloqueia o `npx`: use `npx.cmd` (por exemplo, `npx.cmd wrangler deploy`).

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
