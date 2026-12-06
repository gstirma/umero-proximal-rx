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

## Detector de fratura v1, para a tela "Tem fratura?" (30/11/2026)

Faster R-CNN ResNet-50 FPN v2 (torchvision, BSD). Dados em `D:\UmeroProximalRX\trabalho\det_v1` (`ml/prepara_deteccao_v1.py`): os do v0, mais 70% da Bone Frac (875 fraturas de ombro e úmero de adulto; 20% ficaram para teste) e 250 radiografias normais de mão e pé da base de anatomia. Cada época sorteia 8.000 imagens por cota de base (FracAtlas 30%, Bone Frac 25%, punho infantil 22%, cotovelo infantil 13%, normais 10%), e metade passa pela simulação de foto de celular da tela (perspectiva, moldura, moiré, reflexo, perda de resolução, foco, ruído, compressão). Oito épocas, 91 minutos. Execução em `%USERPROFILE%\UmeroProximalRX\execucoes\detector_v1`.

Comparação com o v0 no mesmo protocolo (`ml/avalia_detector_v1.py`): os dois cortes de cada modelo vêm só da validação da FracAtlas (563 imagens). "Triagem" é o maior corte que acha 90% das fraturas nessa validação.

| Conjunto | Imagens (fraturas) | AUC v1 | AUC v0 | Triagem v1: sens / espec | Triagem v0: sens / espec |
|---|---|---|---|---|---|
| Teste FracAtlas | 603 (106) | 0,896 | 0,918 | 89% / 72% | 92% / 68% |
| Teste FracAtlas, só ombro | 51 (9) | 0,886 | 0,894 | 9 de 9 / 76% | 7 de 9 / 71% |
| Teste FracAtlas, como foto de celular | 603 (106) | 0,857 | 0,829 | 89% / 54% | 90% / 50% |
| Bone Frac, ombro e úmero (o v1 viu a base no treino) | 275 (275) | não se aplica | não se aplica | 99% | 90% |
| OrthoFrac-XR (base não vista) | 149 (105) | 0,869 | 0,869 | 97% / 34% | 96% / 21% |
| Yachay (pode ter a mesma origem da Bone Frac) | 957 (343) | 0,782 | 0,738 | 86% / 56% | 79% / 54% |

Leitura:

- Em radiografia limpa, o v1 empata com o v0 (os intervalos de confiança se sobrepõem). Ganha em ombro e úmero de adulto e perde menos com a foto de celular (de 0,896 para 0,857, contra 0,918 para 0,829 no v0).
- Para achar 9 de cada 10 fraturas, os dois aceitam muito alarme falso: de 28% a 46% das radiografias normais em imagem limpa ou foto, e até 66% na base de outro hospital. Como triagem, o "não" do modelo não afasta fratura.
- O corte escolhido na validação misturada (com a Bone Frac) saiu alto demais para outras origens. O corte tem de vir de imagens da origem em que o app vai ser usado: fotos do pronto-socorro do serviço.
- O modelo tem cerca de 170 MB: não roda no celular como está, e a Cloudflare não roda PyTorch. Para entrar no app precisa de rede menor (ou quantização) e exportação para ONNX.
- Não entrou no app. O que mais falta: radiografias de adulto em volume (MURA, com cadastro em Stanford) e fotos reais de radiografias do pronto-socorro com o diagnóstico conhecido (depende do comitê de ética).

## MURA (30/11/2026)

Baixado pelo cadastro do responsável na Redivis (Stanford AIMI): `D:\UmeroProximalRX\datasets\mura\MURA-v1.1_files.zip`, 40.013 arquivos. Termo de uso: só pesquisa não comercial, sem repassar imagens a terceiros sem permissão de Stanford.

- **A Bone Frac é o MURA alterado.** `ml/casa_bonefrac_mura.py` casou só 65 de 812 originais pelo dhash, mas os pares "quase iguais" (distância 50+) são a mesma radiografia girada em ângulo quebrado, cortada e com outro contraste. Consequências: a Bone Frac não traz pacientes além do MURA, e Bone Frac, Yachay e MURA nunca podem ficar uma no treino e outra no teste.
- **Candidatas a fratura de úmero proximal** (`ml/candidatas_mura.py`, `D:\UmeroProximalRX\trabalho\mura\candidatas_umero.csv`): 3.742 estudos de ombro e úmero; anormais: ombro 1.552 e úmero 338. O detector v1 quase não separa anormal de normal no MURA (AUC por estudo 0,59 no ombro e 0,68 no úmero) e o sinal de metal por brilho não funciona (AUC 0,50). A separação das fraturas de úmero proximal tem de ser feita por leitura humana; a nota do detector serve só para ordenar a fila.
- Para a tela "Tem fratura?", os rótulos normal/anormal das 40 mil radiografias servem direto para pré-treino, sem leitura.

