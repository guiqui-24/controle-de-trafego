# Instalação

Há dois jeitos de instalar: colando o código direto no editor do Apps Script (mais fácil) ou com o `clasp` (para quem vai mexer no código).

## Jeito 1: colar o código (recomendado)

### 1. Crie a planilha a partir do modelo

1. Baixe [`modelo/Controle_de_Trafego_MODELO.xlsx`](../modelo/Controle_de_Trafego_MODELO.xlsx).
2. No Google Drive: **Novo → Upload de arquivo**. Depois abra o arquivo e use **Arquivo → Salvar como Planilhas Google**.
   Outra opção é criar uma planilha em branco e usar **Arquivo → Importar → Fazer upload → Substituir planilha**.
3. Confira em **Arquivo → Configurações** se o fuso horário está como *(GMT-03:00) Horário de Brasília*, ou o da sua região.

> O modelo vem com dados de exemplo de janeiro de 2027 (motoristas, placas e hortos inventados). Use-os para testar e apague antes de começar.

### 2. Cole o script

1. Na planilha: **Extensões → Apps Script**.
2. Apague tudo no arquivo `Código.gs`.
3. Abra [`dist/Code.gs`](../dist/Code.gs) (botão *Raw* no GitHub), copie **tudo** e cole no editor.
4. Clique em **Salvar** (ícone de disquete).
5. Opcional: em **Configurações do projeto** (engrenagem), marque *Mostrar o arquivo de manifesto "appsscript.json"* e deixe o `timeZone` igual ao de [`src/appsscript.json`](../src/appsscript.json).

### 3. Configure (uma vez só)

1. Volte para a planilha e recarregue a página (F5). Em alguns segundos aparece o menu **Tráfego**.
2. Clique em **Tráfego → Configurar (fazer uma vez)**.
3. O Google pede autorização. Escolha a sua conta, clique em *Avançado → Acessar (não seguro)* e depois em *Permitir*.
   O aviso aparece porque o script é seu e não passou pela verificação do Google. Ele só acessa esta planilha.
4. O *Configurar* faz o seguinte:
   - cria o gatilho que sincroniza quando linhas são apagadas ou inseridas;
   - coloca a proteção de aviso nas colunas automáticas;
   - aplica as listas suspensas;
   - roda a primeira sincronização.

Pode rodar o *Configurar* de novo sempre que quiser: ele não duplica nada.

### 4. Comece a usar

1. Apague os dados de exemplo:
   - no **Controle de Tráfego**, as linhas a partir da 2;
   - na **Prod. Individual**, as linhas a partir da 2;
   - no **Resumo diário**, a coluna *Cargas*.
2. Na aba **Listas**, troque os motoristas, placas e origens pelos seus (ou use **Tráfego → Cadastrar …**).
3. Atualize **Cavalos x Carretas**, **Cadastro** e **Folguistas** com a sua frota.
4. Lance a primeira viagem no Controle e veja a Prod. Individual se preencher.

## Jeito 2: com clasp

Para quem quer editar os arquivos de `src/` e mandar direto para o Apps Script.

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json
# edite .clasp.json e coloque o scriptId do seu projeto
# (Apps Script → Configurações do projeto → IDs → ID do script)
clasp push
```

O `.clasp.json.example` já aponta `rootDir` para `src/` e define a ordem dos arquivos (`filePushOrder`). O `00_config.gs` precisa carregar primeiro, porque os outros arquivos usam as constantes dele.

## Atualizando para uma versão nova

1. Copie o seu bloco `CONFIG` atual para um lugar seguro.
2. Cole o `dist/Code.gs` novo por cima do antigo.
3. Recoloque o seu `CONFIG`.
4. Rode **Tráfego → Configurar** de novo.

Veja no [CHANGELOG](../CHANGELOG.md) se a versão mudou alguma coluna.

### Da versão 1.0 para a 2.x

A 2.0 colocou duas colunas novas no Controle de Tráfego: **L "Status da placa"** e **M "Motivo do status"**. Não precisa mexer na planilha: na primeira sincronização depois de colar o código novo, o script insere as duas colunas, o Status passa para N e os dados do SGF para O:S, sem perder nada. Depois rode **Tráfego → Frota parada → Configurar / refazer o visual** para criar as listas das colunas novas.

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| O menu **Tráfego** não aparece | Recarregue a planilha. Se continuar, abra o Apps Script e veja se o código foi salvo. |
| “As colunas do Controle de Tráfego não estão no formato esperado” | Alguém mexeu no cabeçalho da linha 1. Deixe-o igual ao do modelo. O script não altera nada enquanto isso não for corrigido. |
| Apagar linhas não atualiza a Prod. Individual | O gatilho não foi criado. Rode **Tráfego → Configurar**. |
| Datas aparecem um dia antes ou depois | O fuso da planilha está diferente do fuso do script. Deixe os dois iguais. |
| Status “MOTORISTA FORA DA LISTA” num nome certo | O nome está escrito diferente na aba *Listas*. Use a lista suspensa ou o *Cadastrar motorista*. |
