'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar } = require('./helpers/cenario');
const { cuboTexto } = require('./fixtures/cubo-sgf');

const IMP1 = 16;
const IMP2 = 17;
const CAB_FROTA = ['Prefixo', 'Placa', 'Status', 'Início da parada', 'Fim da parada', 'Tempo parado', 'Motivo', 'Observações', 'Parada aberta (auto)'];

function cubo(carretas) {
  const linhas = cuboTexto();
  carretas.forEach((par, i) => {
    const r = linhas[[3, 4, 5, 7, 8][i]];
    r[IMP1] = par[0];
    r[IMP2] = par[1] || '';
  });
  return linhas;
}

function cenario() {
  const c = montar();
  c.sync();
  const frota = [['título']];
  for (let i = 2; i < 8; i++) frota.push(['']);
  frota.push(CAB_FROTA, ['101', 'ABC1D23', 'DISPONÍVEL'], ['102', 'KLM6N78', 'DISPONÍVEL'], ['103', 'RTY4U56', 'DISPONÍVEL'], ['104', 'QWE3R45', 'DISPONÍVEL']);
  c.ss.criarAba('Frota Parada', frota, 100);
  c.importar = (linhas) => {
    const aba = c.ss.getSheetByName('Importação SGF') || c.ss.criarAba('Importação SGF', [], 1000);
    aba.d = linhas.map((r) => r.slice());
    return c.g.executarImportacaoSgf_();
  };
  c.aba = () => c.ss.getSheetByName('Carretas Atreladas');
  c.hist = () => c.ss.getSheetByName('Histórico de Carretas').linhas();
  c.linha = (cavalo) => c.aba().d.slice(11).find((r) => r && r[1] === cavalo);
  c.editar = (r, col, valor, antigo) => {
    const aba = c.aba();
    aba.getRange(r, col).setValue(valor);
    c.g.onEdit({ range: aba.getRange(r, col), value: valor, oldValue: antigo });
  };
  return c;
}

const PADRAO = [['CAR1A11', 'CAR2B22'], ['CAR1A11', 'CAR2B22'], ['CAR3C33'], ['CAR4D44', 'CAR5E55'], ['CAR6F66', 'CAR7G77']];

test('a importação do SGF monta a aba com as carretas da última viagem de cada cavalo', () => {
  const c = cenario();
  const r = c.importar(cubo(PADRAO));
  assert.equal(r.carretas.ok, true);
  assert.equal(r.carretas.lidos, 3);
  assert.deepEqual(c.linha('ABC1D23').slice(0, 5), ['101', 'ABC1D23', 'CAR4D44', 'CAR5E55', 'Bitrem']);
  assert.deepEqual(c.linha('KLM6N78').slice(2, 5), ['CAR3C33', '', 'Carreta 4 eixos']);
  assert.match(c.linha('QWE3R45')[9], /Sem viagem/);
  assert.equal(c.aba().d[10][1], 'Cavalo');
  assert.equal(c.hist().length, 0);
});

test('troca de carreta vira linha no histórico e arquivo mais antigo não desfaz', () => {
  const c = cenario();
  c.importar(cubo(PADRAO));
  const novo = cubo([['CAR8H88', 'CAR9J99'], ['CAR8H88', 'CAR9J99'], ['CAR3C33'], ['CAR8H88', 'CAR9J99'], ['CAR6F66', 'CAR7G77']]);
  novo.forEach((l) => { if (l[11] === 'ABC1D23') { l[10] = '06/01/2027'; } });
  const r = c.importar(novo);
  assert.equal(r.carretas.trocas.length, 1);
  assert.deepEqual(c.linha('ABC1D23').slice(2, 4), ['CAR8H88', 'CAR9J99']);
  assert.match(c.linha('ABC1D23')[9], /Trocou/);
  const h = c.hist();
  assert.equal(h.length, 1);
  assert.deepEqual(h[0].slice(3, 6), ['ABC1D23', 'CAR4D44 + CAR5E55', 'CAR8H88 + CAR9J99']);
  const r2 = c.importar(cubo(PADRAO));
  assert.equal(r2.carretas.trocas.length, 0);
  assert.equal(r2.carretas.antigos, 3);
  assert.deepEqual(c.linha('ABC1D23').slice(2, 4), ['CAR8H88', 'CAR9J99']);
});

