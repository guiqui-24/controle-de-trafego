'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc } = require('./helpers/cenario');
const { Planilha } = require('./helpers/planilha-falsa');

const AGORA = new Date(2027, 0, 10, 20, 0);
const D = (d) => new Date(2027, 0, d);

function escala(dias) {
  const cab = ['PREFIXO', 'CIDADE', 'PLACA', 'HORÁRIO', 'TURNO', 'MOTORISTA', D(9), D(10), D(11)];
  const l = (pref, placa, hora, turno, mot, vals) => [pref, 'CIDADE EXEMPLO', placa, hora, turno, mot].concat(vals);
  return [cab,
    l('101', 'ABC1D23', '07:00', 'DIA', 'ANA PEREIRA SOUZA', ['X', dias.ana || 'X', 'X']),
    l('', '', '19:00', 'NOITE', 'DIEGO MARTINS', ['X', 'X', 'FOLGA']),
    l('102', 'BRA2E19', '07:00', 'DIA', 'BRUNO COSTA LIMA', ['X', 'FOLGA', 'X']),
    l('', '', '19:00', 'NOITE', 'ELIAS FERREIRA NUNES', ['X', 'X', 'X']),
    l('', '', '07:00 / 19:00', 'FOLG.', 'MARCOS ALVES TEIXEIRA', ['FOLGA', 'X', 'FOLGA']),
    [],
    l('103', 'QWE3R45', '07:00', 'DIA', 'CARLOS EDUARDO ROCHA', ['X', 'ATESTADO', 'X'])];
}

function cenario(opcoes = {}) {
  const lancs = [
    lanc({ data: '2027-01-10', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', ini: '06:45' }),
    lanc({ data: '2027-01-09', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'HORTO SERRA AZUL', ini: '07:00', cte: '3001', guia: '700001' }),
    lanc({ data: '2027-01-09', mot: 'FABIO GOMES DIAS', viag: '1ª', placa: 'KLM6N78', orig: 'HORTO SERRA AZUL', ini: '08:00', cte: '3002', guia: '700001' })
  ];
  const c = montar({ lancamentos: lancs, outras: opcoes.outras });
  if (opcoes.escalaAqui !== false) c.ss.criarAba('Escala', escala(opcoes.dias || {}), 50);
  const Real = require('vm').runInContext('Date', c.g);
  c.g.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(AGORA.getTime()); }
    static now() { return AGORA.getTime(); }
  };
  return c;
}

const tz = 'America/Sao_Paulo';

test('turno: 20h está no Noite que começou às 19h e o anterior é o Dia', () => {
  const { g } = cenario();
  const t = g.cfTurno_(AGORA, tz);
  assert.equal(t.noite, true);
  assert.equal(t.diaIni, '2027-01-10');
  assert.equal(t.diaFim, '2027-01-11');
  assert.equal(t.ini.getTime(), new Date(2027, 0, 10, 19, 0).getTime());
  const a = g.cfTurnoAnterior_(t, tz);
  assert.equal(a.noite, false);
  assert.equal(a.ini.getTime(), new Date(2027, 0, 10, 7, 0).getTime());
  assert.match(a.rotulo, /^10\/01 Dia \(07h–19h\)$/);
  const madrugada = g.cfTurno_(new Date(2027, 0, 11, 3, 0), tz);
  assert.equal(madrugada.ini.getTime(), t.ini.getTime());
});

test('equipe do turno: rodízio a partir de CONFERENCIA.equipes.inicio', () => {
  const { g } = cenario();
  assert.equal(g.cfTurno_(AGORA, tz).equipe, '');
  g.CONFERENCIA.equipes = { inicio: '2027-01-10', nomes: ['Equipe A', 'Equipe B', 'Equipe C', 'Equipe D'] };
  const em = (d, h) => g.cfTurno_(new Date(2027, 0, d, h, 0), tz).equipe;
  assert.equal(em(10, 8), 'Equipe A');
  assert.equal(em(10, 20), 'Equipe B');
  assert.equal(em(11, 8), 'Equipe C');
  assert.equal(em(11, 20), 'Equipe D');
  assert.equal(em(12, 8), 'Equipe A');
  assert.equal(em(9, 8), 'Equipe C');
  assert.match(g.cfTurno_(AGORA, tz).nome, / · Equipe B$/);
});

test('escala: folguista cobre o fixo de folga e a noite herda a placa do dia', () => {
  const { g, ss } = cenario();
  const e = g.cfLerEscala_(ss, ['2027-01-10']);
  assert.equal(e.vagas, 5);
  const dia10 = [...e.porDia['2027-01-10']].map((x) => `${x.nome}|${x.placas.join('+')}|${x.hora}|${x.tipo}`).sort();
  assert.deepEqual(dia10, [
    'ANA PEREIRA SOUZA|ABC1D23|07:00|fixo',
    'DIEGO MARTINS|ABC1D23|19:00|fixo',
    'ELIAS FERREIRA NUNES|BRA2E19|19:00|fixo',
    'MARCOS ALVES TEIXEIRA|BRA2E19|07:00|folguista'
  ]);
});

