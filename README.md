# Úmero Proximal RX

Protótipo de pesquisa para fraturas do úmero proximal. O médico fotografa a radiografia (AP, perfil e, quando houver, axilar) com o celular, marca os pontos anatômicos, e o app calcula as medidas e mostra um rascunho de conduta com a evidência de cada regra.

**Não é um produto validado e não deve ser usado para decidir a conduta de um paciente.** A decisão é do médico.

Site: https://gstirma.github.io/umero-proximal-rx/ (no celular, abra o endereço e escolha "Adicionar à tela de início").

## O que o app faz hoje (versão 0.5)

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

Ainda não há inteligência artificial no app. O plano para incluí-la está em [ml/PLANO.md](ml/PLANO.md).

## Pastas

| Pasta | Conteúdo |
|---|---|
| `app/` | Fonte do app, num único arquivo HTML |
| `docs/` | Site gerado, servido pelo GitHub Pages |
| `tools/` | Geração do site, testes, ícones e os programas do banco de casos: `importa_casos.py`, `caso_para_app.py` e `confere_casos.py` |
| `ml/` | Plano e programas de treino dos modelos |

## Do app ao banco de casos

O app não envia nada sozinho. O caminho de um caso é este:

1. No app, o médico fotografa as incidências, marca os pontos e as caixas da fratura, preenche os achados e assinala "Conferi". O caso fica salvo no aparelho.
2. Na aba Casos, ele exporta. Sai um arquivo `uprx-....json` com as imagens e a marcação.
3. O arquivo vai para a pasta `_entrada` do banco de casos, e o importador dá o código e preenche a planilha: `python tools/importa_casos.py D:/UmeroProximalRX/casos`
4. O conferidor checa o banco antes de qualquer treino: `python tools/confere_casos.py D:/UmeroProximalRX/casos --folhas`

Para o médico conferir no app um caso que já está no banco: `python tools/caso_para_app.py D:/UmeroProximalRX/casos FUP-0001` gera o arquivo, que ele abre em Casos, "Abrir arquivo de casos".

Só os casos marcados como conferidos pelo médico entram em treino.

## Como alterar o app

1. Edite `app/umero-proximal-rx.html`.
2. Rode os testes: `node tools/test_core.js`
3. Gere o site: `node tools/build.js`
4. Faça o commit de `app/` e `docs/` juntos.

Os ícones só precisam ser gerados de novo se o desenho mudar: `python tools/make_icons.py`

## Limites conhecidos

- A foto não tem escala. Os milímetros saem do círculo da cabeça no AP, supondo 46 mm de diâmetro. Essa calibração não foi validada.
- Vários limiares são de trabalho e precisam de consenso de especialistas. A lista está no app, na tela de resultado.
- A foto tirada de lado distorce ângulos. O app mede a inclinação pelos cantos, mas não corrige a perspectiva.
- A rotação do braço muda o ângulo cervicodiafisário em mais de 10°. O app registra a posição e avisa, mas não corrige o valor.
- Sem incidência axilar, a luxação posterior e o head-split podem passar despercebidos. Os limiares de centralização no axilar (30% a 70%) são de trabalho.
- O algoritmo de St. Gallen foi lido de uma figura de baixa resolução, e a versão de 2021 não foi conferida.
- O app só foi testado com um caso real, fotografado de tela.
- Os casos ficam no armazenamento do navegador. Limpar os dados do navegador ou desinstalar o app apaga os casos que ainda não foram exportados.

## Privacidade

Nenhuma imagem de paciente deve entrar neste repositório. O banco de casos do serviço fica fora dele, num disco local, sem identificação. O `.gitignore` bloqueia as pastas de dados, mas confira antes de cada commit. O arquivo exportado pelo app contém as imagens: trate como dado do banco e não o coloque no repositório.