test('carretas que passam para outro cavalo saem do anterior numa linha só', () => {
  const c = cenario();
  c.importar(cubo(PADRAO));
  const novo = cubo([['CAR1A11', 'CAR2B22'], ['CAR1A11', 'CAR2B22'], ['CAR3C33'], ['CAR1A11', 'CAR2B22'], ['CAR4D44', 'CAR5E55']]);
  novo.forEach((l, i) => { if (i > 2 && l[11]) l[10] = '07/01/2027'; });
  c.importar(novo);
  assert.deepEqual(c.linha('RTY4U56').slice(2, 4), ['CAR4D44', 'CAR5E55']);
  assert.deepEqual(c.linha('ABC1D23').slice(2, 5), ['CAR1A11', 'CAR2B22', 'Bitrem']);
  assert.deepEqual(c.linha('KLM6N78').slice(2, 4), ['CAR3C33', '']);
  const h = c.hist();
  assert.equal(h.filter((l) => l[3] === 'ABC1D23').length, 1);
  assert.equal(h.filter((l) => l[3] === 'RTY4U56').length, 1);
});

test('troca manual pelo quadro exige motivo, tira a carreta do outro cavalo e vale até uma viagem mais nova', () => {
  const c = cenario();
  c.importar(cubo(PADRAO));
  c.editar(8, 2, 'abc1d23');
  assert.deepEqual(c.aba().d[7].slice(1, 4), ['ABC1D23', 'CAR4D44', 'CAR5E55']);
  c.aba().getRange(8, 3).setValue('CAR6F66');
  c.editar(8, 10, true, false);
  assert.match(c.aba().d[8][0], /motivo/);
  assert.equal(c.aba().d[7][9], false);
  c.aba().getRange(8, 5).setValue('Carreta em manutenção');
  c.editar(8, 10, true, false);
  assert.match(c.aba().d[8][0], /Enviado/);
  assert.equal(c.aba().d[7][1], '');
  assert.deepEqual(c.linha('ABC1D23').slice(2, 4), ['CAR6F66', 'CAR5E55']);
  assert.match(c.linha('ABC1D23')[9], /Alterado à mão.*Carreta em manutenção/);
  assert.deepEqual(c.linha('RTY4U56').slice(2, 5), ['CAR7G77', '', '']);
  assert.match(c.linha('RTY4U56')[9], /foi para outro cavalo/);
  const h = c.hist();
  assert.equal(h.length, 2);
  assert.match(h[0][7], /Motivo: Carreta em manutenção/);
  const r = c.importar(cubo(PADRAO));
  assert.equal(r.carretas.trocas.length, 0);
  assert.deepEqual(c.linha('ABC1D23').slice(2, 4), ['CAR6F66', 'CAR5E55']);
});

test('cavalo novo pelo quadro entra na tabela', () => {
  const c = cenario();
  c.importar(cubo(PADRAO));
  c.editar(8, 2, 'ZXC5V67');
  assert.match(c.aba().d[8][0], /ainda não está na tabela/);
  c.aba().getRange(8, 3).setValue('CAR0K00');
  c.aba().getRange(8, 5).setValue('Conjunto novo');
  c.editar(8, 10, true, false);
  assert.deepEqual(c.linha('ZXC5V67').slice(1, 5), ['ZXC5V67', 'CAR0K00', '', 'Carreta 4 eixos']);
});

test('editar a carreta direto na tabela registra a troca sem motivo', () => {
  const c = cenario();
  c.importar(cubo(PADRAO));
  const r = c.aba().d.findIndex((l) => l && l[1] === 'KLM6N78') + 1;
  c.editar(r, 3, 'CAR1A11', 'CAR3C33');
  assert.deepEqual(c.linha('KLM6N78').slice(2, 4), ['CAR1A11', '']);
  assert.match(c.linha('KLM6N78')[9], /Alterado à mão/);
  const h = c.hist();
  assert.equal(h.length, 1);
  assert.deepEqual(h[0].slice(4, 6), ['CAR3C33', 'CAR1A11']);
  assert.match(h[0][7], /sem motivo/);
});

test('menu e módulo desligado', () => {
  const c = cenario();
  c.g.onOpen();
  assert.ok(JSON.stringify(c.ui.menu).includes('enviarTrocaCarreta'));
  c.g.CONFIG.modulos.carretas = false;
  const r = c.importar(cubo(PADRAO));
  assert.equal(r.carretas, undefined);
  assert.equal(c.aba(), null);
});
