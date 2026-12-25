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

Para ensinar a máquina, os especialistas em ombro leem os mesmos casos de bases externas (código `RBF-`), cada um sozinho:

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

O consenso usa só a leitura dos especialistas. As respostas dos residentes (leitor `r:<número>`) entram no voto apenas com `--com-residentes`. Mesmo assim, não votam no que a tela deles não pergunta (serve para treino, cominuição, síntese, fratura antiga, fora do úmero proximal). "Não sei onde" deixa as regiões sem voto.

A tela Treino não precisa da chave da IA: dá para publicar só com os códigos.

### Treino dos residentes (0.32)

1. O responsável entra com o código de administrador, aba Casos, quadro "Treino dos residentes", e toca em "Criar o código do treino". "Copiar o convite" copia o endereço, os passos e o código, para colar na mensagem do grupo. O mesmo código serve para todos.
2. O residente entra com nome e senha, abre a aba Treino e digita o código uma vez. Daí em diante a conta dele abre o treino em qualquer aparelho.
3. Ele responde o mesmo que no caso de verdade, na mesma ordem: há fratura, onde, quantas partes, luxação. "Não sei" vale em todas. Os casos vêm em blocos de 20, os mesmos para todos, com a ordem sorteada para cada um: quem para no primeiro bloco já pode ser comparado com os outros. Um lote novo entra depois dos antigos, sem mexer nos blocos já respondidos. A tela não diz se acertou. A resposta entra primeiro numa fila do aparelho e sai dela quando o servidor confirma: sem internet, ela vai sozinha quando a rede volta com o app aberto, com a hora em que foi dada, e nunca troca uma mais nova. Ao tocar em "Sair" com resposta por enviar, o app avisa.
4. No painel, o responsável vê quantas cada um respondeu e em quantas a resposta foi igual à dele, só nas radiografias que ele também leu ("Ler as radiografias"). "Ver radiografia por radiografia" abre a imagem com as duas leituras, as diferentes primeiro. A tela de leitura dele é a mesma do residente, e com fratura as partes de Neer são pedidas ("Não sei" vale): sem elas não haveria com o que comparar. Para o responsável, vêm primeiro as que algum residente já respondeu, e depois as outras, nos mesmos blocos de 20; as restritas (MURA), que só ele vê, ficam no fim e não entram nessa conta. Pode trocar o código, fechar a entrada, retirar ou devolver o acesso de cada um e liberar alguém sem código. As respostas de quem saiu continuam guardadas.
5. "Baixar as respostas (CSV)" abre no Excel. "Baixar para treinar a IA (JSON)" é o arquivo que `tools/base_externa.py volta` lê; traz o nome dos residentes, então fica só no banco de treino. `baixar` traz as mesmas respostas direto do servidor.

Rotas: `/api/treino/liberar` (o residente digita o código; 5 erros seguidos esperam 10 minutos), `/api/painel/treino`, `/api/painel/treino_codigo` e `/api/painel/treino_acesso`. Tabelas: `treino_codigo` e `treino_acesso`, criadas sozinhas. Teto: 600 respostas por residente por dia. Os casos restritos (MURA) nunca aparecem para o residente. Apagar o residente apaga também as respostas dele no treino.

**Tem fratura?** A triagem "Tem fratura?" (segunda opinião para o residente, em qualquer região, com o modelo do projeto no aparelho) virou um app separado e saiu deste. Este servidor recusa o pedido de triagem à IA.

**Casos só do administrador (MURA).** O termo do MURA não deixa repassar as imagens, então os estudos do MURA entram com `--restrito`: só o código de administrador os lista, abre e responde; para os leitores eles não existem. Cada estudo tem várias imagens (AP, perfil, axilar), guardadas juntas num valor só do KV (uma gravação por caso, por causa do limite diário de gravações do plano gratuito); o app mostra os botões "Imagem 1", "Imagem 2"... Lotes com `ml/lote_mura_leitura.py` (300 estudos por vez, na ordem da nota do detector) e envio com `base_externa.py para-cloudflare <lote> --nome "MURA (Stanford)" --restrito`. Lote 1 (MUR-0001 a MUR-0300, 779 imagens) enviado em 01/12/2026.

