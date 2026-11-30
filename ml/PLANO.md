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

Execução `fratura_v0` (ConvNeXt-Tiny, 448 pixels, 25 épocas, 7,8 minutos):

| Conjunto de teste | Imagens | Com fratura | AUC |
|---|---|---|---|
| Todas as bases | 372 | 134 | 0,950 |
| Bone Frac (Zenodo) | 147 | 47 | 0,978 |
| Yachay | 141 | 51 | 0,950 |
| OrthoFrac-XR | 22 | 17 | 0,906 |
| FracAtlas | 52 | 9 | 0,791 |

Com o corte escolhido na validação: sensibilidade de 0,910 e especificidade de 0,882.

Esses números **não são desempenho clínico**. No Bone Frac, as imagens com fratura são de ombro e as sem fratura são de úmero, então a rede pode acertar pela região e não pela fratura. O número mais honesto é o do FracAtlas, com só 9 fraturas no teste. A execução prova que o caminho funciona de ponta a ponta e deixa um modelo de partida para o ajuste com os casos do serviço.

O modelo exportado tem 111 MB, grande demais para rodar no celular. Antes de entrar no app precisa de uma rede menor ou de quantização.

### Teste rigoroso: uma base inteira fora do treino

Para cada base, a rede foi treinada sem ela (15 épocas) e testada só nela (`--fora`). Assim ela nunca viu imagens daquela origem.

| Base deixada de fora | Imagens | Com fratura | AUC | IC 95% |
|---|---|---|---|---|
| FracAtlas | 343 | 63 | 0,646 | 0,564 a 0,727 |
| OrthoFrac-XR | 148 | 104 | 0,627 | 0,521 a 0,728 |
| Yachay | 936 | 322 | 0,490 | 0,449 a 0,530 |
| Bone Frac (Zenodo) | 1.263 | 638 | 0,408 | 0,381 a 0,435 |

Em todas as execuções a AUC de validação, dentro das bases de treino, ficou entre 0,956 e 0,979.

Conclusão: o 0,95 do teste misturado vinha quase todo de a rede reconhecer a base de origem e a região da imagem, não a fratura. Em imagens de origem nova o resultado fica entre o acaso e 0,65. No Bone Frac ele fica abaixo do acaso, porque lá as fraturas são de ombro e os normais são de úmero, o inverso do que a rede viu nas outras bases.

O que isso muda:

- Juntar bases públicas não produz um detector de fratura confiável. Elas servem, no máximo, para pré-treino.
- Todo resultado daqui em diante precisa ser medido em imagens de uma origem que a rede não viu.
- O que dá acurácia são casos do próprio serviço, com a mesma forma de aquisição, e bases grandes e consistentes como MURA e AIDA SR2023, que exigem cadastro.
- Recortar a região do úmero proximal antes de classificar tira da rede o atalho da região da imagem e deve ser o próximo passo técnico.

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
