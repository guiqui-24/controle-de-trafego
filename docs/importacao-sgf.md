# Importação do SGF

Fábricas de celulose usam o SGF (sistema de gestão florestal) para registrar cada carga que chega. Uma carga é identificada pela **Guia CEM**. O relatório *cubo de transporte — Guias de CEM* traz, para cada guia, a hora em que o caminhão chegou na balança, a hora em que saiu do pátio, o peso, o volume e a densidade.

A importação cruza esse relatório com o **Controle de Tráfego** pela Guia CEM e preenche as colunas M:Q.

## Como usar

1. Baixe o cubo de transporte no SGF (arquivo `.xls`) e abra-o.
2. Selecione tudo (Ctrl+A) e copie (Ctrl+C).
3. Na planilha, abra a aba **Importação SGF**, clique em **A1** e cole (Ctrl+V).
4. Rode **Tráfego → Importar SGF (colar arquivo)**.

Se a aba estiver vazia, o próprio menu mostra essas instruções. Depois da importação, a aba é limpa para a próxima vez.

Pode importar o mesmo arquivo várias vezes, ou arquivos que se sobrepõem. O resultado é o mesmo, e nada que foi digitado à mão é apagado.

## O que é preenchido

| Coluna do Controle | Vem de (SGF) |
|---|---|
| Início descarga (SGF) | Data + Hora **Chegada Balança** |
| Fim descarga (SGF) | Data + Hora **Saída Pátio** |
| Peso líquido t (SGF) | **Peso Liquido**. Se vier em kg (acima de 1.000), é convertido para toneladas. |
| Volume m³ (SGF) | **Vlr Volume** |
| Densidade (SGF) | **Vlr Densidade**. O SGF só escreve a densidade na 1ª linha de cada grupo, e o script repete para as linhas seguintes. |
| Talhão | **Cd Talhao**, só se o Talhão estiver vazio no Controle |

## Avisos no final

- **Placa diferente do SGF**: a placa lançada no Controle não é a mesma que o SGF registrou para aquela guia. Pode ser erro de lançamento ou um caminhão reserva (veja `placasEquivalentes` em [personalizacao.md](personalizacao.md)).
- **Talhão diferente do SGF**: o talhão digitado não bate com o do SGF. O script não troca o que foi digitado, só avisa.
- **Guias do Controle que não estavam no arquivo**: a guia foi lançada, mas não veio nesse relatório. Normalmente o período baixado não cobria o dia, ou o número da guia foi digitado errado.
- **Guias do arquivo ainda sem lançamento**: cargas que a fábrica registrou e ninguém lançou no Controle.

Além disso, o *Status* do Controle mostra `GUIA CEM REPETIDA EM OUTRA LINHA` quando a mesma guia aparece em duas viagens.

## Formatos aceitos

O script entende o arquivo de dois jeitos:

- **colado como texto**, com números em pt-BR (`38,77`, `1.909.518`), datas `dd/mm/aaaa` e horas `hh:mm`;
- **convertido pelo Google Planilhas**, com números, datas e horas como valores de verdade.

Linhas de título, subtotais e totais (sem Guia CEM) são ignoradas. A linha de cabeçalho é encontrada procurando a célula **Guia CEM**, então não importa em que linha o cabeçalho está.

## Usando o relatório de outro sistema

Se a sua fábrica usa outro sistema, mas o relatório tem uma coluna de guia ou nota, edite `SGF_CAMPOS` em `src/00_config.gs`. Cada campo aceita uma lista de nomes de cabeçalho possíveis, escritos sem acento e em minúsculas:

```js
var SGF_CAMPOS = {
  guia: ['guia cem', 'numero da guia'],
  dataCheg: ['data chegada balanca', 'data entrada'],
  horaCheg: ['hora chegada balanca', 'hora entrada'],
  dataSaida: ['data saida patio'], horaSaida: ['hora saida patio'],
  peso: ['peso liquido'], volume: ['vlr volume'],
  placa: ['dcr equipamento cavalo'], horto: ['nom projeto'], talhao: ['cd talhao'],
  densidade: ['vlr densidade']
};
```

A busca do cabeçalho usa a célula `guia cem` (em `lerCuboSgf_`). Se o seu relatório chama a guia de outro jeito, ajuste também essa busca.

Teste com o seu arquivo (com dados reais **só na sua máquina**). Para um teste automatizado, crie em `tests/fixtures/` um arquivo com dados inventados no mesmo formato.
