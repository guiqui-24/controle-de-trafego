# Personalização

Tudo o que muda de uma empresa para outra fica no objeto `CONFIG`, no início do código (`src/00_config.gs` ou no topo do `dist/Code.gs`). Depois de mudar, salve e recarregue a planilha.

## Opções

| Opção | Padrão | O que faz |
|---|---|---|
| `nomeMenu` | `'Tráfego'` | Nome do menu na barra da planilha. Pode ser o nome da sua empresa. As mensagens do script usam esse nome. |
| `abas` | ver código | Nome de cada aba. Se renomear uma aba na planilha, renomeie aqui também. |
| `rotuloPatio` | `'PÁTIO'` | O que se escolhe no lugar da placa quando o motorista ficou no pátio, sem viajar. |
| `maxViagensPorDia` | `2` | Acima disso o Status avisa `MAIS DE N VIAGENS NO DIA`. |
| `exigirOrigem` | `true` | Viagem com placa e sem Origem (e sem Observação) recebe o aviso `FALTA ORIGEM`. |
| `placasEquivalentes` | `{}` | Placas que podem rodar no lugar de outra. Ver abaixo. |
| `padraoPlaca` | Mercosul ou antiga | Expressão regular usada no *Cadastrar placa*. |
| `resumo.metaCargas` | `70` | Meta de cargas por dia que o fechamento do mês coloca no Resumo diário novo. |
| `resumo.baseVolume` | `2500` | Volume base (m³) por dia no Resumo diário novo. |
| `modulos.sgf` | `true` | `false` esconde o menu *Importar SGF*. |
| `modulos.resumo` | `true` | `false` faz o fechamento do mês não mexer no Resumo diário. |
| `modulos.conferencia` | `true` | `false` esconde o menu *Conferência do turno*. As opções do módulo ficam no objeto `CONFERENCIA` ([docs/conferencia-turno.md](conferencia-turno.md)). |
| `modulos.painel` | `true` | `false` esconde o menu *Painel do mês*. As opções do módulo ficam no objeto `PAINEL` ([docs/painel-do-mes.md](painel-do-mes.md)). |
| `modulos.carretas` | `true` | `false` esconde o menu *Carretas atreladas* e a importação do SGF deixa de atualizar a aba. As opções do módulo ficam no objeto `CARRETAS` ([docs/carretas-atreladas.md](carretas-atreladas.md)). |
| `limiteRestaurarNoLugar` | `20` | Se mais linhas que isso forem apagadas de uma vez da Prod. Individual, elas voltam no fim da aba (mais rápido). Abaixo disso, voltam no lugar da data. |
| `opcoes` | ver código | Itens das listas suspensas fixas: viagem, pagar, tipo de conjunto, situação do cavalo e disponibilidade. |

### Placas equivalentes

Quando um caminhão reserva cobre outro, o SGF registra a placa que rodou e o Controle registra a placa do cadastro. Para que a importação não avise “placa diferente” nesses casos, informe o par:

```js
placasEquivalentes: {
  'RES1A23': 'ABC1D23',   // a reserva RES1A23 cobre o ABC1D23
  'RES2B34': 'BRA2E19'
}
```

A comparação vale nos dois sentidos.

### Meta diferente por dia

`resumo.metaCargas` é só o valor inicial do mês. Depois da virada você pode mudar a meta de cada dia direto na coluna *Meta* do Resumo diário. Na virada seguinte, o script usa a meta do último dia do mês que fechou.

## Mudando colunas

As colunas do **Controle de Tráfego** e da **Prod. Individual** estão fixas no bloco *ESTRUTURA DAS ABAS* (`CI`, `CTRL_*`, `IND_COL`). Para incluir ou tirar uma coluna:

1. Mude a planilha.
2. Ajuste os índices e o `CTRL_CABECALHO`.
3. Rode os testes (`npm test`).

Antes de sincronizar, o script confere o cabeçalho (`verificarEstrutura_`). Se não bater, ele não altera nada e mostra o que esperava. Assim, uma coluna fora do lugar não bagunça os dados.

## Regras do Status

As regras ficam em `src/10_regras.gs`, na função `processarControle_`. Cada regra é uma linha do tipo:

```js
if (x.cte && porCte[x.cte] > 1) e.push('CTE REPETIDO EM OUTRA LINHA');
```

Para criar uma regra nova, acrescente uma linha parecida e um teste em `tests/regras.test.js`.

## Cores

A planilha modelo usa:

| Cor | Onde |
|---|---|
| grafite `#1F2937` | colunas de digitação |
| cinza-azulado `#64748B` | colunas automáticas |
| amarelo `#FACC15` | colunas do gerente |

Para usar as cores da sua empresa, mude o cabeçalho direto na planilha (o script não mexe em cores). Se for gerar o modelo de novo, mude também o `tools/modelo/gerar_modelo.py`.