## Segurança

- A chave da IA fica só no servidor. O site nunca a recebe.
- Cada pessoa tem o seu código. Tirar o acesso de alguém é apagar o código dela da lista.
- Os códigos vão sempre no corpo do pedido, nunca no endereço.
- O banco recusa caso de outro médico: ninguém lê, altera ou apaga caso que não salvou, a não ser o administrador.
- Use códigos longos e sorteados (16 caracteres ou mais; o de administrador, 20 ou mais).
- Código errado: o servidor conta os códigos errados de cada rede em janelas de 10 minutos; com 10 erros na janela, os pedidos com código dessa rede (também os de código certo) esperam a janela acabar, nunca mais que 10 minutos, e a espera não dobra. Para destravar à mão: `npx.cmd wrangler d1 execute umero-proximal-rx-casos --remote --command "DELETE FROM tentativas"` (isso também zera a espera de senha errada dos residentes).

## Testar neste computador, sem conta e sem custo

    npm install
    npm run teste                       testes do servidor (casos, IA e tela Treino), com IA, D1 e KV simulados
    node teste_local.mjs --serve        o site e o servidor em http://localhost:8770 (códigos de teste no próprio arquivo)

Para o servidor de teste ficar como o publicado: `SEM_IA=1` tira a chave da IA (no PowerShell, `$env:SEM_IA='1'; node teste_local.mjs --serve`).

Também foi conferido no simulador oficial da Cloudflare (`npx wrangler dev`) e com `npx wrangler deploy --dry-run`. A tela Treino foi conferida no simulador com os 239 casos carregados pelo `kv bulk put --local` e `d1 execute --local`: entrada com código, resposta, retomada e `base_externa.py baixar --local`.

## Publicar (uma vez, uns 15 minutos)

O que só o responsável pelo projeto pode fazer:

1. **Conta na Cloudflare** (dash.cloudflare.com), gratuita.
2. **Chave da IA** (sem ela, a leitura automática da 0.29 fica desligada e a pessoa responde tudo à mão; a tela Treino não precisa) no Console da Anthropic (platform.claude.com): pôr crédito, criar a chave e definir um **limite de gasto mensal**. A chave é um segredo: não vai para o repositório, para o site nem para conversas.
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
- **Leitor no aparelho (0.30):** o app julga sozinho, no celular, se há fratura do úmero proximal e em que região, sem a chave da IA e sem mandar a foto. Vale para todos, com ou sem conta. O servidor só entrega o arquivo do leitor (`/api/modelo/info` e `/api/modelo/parte`), que o celular baixa uma vez, confere e guarda. Com a chave da IA no servidor também, quem lê continua sendo o leitor do aparelho; a leitura do Claude só entra quando não há leitor publicado.
  - **Publicar ou trocar o leitor:** criar o espaço uma vez, com `npx.cmd wrangler kv namespace create MODELOS`, e pôr o identificador no `wrangler.toml`; depois, na pasta do projeto, `python tools/envia_modelo.py <pasta com info.json e o .onnx>` (a pasta sai de `ml/exporta_umero_regioes.py`). Quem já tem o leitor antigo continua lendo com ele até o novo chegar inteiro; cada caso guarda qual leitor o leu. Para mudar só os cortes (0.32): o mesmo `.onnx` com o `info.json` novo e outro nome; o celular reconhece o arquivo pelo resumo (SHA-256) e não baixa de novo.
  - **Retirar o leitor:** `npx.cmd wrangler kv key delete --binding MODELOS --remote modelo/atual`. O app deixa de oferecer a leitura e apaga a marca do leitor no aparelho na próxima abertura com internet.
  - **Motor de execução:** o app baixa o onnxruntime-web do jsDelivr, em versão fixa, e confere a soma de cada arquivo antes de usar.
