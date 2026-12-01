'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc, porChave } = require('./helpers/cenario');

test('1ª sincronização cria uma linha por motorista por dia e grava o Status', () => {
  const { ctrl, ind, sync } = montar();
  const r = sync();
  assert.equal(r.dias, 6);
  assert.equal(ind.linhas().length, 6);
  const m = porChave(ind);
  assert.equal(m['2027-01-04|ANA PEREIRA SOUZA'].linha[5], 'DUAS VIAGENS');
  assert.equal(m['2027-01-05|DIEGO MARTINS ALVES'].linha[5], 'MANUTENÇÃO DO FREIO');
  assert.equal(m['2027-01-04|CARLOS EDUARDO ROCHA'].linha[4], 'PÁTIO');
  assert.ok(ctrl.linhas().every((l) => l[11] === 'OK'));
});

test('Pagar e Observação nunca são alterados, mesmo ordenando o Controle', () => {
  const { ctrl, ind, sync } = montar();
  sync();
  ind.d.forEach((r, i) => { if (i && r[2]) { r[3] = i % 2 ? 'SIM' : 'NÃO'; r[6] = 'obs ' + i; } });
  const antes = JSON.stringify(Object.entries(porChave(ind)).map(([k, v]) => [k, v.linha[3], v.linha[6]]));
  const corpo = ctrl.d.slice(1).reverse();
  ctrl.d = [ctrl.d[0]].concat(corpo);
  sync(); sync();
  const depois = JSON.stringify(Object.entries(porChave(ind)).map(([k, v]) => [k, v.linha[3], v.linha[6]]));
  assert.equal(depois, antes);
});

test('lançamento apagado do Controle: a linha fica, com o Pagar, marcada SEM LANÇAMENTO', () => {
  const { ctrl, ind, sync } = montar();
  sync();
  porChave(ind)['2027-01-06|BRUNO COSTA LIMA'].linha[3] = 'SIM';
  ctrl.d = ctrl.d.filter((r, i) => !(i && r[1] === 'BRUNO COSTA LIMA' && r[0].getDate() === 6));
  sync();
  const l = porChave(ind)['2027-01-06|BRUNO COSTA LIMA'].linha;
  assert.equal(l[3], 'SIM');
  assert.match(l[7], /SEM LANÇAMENTO/);
});

test('editar a placa no Controle atualiza a Individual e mantém o Pagar', () => {
  const { ctrl, ind, sync } = montar();
  sync();
  porChave(ind)['2027-01-05|ANA PEREIRA SOUZA'].linha[3] = 'NÃO';
  ctrl.d.find((r) => r[1] === 'ANA PEREIRA SOUZA' && r[0] instanceof Date && r[0].getDate() === 5)[3] = 'KLM6N78';
  sync();
  const l = porChave(ind)['2027-01-05|ANA PEREIRA SOUZA'].linha;
  assert.equal(l[1], 'KLM6N78');
  assert.equal(l[3], 'NÃO');
});

test('linha repetida na Individual é sinalizada sem ser apagada', () => {
  const { ind, sync } = montar();
  sync();
  const copia = ind.d[1].slice(); copia[3] = 'SIM';
  const r = ind.acrescentar(copia);
  sync();
  assert.match(ind.d[r - 1][7], /LINHA REPETIDA/);
  assert.equal(ind.d[r - 1][3], 'SIM');
});

test('colunas fora do lugar: a sincronização para sem gravar nada', () => {
  const { ctrl, ind, sync } = montar();
  ctrl.d[0][8] = 'Observação';
  assert.throws(sync, /não estão no formato esperado/);
  assert.equal(ind.linhas().length, 0);
});

test('onEdit: célula automática da Individual é desfeita; Pagar aceita s/n', () => {
  const { g, ind, sync } = montar();
  sync();
  const cel = (r, c) => ind.getRange(r, c);
  ind.d[1][1] = 'XXX9X99';
  g.onEdit({ range: cel(2, 2), oldValue: 'ABC1D23', value: 'XXX9X99' });
  assert.equal(ind.d[1][1], 'ABC1D23');
  ind.d[1][3] = 'nao';
  g.onEdit({ range: cel(2, 4), value: 'nao' });
  assert.equal(ind.d[1][3], 'NÃO');
  ind.d[1][3] = 'talvez';
  g.onEdit({ range: cel(2, 4), value: 'talvez' });
  assert.equal(ind.d[1][3], '');
});

test('onEdit no Controle: novo lançamento aparece na Individual', () => {
  const { g, ctrl, ind, sync } = montar();
  sync();
  const r = ctrl.acrescentar(lanc({ data: '2027-01-07', mot: 'FABIO GOMES DIAS', viag: '1ª', placa: 'ZXC5V67', orig: 'HORTO BOA VISTA' }));
  g.onEdit({ range: ctrl.getRange(r, 2), value: 'FABIO GOMES DIAS' });
  assert.equal(porChave(ind)['2027-01-07|FABIO GOMES DIAS'].linha[5], 'UMA VIAGEM');
});
