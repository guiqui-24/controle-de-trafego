# Controle de Tráfego

Uma planilha de controle de tráfego para transportadoras, feita no **Google Planilhas** e automatizada com **Apps Script**. Você lança as viagens numa aba e o resto se preenche sozinho: a produtividade de cada motorista, a conferência dos lançamentos, o histórico de cada mês e os dados de descarga vindos do sistema da fábrica (SGF).

Ela foi feita para uso no dia a dia de um setor de tráfego. Por isso aguenta várias pessoas usando a mesma conta, linhas apagadas por engano e erro de digitação.

![Aba Controle de Tráfego](docs/imagens/controle.png)

*Todos os nomes, placas e números nas imagens e na planilha modelo são inventados.*

---

## O que ela faz

| | |
|---|---|
| **Lançamento único** | Você digita só no *Controle de Tráfego* (data, motorista, viagem, placa, origem, horários, CTe, Guia CEM, talhão). |
| **Produtividade individual automática** | Cada dia de cada motorista vira uma linha na *Prod. Individual*, com placa, horto e motivo (“UMA VIAGEM”, “DUAS VIAGENS”, “PÁTIO” ou a observação). |
| **Conferência em tempo real** | A coluna *Status* aponta o que está errado: motorista ou placa fora do cadastro, 2ª viagem sem 1ª, CTe ou Guia CEM repetidos, mesma placa no mesmo horário… |
| **A decisão do gerente fica salva** | As colunas *Pagar* e *Observação (gerente)* nunca são sobrescritas pelo script. Se alguém apagar linhas da Prod. Individual, elas voltam com essas decisões (há um backup escondido). |
| **Listas suspensas** | Motorista, placa, origem e viagem são escolhidos numa lista, não digitados. O cadastro avisa sobre nomes e placas parecidos (“SOUZA” × “SOUSA”). |
| **Preenchimento pelo Cadastro** | Escolheu o motorista, a placa e o início da jornada vêm da aba *Cadastro*. O que for digitado à mão é respeitado. |
| **Frota parada** | Painel com o status de cada caminhão, tempo parado, histórico de paradas e custo estimado. O status pode ser escolhido no próprio Controle (colunas L e M) e as duas abas ficam sincronizadas. Veja **[docs/frota-parada.md](docs/frota-parada.md)**. |
| **Conferência do turno** | Na troca de turno, um clique mostra os motoristas escalados que faltam lançar, os lançamentos repetidos e os CTe que faltam, com o turno que devia lançar. Os motoristas que faltam podem ser lançados por uma janela. Veja **[docs/conferencia-turno.md](docs/conferencia-turno.md)**. |
| **Painel do mês** | Um clique monta o resultado do mês: viagens, toneladas e m³ por motorista, placa e horto, horas paradas e custo por tipo e motivo, com gráficos. Funciona também para meses fechados. Veja **[docs/painel-do-mes.md](docs/painel-do-mes.md)**. |
| **Carretas atreladas** | A cada importação do SGF, a aba *Carretas Atreladas* mostra as carretas de cada cavalo na última viagem. Trocas vão para o *Histórico de Carretas*, e uma troca feita no pátio pode ser lançada à mão, com motivo. Veja **[docs/carretas-atreladas.md](docs/carretas-atreladas.md)**. |
| **Fechamento do mês** | Um item do menu arquiva o Controle, a Prod. Individual, o Resumo diário e as paradas do mês em abas `Arq. MMM-AAAA …` (ocultas) e deixa o mês seguinte pronto. O total de paradas, horas e custo de cada mês fica na aba *Paradas por mês*. Lançamentos atrasados de um mês já fechado vão para o arquivo certo. |
| **Importação do SGF** | Cole o relatório do cubo de transporte (Guias de CEM) e a planilha preenche, pela Guia CEM, o início e o fim da descarga, o peso líquido, o volume e a densidade. Também avisa sobre placas e talhões diferentes do SGF. |
| **Proteção leve** | As colunas automáticas avisam antes de serem editadas, sem travar ninguém. Toda ação fica registrada na aba *Log*. |

