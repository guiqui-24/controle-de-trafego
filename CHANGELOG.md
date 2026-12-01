# Changelog

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [SemVer](https://semver.org/lang/pt-BR/). Uma mudança de colunas é sempre uma versão *major*.

## [Não lançado]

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