## "Tem fratura?" v2, com o MURA (01/12/2026)

`ml/treina_tem_fratura_v2.py`: ConvNeXt-Tiny (timm, 448 px) com duas saídas. "Anormal" aprende no MURA (rótulo do estudo); "fratura" aprende nas bases com fratura marcada (FracAtlas, punho e cotovelo infantis, normais de mão e pé) e nos estudos normais do MURA, que entram como "sem fratura". Bone Frac e Yachay ficam fora (são o MURA alterado). Metade das imagens passa pela simulação de foto de celular. 12 épocas de 24.000 imagens, 36 minutos. Execução em `%USERPROFILE%\UmeroProximalRX\execucoes\tem_fratura_v2`.

Saída "fratura", mesmo protocolo de antes (corte que acha 90% das fraturas na validação da FracAtlas):

| Conjunto | AUC v2 | AUC v1 | AUC v0 | Triagem v2: sens / espec | Triagem v1: sens / espec |
|---|---|---|---|---|---|
| Teste FracAtlas (603, 106 fraturas) | 0,921 | 0,896 | 0,918 | 93% / 61% | 89% / 72% |
| Só ombro (51, 9 fraturas) | 0,897 | 0,886 | 0,894 | 8 de 9 / 79% | 9 de 9 / 76% |
| Como foto de celular | **0,904** | 0,857 | 0,829 | 92% / 59% | 89% / 54% |
| OrthoFrac-XR, outro hospital (149) | 0,872 | 0,869 | 0,869 | 92% / 55% | 97% / 34% |

Saída "anormal" no MURA de validação oficial, por estudo: AUC 0,861 no geral (ombro 0,799; úmero 0,918; antebraço 0,921). O artigo do MURA relatou 0,929 com DenseNet-169.

Leitura: a v2 é a melhor até agora na foto de celular (0,904, contra 0,857 e 0,829) e empata ou supera em radiografia limpa. Para achar 9 de cada 10 fraturas, ainda marca como suspeitas cerca de 40% das normais (21% no ombro). É um classificador: diz "tem ou não", sem caixa; para mostrar onde, falta um mapa de calor ou o detector. Com 28 milhões de parâmetros (110 MB, cerca de 28 MB quantizado), cabe no navegador com onnxruntime-web. Não foi medido o quanto o MURA sozinho ajudou (falta o treino de comparação sem ele, `--sem-mura`). Uso só em pesquisa: o MURA não permite uso comercial.

### No app (01/12/2026, versão 0.12)

- `ml/exporta_tem_fratura.py` exporta para ONNX e comprime para int8 (111 MB para 28,2 MB). A versão comprimida tem a mesma AUC (0,921; ombro 0,897; foto 0,904; OrthoFrac 0,869). Corte de triagem recalculado nela: 0,0158, que no teste acha 95% das fraturas com especificidade de 53% (foto: 93% e 50%; OrthoFrac: 93% e 50%).
- `tools/envia_modelo.py` grava o modelo no KV em 2 partes (`modelo/tem_fratura_v2/...`); o servidor só entrega com código (`/api/modelo/info` e `/api/modelo/parte`). Não vai para o GitHub nem fica público.
- Na tela "Tem fratura?", depois da leitura do residente, o botão "Ver o alerta do modelo" baixa o modelo uma vez (28 MB, mais uns 15 MB do onnxruntime-web 1.31.1, do jsDelivr com SRI), confere o SHA-256, guarda no aparelho e roda ali mesmo, com a imagem e o espelho. Mostra "alerta" ou "sem alerta", sem número e sem local. Só nas regiões treinadas (mão, punho, antebraço, cotovelo, úmero, ombro, clavícula, pelve, fêmur, joelho, perna, tornozelo e pé).
- Conferido no simulador: mesma probabilidade do Python (0,986 e 0,986 numa fratura de ombro; 0,002 e 0,003 num ombro normal), cerca de 2 s num computador, com um processador.

## "Tem fratura?" v3, para foto da tela (03/12/2026)

**O problema.** Numa foto real de celular (tornozelo, fratura oblíqua da fíbula distal, radiografia aberta no navegador), a v2 não deu alerta: nota 0,0005 na foto inteira, contra 0,56 no recorte da perna e 0,99 no do tornozelo. A radiografia ocupava pouco da foto (moldura do monitor, abas, barra de tarefas, fundo preto), e a simulação de foto da v2 deixava a radiografia quase do tamanho da foto. Nas fotos de tela simuladas, a AUC da v2 cai de 0,92 para 0,64 (OrthoFrac: de 0,87 para 0,57).

