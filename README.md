# Úmero Proximal RX

Protótipo de pesquisa para fraturas do úmero proximal. O médico fotografa a radiografia (AP, perfil e, quando houver, axilar) com o celular, marca os pontos anatômicos, e o app calcula as medidas e mostra um rascunho de conduta com a evidência de cada regra.

**Não é um produto validado e não deve ser usado para decidir a conduta de um paciente.** A decisão é do médico.

Site: https://gstirma.github.io/umero-proximal-rx/ (no celular, abra o endereço e escolha "Adicionar à tela de início").

## O que o app faz hoje (versão 0.33)

- Abre num passo a passo de quatro telas: 1) as radiografias do caso, várias de uma vez (AP, perfil e axilar), com a declaração de que nada identifica o paciente; 2) a leitura: a pessoa responde primeiro, depois vê a do app ao lado da dela e decide se mantém ou muda; 3) o paciente e a conduta que ela indicaria; 4) o resultado: a classificação, as opções de tratamento da mais à menos apoiada, com a fonte de cada uma, e os alertas. "Modo completo" mantém as abas de antes.
- 0.33: a mesma foto dá a mesma leitura no iPhone e no Android. Antes, quem reduzia a imagem era o navegador, cada um do seu jeito, e a nota podia mudar de um aparelho para o outro. Agora o app reduz a foto com a mesma conta do treino do leitor (média por área); o leitor e os cortes não mudaram com isso. Falta conferir em celular de verdade, em que a câmera pode tratar as cores de outro modo.
- 0.32: a pessoa responde se há fratura, onde e quantas partes de Neer, e só então toca em "Pedir a correção do app"; no passo a passo vale para todos, com ou sem conta, e não há mais como pular. No Modo completo, que o residente com conta não tem, a leitura do app aparece direto, e o caso não conta como resposta dada antes do app. A correção traz também a sugestão de Neer do app: ele não mede desvio, então diz entre quais números a fratura fica pelas regiões que viu (um traço, 1 ou 2; colo e uma tuberosidade, 2 ou 3; colo e as duas, 3 ou 4). A sugestão vai até o resultado e marca as linhas de tratamento correspondentes. "Recomeçar", no alto de todas as telas, guarda o caso e abre outro ou apaga e começa de novo. A aba "Treino" passou a abrir para os residentes, com um código que o responsável cria no painel: eles leem as radiografias de bases públicas, em blocos de 20, sem ver se acertaram, e o responsável vê o andamento, a concordância com a leitura dele, em qual radiografia divergiram, e baixa tudo para o treino da IA. O corte de alerta do leitor do aparelho foi refeito, com o mesmo arquivo: em 756 radiografias públicas de adulto (194 com fratura), que ele não viu no treino, em foto de tela simulada, o alerta falso caiu de 24 para 18 em cada 100 ombros sem fratura, e a sensibilidade foi de 96% para 95%. O corte foi escolhido nessas mesmas radiografias, e ainda falta medir em fotos de celular de verdade.
- 0.31: o app virou a conferência da leitura de quem usa. Antes de qualquer sinal do app, a pessoa responde se há fratura, onde, quantas partes de Neer e se há luxação ("Não sei" vale em todas). A resposta trava, e aparece um quadro "Você | App" com igual ou diferente em cada item, as caixas na imagem e o que pesa a favor e contra o app naquele caso. Ela mantém a dela ou soma a do app: somar só acrescenta o que o app viu, sem apagar o que só ela viu, e, como o local mudou, o app pergunta de novo quantas partes são. O app não é gabarito, e o quadro não diz certo nem errado. No tratamento, as opções saem em ordem de apoio na literatura (mais apoiada, alternativa, depende de medir, só em caso escolhido, último recurso, evitar), com empate declarado e a fonte de cada uma, e a pessoa diz que conduta indicaria depois de ver. Cada caso guarda a leitura de antes, a do app, a decisão e a leitura de depois, e o mesmo para a conduta. O responsável vê só a radiografia, marca o resultado e a conduta definitiva, e só depois abre as respostas; o servidor guarda se ele as viu antes. O painel e a planilha de comparação dizem, item a item, se o app ajudou ou atrapalhou. A radiografia da resposta travada não troca: com conta, foto nova é caso novo; sem conta, a resposta sai e é dada de novo. Sem conta, dá para ver a leitura do app sem responder. Corrigido um texto da 0.27: a artroplastia reversa no idoso com doença grave não é "evitada por consenso"; a fonte (Neer Circle 2025) só registra consenso para operar a fratura-luxação em quatro partes.
- 0.30: o app julga sozinho, no próprio celular e sem chave de IA, se há fratura do úmero proximal e em que região (colo cirúrgico e tuberosidade maior), com as caixas na imagem. A radiografia não sai do aparelho para isso, e a leitura funciona sem internet depois da primeira vez (o leitor, de cerca de 32 MB, é baixado uma vez e fica guardado). "Recortar" deixa só o ombro na imagem, e o app lê o recorte. Só uma pergunta é obrigatória, "Há fratura?", e "Não sei" é resposta; onde, partes de Neer, luxação e head-split responde quem souber. Imagem ou corte sem o úmero proximal não vira "não vejo fratura": o app pede para conferir. Sem as partes ou sem a luxação excluída, o resultado traz a proposta com a condição por extenso, por número de partes. Ver o acerto em Limites.
- 0.29: quando o servidor tem a chave da IA, o app lê sozinho todas as radiografias e a pessoa confirma ou muda; marcar pontos ficou opcional. O residente responde antes, e a leitura do app só aparece no resultado, ao lado da dele. Num ensaio com 40 radiografias públicas ela apontou 22 de 24 fraturas (4 só como dúvida) e acertou o número de partes em 6 de 18: é para conferir, não para confiar (ver Limites). Sem medidas, a proposta sai da classificação e do paciente, sem apontar um padrão. A radiografia fica limpa: só as caixas da fratura.
- 0.23: fratura-luxação com traço no colo, ou sem certeza de que é só a tuberosidade maior, diz "não reduza no PS; TC antes de qualquer redução"; com fratura isolada da tuberosidade maior, a redução no PS é aceitável, com raio-X depois (desde a 0.30, só depois de a pessoa responder que procurou e não há traço no colo). Alerta vascular na diáfise medializada (100% ou mais) e em toda fratura-luxação. A caixa nunca sai verde sem as partes de Neer e as medidas essenciais, em qualquer idade. Varo abaixo de 115° de 60 a 64 anos, decisão compartilhada (reversa ou não operatório) a partir de 60 anos com 3 ou 4 partes, e head-split suspeito trava em "Peça TC antes de decidir". No passo 2: pontos, depois a caixa do traço (ou "Não vejo traço"), depois o Neer obrigatório; perfil e axilar deixaram de ser "opcionais" (responda os dois); bandeiras vermelhas no passo 1. Decisões a aprovar em REVISAO-0.23.md.
- Travas novas na caixa de conduta: varo não excluído também a partir de 60 anos (AP em tipoia ou posição não informada), "falta medir a translação" com ângulo no corte de varo ou abaixo, perfil informado e não marcado abaixo de 60 anos, e o estado "limítrofe" quando a medida está dentro do erro de medida entre especialistas de um corte.
- O servidor só grava um caso no banco do projeto com a declaração de não identificação.
- A triagem "Tem fratura?" (segunda opinião para o residente, em qualquer região, com o modelo do projeto no aparelho) virou um app separado e saiu deste. Um endereço antigo terminado em `#fratura` abre a tela do úmero proximal, com uma linha avisando.
- A tela Treino mostra várias imagens por caso e aceita casos visíveis só para o administrador (o MURA, cujo termo não permite repassar as imagens).