- **Local e Neer antes da correção (0.32):** a resposta de antes pede fratura, onde e partes de todos ("Não sei" vale), e a saída "sem responder" acabou; os casos antigos com `pulou` continuam sendo lidos. O app dá uma sugestão de Neer pelas regiões que viu (`partesFaixa`, por exemplo 2 ou 3): na comparação sai como `na_faixa` ou `fora_da_faixa`, não pede decisão nem preenche o caso, e contra o resultado do especialista sai como `sugestao_certa` ou `sugestao_errada`, à parte de certo e errado. Caso de antes da 0.32 fica como "não lê".
- **O app como conferência (0.31):** todos respondem antes de ver a leitura do app. O residente responde "Há fratura?", onde e quantas partes ("Não sei" vale); a luxação, se souber. Ao tocar em "Conferir com o app", a resposta trava; aparecem as duas leituras lado a lado e ele escolhe "Manter a minha" ou "Somar a do app" (somar só acrescenta região; se o local muda, as partes são perguntadas de novo). A radiografia da resposta travada não troca: foto nova é caso novo. No passo do paciente marca a conduta e a certeza; no resultado, a conduta que indicaria depois de ver as opções.
  - O caso guarda, com hora: a leitura de antes (`previa`), a leitura com que ele ficou e a decisão (`depois`, com `escolha`), as opções que o app mostrou como mais apoiadas (`condutaApp`) e a conduta de depois (`condutaDepois`, `certezaDepois`). Travam no servidor junto com a leitura de antes. A conduta e a certeza de depois andam juntas e travam quando o resultado está marcado e as duas já chegaram; o app do residente avisa que o resultado existe, sem dizer qual é. Quem marcou o próprio resultado já sabe a resposta: a partir daí as duas não entram nem mudam, mesmo em branco e mesmo que o responsável marque por cima depois.
  - **Resultado do responsável:** o painel pede fratura, onde, partes, luxação, head-split e a conduta definitiva na opinião do especialista, que pode ser diferente da que o serviço fez (a do primeiro atendimento, marcada pelo residente, fica guardada em `feita`). "Ver a radiografia" abre só a imagem (`/api/painel/fotos`), sem resposta nem caixa. As respostas do residente e do app ficam recolhidas até o resultado ser marcado; quando são abertas, o servidor anota a hora (`visto_em`, por `/api/painel/viu`, ao abrir o caso ou ao baixar a planilha com todos), e é por ela que diz se a opinião foi às cegas (`viuRespostas`; vazio nos casos feitos até a 0.30, porque o painel antigo mostrava as respostas e não anotava). Trocar só a fonte (staff e depois TC) não conta como troca nem tira o "às cegas". A primeira opinião às cegas fica em `desfecho_cego` se for trocada, e a do residente, em `desfecho_residente`. O residente fica sabendo que o caso tem resultado, e não o que foi marcado. A cópia para o HD não conta como ter visto.
  - `desfecho_em` é a hora da última mudança do resultado (é ela que faz o caso ser exportado de novo). Quando vale o resultado do residente, a data em que ele marcou fica em `desfecho_residente.em` e é a que a planilha mostra em `resultado_em`.
  - **"O app ajudou?":** em cada item, "ajudou" é quando a leitura de antes não acertava e a de depois acerta porque ele foi para a resposta do app; "atrapalhou" é o contrário; quem muda por conta própria conta à parte; "induziu ao erro" é quando ele não sabia e ficou com a leitura errada do app; "chegou perto" e "ficou mais longe" são as mudanças de acerto em parte (uma região de duas, ou a outra prótese). No tratamento, o app só conta certo quando aponta uma conduta só: se a do especialista está entre as empatadas, a planilha diz `entre_apoiadas`, e trocar de uma empatada para outra (`mudou_entre_apoiadas`) não conta como efeito do app. Só entra caso com o resultado marcado pelo responsável. Ficam fora da conta, com o motivo escrito: caso marcado só pelo residente, radiografia repetida de outro caso do mesmo residente e foto trocada depois da resposta. Quem seguiu sem ver a leitura do app conta só no tratamento.
  - **"Baixar a comparação (CSV)":** uma linha por item de cada caso (fratura, onde, partes, luxação e tratamento), com residente antes, app, decisão, residente depois, especialista, os três acertos e o efeito do app. É a planilha para comparar antes e depois no artigo; a planilha grande também ganhou essas colunas no fim.
  - **Limitações para o método:** casos de até a 0.30 não têm a decisão nem a leitura de depois, e não entram no "ajudou". O resultado marcado por quem já viu as respostas não é cego: separe por `viuRespostas`. O app no aparelho não lê partes nem luxação: nesses itens não há como ele ajudar.
