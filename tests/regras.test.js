'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc } = require('./helpers/cenario');

const { g } = montar();
const ctx = () => g.contexto_(g.SpreadsheetApp.getActive());
const status = (linhas) => [...g.processarControle_(linhas.map((l) => l.slice(0, 11)), ctx()).status];

test('normalizações de texto, placa, viagem, Pagar e talhão', () => {
  assert.equal(g.normTxt_('  João  da Silva '), 'JOAO DA SILVA');
  assert.equal(g.normPlaca_('abc 1d23'), 'ABC1D23');
  assert.equal(g.normPlaca_('patio'), 'PÁTIO');
  assert.equal(g.normViagem_('1'), '1ª');
  assert.equal(g.normViagem_('2a viagem'), '2ª');
  assert.equal(g.normViagem_('x'), '?');
  assert.equal(g.normPagar_('nao'), 'NÃO');
  assert.equal(g.normPagar_('s'), 'SIM');
  assert.equal(g.normPagar_('talvez'), null);
  assert.equal(g.normTalhao_('TALHÃO 029C'), g.normTalhao_('29c'));
  assert.equal(g.soDigitos_('000.123.456'), '123456');
  assert.equal(g.numBr_('38.910,50'), 38910.5);
  assert.equal(g.numBr_('45,8'), 45.8);
  assert.ok(g.parecido_('JOAO DA SILVA', 'JOAO SILVA'));
  assert.ok(!g.parecido_('ANA PEREIRA SOUZA', 'FABIO GOMES DIAS'));
  assert.equal(g.placaLimpa_(' abc-1d23 '), 'ABC1D23');
  assert.equal(g.placaLimpa_('PÁTIO'), 'PATIO');
  assert.equal(g.colunaQueComeca_(['DATA', 'PLACA (CAVALO)', 'PLACA'], 'PLACA'), 1);
  assert.equal(g.colunaQueComeca_(['DATA'], 'PLACA'), -1);
});

test('lançamentos corretos ficam OK', () => {
  const s = status([
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', cte: '1', guia: '10' }),
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '2ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', cte: '2', guia: '11' }),
    lanc({ data: '2027-01-04', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'PÁTIO' }),
    lanc({ data: '2027-01-04', mot: 'JOAO ANTIGO SILVA', viag: '1ª', placa: 'PÁTIO' })   // ex-motorista: aceito no histórico
  ]);
  assert.deepEqual(s, ['OK', 'OK', 'OK', 'OK']);
});

test('cada tipo de erro aparece no Status', () => {
  const casos = [
    [{ data: '2027-01-04', mot: '', viag: '1ª', placa: 'PÁTIO' }, 'FALTA MOTORISTA'],
    [{ data: '2027-01-04', mot: 'FULANO NOVO', viag: '1ª', placa: 'PÁTIO' }, 'MOTORISTA FORA DA LISTA'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '', placa: 'PÁTIO' }, 'FALTA VIAGEM'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '3', placa: 'PÁTIO' }, 'VIAGEM DEVE SER 1ª OU 2ª'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: '' }, 'FALTA PLACA'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ZZZ9Z99', orig: 'HORTO BOA VISTA' }, 'PLACA FORA DA LISTA'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'LUGAR X' }, 'ORIGEM FORA DA LISTA'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23' }, 'FALTA ORIGEM'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', cte: '12A' }, 'CTE DEVE TER SÓ NÚMEROS'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', guia: '9X9' }, 'GUIA CEM DEVE TER SÓ NÚMEROS'],
    [{ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '2ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA' }, '2ª VIAGEM SEM 1ª']
  ];
  casos.forEach(([o, msg]) => assert.match(status([lanc(o)])[0], new RegExp(msg), msg));
  const semData = lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'PÁTIO' });
  semData[0] = 'ontem';
  assert.match(status([semData])[0], /DATA VAZIA OU INVÁLIDA/);
});

test('origem vazia é aceita quando há Observação', () => {
  assert.equal(status([lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', obs: 'MANUTENÇÃO' })])[0], 'OK');
});

test('repetições: CTe, Guia CEM (zeros à esquerda), 1ª viagem, placa e horário', () => {
  const base = { data: '2027-01-04', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA' };
  let s = status([lanc({ ...base, mot: 'ANA PEREIRA SOUZA', cte: '77' }), lanc({ ...base, mot: 'BRUNO COSTA LIMA', placa: 'BRA2E19', cte: '77' })]);
  assert.match(s[0], /CTE REPETIDO/); assert.match(s[1], /CTE REPETIDO/);
  s = status([lanc({ ...base, mot: 'ANA PEREIRA SOUZA', guia: '0012345' }), lanc({ ...base, mot: 'BRUNO COSTA LIMA', placa: 'BRA2E19', guia: '12.345' })]);
  assert.match(s[0], /GUIA CEM REPETIDA/); assert.match(s[1], /GUIA CEM REPETIDA/);
  s = status([lanc({ ...base, mot: 'ANA PEREIRA SOUZA' }), lanc({ ...base, mot: 'ANA PEREIRA SOUZA' })]);
  assert.match(s[0], /MAIS DE UMA 1ª VIAGEM/);
  s = status([lanc({ ...base, mot: 'ANA PEREIRA SOUZA', ini: '07:00' }), lanc({ ...base, mot: 'BRUNO COSTA LIMA', ini: '07:00' })]);
  assert.match(s[0], /MESMA PLACA E HORÁRIO/);
});

test('limite de viagens por dia vem da configuração', () => {
  const b = { data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', placa: 'ABC1D23', orig: 'HORTO BOA VISTA' };
  const tres = [lanc({ ...b, viag: '1ª' }), lanc({ ...b, viag: '2ª' }), lanc({ ...b, viag: '2ª' })];
  assert.match(status(tres)[0], /MAIS DE 2 VIAGENS NO DIA/);
  g.CONFIG.maxViagensPorDia = 3;
  assert.doesNotMatch(status(tres)[0], /VIAGENS NO DIA/);
  g.CONFIG.maxViagensPorDia = 2;
});

test('motivo e horto do dia', () => {
  const r = g.processarControle_([
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA' }),
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '2ª', placa: 'ABC1D23', orig: 'HORTO SERRA AZUL' }),
    lanc({ data: '2027-01-04', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'HORTO BOA VISTA' }),
    lanc({ data: '2027-01-04', mot: 'CARLOS EDUARDO ROCHA', viag: '1ª', placa: 'PÁTIO' }),
    lanc({ data: '2027-01-04', mot: 'DIEGO MARTINS ALVES', viag: '1ª', placa: 'QWE3R45', obs: 'FOLGA COMPENSADA' })
  ].map((l) => l.slice(0, 11)), ctx()).individuais;
  const m = Object.fromEntries(r.map((x) => [x.mot, x]));
  assert.equal(m['ANA PEREIRA SOUZA'].motivo, 'DUAS VIAGENS');
  assert.equal(m['ANA PEREIRA SOUZA'].horto, 'HORTO BOA VISTA');   // horto da 1ª viagem
  assert.equal(m['BRUNO COSTA LIMA'].motivo, 'UMA VIAGEM');
  assert.equal(m['CARLOS EDUARDO ROCHA'].motivo, 'PÁTIO');
  assert.equal(m['CARLOS EDUARDO ROCHA'].horto, 'PÁTIO');
  assert.equal(m['DIEGO MARTINS ALVES'].motivo, 'FOLGA COMPENSADA');
});