- Tem uma tela "Treino" em que especialistas em ombro classificam, cada um sozinho, os mesmos casos de bases externas (código `RBF-`) para ensinar a máquina: se há fratura, quais partes estão fraturadas, as partes de Neer, a luxação, ou "não serve para treino". Cada leitor informa o nome, e a classificação exportada leva esse nome. Os casos vêm sem pré-marcação. Ficam num banco próprio no aparelho, separado dos casos do serviço; a aba Casos e o importador do banco recusam os `RBF-`. O endereço terminado em `#treino` abre direto nela. No servidor do projeto (Cloudflare), o especialista entra com o código, os casos vêm do servidor e cada resposta é gravada lá; sem servidor, os casos entram por arquivo e as respostas saem por arquivo. Lotes, envio à Cloudflare, respostas e consenso (maioria dos leitores, kappa de Fleiss e de Cohen) com `tools/base_externa.py`; ver `servidor/LEIA-ME.md`.

- Lê a foto no próprio aparelho. A leitura automática da 0.30 também roda no aparelho. A imagem fica nele, a menos que o médico peça a sugestão da IA (Claude) ou que o caso seja salvo no banco de casos do projeto: nesses casos ela vai para o servidor do projeto (Cloudflare) e, na sugestão, também para a IA (Claude). O app só envia depois da declaração de que a imagem não mostra nome, registro nem data de nascimento.
- Checa a foto: nitidez, área estourada, escuridão, resolução e moiré (as ondas de foto de tela), com limiares provisórios.
- Checa a inclinação da foto pelos quatro cantos da radiografia (opcional).
- Guia a marcação de 13 pontos no AP, 6 no perfil escapular e 7 no axilar.
- Calcula ângulo cervicodiafisário, DTI, desvio da tuberosidade maior, calcar, dobradiça medial, translação no AP, angulação e translação no perfil, centralização da cabeça na glenoide e desvio da tuberosidade menor no axilar.
- Registra a posição do braço no AP e avisa quando a rotação interna distorce o ângulo.
- Sugere a conduta por regras explícitas. Cada regra mostra o tipo de evidência e a fonte.
- Só sugere depois de respondidas as perguntas sobre luxação e head-split.
- Registra as partes de Neer de uma a quatro e os traços de fratura assinalados pelo médico.
- Mostra o prognóstico sem cirurgia (pseudartrose) conforme o ângulo e a translação.
- Mostra, em separado, o que o algoritmo de St. Gallen de 2019 indicaria.
- Deixa o médico desenhar uma caixa em volta de cada traço de fratura, em cada incidência. É o rótulo de localização para o treino.
- Deixa escolher o que aparece sobre a radiografia: pontos, linhas, caixas, textos ou só a imagem.
- Guarda cada caso no próprio aparelho, com as imagens e a marcação, e reabre de onde parou.
- Exporta os casos num arquivo para o banco de casos do serviço e abre um arquivo de casos pré-marcados para o médico conferir.
- Cobre com uma tarja o nome ou o registro que apareça na foto, e pede a confirmação de que as imagens não identificam o paciente.
- Quando aberto como página do Claude (não no site), tem o botão "Sugestão da IA": o Claude olha a foto e propõe os achados, as caixas e os pontos, em tracejado, para o médico corrigir. Nesse modo o caso é salvo no banco de casos da página, de onde o assistente copia para o HD.

