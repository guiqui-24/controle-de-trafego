'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc } = require('./helpers/cenario');

const AGORA = new Date(2027, 0, 10, 20, 0);
const D = (d, h = 0) => new Date(2027, 0, d, h);

const CAB_HIST = ['ID', 'Registrado em', 'Prefixo', 'Placa', 'Tipo de parada', 'Motivo', 'Início', 'Fim', 'Tempo parado', 'Observações', 'Custo estimado (R$)'];
const CAB_FROTA = ['Prefixo', 'Placa', 'Status', 'Início da parada', 'Fim da parada', 'Tempo parado', 'Motivo', 'Observações', 'Parada aberta (auto)'];

function comSgf(o, peso, vol) {
  const r = lanc(o);
  r[16] = peso;
  r[17] = vol;
  return r;
}

function cenario() {
  const lancs = [
    comSgf({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', ini: '07:00' }, 40, 50),
    comSgf({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '2ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', ini: '13:00' }, '38,5', '48,2'),
    comSgf({ data: '2027-01-05', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'HORTO SERRA AZUL', ini: '19:00' }, 30, 40),
    lanc({ data: '2027-01-05', mot: 'CARLOS EDUARDO ROCHA', viag: '1ª', placa: 'QWE3R45', orig: 'HORTO SERRA AZUL', ini: '07:00' }),
    lanc({ data: '2027-01-06', mot: 'CARLOS EDUARDO ROCHA', viag: '1ª', placa: 'PÁTIO', orig: 'PÁTIO' }),
    comSgf({ data: '2026-12-30', mot: 'DIEGO MARTINS ALVES', viag: '1ª', placa: 'RTY4U56', orig: 'HORTO BOA VISTA', ini: '07:00' }, 20, 25)
  ];
  const c = montar({ lancamentos: lancs });
  c.ind.getRange(2, 1, 3, 4).setValues([[D(4), 'ABC1D23', 'ANA PEREIRA SOUZA', 'SIM'], [D(5), 'BRA2E19', 'BRUNO COSTA LIMA', 'NÃO'], [new Date(2026, 11, 30), 'RTY4U56', 'DIEGO MARTINS ALVES', 'SIM']]);
  c.ss.criarAba('Histórico de Paradas', [CAB_HIST,
    ['OCO-001', '', '101', 'ABC1D23', 'MANUTENÇÃO', 'Pneu', D(6, 8), D(6, 12), 4 / 24, '', 1000],
    ['OCO-002', '', '102', 'BRA2E19', 'SEM NOTA', 'Aguardando nota', D(7, 8), D(8, 8), '', '', ''],
    ['OCO-003', '', '102', 'BRA2E19', 'SEM NOTA', 'Aguardando nota', new Date(2026, 11, 20, 8), new Date(2026, 11, 20, 10), 2 / 24, '', 500]], 100);
  const frota = [['título']];
  for (let i = 2; i < 8; i++) frota.push(['']);
  frota.push(CAB_FROTA, ['103', 'QWE3R45', 'MANUTENÇÃO', D(10, 8), '', '', 'Freio', '', 'MANUTENÇÃO'], ['101', 'ABC1D23', 'DISPONÍVEL', '', '', '', '', '', '']);
  c.ss.criarAba('Frota Parada', frota, 100);
  c.ss.criarAba('Arq. DEZ-2026 Controle', [c.ctrl.getRange(1, 1, 1, 19).getValues()[0],
    comSgf({ data: '2026-12-15', mot: 'ELIAS FERREIRA NUNES', viag: '1ª', placa: 'ZXC5V67', orig: 'HORTO SERRA AZUL', ini: '07:00' }, 35, 45)], 100);
  const Real = require('vm').runInContext('Date', c.g);
  c.g.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(AGORA.getTime()); }
    static now() { return AGORA.getTime(); }
  };
  return c;
}

const linha = (l, nome) => l.find((r) => r[0] === nome);

