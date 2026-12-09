# Carretas atreladas

A aba **Carretas Atreladas** mostra quais carretas estão em cada cavalo. Ela se atualiza sozinha a cada **Importar SGF**, a partir das colunas *Abrev Imp1* e *Abrev Imp2* do cubo de transporte (Guias de CEM). Cada troca fica registrada na aba **Histórico de Carretas**.

## Como usar

- **Pelo SGF:** rode **Tráfego → Importar SGF** como sempre. A mensagem final diz quantos cavalos foram lidos e quantas trocas houve.
- **Só as carretas:** cole o cubo na aba *Importação SGF* e use **Tráfego → 🚛 Carretas atreladas → Atualizar pelo SGF colado**. O Controle não muda e a aba de importação não é limpa.
- **Troca feita no pátio:** use o quadro **Troca manual de carreta** no topo da aba:
  1. escolha o **Cavalo**; as carretas atuais aparecem ao lado;
  2. digite a **Nova carreta 1** e/ou a **Nova carreta 2**;
  3. escreva o **Motivo da troca** (obrigatório);
  4. marque **Enviar**. O resultado aparece na linha logo abaixo do quadro.

  O item **Enviar a troca manual do quadro** do menu faz o mesmo que a caixa. Digitar a carreta direto na tabela também funciona, mas fica sem motivo no histórico.
- **Refazer o visual:** redesenha a aba e o quadro sem perder os dados.

## O que aparece na aba

| Coluna | Conteúdo |
|---|---|
| Prefixo | Da aba *Frota Parada*. |
| Cavalo | Placa do cavalo. |
| Carreta 1 / Carreta 2 | Placas das carretas, na ordem do SGF. |
| Tipo | `CARRETAS.tipos` pelo número de carretas (padrão: 1 = Carreta 4 eixos, 2 = Bitrem). |
| Atrelado desde | Primeira viagem com essa composição, ou a hora da troca manual. |
| Última viagem (SGF) | Saída do pátio da viagem mais recente (sem ela, chegada na balança ou emissão). |
| Horto / Guia CEM | Da viagem mais recente. |
| Situação | Confirmado pelo SGF, 1ª leitura, trocou nesta atualização, alterado à mão, carreta foi para outro cavalo, sem viagem no SGF ou sem viagem há dias. |

## Regras

- Vale a **viagem mais recente** de cada cavalo no arquivo.
- Um arquivo com viagem **igual ou mais antiga** que a última registrada para o cavalo é ignorado para aquele cavalo.
- A ordem das carretas não conta como troca: só muda quando as placas mudam.
- Se a mesma carreta aparece em dois cavalos, ela fica com o de viagem (ou troca manual) mais recente. O outro fica sem ela, com a situação *Carreta foi para outro cavalo*, até a próxima viagem. Quando as duas carretas saem do mesmo cavalo, o histórico grava uma linha só.
- Uma troca manual vale até chegar uma viagem do SGF **mais nova** que ela.
- Cavalos da *Frota Parada* que ainda não apareceram no SGF entram como *Sem viagem no SGF*. Cavalo novo no SGF ou no quadro entra sozinho.

## Configuração (`CARRETAS`)

Fica no início do arquivo `49_carretas.gs` (ou procure `var CARRETAS` no `dist/Code.gs`).

| Opção | Padrão | O que faz |
|---|---|---|
| `aba` / `abaHist` | `'Carretas Atreladas'` / `'Histórico de Carretas'` | Nomes das abas. |
| `tipos` | `{ 1: 'Carreta 4 eixos', 2: 'Bitrem' }` | Nome do conjunto pelo número de carretas. |
| `diasSemViagem` | `3` | A partir de quantos dias sem viagem o cavalo fica destacado. |

As cores ficam em `CA_COR`. Para tirar o módulo, use `modulos: { carretas: false }` no `CONFIG`.
