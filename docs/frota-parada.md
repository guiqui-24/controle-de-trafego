# Frota parada

Módulo que acompanha a situação de cada caminhão (disponível, em manutenção, sem nota…), quanto tempo ele ficou parado e quanto isso custou no mês.

## Configurar

1. Menu **Tráfego → Frota parada → Configurar / refazer o visual**.
2. O script cria as abas **Frota Parada** e **Histórico de Paradas**, a tabela de status na aba **Listas** (colunas H e I) e as colunas **L (Status da placa)** e **M (Motivo do status)** no Controle de Tráfego.
3. Confira na Listas se cada status **conta como parada** (SIM) ou não (NÃO).

Se as colunas H e I da Listas já estiverem ocupadas, mude `PARADAS.colStatusListas` no código.

## Usar

| Onde | O que fazer | O que acontece |
|---|---|---|
| Frota Parada, coluna Status | Escolher o status | Status que conta como parada abre uma parada (início = agora); trocar de status encerra a parada aberta e grava no histórico. |
| Controle de Tráfego, coluna L | Escolher o status da placa da linha | O mesmo que escolher na Frota Parada. |
| Controle de Tráfego, coluna M | Escrever o motivo | Vira o motivo da parada. Em branco: "Usuário deixou em branco". |
| Controle de Tráfego, coluna D | Colocar a placa | As colunas L e M mostram o status e o motivo atuais do caminhão. |

- Linha com **PÁTIO**: o status vale para a placa escrita no motivo ou para o caminhão do motorista no Cadastro.
- Mudou algo na Frota Parada: a **última** linha daquele caminhão no Controle acompanha. As linhas mais antigas ficam como registro do dia.
- Escolher de novo o mesmo status não reinicia o tempo.

## Fechamento do mês

O **Fechar mês** leva as paradas encerradas no mês para a aba `Arq. MMM-AAAA Paradas` (oculta) e grava o total do mês na aba **Paradas por mês**: número de paradas, horas paradas, custo estimado, caminhão com mais horas paradas e horas por tipo de parada.

## Personalizar (objeto `PARADAS`)

| Opção | Padrão | O que faz |
|---|---|---|
| `custoHora` | `250` | Custo estimado de uma hora de caminhão parado (R$). É um valor de exemplo: coloque o da sua empresa. `0` desliga o custo. |
| `colStatusListas` | `8` (H) | Onde fica a tabela de status na aba Listas. |
| `colStatusControle` / `colMotivoControle` | `12` / `13` | Colunas L e M do Controle. |
| `motivoVazio` | `'Usuário deixou em branco'` | Texto de motivo em branco. |
| `statusPadrao` | DISPONÍVEL, EM VIAGEM, MANUTENÇÃO, SEM NOTA, SEM MOTORISTA | Tabela criada na primeira configuração. |
| `fusoHorario` | `America/Sao_Paulo` | O Configurar avisa se a planilha estiver em outro fuso. |
