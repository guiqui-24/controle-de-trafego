# Conferência do turno

Na troca de turno, o tráfego precisa saber o que o turno anterior deixou para trás: motorista escalado que não foi lançado, lançamento repetido e CTe que não foi digitado. A **Conferência do turno** junta tudo isso numa aba e diz em qual turno cada pendência devia ter sido lançada.

Ela **só roda quando alguém clica no menu**. Não há gatilho automático nem aviso ao abrir a planilha.

## Menu

**Tráfego → Conferência do turno**

| Item | O que faz |
|---|---|
| **Conferir agora** | Refaz a aba *Conferência do Turno* com as pendências dos últimos dias. Se houver motorista escalado sem lançamento, pergunta se quer abrir a lista para lançar. |
| **Lançar motoristas que faltam** | Abre uma janela com os motoristas escalados no turno anterior e no atual que ainda não têm linha no Controle. Os marcados viram linhas novas no fim do Controle (Data, Motorista, 1ª viagem, Placa e Início da jornada). O resto você completa. |
| **Ligar a planilha da escala dos motoristas** | Guarda o link da planilha onde fica a escala. Em branco, a conferência usa a aba *Escala* desta planilha. |

## O que aparece na aba

| Tipo | Quando aparece |
|---|---|
| **Viagem para lançar** | O motorista está trabalhando pela escala (X, APOIO ou 1º DIA), o horário dele já passou (com `toleranciaMinutos` de folga) e não há linha dele no Controle no mesmo dia ou até 6 h do horário da escala. Uma linha com a mesma placa até 4 h do horário também conta como lançada. |
| **Repetido** | O Status da linha tem CTe ou Guia CEM repetidos, mais de uma 1ª ou 2ª viagem, viagens demais no dia ou a mesma placa e horário em duas linhas. |
| **CTe** | Viagem com placa (fora o PÁTIO) e sem CTe, depois do prazo: 4 h depois do início para a 1ª viagem e 12 h para a 2ª, ou se a jornada já tem fim. Com `cteOrigens` ou `cteTalhoes` preenchidos, só esses hortos ou talhões são cobrados. |

Cada linha mostra o **turno que devia lançar** (ex.: `10/01 Dia (07h–19h)`), a data, o motorista, a placa, o que falta e um link **Ir para** a célula do Controle. Para mostrar também a equipe do turno, preencha `equipes` (veja abaixo).

## Formato da escala

A aba (ou a planilha ligada) precisa ter um cabeçalho com **PLACA**, **HORÁRIO** e **MOTORISTA**, e as datas na mesma linha, uma coluna por dia. Nas colunas de data vale o que estiver escrito: `X`, `APOIO` e `1º DIA` contam como trabalhando; `FOLGA`, `ATESTADO`, `FALTA`, `SOBRE AVISO` e o resto não.

| PREFIXO | CIDADE | PLACA | HORÁRIO | TURNO | MOTORISTA | 01/01 | 02/01 | … |
|---|---|---|---|---|---|---|---|---|
| 100 | CIDADE EXEMPLO | ABC1D23 | 07:00 | DIA | ANA PEREIRA SOUZA | X | X | |
| | | | 19:00 | NOITE | DIEGO MARTINS ALVES | X | FOLGA | |
| 101 | CIDADE EXEMPLO | BRA2E19 | 07:30 | DIA | BRUNO COSTA LIMA | X | X | |
| | | | 19:30 | NOITE | ELIAS FERREIRA NUNES | X | X | |
| | | | 07:00 / 07:30 | FOLG. | MARCOS ALVES TEIXEIRA | FOLGA | X | |
| | | | | | | | | |

- A linha sem placa usa a placa da linha de cima (a noite usa a placa do dia).
- Uma linha vazia separa os blocos.
- O **folguista** tem mais de um horário. Ele cobre, no mesmo bloco, o motorista fixo que está de folga naquele horário. Se mais de um estiver de folga, a janela de lançamento deixa escolher a placa.
- Os nomes da escala não precisam ser iguais aos da aba Listas: `DIEGO MARTINS` acha `DIEGO MARTINS ALVES`. Nome sem par na Listas aparece com aviso e desmarcado.

A planilha modelo tem uma aba *Escala* de exemplo, com dados inventados.

## Configuração (`CONFERENCIA`)

Fica no início do arquivo `47_conferencia.gs` (ou procure `var CONFERENCIA` no `dist/Code.gs`). Para tirar o menu, use `modulos: { conferencia: false }` no `CONFIG`.

| Opção | Padrão | O que faz |
|---|---|---|
| `aba` | `'Conferência do Turno'` | Nome da aba que o script cria e refaz a cada conferência. |
| `trocas` | `[7, 19]` | Horas da troca de turno (Dia e Noite). |
| `diasJanela` | `3` | Quantos dias para trás são conferidos (repetidos e CTe). |
| `horasDocumentos1a` | `4` | Horas depois do início da 1ª viagem para cobrar o CTe. |
| `horasFimJornada` | `12` | Horas depois do início para cobrar o CTe da 2ª viagem. |
| `cteOrigens` | `[]` | Hortos que precisam de CTe. Vazio = todos. |
| `cteTalhoes` | `[]` | Talhões que precisam de CTe. Vazio = todos. |
| `toleranciaMinutos` | `30` | Minutos depois do horário da escala antes de cobrar o lançamento. |
| `escalaAba` | `'Escala'` | Nome da aba da escala. |
| `escalaTrabalha` | `X`, `APOIO`, `1º DIA` | Expressão regular com o que conta como dia de trabalho. |
| `equipes` | `{ inicio: '', nomes: [] }` | Rodízio das equipes. Veja abaixo. |

### Equipes do turno

Se o tráfego trabalha em equipes que se revezam, informe o dia em que a primeira equipe pegou o turno do Dia e a ordem do rodízio:

```js
equipes: { inicio: '2027-01-01', nomes: ['Equipe A', 'Equipe B', 'Equipe C', 'Equipe D'] }
```

A cada turno (Dia, Noite, Dia…) entra a próxima da lista. A conferência passa a mostrar `10/01 Dia (07h–19h) · Equipe C`.
