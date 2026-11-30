# Entendimento, plano e cronograma

Combinado em 29/11/2026. Este arquivo descreve o que o sistema deve entregar para cada caso, como a orientação de tratamento é montada e em que ordem o trabalho acontece.

## O que o sistema entrega para cada radiografia

| Passo | O que sai | Quem faz hoje | Para onde vai |
|---|---|---|---|
| 1. Qualidade da foto | Nitidez, estouro, resolução e inclinação | App, automático | Mantém |
| 2. Tem fratura? | Sim ou não, com o foco apontado na imagem | Leitura do assistente; detector em treino | Detector treinado |
| 3. Onde está quebrado | Colo cirúrgico, tuberosidades, diáfise, luxação; partes de Neer (1 a 4) | Leitura do assistente, conferida pelo médico | Localidade e partes por IA treinada nos casos do serviço; a classificação fica como apoio |
| 4. Medidas | Ângulo, DTI, desvio das tuberosidades, calcar, dobradiça, translação, angulação no perfil, centralização da cabeça no axilar | App, com pontos marcados à mão | Pontos marcados por IA e conferidos |
| 5. Dados do paciente | Idade, comorbidades, tabagismo, demanda, independência, cognição e outros | Médico informa | Mantém |
| 6. Orientação de tratamento | Opções com percentuais da literatura e a evidência de cada uma | App, por regras | Regras fechadas em consenso |
| 7. Registro do caso | Imagem, pontos, achados, conduta escolhida e, depois, o desfecho | Arquivo do caso | Base de treino |

A decisão final é sempre do médico.

## O que os percentuais significam

Não existe na literatura um número que diga "este tratamento tem X% de chance de ser o melhor para este paciente". Os ensaios não encontraram um perfil de paciente que se beneficie mais da cirurgia. Por isso os percentuais do sistema são de três tipos, sempre com a fonte:

1. **Preferência de especialistas.** Que fração dos cirurgiões escolheria cada tratamento naquele cenário. Fonte atual: Kerschbaum 2025, com 340 cirurgiões, 16 cenários e três faixas de idade. Exemplo: acima de 70 anos e sem fator de risco, 78% escolhem não operar. Meta: substituir por um consenso de ombristas brasileiros.
2. **Desfecho esperado em cada opção.** Consolidação, pseudartrose, complicações e reoperação. Exemplos: pseudartrose de 0,8% a 83,7% conforme o ângulo e a translação; 45% de complicações com placa em fraturas de 3 e 4 partes acima de 60 anos.
3. **Força da evidência.** Se a frase vem de ensaio randomizado, coorte, consenso ou opinião.

O que o sistema não faz: inventar uma nota única por tratamento somando fatores. Isso daria aparência de precisão sem validação.

## O banco de casos do serviço

O treino das localidades da fratura e da classificação em partes será feito nos casos do serviço. As bases públicas não têm esses rótulos para o úmero proximal; elas servem para pré-treino do detector.

- **Caso completo:** AP verdadeiro e perfil escapular. O axilar (ou Velpeau) entra sempre que houver, porque confirma a luxação e mostra a tuberosidade menor.
- **Onde fica:** só no HD externo, em `D:\UmeroProximalRX\casos`, uma pasta por caso (`FUP-0001`), com `ap.jpg`, `perfil.jpg`, `axilar.jpg` e a marcação exportada pelo app. A planilha `casos.csv` guarda a leitura do ombrista, a conduta e o desfecho. As instruções estão no `LEIA-ME.md` da pasta.
- **Conferência:** `tools/confere_casos.py` roda antes de qualquer treino. Ele acusa caso incompleto, arquivo DICOM, foto com dados do celular e marcação que não pertence à imagem, e gera folhas de miniaturas para uma pessoa conferir se sobrou nome visível.
- **O que cada caso treina:** os pontos marcados treinam o modelo de pontos; os traços assinalados (colo cirúrgico, tuberosidades, colo anatômico) treinam a localidade; as partes de Neer, lidas pelo ombrista, treinam a classificação.

## Como os casos deixam o sistema mais acurado

- O assistente não aprende sozinho de uma conversa para outra. Quem aprende são os modelos do projeto, treinados neste computador.
- Cada caso conferido pelo médico vira exemplo de treino: os pontos corrigidos treinam o modelo de pontos, a fratura confirmada treina o detector, e a conduta e o desfecho calibram as regras.
- A cada lote de casos, os modelos são treinados de novo e testados em casos que não viram.

## Cronograma

Os prazos dependem do ritmo de chegada dos casos e são estimativas.

| Fase | Quando | O que acontece | Depende de |
|---|---|---|---|
| 0. Base | Feito | App 0.6 com AP, perfil e axilar, caixa da fratura, sugestão da IA e casos salvos; ambiente de treino; 26 bases públicas; revisão da literatura; banco de casos montado | — |
| 1. Piloto | Semanas 1 e 2 | 20 a 30 casos enviados aqui. O assistente lê, mede e monta o relatório; o médico corrige. Ajuste do formulário e do relatório | Casos sem identificação |
| 2. Dados | Semanas 1 a 4 | Pedido do MURA e do AIDA SR2023. Projeto para o comitê de ética. Detector treinado com as bases públicas | Cadastros e assinatura institucional |
| 3. Coleta | Meses 1 a 3 | 150 a 250 casos por incidência anotados. Primeira rodada do consenso de conduta | Casos do serviço e ombristas convidados |
| 4. Primeiros modelos | Meses 3 e 4 | Modelo de pontos e detector ajustados com os casos do serviço, testados em casos não vistos | Fase 3 |
| 5. Validação | Meses 4 a 6 | Medidas da IA contra as dos ombristas; estudo de leitores com e sem o app | Fase 4 |
| 6. Uso real | Depois | Estudo prospectivo e caminho regulatório | Fase 5 e aprovação ética |

## Limites que ficam valendo

- Sem axilar ou tomografia, luxação posterior e head-split podem passar.
- A leitura do assistente e os modelos atuais não são validados. O detector e o classificador ainda generalizam mal.
- A classificação de Neer tem baixa concordância até entre especialistas, então entra como apoio, não como base da conduta.
- Nenhuma imagem com identificação do paciente entra no projeto.
