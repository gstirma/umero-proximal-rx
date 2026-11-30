# Plano de IA: o que reaproveitar e o que treinar

Este plano liga cada função do app ao que já existe em repositórios públicos e ao que só os casos do serviço resolvem. As licenças e os números vêm da revisão de novembro de 2026; confirme a licença na fonte antes de usar cada item.

## Como a IA entra no app

O app é uma página estática, sem servidor. Para a foto continuar no celular, os modelos rodam no próprio navegador:

1. Treino em Python (PyTorch), no computador do serviço.
2. Exportação do modelo para ONNX.
3. Execução no app com [onnxruntime-web](https://github.com/microsoft/onnxruntime).

Enquanto um modelo não existe, o médico faz aquela etapa à mão no app. Cada caso anotado vira dado de treino.

## Função por função

| Função | O que reaproveitar | O que falta, e só os casos do serviço dão |
|---|---|---|
| **Qualidade da foto** | Checagem simples já no app (nitidez, estouro, resolução). Código do CheXphoto (MIT) para simular defeitos de foto no treino. [ESDNet/UHDM](https://github.com/CVMI-Lab/UHDM) (Apache-2.0) para remover moiré. DocTr para corrigir perspectiva (uso comercial exige contato com os autores). | Fotos reais dos mesmos exames, tiradas com vários celulares e telas. Com menos de 200 fotos já dá para calibrar a simulação (Kuo 2021). |
| **Identificar a fratura** | Pré-treino em radiografias de ombro: [MURA](https://aimi.stanford.edu/datasets/mura-msk-xrays) (só pesquisa) e [FracAtlas](https://doi.org/10.6084/m9.figshare.22363012) (CC BY 4.0, 63 fraturas de ombro). Base pronta: [SKELEX](https://github.com/skhoha/SKELEX) (só pesquisa, sem derivados) ou [MedSigLIP](https://developers.google.com/health-ai-developer-foundations/medsiglip/model-card) (permite produto). Teste externo: [AIDA SR2023](https://datahub.aida.scilifelab.se/10.23698/aida/sr2023) (acesso controlado). | Fraturas de úmero proximal em foto, com AP e perfil. Nenhum artigo liberou pesos, então o ajuste fino é todo com casos próprios. |
| **Medir os ângulos** | [nnU-Net](https://github.com/MIC-DKFZ/nnUNet) (Apache-2.0) ou uma rede de pontos por mapa de calor (landmarker e GU2Net, MIT). Os 19 pontos do app são o gabarito. | Tudo. Não existe base pública com pontos anatômicos de fratura de úmero proximal. Cada caso marcado no app é um exemplo de treino. |
| **Guiar a conduta** | A base de evidências e as regras do app. A [calculadora de mortalidade](https://bjarty.shinyapps.io/mortality_app/) do Machine Learning Consortium. | Consenso de especialistas (Delphi) para fechar os limiares. Não se treina a conduta a partir de condutas passadas, porque isso ensina o hábito do serviço. |

Evitar em produto: Ultralytics YOLO (AGPL-3.0, exige licença paga), MURA e CheXphoto (licença comercial de US$ 70 mil por ano), conjuntos do Roboflow e do Kaggle sem origem documentada.

## O que a segunda revisão acrescentou

Resumo do relatório "Rotação, rótulo e foto ditam a acurácia" (novembro de 2026). Os números são estimativas das análises, a confirmar com dados próprios.

| Tema | Achado | Consequência para o treino |
|---|---|---|
| Rotação do braço | O ângulo sobe cerca de 13° na tipoia em relação à posição neutra | Registrar a posição do braço em todo caso; tratar a rotação como variável do modelo |
| Pontos anatômicos | Receita vencedora: mapa de calor em dois estágios, alta resolução, conjunto de 4 a 5 modelos | 150 a 250 casos por incidência para um primeiro modelo; 800 a 1.000 para o nível da literatura |
| Acurácia esperada | Cerca de 2 mm nos pontos corticais e 2 a 4° nos ângulos | Reservar 100 fotos para calibrar a incerteza e 100 a 200 casos com vários anotadores para teste |
| Detecção de fratura | A escolha da rede muda poucos pontos de AUC; pré-treino e fotos reais pesam mais | 1.000 a 2.000 radiografias próprias; ao menos 500 positivos e 500 negativos |
| Classificação | Neer e AO por rede não se sustentam, nem com milhares de casos | Rotular características binárias confiáveis, não o código completo |
| Foto | Remover moiré antes do modelo piorou o resultado no único teste direto | Simular os defeitos no treino e barrar foto ruim na captura |
| Perspectiva | Tela é um plano: basta homografia por quatro cantos | Os cantos marcados no app viram treino para um detector de cantos (DocAligner, Apache-2.0) |
| Licenças | Ultralytics e AlbumentationsX são AGPL; SKELEX e MedSapiens são só para pesquisa | Para produto: ConvNeXt, DINOv2, RT-DETR ou RF-DETR, nnU-Net |

O material baixado (26 bases, 70 repositórios e os pesos do SKELEX) está no HD externo, em `D:\UmeroProximalRX`, com o catálogo em `CATALOGO.md`.

## Ambiente e primeiro treino (29/11/2026)

- **Ambiente:** `%USERPROFILE%\UmeroProximalRX\venv`, com Python 3.12, PyTorch 2.11 (CUDA 12.8), timm, OpenCV, ONNX e onnxruntime. A placa é uma RTX 5070 Ti de 16 GB.
- **Dados:** continuam no HD externo. `ml/prepara_dados.py` lê os `.zip` e grava as imagens de treino em `D:\UmeroProximalRX\trabalho\treino_v0`, divididas por grupo para que cópias da mesma radiografia não caiam em treino e teste.
- **Treino:** `ml/treina_fratura.py`. As execuções ficam em `%USERPROFILE%\UmeroProximalRX\execucoes`.

### Correção de 29/11/2026

Os primeiros resultados deste arquivo estavam errados. Na base Bone Frac (Zenodo), a classe "humerus" foi lida como "úmero normal", mas ela contorna fraturas do úmero. Todas as classes dessa base são de fratura, e ela não tem imagens normais. Com isso, 625 fraturas tinham entrado no treino como "sem fratura". Os números abaixo são os das execuções refeitas com o rótulo corrigido (`treino_v1`); os anteriores (0,950 no teste misturado e 0,41 a 0,65 no teste rigoroso) devem ser desconsiderados.

### Teste misturado (execução `v1_misturado`)

ConvNeXt-Tiny, 448 pixels, 15 épocas, 4,6 minutos. Teste com 372 imagens, 234 com fratura: AUC de 0,983 (IC 95% de 0,968 a 0,994).

Esse número **não é desempenho clínico**. O Bone Frac só tem fraturas, então reconhecer a base já basta para acertar o rótulo.

### Teste rigoroso: uma base inteira fora do treino

Para cada base, a rede foi treinada sem ela (15 épocas) e testada só nela (`--fora`).

| Base deixada de fora | Imagens | Com fratura | AUC | IC 95% |
|---|---|---|---|---|
| Yachay | 936 | 322 | 0,740 | 0,710 a 0,771 |
| FracAtlas | 343 | 63 | 0,719 | 0,640 a 0,795 |
| OrthoFrac-XR | 148 | 104 | 0,592 | 0,494 a 0,682 |
| Bone Frac (Zenodo) | 1.263 | 1.263 | sem AUC | só tem fraturas |

Nas quatro execuções, a AUC de validação dentro das bases de treino ficou entre 0,979 e 0,997.

Ressalvas:

- **Yachay e Bone Frac parecem cópias do MURA** com rótulos refeitos por terceiros (não confirmado). Se dividirem as mesmas radiografias, o 0,74 do Yachay está inflado, porque a rede teria visto parte delas pelo Bone Frac.
- **No Yachay, "fraturado" inclui úmeros com placa e haste.** O rótulo é "anormal", não "fratura".
- **O MURA só pode ser usado mediante o cadastro de Stanford.** Essas cópias não são a via correta.

Conclusão: em imagens de origem nova, o resultado fica entre 0,59 e 0,74, muito abaixo do 0,98 do teste misturado. Juntar bases públicas não produz um detector de fratura confiável.

O que isso muda:

- As bases públicas servem, no máximo, para pré-treino.
- Todo resultado daqui em diante precisa ser medido em imagens de uma origem que a rede não viu.
- O que dá acurácia são casos do próprio serviço e bases grandes e consistentes, obtidas pela via correta: MURA (cadastro em Stanford) e AIDA SR2023.
- Antes de usar qualquer base, é preciso abrir as imagens com os rótulos desenhados. Foi assim que o erro acima apareceu.
- Nenhuma base traz a posição do úmero marcada, só o foco da fratura. O recorte da região do úmero proximal vai sair de graça dos pontos marcados no app, então faz mais sentido treiná-lo com os casos do serviço.

O modelo exportado tem 111 MB, grande demais para rodar no celular. Antes de entrar no app precisa de uma rede menor ou de quantização.

## Modelos prontos de terceiros

Levantamento de 29/11/2026 nos repositórios baixados: o que traz um modelo pronto para fratura de ombro ou úmero.

| Repositório | O que oferece | Pesos | Situação |
|---|---|---|---|
| [mariamvol/shoulder-xray-multitask-model](https://github.com/mariamvol/shoulder-xray-multitask-model) | Classificador de fratura de ombro em radiografia (DenseNet-121, 224 pixels). A versão 2 também dá incidência e presença de material de síntese | Sim, 28 MB, licença MIT | Testado aqui (abaixo). O autor não informa os dados de treino |
| [mariamvol/VTSC-shoulder-xray-multitask-model](https://github.com/mariamvol/VTSC-shoulder-xray-multitask-model) | Cadeia completa: incidência, detecção e segmentação do osso, fratura do úmero, fratura da tuberosidade maior e ângulo cervicodiafisário | Não publicados: a página de versões não traz o arquivo | Só o código de inferência. Vale pedir os pesos ao autor |
| [Richardqiyi/classification-and-characterisation-of-PHFs](https://github.com/Richardqiyi/classification-and-characterisation-of-PHFs) | Modelo de Mennes 2026: partes, luxação, desvio da tuberosidade, translação, varo e envolvimento articular | Sim, 44 MB | Só para tomografia; não serve para radiografia |
| [sixitingting/shoulder-c](https://github.com/sixitingting/shoulder-c) | Código de um artigo de 2021 sobre fratura de ombro no MURA | Não | Licença AGPL |
| [vraul92/Humerus-Bone-Fracture-Detection](https://github.com/vraul92/Humerus-Bone-Fracture-Detection) | Cadernos de treino no MURA (úmero) | Não | Sem licença |

Teste do classificador `shoulder-xray-multitask-model` nas nossas bases, com os pesos abertos só no modo seguro e sem executar código do repositório:

| Base | Imagens | Com fratura | AUC v1.1 | AUC v2.0 | Sensibilidade v1.1 no corte de 0,5 |
|---|---|---|---|---|---|
| FracAtlas (ombro) | 343 | 63 | 0,740 | 0,642 | 0,19 |
| OrthoFrac-XR (ombro) | 45 | 17 | 0,689 | 0,637 | 0,06 |
| OrthoFrac-XR (úmero) | 104 | 88 | 0,579 | 0,633 | 0,13 |
| Yachay (úmero) | 957 | 343 | 0,763 | 0,770 | 0,44 |

Nos metadados do arquivo, o autor registra AUC de 0,853 por imagem e 0,871 por estudo na validação dele.

Leitura: o modelo pronto fica na mesma faixa dos treinados aqui em bases não vistas (0,59 a 0,74) e, no corte padrão, deixa passar a maior parte das fraturas. Não serve para entrar no app como está. As bases de teste são fracas (crianças, imagens pequenas, cópias prováveis do MURA), então o número também não condena o modelo em radiografias de adulto bem feitas; só os casos do serviço dirão.

## Ordem de trabalho

1. **Coleta.** Levantar no PACS os casos de fratura de úmero proximal com AP e perfil, mais ombros normais. Fotografar cada exame com 3 a 5 celulares.
2. **Anotação.** Dois ou três ombristas marcam os pontos no app e exportam o arquivo de cada caso com um código, sem identificação.
3. **Modelo de pontos.** Primeiro treino com 100 a 200 casos, para o app sugerir os pontos e o médico só corrigir. Isso acelera a anotação dos casos seguintes.
4. **Detector de fratura.** Pré-treino em MURA e FracAtlas, ajuste fino nas fotos do serviço, teste no AIDA SR2023.
5. **Qualidade da foto.** Calibrar os limiares com as fotos reais e treinar a correção de perspectiva e de moiré.
6. **Validação.** Medidas da IA contra o consenso dos ombristas (ICC, Bland-Altman) e estudo de leitores com e sem o app.

## Pastas

- `ml/dados/` e `ml/pesos/` ficam fora do repositório (veja `.gitignore`). Imagem de paciente nunca vai para o GitHub.
- Os arquivos de anotação exportados pelo app trazem os pontos em pixels da imagem reduzida e o `fatorReducao` para voltar à foto original.

## O que ainda não está decidido

- Onde treinar (computador com GPU do serviço ou nuvem).
- Quantos casos existem no PACS com AP e perfil.
- Aprovação do CEP para usar os exames em pesquisa.

## Detector de fratura v0 (29 e 30/11/2026)

Faster R-CNN (ResNet-50 FPN) com uma classe, "fratura". Treino com 12.215 imagens: GRAZPEDWRI-DX (punho de criança), FracAtlas e PediaSHF-DX (cotovelo de criança). Seis épocas, 69 minutos. Corte escolhido na validação: 0,709.

| Conjunto | Imagens | Com fratura | AUC por imagem (IC 95%) | Sensibilidade no corte | Especificidade no corte | Caixa mais forte sobre a fratura |
|---|---|---|---|---|---|---|
| Validação (mesma origem do treino) | 1.468 | 756 | 0,974 (0,97–0,98) | 90% | 96% | 94% |
| Teste FracAtlas | 603 | 106 | 0,918 (0,88–0,95) | 60% | 99% | 76% |
| Teste FracAtlas, só ombro | 51 | 9 | 0,892 (0,77–0,99) | 44% | 98% | 44% |
| OrthoFrac-XR (base não vista) | 149 | 105 | 0,870 (0,81–0,92) | 67% | 91% | sem caixas na base |
| Yachay, úmero (base não vista) | 957 | 343 | 0,738 (0,71–0,77) | 38% | 89% | sem caixas na base |
| Bone Frac, ombro (base não vista, só fraturas) | 633 | 633 | não se aplica | 16% | não se aplica | 43% |
| Bone Frac, úmero (base não vista, só fraturas) | 630 | 630 | não se aplica | 34% | não se aplica | 60% |

Leitura:

- O detector aprendeu o que viu: punho e cotovelo de criança. Em ombro e úmero de adulto ele deixa passar a maior parte das fraturas no corte escolhido.
- A especificidade se mantém alta, então quando ele aponta, costuma haver fratura. O problema é a sensibilidade.
- O Bone Frac tem imagens giradas e muito pós-operatório com placa, o que explica parte da queda.
- Serve como ponto de partida para o ajuste com os casos do serviço, não como leitor de úmero proximal.

No primeiro caso do serviço (FUP-0001, foto de tela com moiré), o detector marcou o colo cirúrgico no AP com 83% e pôs uma caixa falsa de 84% sobre o acrômio; no perfil não passou de 14%.

Programas: `ml/treina_detector.py`, `ml/mostra_deteccoes.py` (folhas de exemplos sorteados) e `ml/detecta_imagem.py` (uma imagem por vez).