test('totaliza viagens, toneladas e m³ do mês por motorista, placa e horto', () => {
  const c = cenario();
  const d = c.g.pmGerar_(c.ss, '2027-01', AGORA).dados;
  assert.equal(d.totais.viagens, 4);
  assert.equal(d.totais.peso, 108.5);
  assert.equal(d.totais.vol, 138.2);
  assert.equal(d.totais.semSgf, 1);
  assert.deepEqual([...linha(d.motoristas, 'ANA PEREIRA SOUZA')], ['ANA PEREIRA SOUZA', 1, 2, 1, 1, 78.5, 98.2, 39.25, 1]);
  assert.equal(linha(d.motoristas, 'CARLOS EDUARDO ROCHA')[1], 2);
  assert.equal(linha(d.motoristas, 'CARLOS EDUARDO ROCHA')[2], 1);
  assert.equal(linha(d.placas, 'ABC1D23')[1], 2);
  assert.equal(linha(d.hortos, 'HORTO SERRA AZUL')[1], 2);
  assert.equal(linha(d.hortos, 'HORTO SERRA AZUL')[2], 30);
  assert.equal(d.motoristas.some((r) => r[0] === 'DIEGO MARTINS ALVES'), false);
});

test('paradas contam no mês do fim e as abertas somam as horas até agora', () => {
  const c = cenario();
  const d = c.g.pmGerar_(c.ss, '2027-01', AGORA).dados;
  assert.equal(d.totais.paradas, 3);
  assert.equal(d.totais.abertas, 1);
  assert.equal(d.totais.horas, 4 + 24 + 12);
  const custoHora = c.g.PARADAS.custoHora;
  assert.equal(d.totais.custo, 1000 + 24 * custoHora + 12 * custoHora);
  assert.equal(linha(d.tipos, 'MANUTENÇÃO')[2], 16);
  assert.equal(linha(d.motivos, 'Aguardando nota')[1], 1);
  assert.equal(linha(d.placas, 'QWE3R45')[6], 12);
});

test('mês fechado lê as abas de arquivo e não conta paradas abertas', () => {
  const c = cenario();
  const d = c.g.pmGerar_(c.ss, '2026-12', AGORA).dados;
  assert.equal(d.totais.viagens, 2);
  assert.equal(d.totais.peso, 55);
  assert.equal(d.totais.paradas, 1);
  assert.equal(d.totais.abertas, 0);
  assert.equal(d.totais.pagarSim, 1);
});

test('entende o mês digitado', () => {
  const c = cenario();
  const f = c.g.pmMesDigitado_;
  assert.equal(f('', '2027-01'), '2027-01');
  assert.equal(f('12/2026', '2027-01'), '2026-12');
  assert.equal(f('3-27', '2027-01'), '2027-03');
  assert.equal(f('dezembro 2026', '2027-01'), '2026-12');
  assert.equal(f('março', '2027-01'), '2027-03');
  assert.equal(f('13/2026', '2027-01'), null);
  assert.equal(f('abc', '2027-01'), null);
});

test('monta a aba pelo menu sem alterar as outras abas', () => {
  const c = cenario();
  c.g.onOpen();
  assert.ok(c.ui.menu.itens.some((i) => i[1] === 'painelDoMes'));
  const antes = JSON.stringify(c.ss.getSheets().map((a) => a.d));
  c.ui.responder('');
  c.g.painelDoMes();
  const painel = c.ss.getSheetByName('Painel do Mês');
  assert.ok(painel);
  assert.equal(JSON.stringify(c.ss.getSheets().filter((a) => a !== painel).map((a) => a.d)), antes);
  const textos = painel.d.map((r) => (r ? r[0] : ''));
  assert.ok(textos.some((t) => /PAINEL DO MÊS\s+·\s+JANEIRO \/ 2027/.test(t)));
  assert.ok(textos.includes('ANA PEREIRA SOUZA'));
  assert.ok(textos.includes('Aguardando nota'));
  assert.equal(painel.getCharts().length, 5);
  assert.equal(painel.d[2][0], 'VIAGENS');
  assert.equal(typeof painel.d[3][0], 'number');
  assert.ok(painel.mesclas.includes('3,1,1,2') && painel.mesclas.includes('4,1,1,2'));
  c.ui.responder('12/2026');
  c.g.painelDoMes();
  assert.equal(c.ss.getSheets().filter((a) => a.getName() === 'Painel do Mês').length, 1);
  assert.ok(painel.d.map((r) => (r ? r[0] : '')).some((t) => /DEZEMBRO \/ 2026/.test(t)));
});

test('cancelar ou mês inválido não cria a aba', () => {
  const c = cenario();
  c.ui.responder(null);
  c.g.painelDoMes();
  c.ui.responder('mês 99');
  c.g.painelDoMes();
  assert.equal(c.ss.getSheetByName('Painel do Mês'), null);
  assert.ok(c.ui.mensagens.some((m) => /Mês não reconhecido/.test(m)));
});
