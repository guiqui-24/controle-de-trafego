# Como contribuir

Obrigado pelo interesse! Sugestões, correções e novas regras são bem-vindas.

## Antes de tudo: nada de dados reais

A planilha lida com nomes de motoristas, jornadas e pagamentos (dados pessoais, LGPD). Em issues, pull requests, prints, testes e exemplos, **use só dados inventados**. Isso vale para nomes, placas, CPFs, números de CTe e Guia CEM, e nomes de fazendas, hortos ou clientes. Um teste automático recusa o código se encontrar dados reais conhecidos em `src/`.

## Ambiente

Você só precisa do Node 18 ou mais novo. O projeto não tem dependências.

```bash
git clone <url-do-seu-fork>
cd controle-de-trafego
npm test
```

## Fluxo

1. Edite os arquivos em `src/`. **Não edite o `dist/Code.gs` à mão.**
2. Rode `npm run build` para gerar o `dist/Code.gs`.
3. Rode `npm test`. A CI falha se o `dist/` estiver desatualizado ou se algum teste quebrar.
4. Acrescente um teste para o que mudou, em `tests/`. A planilha falsa (`tests/helpers/planilha-falsa.js`) imita a parte do `SpreadsheetApp` que o script usa. Se precisar de outro método, implemente lá.
5. Se mudou o comportamento, explique no `CHANGELOG.md`, em *Não lançado*.
6. Teste numa cópia da planilha modelo no Google Planilhas antes de abrir o PR.

## Regras do código

- Apps Script (V8), mas escrito em ES5 com `var` e `function`, igual ao resto do código.
- Função terminada em `_` é privada no Apps Script: não aparece no menu e **não pode** ser usada como gatilho. Funções chamadas pelo menu ou por gatilhos ficam sem `_` (há um teste para isso).
- Todos os arquivos `.gs` dividem o mesmo escopo global. Constantes novas ficam em `00_config.gs`.
- Sem comentários no código: só a assinatura no topo do `00_config.gs`. O que precisa de explicação vai para `docs/` (as opções de configuração ficam em `docs/personalizacao.md`).
- Textos para o usuário em português, curtos e dizendo o que fazer.
- O script nunca apaga o que alguém digitou. Na dúvida, ele avisa e não mexe.

## Reportando um problema

Diga:
- o que você fez;
- o que esperava;
- o que aconteceu;
- a mensagem de erro (*Extensões → Apps Script → Execuções* mostra o detalhe).

Se precisar de um exemplo de planilha, monte com dados inventados.