- **Estudo com residentes (0.30):** o residente responde "Há fratura?" (Sim, Não vejo ou Não sei) e o que mais souber; ao tocar em "Ver a leitura do app", a resposta trava e só então a leitura aparece. A conduta e a certeza dele vêm depois, antes da proposta de tratamento. A resposta travada vale também no servidor: outro aparelho ou arquivo antigo não a troca, e a tentativa fica no `registro`. Caso apagado depois dessa trava continua no painel, como retirado, mesmo sem o resultado aberto. Para o residente, "Abrir arquivo de casos" não aparece.
  - Colunas novas no fim da planilha: `resultado_fratura`, `acerto_fratura`, `ia_motor`, `ia_nota`, `leitura_hora`, `conduta_apos_leitura`, `leitura_vistas` (as incidências que estavam no caso quando ele respondeu), `sem_traco_colo` (luxação com só a tuberosidade maior: procurou traço no colo e não há) e `fise` (placa de crescimento, aos 16 e 17 anos).
  - **Limitações para o método do artigo:** desde a 0.30 a conduta e a certeza marcadas "antes" são antes da proposta, mas depois de ver a leitura do app (`conduta_apos_leitura` = sim): não some com casos da 0.29, em que vinham antes de tudo. "Não sei" na luxação usa o mesmo código que "não avaliável" usava até a 0.29 (separe pela coluna `versao`). Em caso de antes da 0.29, "há fratura?" vale pelas partes respondidas. O residente pode começar outro caso com a mesma foto depois de ver a leitura: o primeiro fica no painel. A leitura fica escondida pela tela, não por sigilo: quem inspecionar o navegador consegue vê-la.
