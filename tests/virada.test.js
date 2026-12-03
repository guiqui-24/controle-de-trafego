'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc, porChave } = require('./helpers/cenario');

function comFevereiro() {
  const c = montar();
  c.sync();
  c.ind.d.forEach((r, i) => { if (i && r[2]) r[3] = 'SIM'; });
  c.ctrl.acrescentar(lanc({ data: '2027-02-01', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA' }));
  c.sync();
  return c;
}

test('nome do mês errado: nada muda', () => {
  const { g, ss, ui } = comFevereiro();
  ui.responder('FEVEREIRO');
  g.fecharMes();
  assert.equal(ss.getSheetByName('Arq. JAN-2027 Controle'), null);
  assert.match(ui.mensagens.at(-1), /não confere/);
});

test('fechar janeiro: arquiva Controle, Individual e Resumo; fevereiro continua', () => {
  const { g, ss, ui, ctrl, ind } = comFevereiro();
  ui.responder('janeiro');
  g.fecharMes();
  const aC = ss.getSheetByName('Arq. JAN-2027 Controle'), aI = ss.getSheetByName('Arq. JAN-2027 Individual'), aR = ss.getSheetByName('Arq. JAN-2027 Resumo');
  assert.ok(aC && aI && aR);
  assert.equal(aC.linhas().length, 7);
  assert.equal(aI.linhas().length, 6);
  assert.ok(aI.linhas().every((l) => l[3] === 'SIM'), 'Pagar vai junto para o arquivo');
  assert.equal(ctrl.linhas().length, 1);
  assert.equal(ctrl.linhas()[0][0].getMonth(), 1);
  assert.equal(Object.keys(porChave(ind)).join(), '2027-02-01|ANA PEREIRA SOUZA');
  const bkp = ss.getSheetByName('_Backup Pagar (não mexer)').linhas();
  assert.ok(bkp.every((l) => !String(l[0]).startsWith('2027-01')), 'backup de janeiro limpo');
  assert.match(ui.mensagens.find((m) => m.startsWith('Virada')), /dias ainda SEM "Pagar"|Fechar JANEIRO/);
});

test('Resumo diário: janeiro arquivado e fevereiro pronto com metas e fórmulas', () => {
  const { g, ss, ui } = comFevereiro();
  ss.getSheetByName('Resumo diário').d[31][2] = 75;   // meta do último dia de janeiro
  ui.responder('JANEIRO');
  g.fecharMes();
  const arq = ss.getSheetByName('Arq. JAN-2027 Resumo').linhas();
  assert.equal(arq.length, 31);
  assert.equal(arq[0][1], 61);
  const novo = ss.getSheetByName('Resumo diário').linhas();
  assert.equal(novo.length, 28);
  assert.equal(novo[0][0].getMonth(), 1);
  assert.ok(novo.every((l) => l[1] === '' && l[2] === 75 && l[10] === 2500));
  assert.equal(novo[0][3], '=IF(B2="","",B2/C2)');
});

test('lançamento atrasado de mês fechado vai para o arquivo e o dia fica para revisar', () => {
  const { g, ss, ui, ctrl } = comFevereiro();
  ui.responder('JANEIRO');
  g.fecharMes();
  ctrl.acrescentar(lanc({ data: '2027-01-31', mot: 'FABIO GOMES DIAS', viag: '1ª', placa: 'ZXC5V67', orig: 'HORTO BOA VISTA' }));
  g.sincronizarSemLock_();
  ui.responder('JANEIRO');
  g.fecharMes();
  assert.equal(ss.getSheetByName('Arq. JAN-2027 Controle').linhas().length, 8);
  const dia = ss.getSheetByName('Arq. JAN-2027 Individual').linhas().find((l) => l[2] === 'FABIO GOMES DIAS');
  assert.match(dia[7], /REVISAR/);
  assert.ok(ctrl.linhas().every((l) => l[0].getMonth() === 1));
  ui.responder('FEVEREIRO');
  g.fecharMes();
  assert.ok(ss.getSheetByName('Arq. FEV-2027 Controle'), 'depois disso fevereiro fecha normalmente');
});

test('com o módulo de Resumo desligado, o Resumo não é tocado', () => {
  const { g, ss, ui } = comFevereiro();
  g.CONFIG.modulos.resumo = false;
  ui.responder('JANEIRO');
  g.fecharMes();
  assert.equal(ss.getSheetByName('Arq. JAN-2027 Resumo'), null);
  assert.equal(ss.getSheetByName('Resumo diário').linhas()[0][1], 61);
});

test('mês fechado sai oculto e o menu mostra / oculta os arquivos', () => {
  const { g, ss, ui } = comFevereiro();
  ui.responder('janeiro');
  g.fecharMes();
  const arqs = ['Arq. JAN-2027 Controle', 'Arq. JAN-2027 Individual', 'Arq. JAN-2027 Resumo'].map((n) => ss.getSheetByName(n));
  assert.ok(arqs.every((a) => a && a.oculta), 'as 3 abas de arquivo ficam ocultas');
  assert.ok(!ss.getSheetByName('Controle de Tráfego').oculta);
  assert.match(ui.mensagens.at(-1), /ocultas/);
  g.alternarMesesFechados();
  assert.ok(arqs.every((a) => !a.oculta), 'mostrar');
  g.alternarMesesFechados();
  assert.ok(arqs.every((a) => a.oculta), 'ocultar de novo');
  g.onOpen();
  assert.ok(ui.menu.itens.some(([, f]) => f === 'alternarMesesFechados'));
});
