# Painel do mês

O **Painel do mês** reúne numa aba o resultado de um mês: viagens, toneladas e m³ por motorista, placa e horto, e as horas paradas e o custo estimado das paradas por tipo e por motivo.

Ele **só roda quando alguém clica no menu** e não altera nenhuma outra aba.

## Como usar

**Tráfego → 📅 Painel do mês**

O script pergunta o mês. Digite `MM/AAAA` (ex.: `01/2027`), o nome do mês (`janeiro 2027`) ou deixe em branco para o mês atual. A aba *Painel do Mês* é refeita a cada clique.

Meses já fechados também funcionam: o painel lê as abas `Arq. MMM-AAAA Controle`, `Arq. MMM-AAAA Individual` e `Arq. MMM-AAAA Paradas` junto com as abas atuais.

## O que aparece na aba

| Bloco | Conteúdo |
|---|---|
| **Cartões** | Viagens, toneladas, volume, densidade média, t por viagem, motoristas, placas rodando, viagens sem dados do SGF, dias com Pagar SIM, paradas, horas paradas, custo estimado e caminhões parados agora (no mês atual). |
| **Por motorista** | Dias trabalhados, viagens (1ª e 2ª), toneladas, m³, t por viagem e dias com Pagar SIM. |
| **Por placa** | Viagens, toneladas, m³, motoristas, paradas, horas paradas e custo das paradas. |
| **Por horto (origem)** | Viagens, toneladas, m³, densidade média, t por viagem e % das toneladas. |
| **Paradas por tipo** | Paradas, horas, custo e % das horas de cada status. |
| **Paradas por motivo** | O mesmo por motivo. Os menos frequentes são somados em *Outros*. |
| **Por dia** | Viagens, toneladas, m³ e horas paradas de cada dia. |

Ao lado das tabelas ficam cinco gráficos: toneladas por motorista, viagens por placa, toneladas por horto, custo das paradas por motivo e toneladas por dia.

## Regras

- **Viagem** é cada linha do Controle do mês com motorista ou placa, fora a origem `CONFIG.rotuloPatio`. As linhas do pátio contam só como dia trabalhado.
- **Toneladas e m³** vêm das colunas do SGF (Peso líquido e Volume). Viagem sem peso aparece em *Viagens sem SGF*.
- **Densidade média** é o total de toneladas dividido pelo total de m³.
- **Parada** entra no mês em que terminou (igual à aba *Paradas por mês*). No mês atual, as paradas ainda abertas na Frota Parada entram com as horas contadas até agora, a partir do início do mês.
- **Custo** é o da coluna *Custo estimado* do Histórico. Sem valor, usa as horas × `PARADAS.custoHora`.
- **Pagar SIM** vem da Prod. Individual, só para leitura.

## Configuração (`PAINEL`)

Fica no início do arquivo `48_painel.gs` (ou procure `var PAINEL` no `dist/Code.gs`). Para tirar o menu, use `modulos: { painel: false }` no `CONFIG`.

| Opção | Padrão | O que faz |
|---|---|---|
| `aba` | `'Painel do Mês'` | Nome da aba que o script cria e refaz. |
| `origensSemViagem` | `[CONFIG.rotuloPatio]` | Origens que não contam como viagem. |
| `maxMotivos` | `12` | Quantos motivos aparecem antes de *Outros*. |
| `maxGraficoMotoristas` | `15` | Quantos motoristas aparecem no gráfico de toneladas. |
