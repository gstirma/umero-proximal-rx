# Úmero Proximal RX

Protótipo de pesquisa para fraturas do úmero proximal. O médico fotografa a radiografia (AP, perfil e, quando houver, axilar) com o celular, marca os pontos anatômicos, e o app calcula as medidas e mostra um rascunho de conduta com a evidência de cada regra.

**Não é um produto validado e não deve ser usado para decidir a conduta de um paciente.** A decisão é do médico.

Site: https://gstirma.github.io/umero-proximal-rx/ (no celular, abra o endereço e escolha "Adicionar à tela de início").

## O que o app faz hoje (versão 0.16)

- Na tela "Tem fratura?", depois da leitura do residente, o botão "Ver o alerta do modelo" roda no próprio celular o modelo treinado pelo projeto (radiografias públicas, inclusive o MURA): "alerta" ou "sem alerta", nunca afastando fratura. O modelo só é entregue pelo servidor do projeto, a quem tem código, e fica guardado no aparelho; a imagem não sai dele. Treino e resultados em `ml/PLANO.md`.
- O modelo da tela "Tem fratura?" é a v3, treinada também com fotos simuladas da radiografia aberta na tela (moldura, abas, barras, fundo preto). Ela diz onde está a radiografia na foto: quando a radiografia ocupa pouco da foto, o app lê também o recorte e mostra a área em tracejado. Há ainda o botão "Recortar", para o residente deixar só a radiografia, e, quando não há alerta, "Olhar de novo, em 4 partes" (mais sensível, com mais alarmes falsos). Numa foto real de tela a caixa não achou a radiografia: o recorte e as 4 partes, sim (`ml/PLANO.md`). Sem a v3 no servidor, o app usa a v2. Quando há alerta, os quadros 1 e 2 marcam onde o modelo viu mais sinal (em teste, a fratura estava num deles em cerca de 85% das vezes).
- A tela "Tem fratura?" tem o próprio campo para o código de acesso, no alto. Botão que não pode funcionar naquele endereço não aparece: sem a chave da IA no servidor, não há "Ver a leitura da IA"; no site do GitHub, não há IA nem modelo, e a tela diz isso.
- A tela Treino mostra várias imagens por caso e aceita casos visíveis só para o administrador (o MURA, cujo termo não permite repassar as imagens).

- Tem uma tela "Treino" em que especialistas em ombro classificam, cada um sozinho, os mesmos casos de bases externas (código `RBF-`) para ensinar a máquina: se há fratura, quais partes estão fraturadas, as partes de Neer, a luxação, ou "não serve para treino". Cada leitor informa o nome, e a classificação exportada leva esse nome. Os casos vêm sem pré-marcação. Ficam num banco próprio no aparelho, separado dos casos do serviço; a aba Casos e o importador do banco recusam os `RBF-`. O endereço terminado em `#treino` abre direto nela. No servidor do projeto (Cloudflare), o especialista entra com o código, os casos vêm do servidor e cada resposta é gravada lá; sem servidor, os casos entram por arquivo e as respostas saem por arquivo. Lotes, envio à Cloudflare, respostas e consenso (maioria dos leitores, kappa de Fleiss e de Cohen) com `tools/base_externa.py`; ver `servidor/LEIA-ME.md`.

- Tem uma segunda tela, "Tem fratura?", para o residente em qualquer região: ele marca a própria leitura, depois vê a da IA com as áreas marcadas, e sempre a lista do que mais passa despercebido naquela região e idade. O endereço terminado em `#fratura` abre direto nela.
- Lê a foto no próprio aparelho. A imagem não é enviada a lugar nenhum.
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

A sugestão da IA vem do Claude, um modelo de uso geral, e é só um ponto de partida para o médico corrigir. Os modelos próprios do projeto (detector, pontos e classificação) ainda dependem do banco de casos. O plano está em [ml/PLANO.md](ml/PLANO.md).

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
- Na tela "Tem fratura?", a IA foi medida em 24 radiografias públicas (16 com fratura): o "sim" acertou as 8 vezes em que apareceu e nenhuma fratura recebeu "não", mas a "dúvida" apareceu em 15 casos, quase metade sem fratura. Serve para chamar atenção, não para afastar fratura. Quem leu foi o Claude no papel da IA, não o modelo do servidor; o resumo está no HD, em `trabalho/avaliacao_tem_fratura.md`.
- Os casos ficam no armazenamento do navegador. Limpar os dados do navegador ou desinstalar o app apaga os casos que ainda não foram exportados.

## Privacidade

Nenhuma imagem de paciente deve entrar neste repositório. O banco de casos do serviço fica fora dele, num disco local, sem identificação. O `.gitignore` bloqueia as pastas de dados, mas confira antes de cada commit. O arquivo exportado pelo app contém as imagens: trate como dado do banco e não o coloque no repositório.