test('motoristas faltando: quem já tem linha não aparece, nome aproximado casa com a aba Listas', () => {
  const c = cenario();
  const lc = c.g.cfLerControle_(c.ss, tz);
  const f = c.g.cfMotoristasFaltando_(c.ss, lc, AGORA, tz);
  const r = [...f].map((m) => `${m.opcoes[0]}|${m.placas[0]}|${m.hora}|${m.anterior ? 'anterior' : 'atual'}`);
  assert.deepEqual(r, [
    'MARCOS ALVES TEIXEIRA|BRA2E19|07:00|anterior',
    'DIEGO MARTINS ALVES|ABC1D23|19:00|atual',
    'ELIAS FERREIRA NUNES|BRA2E19|19:00|atual'
  ]);
  assert.match(f[0].aviso, /folguista no lugar de BRUNO COSTA LIMA/);
  assert.match(f[0].aviso, /não está na aba Listas/);
  assert.equal(f[0].semLista, true);
});

test('sem escala: avisa para ligar a escala e não inventa motorista', () => {
  const c = cenario({ escalaAqui: false });
  const lc = c.g.cfLerControle_(c.ss, tz);
  assert.throws(() => c.g.cfMotoristasFaltando_(c.ss, lc, AGORA, tz), /escala dos motoristas não está ligada/);
});

test('Conferir agora: monta a aba com viagens para lançar, repetidos e CTe faltando', () => {
  const c = cenario();
  c.g.conferirTurnoAgora();
  const aba = c.ss.getSheetByName('Conferência do Turno');
  assert.ok(aba);
  const linhas = aba.d.slice(5).filter((r) => r && r[4]);
  const faltas = linhas.map((r) => r[4]);
  assert.equal(faltas.filter((t) => /^Viagem para lançar/.test(t)).length, 3);
  assert.equal(faltas.filter((t) => /^Repetido: GUIA CEM REPETIDA/.test(t)).length, 2);
  assert.ok(faltas.some((t) => /^Falta CTe \(HORTO BOA VISTA\)/.test(t)));
  assert.match(aba.d[2][0], /^6 pendência\(s\): 3 viagem\(ns\) para lançar · 2 repetido\(s\) · 1 sem CTe/);
  assert.ok(linhas.some((r) => /^Ir para /.test(r[6])));
  assert.match(c.ui.mensagens.pop(), /3 viagem\(ns\) de motorista escalado ainda sem lançamento/);
});

test('CTe só é cobrado nos hortos de CONFERENCIA.cteOrigens quando a lista não está vazia', () => {
  const c = cenario();
  c.g.CONFERENCIA.cteOrigens = ['HORTO SERRA AZUL'];
  const lc = c.g.cfLerControle_(c.ss, tz);
  const p = c.g.cfPendenciasControle_(lc, AGORA, tz, '2027-01-07', '2027-01-10');
  assert.equal(p.filter((x) => x.tipo === 'CTe').length, 0);
});

test('Lançar motoristas que faltam: cria linhas no fim do Controle e não lança duas vezes', () => {
  const c = cenario();
  c.g.abrirLancarMotoristas();
  assert.match(c.ui.dialogo.html, /DIEGO MARTINS ALVES/);
  const lc = c.g.cfLerControle_(c.ss, tz);
  const f = c.g.cfMotoristasFaltando_(c.ss, lc, AGORA, tz);
  const esc = f.filter((m) => !m.semLista).map((m) => ({ id: m.id, mot: m.opcoes[0], placa: m.placas[0] }));
  const msg = c.g.lancarMotoristasFaltando(esc);
  assert.match(msg, /^2 linha\(s\) criada\(s\)/);
  const novas = c.ctrl.linhas().slice(-2);
  assert.deepEqual(novas.map((r) => [r[1], r[2], r[3], r[5]]), [
    ['DIEGO MARTINS ALVES', '1ª', 'ABC1D23', '19:00'],
    ['ELIAS FERREIRA NUNES', '1ª', 'BRA2E19', '19:00']
  ]);
  assert.match(c.g.lancarMotoristasFaltando(esc), /Nenhuma linha criada\. Não lançados: .*já foi lançado/);
});

test('Ligar a planilha da escala: guarda o ID e lê a aba Escala da outra planilha', () => {
  const outra = new Planilha('America/Sao_Paulo', 'ESCALA EXEMPLO');
  outra.criarAba('Escala', escala({}), 50);
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
  const c = cenario({ escalaAqui: false, outras: { [id]: outra } });
  c.ui.responder('https://docs.google.com/spreadsheets/d/' + id + '/edit#gid=0');
  c.g.configurarEscala();
  assert.equal(c.g.__propriedades.CONF_ESCALA_ID, id);
  assert.match(c.ui.mensagens.pop(), /Escala ligada/);
  const lc = c.g.cfLerControle_(c.ss, tz);
  assert.equal(c.g.cfMotoristasFaltando_(c.ss, lc, AGORA, tz).length, 3);
});

test('menu: Conferência do turno aparece e some com modulos.conferencia = false', () => {
  const c = cenario();
  c.g.onOpen();
  assert.ok(c.ui.menu.itens.some(([, f]) => f === 'conferirTurnoAgora'));
  c.g.CONFIG.modulos.conferencia = false;
  c.g.onOpen();
  assert.ok(!c.ui.menu.itens.some(([, f]) => f === 'conferirTurnoAgora'));
});
