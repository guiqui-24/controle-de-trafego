'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, dia, hora } = require('./helpers/cenario');

const CAB_V1 = ['Data', 'Motorista', 'Viagem (1ª/2ª)', 'Placa (cavalo)', 'Origem (horto)', 'Início jornada', 'Fim jornada', 'CTe', 'Guia CEM',
  'Talhão', 'Observação (vai para o MOTIVO)', 'Status (auto)', 'Início descarga (SGF)', 'Fim descarga (SGF)', 'Peso líquido t (SGF)',
  'Volume m³ (SGF)', 'Densidade (SGF)'];


test('planilha da versão 1 (17 colunas) ganha L e M sem perder os dados do SGF', () => {
  const c = montar({ lancamentos: [] });
  const linha = [dia('2027-01-04'), 'ANA PEREIRA SOUZA', '1ª', 'ABC1D23', 'HORTO BOA VISTA', hora('07:00'), hora('19:00'), '1001', '500101', '012A', '',
    'OK', new Date(2027, 0, 4, 8, 10), new Date(2027, 0, 4, 9, 0), 38.2, 45.1, 410.5];
  c.ctrl.d = [CAB_V1.slice(), linha];
  const r = c.sync();
  assert.equal(r.dias, 1);
  const cab = c.ctrl.d[0];
  assert.equal(cab.length, 19);
  assert.match(cab[11], /^Status da placa/);
  assert.equal(cab[12], 'Motivo do status');
  assert.match(cab[13], /^Status/);
  assert.equal(cab[18], 'Densidade (SGF)');
  assert.equal(c.ctrl.d[1][16], 38.2);
  assert.equal(c.ctrl.d[1][18], 410.5);
  assert.equal(c.ctrl.d[1][11], '');
  assert.ok(c.ss.getSheetByName('Log').linhas().some((l) => /versão 1 atualizadas/.test(l.join(' '))));
});

test('planilha já na versão 2 não é mexida e cabeçalho desconhecido continua dando erro', () => {
  const c = montar();
  const antes = c.ctrl.d[0].slice();
  c.sync();
  assert.deepEqual(c.ctrl.d[0], antes);
  const outra = montar();
  outra.ctrl.d[0] = ['Data', 'Motorista', 'Qualquer'];
  assert.throws(() => outra.sync(), /não estão no formato esperado/);
});