A sugestão da IA vem do Claude, um modelo de uso geral, e é só um ponto de partida para o médico corrigir. O modelo próprio do projeto, desde a 0.30, diz se há fratura, em que região e onde fica o úmero proximal; pontos e partes de Neer ainda dependem do banco de casos. O plano está em [ml/PLANO.md](ml/PLANO.md).

## Pastas

| Pasta | Conteúdo |
|---|---|
| `app/` | Fonte do app, num único arquivo HTML |
| `docs/` | Site gerado, servido pelo GitHub Pages |
| `tools/` | Geração do site, testes, ícones e os programas do banco de casos: `importa_casos.py`, `pagina_para_banco.py`, `caso_para_app.py` e `confere_casos.py`; e `base_externa.py`, para as bases externas de treino |
| `ml/` | Plano e programas de treino dos modelos |
| `servidor/` | O app na Cloudflare: site, sugestão da IA e banco de casos do projeto num endereço só; ver `servidor/LEIA-ME.md` |

## Do app ao banco de casos

O app não envia nada sozinho. O caminho de um caso é este:

1. No app, o médico fotografa as incidências, marca os pontos e as caixas da fratura, preenche os achados e assinala "Conferi". O caso fica salvo no aparelho.
2. Na aba Casos, ele exporta. Sai um arquivo `uprx-....json` com as imagens e a marcação.
3. O arquivo vai para a pasta `_entrada` do banco de casos, e o importador dá o código e preenche a planilha: `python tools/importa_casos.py D:/UmeroProximalRX/casos`
4. O conferidor checa o banco antes de qualquer treino: `python tools/confere_casos.py D:/UmeroProximalRX/casos --folhas`