![Aba Prod. Individual](docs/imagens/individual.png)

## Comece em 5 minutos

1. Baixe a **[planilha modelo](modelo/Controle_de_Trafego_MODELO.xlsx)** e importe no Google Drive (*Arquivo → Importar → Fazer upload* → *Substituir planilha*). Ela já vem com um mês de dados de exemplo para você ver tudo funcionando.
2. Na planilha, abra **Extensões → Apps Script**, apague o conteúdo do `Código.gs` e cole todo o arquivo **[`dist/Code.gs`](dist/Code.gs)**. Salve.
3. Volte para a planilha e recarregue a página. Vai aparecer o menu **Tráfego**.
4. Clique em **Tráfego → Configurar (fazer uma vez)** e autorize o script com a sua conta Google.
5. Quando quiser começar de verdade, apague os dados de exemplo e cadastre os seus motoristas, placas e origens na aba *Listas* (ou pelo menu *Cadastrar…*).

O passo a passo com imagens e o uso com [clasp](https://github.com/google/clasp) estão em **[docs/instalacao.md](docs/instalacao.md)**.

## Adaptando para a sua empresa

Tudo o que muda de uma empresa para outra fica no início do código, no objeto `CONFIG`:

```js
var CONFIG = {
  nomeMenu: 'Tráfego',                 // ex.: 'Transportes ABC'
  rotuloPatio: 'PÁTIO',
  maxViagensPorDia: 2,
  exigirOrigem: true,
  placasEquivalentes: {},              // { 'RESERVA1A23': 'TITULAR1B45' }
  resumo: { metaCargas: 70, baseVolume: 2500 },
  modulos: { sgf: true, resumo: true, conferencia: true, painel: true, carretas: true },
  // ...nomes das abas, opções das listas, formato de placa
};
```

Veja todas as opções em **[docs/personalizacao.md](docs/personalizacao.md)**.

## Abas da planilha

| Aba | Quem preenche | Para quê |
|---|---|---|
| **Instruções** | — | Como usar, para quem está chegando. |
| **Controle de Tráfego** | Você (A:M) · script (N:S) | Uma linha por viagem. L e M = status e motivo do caminhão (Frota parada); Status e dados do SGF são automáticos. |
| **Prod. Individual** | Script · gerente (Pagar, Observação) | Um dia por motorista. Base para pagamento de produtividade. |
| **Cadastro** | Fórmulas | Conferência rápida motorista × placa do dia. |
| **Cavalos x Carretas** | Você | Composição da frota: cavalo, carretas, tipo e situação. |
| **Folguistas** | Fórmulas | Quantos dias cada folguista rodou e com qual placa. |
| **Resumo diário** | Você (cargas) · fórmulas | Cargas do dia contra a meta e volume estimado. |
| **Listas** | Você (ou menu Cadastrar) | Motoristas ativos, placas, origens, ex-motoristas (só para o histórico) e a tabela de status da frota (H:I). |
| **Frota Parada** | Script · você (status, motivo) | Painel e situação atual de cada caminhão. |
| **Histórico de Paradas** | Script | Cada parada encerrada, com tempo e custo estimado. |
| **Paradas por mês** | Script | Total de cada mês fechado: paradas, horas, custo, caminhão mais parado. |
| **Escala** | Você (ou outra planilha ligada) | Escala dos motoristas, lida pela Conferência do turno. |
| **Conferência do Turno** | Script | Pendências da troca de turno, refeitas a cada conferência. |
| **Painel do Mês** | Script | Resultado do mês por motorista, placa, horto e motivo de parada, refeito a cada clique. |
| **Carretas Atreladas** | Script · você (quadro de troca manual) | Carretas de cada cavalo, atualizadas pelo SGF. |
| **Histórico de Carretas** | Script | Cada troca de carreta, do SGF ou à mão, com o motivo. |
| **Log** | Script | Registro de tudo que o script fez. |
| **Importação SGF** | Você cola, o script lê e limpa | Área de colagem do relatório do SGF. |

## Importação do SGF

O SGF (sistema de gestão florestal usado por fábricas de celulose) gera um relatório chamado *cubo de transporte — Guias de CEM*. Abra esse arquivo, copie tudo, cole na aba **Importação SGF** e rode **Tráfego → Importar SGF**. Detalhes, colunas usadas e como adaptar para o relatório de outro sistema: **[docs/importacao-sgf.md](docs/importacao-sgf.md)**.

Se a sua operação não usa SGF, desligue o módulo com `modulos: { sgf: false }`.

## Para desenvolvedores

O código fica separado por assunto em `src/`. O `dist/Code.gs` é a junção de todos, pronta para colar:

```
src/00_config.gs         configuração e estrutura das abas
src/01_util.gs           funções de apoio (texto, placas, números pt-BR, log)
src/10_regras.gs         regras do Status e montagem da Prod. Individual
src/20_sincronizacao.gs  gatilhos onEdit / onChange e sincronização
src/30_backup.gs         backup e restauração de Pagar/Observação
src/40_virada.gs         fechamento do mês
src/45_paradas.gs        frota parada, histórico e preenchimento pelo Cadastro
src/47_conferencia.gs    conferência do turno e escala dos motoristas
src/48_painel.gs         painel do mês
src/49_carretas.gs       carretas atreladas a cada cavalo (SGF e troca manual)
src/50_sgf.gs            leitura do cubo do SGF e cruzamento por Guia CEM
src/60_listas.gs         listas suspensas
src/70_cadastros.gs      cadastro de motorista, placa e origem
src/80_menu.gs           menu, Configurar, Conferir e Sobre
```

```bash
npm run build   # gera dist/Code.gs a partir de src/
npm test        # roda os testes (Node 18+, sem dependências)
```

Os testes rodam o script de verdade contra uma planilha falsa em memória (`tests/helpers/planilha-falsa.js`). Cobrem as regras do Status, a sincronização, a restauração de linhas apagadas, a virada de mês e a importação do SGF. Para contribuir, veja **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Privacidade

A planilha guarda nomes de motoristas, jornadas e decisões de pagamento, que são dados pessoais (LGPD). O script não envia nada para fora da sua planilha. Mesmo assim, compartilhe a planilha só com quem precisa e **nunca publique uma cópia com dados reais**, nem em issues deste repositório.

## Licença

[MIT](LICENSE). Pode usar, copiar, modificar e vender, inclusive em empresas, desde que mantenha o aviso de copyright e a licença.

---

<p align="center"><sub>coded by <b>Guiqui</b> · made with passion ♥</sub></p>

---

## English

**Controle de Tráfego** is a Google Sheets workbook, automated with Apps Script, for trucking companies that haul timber to pulp mills. Dispatchers log each trip on one sheet. The script then:

- builds a per-driver daily productivity sheet;
- validates entries live (unknown driver or plate, duplicate waybill numbers, a second trip with no first trip, …);
- keeps the manager's pay decisions safe, even when rows are deleted;
- archives each month with one menu click;
- at shift change, lists scheduled drivers with no trip logged, duplicate entries and missing waybills (one click, on demand);
- imports unloading times, net weight, volume and density from the mill's SGF report, matched by *Guia CEM*;
- keeps track of which trailers are hooked to each tractor, from the same SGF report or entered by hand with a reason.

The interface and code are in Brazilian Portuguese. To get started, upload `modelo/Controle_de_Trafego_MODELO.xlsx` to Google Drive, paste `dist/Code.gs` into *Extensions → Apps Script*, reload, and run *Tráfego → Configurar*. Customize everything in the `CONFIG` object. Run `npm test` for the test suite. MIT licensed.