- **Leitura automática pela IA (0.29):** com a chave da IA no servidor, o app lê sozinho todas as radiografias do caso (fratura ou não, onde, partes de Neer, luxação, head-split e pontos), depois da declaração de que nada identifica o paciente. Vale para quem tem código e para o residente com conta; sem conta, não. O residente responde primeiro: a leitura do app fica guardada, sem aparecer, até a dele travar, e sai no resultado, ao lado. Quem esconde é a tela (e a lista e o arquivo exportado): a leitura passa pelo aparelho dele, e quem inspecionar o tráfego do navegador consegue vê-la. O caso guarda as duas. A planilha ganhou 10 colunas no fim: `antes_fratura`, `antes_tracos`, `ia_oculta`, `fratura_final`, `ia_vistas`, `ia_fratura`, `ia_tracos`, `ia_partes`, `ia_luxacao` e `ia_headsplit`. **Acerto medido:** Num ensaio de 24/12/2026, fora do app e sem ver o gabarito, com 40 radiografias públicas novas (24 com fratura e 16 normais), a leitura em dois tempos (foto inteira e recorte) disse "fratura" em 18 e "dúvida" em 4 das 24 fraturas (2 passaram como sem fratura), acertou 15 das 16 normais (a outra saiu como dúvida) e acertou o número de partes de Neer em 6 de 18 (em 14 de 18 errou por no máximo uma parte, quase sempre para menos). Quem leu foi um modelo da mesma família, não o do servidor pela API; as imagens eram só AP e não eram fotos de celular; o rótulo da base não tem método descrito. O app mostra o resumo ao lado da leitura.
- **Custo da IA:** duas chamadas por incidência. O Console da Anthropic mostra o gasto, e o limite mensal impede surpresa. Tetos do dia (0.29), no `wrangler.toml`: `IA_DIA_PESSOA` (40 chamadas por pessoa, 10 casos com duas incidências), `IA_DIA_RESIDENTES` (140 de todos os residentes juntos, 35 casos) e `IA_DIA_TOTAL` (200 no servidor todo, 50 casos). São baixos de propósito, porque o cadastro de residente é aberto; suba quando precisar. O administrador só conta no total. Chamada que a IA não chegou a responder não gasta o teto; recusa, pedido inválido ou resposta fora do formato gastam. Zeram às 21h de Brasília.
- **Proposta sem medidas (0.29):** com as partes de Neer e os dados do paciente, o resultado já lista as opções, sem marcar nenhuma como padrão, com a marca `sem_medidas` ou `medidas_incompletas` no estrato. A tuberosidade maior isolada é exceção: sem o desvio em milímetros, o app pede a medida.
- **Esforço da IA:** `ESFORCO` no `wrangler.toml` (low, medium ou high). Mais esforço custa mais e demora mais.
- **Residentes (0.26):** cada residente se cadastra no próprio app, no alto da tela ("Residente? Entrar com nome e senha"), com o nome, uma senha de 8 caracteres ou mais e o ano. Não precisa de código nem de `secret put`. Os casos dele vão para o banco com o nome e o ano do dia; o Treino abre com o código que o responsável passa (0.32; a leitura automática passou a valer para ele na 0.29). A senha fica guardada só como resumo (PBKDF2) e a sessão vale 180 dias. Tetos do dia: 30 cadastros por rede, 60 no total; 40 casos novos por residente e 200 de todos os residentes juntos; 160 imagens por residente e 600 de todos (o KV grátis aceita 1.000 gravações por dia); em tamanho, cerca de 60 MB de imagens por residente e 200 MB de todos. Os dados de um caso de residente, sem as imagens, cabem em 200 KB. Passou do teto, o app avisa e tenta de novo depois; os tetos zeram às 21h de Brasília.
- **Painel dos residentes:** entrar com o código de administrador, aba Casos. Só você vê a conta; o residente não vê os próprios acertos. Cada item (partes de Neer, luxação e conduta) tem a sua conta e o seu denominador, sem somar; em branco, "não avaliável" e "não sei" ficam à parte, nem certo nem errado. "Baixar a planilha (CSV)" dá uma linha por caso.
- **Estrato do tratamento (0.27):** quando o resultado abre e a leitura de antes trava, o caso guarda o estrato que o app mostrou (versão da tabela `E1`, grupo, marcações e o papel de cada opção). A planilha ganhou 12 colunas no fim: `estrato`, `estrato_versao`, `estrato_risco_completo`, `marcas_estrato`, `opcoes_estrato`, `papel_conduta_antes`, `papel_conduta_servico`, `discordo_estrato`, `discordo_motivo`, `tc_status`, `resultado_headsplit` e `reduzida_ps`. Caso travado antes da 0.27 fica com elas em branco. O resultado confirmado ganhou "head-split confirmado" (sim, não, não avaliado). Comorbidade grave e tabagismo passaram de caixa de marcar a sim/não: em caso antigo, a caixa marcada vira "sim" e a desmarcada fica em branco (não informado).
- **Estrato do tratamento, ajuste da 0.28:** se o resultado abrir a primeira vez sem estrato (faltava dado, ou a caixa não listava opções), o caso guarda `sem_estrato`. Quando o estrato aparecer numa abertura seguinte do resultado, esse registro vazio dá lugar ao primeiro estrato de fato mostrado, e a partir daí não muda mais. A hora gravada no estrato é a de quando ele apareceu: comparada com a hora da primeira abertura do resultado, diz se o residente viu o estrato logo ou só depois. Um caso em que o residente já registrou discordância não é regravado.
- **Estudo, outras regras da 0.28:** o residente não segue sem as partes de Neer ("Seguir sem medir" passa antes pela pergunta); caso feito sem conta e com o resultado já aberto não passa para o residente que entra depois naquele aparelho (fica só no aparelho); "Corrigir os pontos" troca o ponto errado sem média, e a "Segunda marcação, para o estudo" (média das duas) não é oferecida quando o app acusa o círculo da cabeça.
- **Responsável no celular (0.28):** entra por "Sou o responsável", na primeira tela, com o código de administrador (o campo esconde o que é digitado), e o app reabre no painel. Enquanto o aparelho estiver como responsável, uma faixa no alto diz isso e traz "Painel" e "Sair"; o código fica guardado no aparelho até tocar em "Sair". O código comum não entra por ali: é recusado com aviso e não fica guardado.
- **Estrato da tela e estrato do registro (0.28):** se os dados do paciente mudarem depois de o estrato ser gravado, a tela mostra o estrato dos dados de agora (ou nenhum) e avisa qual ficou no registro; a discordância do residente vale para o estrato do registro.
- **Resultado confirmado:** pode ser marcado pelo residente, no caso dele, ou por você, no painel, e só depois que a leitura de antes travou (quando o resultado abre). O que você marca vale: o residente não troca nem apaga.
- **Caso apagado pelo residente:** antes da trava, sai de vez. Depois da trava, sai da lista dele e as imagens saem do banco, mas a leitura e o resultado continuam no painel e na planilha, marcados como retirados.
- **Caso travado que ainda não chegou ao banco:** o app não deixa o residente apagar (a leitura se perderia). Ao sair da conta com caso assim, o app oferece exportar antes; exportado, o arquivo vai para você.
- **Sessão do residente que caiu (senha zerada, conta apagada ou 180 dias):** o app fecha o caso aberto e pede para entrar de novo; o que estava no aparelho continua no aparelho, com o dono, e sobe quando ele voltar a entrar.
- **Residente esqueceu a senha:** no painel, "Zerar a senha". Aparece um código de troca (vale 72 horas, uma vez só) para passar só ao próprio residente, que entra com o nome e a senha nova; o app pede o código.
- **Residente passou de ano:** no painel, "Trocar o ano". Os casos novos entram com o ano novo; os antigos ficam com o ano do dia do caso.
- **Residente pediu para apagar a conta (LGPD):** no painel, "Apagar o residente". Saem o cadastro, as sessões, os casos (também os retirados) e as imagens; no registro, o nome vira só o número. Não dá para desfazer. As imagens saem primeiro e o banco só muda no fim: se o painel disser que não conseguiu apagar, nada do cadastro saiu ainda, e é só tocar de novo.
- **Casos de residente no banco do HD:** o importador os traz como "a conferir", com leitor "residente <ano>, no app" e as colunas de leitura em branco, para a leitura do staff. A leitura travada e o resultado ficam em `anotacao.json`; o nome do residente não é gravado.
- **Código de administrador:** use 20 caracteres ou mais (o painel avisa se for curto). Para trocar: `npx.cmd wrangler secret put CODIGO_ADMIN`. Código errado conta por rede, em janelas de 10 minutos, como os outros códigos (ver Segurança): com 10 erros na janela, a rede espera a janela acabar, sem dobrar. Código curto continua aceito, para você não ficar fora do painel; troque quando o aviso aparecer.
- **Quem fez o quê:** abrir o painel, zerar senha, trocar o ano, trocar ou confirmar um resultado, tentar trocar a leitura travada, retirar ou apagar caso e apagar residente ficam na tabela `registro`: `npx.cmd wrangler d1 execute umero-proximal-rx-casos --remote --command "SELECT * FROM registro ORDER BY id DESC LIMIT 50"`.
- **Site do GitHub:** continua no ar, sem IA. Para ele também usar este servidor, ponha o endereço da Cloudflare em `site.config.json` (`"iaUrl"`) e rode `node tools/build.js`.

## Antes de entregar a colegas

Imagens de pacientes de outros médicos num banco central são dado de saúde (LGPD). Para pesquisa, o uso depende da aprovação do comitê de ética, com o termo e o protocolo de anonimização. Para entregar como produto a clientes, um software que sugere conduta é dispositivo médico e passa pela ANVISA. O app mostra "Protótipo de pesquisa · não validado" e deve continuar assim até lá.