Para o médico conferir no app um caso que já está no banco: `python tools/caso_para_app.py D:/UmeroProximalRX/casos FUP-0001` gera o arquivo, que ele abre em Casos, "Abrir arquivo de casos".

Na página do Claude não há o passo de exportar: o caso é salvo no banco de casos da página assim que o médico confirma que as imagens não identificam o paciente. O assistente lista esses casos, baixa as imagens e roda `python tools/pagina_para_banco.py <docs> <imagens> D:/UmeroProximalRX/casos` seguido do importador.

Só os casos marcados como conferidos pelo médico entram em treino.

## O app na Cloudflare

Para entregar aos colegas, o app fica na Cloudflare, num endereço só: o site, a sugestão da IA e o banco de casos do projeto. Cada colega entra com um código de acesso, pede a sugestão da IA, corrige e salva; o caso vai para o banco do projeto (dados no D1, imagens no KV). Cada um vê só os seus casos; o administrador vê todos e exporta para o banco do HD. A chave da IA fica só no servidor. Ainda não foi publicado: depende da conta da Cloudflare e da chave da IA do responsável pelo projeto. O passo a passo está em [servidor/LEIA-ME.md](servidor/LEIA-ME.md).

O site do GitHub continua no ar, sem IA e com os casos guardados só no aparelho.

## Como alterar o app

1. Edite `app/umero-proximal-rx.html`.
2. Rode os testes: `node tools/test_core.js`
3. Gere o site e o núcleo do servidor: `node tools/build.js`
4. Teste o servidor: `cd servidor && npm run teste`
5. Faça o commit de `app/`, `docs/` e `servidor/src/nucleo.js` juntos.

Os ícones só precisam ser gerados de novo se o desenho mudar: `python tools/make_icons.py`

## Limites conhecidos