**O que mudou.**
- `ml/tela.py` simula a foto da tela: parede, moldura, abas e endereço do navegador, barra de ferramentas do visor, miniaturas, textos claros sobre o fundo preto, barra de tarefas, e também o filme no negatoscópio. A radiografia fica de 55% a 100% do visor, fora do centro. Depois vem a `foto()` de antes (perspectiva, moiré, reflexo, foco, compressão).
- `ml/treina_tem_fratura_v3.py`: parte da v2 e ganha 4 saídas com a caixa da radiografia na foto. 40% das imagens viram foto de tela, 20% só `foto()`, 40% ficam limpas. 8 épocas de 24.000 imagens, 32 minutos.
- Leitura em duas etapas (igual no app e no Python): roda na foto inteira; se a caixa, com 6% de margem, cobre menos de 75% da foto, roda de novo no recorte, e vale a maior nota. A regra "maior" foi escolhida na validação, contra "só o recorte".
- Corte de triagem: 90% das fraturas na validação da FracAtlas, limpa e como foto de tela juntas.

**Resultados** (mesmos testes; as fotos de tela do teste são fixas pela semente e não entraram no treino):

| Conjunto | AUC v2 | AUC v3 | Triagem v3: sens / espec |
|---|---|---|---|
| Teste FracAtlas (603, 106 fraturas) | 0,921 | **0,930** | 91% / 78% |
| Só ombro (51, 9 fraturas) | 0,897 | 0,873 | 7 de 9 / 86% |
| Como foto de celular (simulação antiga) | 0,904 | 0,916 | 88% / 75% |
| OrthoFrac-XR, outro hospital (149) | 0,871 | 0,863 | 88% / 68% |
| **FracAtlas como foto de tela** | 0,642 | **0,900** | 94% / 44% |
| **OrthoFrac-XR como foto de tela** | 0,566 | **0,828** | 89% / 55% |

A caixa achou a radiografia em 99% das fotos de tela do teste da FracAtlas (94% na OrthoFrac). Saída "anormal" no MURA de validação: 0,880 (v2: 0,861).

Leitura: a v3 resolve a foto da tela simulada sem perder na radiografia limpa. No ombro do teste perdeu 2 de 9 fraturas no corte de triagem; a amostra é pequena, mas o ombro é o foco do projeto e precisa de mais casos.

**Mas não resolveu a foto real.** Na foto do tornozelo, a caixa da v3 cobriu 92% da foto (não recortou) e a nota ficou em 0,014 (corte 0,029): sem alerta. No caso real de ombro (FUP-0001), AP e perfil deram alerta com v2 e v3. O que foi tentado depois, medido em `ml/compara_leituras.py` (mesmos testes, corte de cada jeito na validação):

| Jeito de ler | Tornozelo real | Teste FracAtlas AUC / espec. | OrthoFrac AUC / espec. | Foto de tela simulada AUC |
|---|---|---|---|---|
| Foto inteira | sem alerta | 0,930 / 70% | 0,863 / 68% | 0,857 |
| Inteira + recorte da caixa (no app) | sem alerta | 0,930 / 75% | 0,863 / 68% | 0,883 |
| Inteira + 4 partes (2x2, 60%) | **alerta (0,97)** | 0,914 / 66% | 0,679 / 14% | 0,840 |
| Inteira + janela no ponto mais suspeito do mapa do modelo | alerta fraco ou nenhum | 0,895-0,920 | 0,670-0,766 | 0,860-0,879 |
| Recorte sem aprendizado (visor escuro, `ml/recorte_tela.py`) | não achou a radiografia | - | - | errou metade das fotos simuladas |

Também foi treinada uma segunda rodada com a caixa da anatomia em vez do retângulo da radiografia (`--caixa anatomia`, 5 épocas a partir da v3): não acertou o tornozelo e ficou pior no OrthoFrac (0,837). Ficou de fora; a v3 do app é a primeira rodada (`execucoes/tem_fratura_v3_tentativa1`).

**No app (0.15, publicado em 03/12/2026):** a v3 com a leitura "inteira + recorte da caixa" (corte 0,0295, int8 igual ao float32). Quando não há alerta, o botão "Olhar de novo, em 4 partes" faz a leitura em grade, com corte próprio (0,182), avisando que é mais sensível e dá mais alarmes falsos; e o botão "Recortar" deixa o residente ficar só com a radiografia. Na foto do tornozelo, no app: primeira leitura sem alerta (0,022), 4 partes com alerta (0,978), recorte manual da perna com alerta (0,218).

