# Changelog

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [SemVer](https://semver.org/lang/pt-BR/). Uma mudança de colunas é sempre uma versão *major*.

## [Não lançado]

## [2.3.0] - 2026-12-09

### Incluído
- Módulo **Carretas atreladas** (menu > Carretas atreladas):
  - a importação do SGF passa a montar a aba *Carretas Atreladas*: as carretas de cada cavalo (colunas *Abrev Imp1* e *Abrev Imp2* do cubo) na última viagem, com tipo, data da última viagem, horto, Guia CEM e situação;
  - troca de carreta vai para a aba *Histórico de Carretas* (antes, depois, data e guia). Carreta que aparece em outro cavalo sai do anterior numa linha só;
  - arquivo do SGF mais antigo que a última viagem registrada não desfaz nada;
  - quadro *Troca manual de carreta* no topo da aba: escolher o cavalo traz as carretas atuais, o motivo é obrigatório e a caixa *Enviar* registra a troca. Uma viagem do SGF mais nova que a troca manual volta a valer;
  - os caminhões da Frota Parada sem viagem no arquivo também aparecem, e quem está há dias sem viagem fica destacado;
  - configuração no objeto `CARRETAS` e `modulos.carretas` no `CONFIG`.

## [2.2.1] - 2026-12-09

### Alterado
- Os módulos Frota parada, Conferência do turno e Painel do mês passam a usar as funções comuns de `01_util.gs` (texto, data, placa, distância entre nomes, pergunta, registro de erro) em vez de cópias próprias.
- Novas funções comuns: `placaLimpa_`, `colunaQueComeca_` e `desenharCartao_` (cartões da Frota Parada e do Painel do mês).
- Nenhuma mudança de comportamento ou de visual.

## [2.2.0] - 2026-12-07

### Incluído
- Módulo **Painel do mês** (menu > Painel do mês), que só roda ao clicar:
  - aba *Painel do Mês* com cartões e tabelas por motorista, placa, horto, tipo e motivo de parada e dia, e cinco gráficos;
  - lê as abas atuais e as abas `Arq. MMM-AAAA` do mês escolhido, sem alterar nenhuma outra aba;
  - configuração no objeto `PAINEL` e `modulos.painel` no `CONFIG`.

## [2.1.0] - 2026-12-07

### Incluído
- Módulo **Conferência do turno** (menu > Conferência do turno), que só roda ao clicar:
  - aba *Conferência do Turno* com as viagens de motoristas escalados que faltam lançar, os lançamentos repetidos e os CTe que faltam, cada um com o turno que devia lançar e um link para a célula;
  - *Lançar motoristas que faltam*: janela com os escalados do turno anterior e do atual sem linha no Controle; os marcados viram linhas novas no fim do Controle;
  - lê a escala de uma aba *Escala* ou de outra planilha (*Ligar a planilha da escala*), com folguista cobrindo folga e nomes parecidos casando com a aba Listas;
  - configuração no objeto `CONFERENCIA` (horários da troca, prazos, hortos e talhões que exigem CTe, rodízio de equipes) e `modulos.conferencia` no `CONFIG`.
- Aba *Escala* de exemplo na planilha modelo.

## [2.0.1] - 2026-12-07

### Corrigido
- Planilha da versão 1.0 (17 colunas, Status em L) não sincronizava depois de colar o código da 2.0. Agora o script insere sozinho as colunas **L "Status da placa"** e **M "Motivo do status"**, mantém os dados do SGF (que vão para O:S) e registra no Log.
- A mensagem de colunas fora do formato citava o layout antigo.

### Mudou
- Código-fonte simplificado. A explicação de cada opção fica em `docs/`.
- O `dist/Code.gs` não tem mais os marcadores com o nome de cada arquivo.

## [2.0.0] - 2026-12-03

### Incluído
- Módulo **Frota parada** (menu > Frota parada):
  - aba *Frota Parada* com painel (cartões, parados agora, por status) e a situação de cada caminhão, com tempo parado;
  - aba *Histórico de Paradas* com cada parada encerrada (tempo e custo estimado por hora, `PARADAS.custoHora`); corrigir início ou fim recalcula tempo e custo;
  - status da frota numa tabela na aba Listas (H:I, "Conta como parada? SIM/NÃO") e menu *Cadastrar status*: opção nova não precisa mexer no código.
- Controle de Tráfego ↔ Frota parada nos dois sentidos: o status e o motivo escolhidos no Controle vão para a Frota Parada, e a última linha de cada caminhão no Controle acompanha o que mudar na Frota Parada. Placa nova na linha traz o status atual do caminhão.
- Linha com placa **PÁTIO**: o status vai para a placa escrita no motivo ou para o caminhão do motorista no Cadastro.
- Motivo em branco num status que conta como parada vira "Usuário deixou em branco".
- Menu *Reaplicar Status da placa das linhas selecionadas*.
- Preenchimento pelo **Cadastro**: ao escolher o motorista, a placa e o início da jornada vêm sozinhos (só o que está vazio ou ainda automático; o que foi digitado à mão é mantido). Folguista com mais de um caminhão recebe as opções.
- *Cadastrar placa* também inclui a placa na Frota Parada.
- Fechamento do mês: as abas de arquivo saem **ocultas** (menu *Mostrar / ocultar meses fechados*); as paradas do mês vão para `Arq. MMM-AAAA Paradas` e o total entra na aba **Paradas por mês**. Menu *Arquivar paradas de meses anteriores* para meses já fechados.
- O *Configurar* da Frota parada confere o fuso horário da planilha.

### Mudou (colunas — versão major)
- Controle de Tráfego ganhou **L "Status da placa"** e **M "Motivo do status"**. O Status passa para N e os dados do SGF para O:S (19 colunas). A planilha modelo foi regerada.

## [1.0.0] - 2026-12-01

Primeira versão pública.

### Incluído
- Controle de Tráfego com Status automático:
  - motorista, placa e origem conferidos contra o cadastro;
  - viagem 1ª/2ª;
  - CTe e Guia CEM repetidos;
  - mesma placa no mesmo horário;
  - limite de viagens por dia.
- Prod. Individual gerada por data + motorista. As colunas *Pagar* e *Observação* do gerente nunca são sobrescritas.
- Backup escondido de *Pagar*/*Observação*, com restauração de linhas apagadas da Prod. Individual.
- Listas suspensas (motorista, viagem, placa, origem, pagar, frota) e cadastro com aviso de nomes e placas parecidos.
- Fechamento do mês: arquiva o Controle, a Prod. Individual e o Resumo diário e prepara o mês seguinte. Lançamentos atrasados vão para o arquivo certo.
- Importação do cubo de transporte do SGF por Guia CEM:
  - início e fim da descarga, peso, volume e densidade;
  - avisos de placa e talhão diferentes.
- Configuração central (`CONFIG`) com módulos que podem ser desligados.
- Planilha modelo com um mês de dados inventados.
- Testes automatizados em Node, sem dependências.