- A foto não tem escala. Os milímetros saem do círculo da cabeça no AP, supondo 46 mm de diâmetro. Essa calibração não foi validada.
- Vários limiares são de trabalho e precisam de consenso de especialistas. A lista está no app, na tela de resultado.
- A foto tirada de lado distorce ângulos. O app mede a inclinação pelos cantos, mas não corrige a perspectiva.
- A rotação do braço muda o ângulo cervicodiafisário em mais de 10°. O app registra a posição e avisa, mas não corrige o valor.
- Sem incidência axilar, a luxação posterior e o head-split podem passar despercebidos. Os limiares de centralização no axilar (30% a 70%) são de trabalho.
- O algoritmo de St. Gallen foi lido de uma figura de baixa resolução, e a versão de 2021 não foi conferida.
- O app só foi testado com um caso real, fotografado de tela.
- A sugestão da IA foi medida em cinco radiografias: disse certo se havia fratura nas cinco, e nas duas que tinham caixa de referência a caixa sugerida caiu sobre a fratura. No caso real, os pontos ficaram de 0,4 a 3,7 mm de uma marcação feita com cuidado. A amostra é pequena, a IA erra e o perfil é o menos confiável. Na página, o pedido à IA ainda não foi exercitado por um usuário.
- Leitor do aparelho (0.30). Medido em radiografias públicas que ele não viu no treino (749, sendo 213 com fratura; cinco partes, separadas por paciente). Com a imagem limpa: área sob a curva de 0,969 (0,957 a 0,979), alerta em 97% das fraturas e em 20% dos ombros sem fratura. Com foto de tela simulada: 0,921 (0,897 a 0,944), alerta em 91% das fraturas e em 30% dos ombros sem fratura. Numa base inteira que ficou fora do treino, 0,989 com a imagem limpa e 0,946 com foto de tela simulada (107 fraturas e 120 ombros sem fratura). O alerta falso varia muito com a origem da imagem: com a imagem limpa, de 8% numa base a 61% em outra. Comprimir o arquivo para o celular não mudou o acerto (área de 0,945 contra 0,947 em 631 radiografias; a resposta mudou em 23). A conta é por radiografia, e quase todas as fraturas são em AP: o acerto no perfil e na axilar não foi medido, e por isso a fratura vista só ali sai como suspeita. Com duas ou três radiografias por paciente, o alerta falso aumenta (não medido).
  - Região: entre todas as fraturas, o colo cirúrgico ele acha em 86% (68% em foto de tela simulada) e aponta sem haver em 8% (3%); a tuberosidade maior, em 71% (44%), e aponta sem haver em 19% (12%). Numa base que não viu, a tuberosidade maior foi bem pior. Tuberosidade menor e colo anatômico ele não aponta: há poucos casos. Partes de Neer ele estima, mas acertou em 44%, e por isso o app não mostra.
  - Com fise aberta (criança e adolescente) é mais fraco: numa base quase toda pediátrica fora do treino, área sob a curva de 0,80 com a imagem limpa e 0,76 com foto de tela simulada. O app não aceita paciente com menos de 16 anos e, aos 16 e 17, só propõe tratamento com a placa de crescimento fechada.
  - O padrão de referência das regiões e das caixas foi marcado por duas leituras independentes de um modelo de IA (concordância em "há fratura" de 89%, kappa de 0,80), não por ombristas. Falta medir com fotos reais de celular e com leitura de especialista. Treino em bases públicas, entre elas o MURA, só para pesquisa. Programas em `ml/umero_regioes.py`, `ml/umero_entrada.py`, `ml/treina_umero_regioes.py`, `ml/mede_umero_regioes.py` e `ml/exporta_umero_regioes.py`.
- Leitura automática (0.29). Num ensaio de 24/12/2026, fora do app e sem ver o gabarito, com 40 radiografias públicas novas (24 com fratura e 16 normais), a leitura em dois tempos (foto inteira e recorte) disse "fratura" em 18 e "dúvida" em 4 das 24 fraturas (2 passaram como sem fratura), acertou 15 das 16 normais (a outra saiu como dúvida) e acertou o número de partes de Neer em 6 de 18 (em 14 de 18 errou por no máximo uma parte, quase sempre para menos). Quem leu foi um modelo da mesma família, não o do servidor pela API; as imagens eram só AP e não eram fotos de celular; o rótulo da base não tem método descrito. O perfil, a axilar e a luxação não foram medidos.
- Os casos ficam no armazenamento do navegador. Limpar os dados do navegador ou desinstalar o app apaga os casos que ainda não foram exportados.

## Privacidade

Nenhuma imagem de paciente deve entrar neste repositório. O banco de casos do serviço fica fora dele, num disco local, sem identificação. O `.gitignore` bloqueia as pastas de dados, mas confira antes de cada commit. O arquivo exportado pelo app contém as imagens: trate como dado do banco e não o coloque no repositório.
