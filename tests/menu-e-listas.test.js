'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { montar } = require('./helpers/cenario');

test('menu usa o nome da configuração e esconde o SGF quando desligado', () => {
  const { g, ui } = montar();
  g.onOpen();
  assert.equal(ui.menu.nome, 'Tráfego');
  assert.ok(ui.menu.itens.some(([, f]) => f === 'importarSgf'));
  g.CONFIG.nomeMenu = 'Transportes ABC';
  g.CONFIG.modulos.sgf = false;
  g.onOpen();
  assert.equal(ui.menu.nome, 'Transportes ABC');
  assert.ok(!ui.menu.itens.some(([, f]) => f === 'importarSgf'));
});

test('toda função chamada pelo menu existe e é pública', () => {
  const { g, ui } = montar();
  g.onOpen();
  ui.menu.itens.forEach(([titulo, fn]) => {
    assert.equal(typeof g[fn], 'function', titulo);
    assert.ok(!fn.endsWith('_'), `${fn} precisa ser pública para o menu chamar`);
  });
});

test('configurar cria o gatilho de alteração com função pública', () => {
  const { g } = montar();
  g.configurar();
  g.configurar();   // rodar duas vezes não duplica
  const t = g.__gatilhos;
  assert.equal(t.length, 1);
  const fn = t[0].getHandlerFunction();
  assert.ok(!fn.endsWith('_'), 'o Google não chama gatilho com função privada (terminada em "_")');
  assert.equal(typeof g[fn], 'function');
});

test('listas suspensas estritas nas colunas certas', () => {
  const { g, ss } = montar({ frota: true });
  const feitas = g.aplicarListasSuspensas_(ss);
  assert.equal(feitas.length, 9);
  const ctrl = ss.getSheetByName('Controle de Tráfego');
  const porCol = Object.fromEntries(ctrl.validacoes.map((v) => [v.c, v.regra]));
  assert.equal(porCol[1].tipo, 'data');
  assert.equal(porCol[2].faixa.c, 1);           // motoristas: Listas!A
  assert.deepEqual([...porCol[3].valores], ['1ª', '2ª']);
  assert.equal(porCol[4].faixa.c, 2);           // placas: Listas!B
  assert.equal(porCol[5].faixa.c, 3);           // origens: Listas!C
  assert.ok(ctrl.validacoes.every((v) => v.regra.estrita));
  assert.deepEqual([...ss.getSheetByName('Prod. Individual').validacoes[0].regra.valores], ['SIM', 'NÃO']);
});

test('cadastrar motorista: recusa duplicado e pergunta sobre parecido', () => {
  const { g, ss, ui } = montar();
  ui.responder('ana pereira souza');
  g.cadastrarMotorista();
  assert.match(ui.mensagens.at(-1), /já está cadastrado/);
  ui.responder('Ana Pereira Sousa', 'NO');
  g.cadastrarMotorista();
  assert.match(ui.mensagens.at(-1), /parecidos/);
  assert.ok(!ss.getSheetByName('Listas').linhas().some((l) => l[0] === 'ANA PEREIRA SOUSA'));
  ui.responder('Gabriela Nunes Prado');
  g.cadastrarMotorista();
  assert.ok(ss.getSheetByName('Listas').linhas().some((l) => l[0] === 'GABRIELA NUNES PRADO'));
});

test('cadastrar placa: formato e placa parecida', () => {
  const { g, ss, ui } = montar();
  ui.responder('AB12345');
  g.cadastrarPlaca();
  assert.match(ui.mensagens.at(-1), /inválida/);
  ui.responder('abc1d24', 'NO');
  g.cadastrarPlaca();
  assert.match(ui.mensagens.at(-1), /parecida/);
  ui.responder('NOV4A12');
  g.cadastrarPlaca();
  assert.ok(ss.getSheetByName('Listas').linhas().some((l) => l[1] === 'NOV4A12'));
});

test('dist/Code.gs está atualizado com src/ e funciona sozinho', () => {
  const raiz = path.join(__dirname, '..');
  const src = fs.readdirSync(path.join(raiz, 'src')).filter((f) => f.endsWith('.gs')).sort();
  const dist = fs.readFileSync(path.join(raiz, 'dist', 'Code.gs'), 'utf8');
  src.forEach((f) => {
    const corpo = fs.readFileSync(path.join(raiz, 'src', f), 'utf8').replace(/\s+$/, '');
    assert.ok(dist.includes(corpo), `dist/Code.gs desatualizado em ${f}: rode "npm run build"`);
  });
  const { sync, ind } = montar({ dist: true });
  assert.equal(sync().dias, 6);
  assert.equal(ind.linhas().length, 6);
});

test('nenhum dado real no código: só exemplos genéricos', () => {
  const raiz = path.join(__dirname, '..');
  const tudo = fs.readdirSync(path.join(raiz, 'src')).map((f) => fs.readFileSync(path.join(raiz, 'src', f), 'utf8')).join('\n');
  assert.doesNotMatch(tudo, /hammes|cmpc|guaiba|guaíba/i);
});