**Onde está a fratura (0.16, 04/12/2026).** O mapa de calor da saída "fratura" (a cabeça aplicada em cada posição do último mapa, 14x14) virou uma segunda saída do ONNX, sem treinar de novo (notas idênticas). `ml/mede_mapa.py`, nas 106 fraturas com caixa do teste da FracAtlas: o ponto mais quente cai sobre a fratura em 53% (acaso: 4% a 8%); uma janela de 30% do lado maior em volta dele contém a fratura em 59% a 61% (acaso: 11% a 17%); com as duas áreas mais quentes, em 84% a 85% (acaso: 27% a 30%). O app mostra os quadros 1 e 2 quando há alerta (e, nas 4 partes, a parte que deu o alerta em tracejado), com esse acerto escrito. Na foto do tornozelo, o quadro 1 caiu sobre a fíbula distal, no traço.

Na 0.18, a pedido do responsável, um quadro só e menor: lado de 20% (acerto do quadro 1: 56% a 58%; com 15%, 51% a 53%; com 25%, 58% a 61%; com 30%, 59% a 61%). Num RX real de perna e tornozelo, o quadro único ficou nas diáfises, acima do traço distal, que antes caía no quadro 2.

**Mapa exato (0.19).** O mapa da 0.16 a 0.18 normalizava cada posição pelo próprio desvio, o que inflava as áreas lisas (a diáfise clara). O mapa exato reparte a nota de verdade (a LayerNorm da cabeça é linear com o desvio do vetor médio): ponto mais quente sobre a fratura em 65% a 70% (antes 52% a 53%), fratura dentro do quadro de 20% em 71% a 72% (antes 56% a 58%). Nos dois tornozelos reais, o quadro passou a cair no traço (tíbia distal num, fíbula distal no outro).

## "Tem fratura?" v4, com membro inferior (06/12/2026, app 0.20)

O MURA não tem membro inferior; quase tudo de perna, tornozelo e quadril vinha da FracAtlas, e os erros nos RX reais do responsável foram todos de membro inferior. Bases novas (`ml/prepara_membro_inferior.py`, em `D:\UmeroProximalRX\trabalho\membro_inferior`):
- **BoneFract** (Mendeley 4cr7f2359x, CC BY 4.0, 47.931 imagens, Paquistão). Auditoria: "Positive" mistura fratura com material de síntese, prótese e pós-operatório, e as pastas de região erram (cotovelo em "Thigh", abdome em "pelvis"). Entra só como "anormal" (positivos) e "sem fratura" (negativos), sem região. Não é cópia do MURA (dhash). 46.711 imagens usadas.
- **Tíbia Sri Lanka** (Mendeley wnj7cydgtd, CC BY 4.0, 497 imagens, algumas fotografadas com celular): fratura sim/não; 1 paciente em 5 para teste (o Metadata punha todas as fraturas em treino).
- O HD do projeto é FAT32 (até ~65 mil entradas por pasta): as imagens ficam em subpastas com nomes curtos.

Treino: a partir da v3, 6 épocas, cotas MURA 38%, FracAtlas 22%, BoneFract 18%, GRAZPEDWRI 10%, Tíbia 5%, outras 7%. Comparação com a v3 do app (inteira + caixa), mesmos testes:

| Conjunto | v3 (app) | v4 |
|---|---|---|
| OrthoFrac-XR, outro hospital | 0,863 | **0,913** |
| OrthoFrac-XR como foto de tela | 0,839 | **0,864** |
| FracAtlas ombro | 0,873 | **0,950** |
| FracAtlas | 0,930 | 0,922 |
| FracAtlas perna | 0,925 | 0,910 |
| FracAtlas como foto de tela | 0,887 | 0,859 |
| Tíbia Sri Lanka (mesma base do treino) | 0,722 | 0,986 |
| Normais do BoneFract com alerta (mesma base) | 70% | 7% |

Nos 4 RX reais do responsável: o tornozelo da foto de tela, que a v3 só pegava em 4 partes, passou a dar alerta na foto inteira; o RX de perna e tornozelo subiu de 0,20 para 0,66; o RX normal ficou mais longe do corte (0,009, corte 0,031), mas a leitura em 4 partes ainda dá alarme falso nele. Quadro de 20% com o mapa exato: fratura dentro dele em 75% (FracAtlas) e 67% (como foto). Int8 igual ao float32. No KV como `tem_fratura_v4`; o app procura v4, depois v3, depois v2.

O que falta: fotos reais do serviço, de tela, com e sem fratura, para medir de verdade (a simulação não previu essa foto) e talvez treinar uma saída de localização espacial (mapa), em vez da caixa a partir da média da imagem.
