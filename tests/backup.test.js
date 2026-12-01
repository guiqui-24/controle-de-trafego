'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, porChave } = require('./helpers/cenario');

const chave = (r) => r && r[0] instanceof Date ? `${r[0].getDate()}|${r[2]}` : null;

function preparado() {
  const c = montar();
  c.sync();
  c.ind.d.forEach((r, i) => { if (i && r[2]) r[3] = i % 2 ? 'SIM' : 'NÃO'; });
  c.ind.d[2][6] = 'conferido com o motorista';
  c.sync();   // grava o backup
  return c;
}

test('o backup oculto guarda os dias com Pagar ou Observação', () => {
  const { ss } = preparado();
  const bkp = ss.getSheetByName('_Backup Pagar (não mexer)');
  assert.ok(bkp && bkp.oculta);
  assert.equal(bkp.linhas().length, 6);
});

test('linha apagada volta no lugar da data, com Pagar e Observação', () => {
  const { ss, ind, sync } = preparado();
  const alvo = ind.d[2].slice();
  ind.d.splice(2, 1);
  const r = sync();
  assert.equal(r.restauradas, 1);
  const i = ind.d.findIndex((x) => chave(x) === chave(alvo));
  assert.equal(ind.d[i][3], alvo[3]);
  assert.equal(ind.d[i][6], 'conferido com o motorista');
  assert.match(ind.d[i][7], /RESTAURADA/);
  assert.ok(ind.d[i - 1][0] <= ind.d[i][0], 'fica depois de uma data igual ou anterior');
  assert.ok(ss.getSheetByName('Log').linhas().some((l) => /Linha restaurada/.test(l[5])));
  sync();
  assert.equal(ind.d[ind.d.findIndex((x) => chave(x) === chave(alvo))][7], 'OK');
});

test('conteúdo da linha apagado (tecla Delete) também volta', () => {
  const { ind, sync } = preparado();
  const alvo = ind.d[3].slice();
  ind.d[3] = ['', '', '', '', '', '', '', ''];
  assert.equal(sync().restauradas, 1);
  assert.equal(ind.d.find((x) => chave(x) === chave(alvo))[3], alvo[3]);
});

test('Pagar apagado de propósito não ressuscita', () => {
  const { ind, sync } = preparado();
  const alvo = ind.d[1].slice();
  ind.d[1][3] = '';
  sync();
  ind.d.splice(1, 1);
  assert.equal(sync().restauradas, 0);
  assert.equal(ind.d.find((x) => chave(x) === chave(alvo))[3] || '', '');
});

test('muitas linhas apagadas de uma vez voltam no fim, todas com o Pagar', () => {
  const { g, ind, sync } = preparado();
  g.CONFIG.limiteRestaurarNoLugar = 2;
  const antes = porChave(ind);
  ind.d = [ind.d[0]];
  const r = sync();
  g.CONFIG.limiteRestaurarNoLugar = 20;
  assert.equal(r.restauradas, 6);
  const depois = porChave(ind);
  Object.keys(antes).forEach((k) => assert.equal(depois[k].linha[3], antes[k].linha[3], k));
});

test('ordenar a Individual não restaura nada', () => {
  const { ind, sync } = preparado();
  ind.d = [ind.d[0]].concat(ind.d.slice(1).reverse());
  assert.equal(sync().restauradas, 0);
});
