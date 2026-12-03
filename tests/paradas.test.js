'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar } = require('./helpers/cenario');
const { Planilha } = require('./helpers/planilha-falsa');

const PAINEL = 'Frota Parada';
const HIST = 'Histórico de Paradas';
const CAB = 8;   // linha do cabeçalho da tabela (em cima fica o painel)
const caminhoes = (c) => c.painel.d.slice(CAB).filter((r) => r && r[1]);

function configurado(opcoes) {
  const c = montar(opcoes);
  c.g.configurarParadas();
  c.painel = c.ss.getSheetByName(PAINEL);
  c.hist = c.ss.getSheetByName(HIST);
  c.listas = c.ss.getSheetByName('Listas');
  return c;
}

/** Simula alguém escolhendo o status na linha (1-based) do painel. */
function escolher(c, linha, status, quando) {
  c.painel.d[linha - 1][2] = status;
  return c.g.aplicarStatus_(c.ss, c.painel, linha, linha, quando || new Date(2027, 0, 10, 8, 0));
}

const linhaDa = (c, placa) => c.painel.d.findIndex((r) => r && r[1] === placa) + 1;

test('tabela de status: SIM conta como parada, NÃO não conta, sem acento tanto faz', () => {
  const { g } = montar();
  const t = g.tabelaStatus_([['DISPONÍVEL', 'NÃO'], ['Manutenção', 'sim'], ['', ''], ['EM VIAGEM', 'NAO']]);
  assert.equal(t.MANUTENCAO.parada, true);
  assert.equal(t.MANUTENCAO.nome, 'Manutenção');
  assert.equal(t.DISPONIVEL.parada, false);
  assert.equal(t['EM VIAGEM'].parada, false);
  assert.equal(Object.keys(t).length, 3);
});

test('transições: abre, troca de tipo, encerra, repete e status desconhecido', () => {
  const { g } = montar();
  const t = g.tabelaStatus_([['DISPONÍVEL', 'NÃO'], ['MANUTENÇÃO', 'SIM'], ['SEM NOTA', 'SIM'], ['EM VIAGEM', 'NÃO']]);
  assert.deepEqual({ ...g.transicaoParada_('', 'MANUTENÇÃO', t) }, { fechar: false, abrir: true, desconhecido: false, nome: 'MANUTENÇÃO' });
  const troca = g.transicaoParada_('MANUTENÇÃO', 'SEM NOTA', t);
  assert.ok(troca.fechar && troca.abrir);
  const fim = g.transicaoParada_('SEM NOTA', 'DISPONÍVEL', t);
  assert.ok(fim.fechar && !fim.abrir);
  const igual = g.transicaoParada_('MANUTENCAO', 'MANUTENÇÃO', t);
  assert.ok(!igual.fechar && !igual.abrir);
  const nada = g.transicaoParada_('', 'EM VIAGEM', t);
  assert.ok(!nada.fechar && !nada.abrir);
  const novo = g.transicaoParada_('', 'BORRACHARIA', t);
  assert.ok(novo.desconhecido && !novo.abrir);
  const apagou = g.transicaoParada_('MANUTENÇÃO', '', t);
  assert.ok(apagou.fechar && !apagou.abrir && !apagou.desconhecido);
});

test('status da tabela padrão que conta como parada (SEM MOTORISTA) abre a parada', () => {
  const c = configurado();
  const l = linhaDa(c, 'ABC1D23');
  const r = escolher(c, l, 'SEM MOTORISTA');
  assert.equal(r.abertas, 1);
  assert.equal(c.painel.d[l - 1][8], 'SEM MOTORISTA');
});

test('opção nova cadastrada na aba Listas funciona sem mexer no código', () => {
  const c = configurado();
  const i = c.listas.d.findIndex((r, k) => k > 0 && (!r || !r[7]));
  c.listas.d[i] = c.listas.d[i] || [];
  c.listas.d[i][7] = 'BORRACHARIA';
  c.listas.d[i][8] = 'SIM';
  const l = linhaDa(c, 'BRA2E19');
  assert.equal(escolher(c, l, 'BORRACHARIA').abertas, 1);
});

test('configurar cria as abas, a tabela de status e coloca as placas (sem o PÁTIO)', () => {
  const c = configurado();
  assert.ok(c.painel && c.hist);
  assert.equal(c.listas.d[0][7], 'Status da frota');
  assert.equal(c.listas.d[3][7], 'MANUTENÇÃO');
  assert.equal(c.painel.d[CAB - 1][1], 'Placa');
  const placas = caminhoes(c).map((r) => r[1]);
  assert.deepEqual(placas, ['ABC1D23', 'BRA2E19', 'QWE3R45', 'RTY4U56', 'ZXC5V67', 'KLM6N78']);
  assert.ok(String(c.painel.formulas['9,6']).includes('NOW()'));
  assert.equal(c.ss.recalculo, 'MINUTE');
  c.g.configurarParadas();   // de novo: não duplica placas nem apaga a tabela
  assert.equal(caminhoes(c).length, 6);
  assert.equal(c.listas.d[3][7], 'MANUTENÇÃO');
});

test('configurar não passa por cima de outra coisa nas colunas H e I da Listas', () => {
  const c = montar();
  c.ss.getSheetByName('Listas').d[0][7] = 'Folguistas';
  c.g.configurarParadas();
  assert.ok(c.ui.mensagens.some((m) => m.includes('já têm outra coisa')));
  assert.equal(c.ss.getSheetByName('Listas').d[0][7], 'Folguistas');
});

test('ciclo completo: manutenção -> sem nota -> disponível gera 2 paradas no histórico', () => {
  const c = configurado();
  const l = linhaDa(c, 'QWE3R45');
  c.painel.d[l - 1][0] = '832';
  escolher(c, l, 'MANUTENÇÃO', new Date(2027, 0, 10, 8, 0));
  c.painel.d[l - 1][6] = 'TROCA DE PNEU';
  escolher(c, l, 'SEM NOTA', new Date(2027, 0, 10, 11, 30));
  escolher(c, l, 'DISPONÍVEL', new Date(2027, 0, 10, 14, 0));

  const h = c.hist.linhas();
  assert.equal(h.length, 2);
  assert.deepEqual(h.map((r) => r[0]), ['OCO-001', 'OCO-002']);
  assert.equal(h[0][4], 'MANUTENÇÃO');
  assert.equal(h[0][5], 'TROCA DE PNEU');
  assert.equal(h[0][2], '832');
  assert.equal(Math.round(h[0][8] * 24 * 60), 210);            // 3h30
  assert.equal(h[0][10], 875);                                   // 3,5 h × R$ 250
  assert.equal(h[1][4], 'SEM NOTA');
  assert.equal(h[1][5], 'Usuário deixou em branco');             // motivo da manutenção não passa para a próxima parada
  assert.equal(Math.round(h[1][8] * 24 * 60), 150);
  const linha = c.painel.d[l - 1];
  assert.equal(linha[8], '');                                    // nenhuma parada aberta
  assert.equal(linha[4].getHours(), 14);                         // fim gravado
});

test('escolher de novo o mesmo status não reinicia o tempo', () => {
  const c = configurado();
  const l = linhaDa(c, 'RTY4U56');
  escolher(c, l, 'MANUTENÇÃO', new Date(2027, 0, 10, 8, 0));
  escolher(c, l, 'MANUTENÇÃO', new Date(2027, 0, 10, 9, 0));
  assert.equal(c.painel.d[l - 1][3].getHours(), 8);
  assert.equal(c.hist.linhas().length, 0);
});

test('várias linhas de uma vez (colar ou arrastar) funcionam', () => {
  const c = configurado();
  const l1 = linhaDa(c, 'ABC1D23');
  c.painel.d[l1 - 1][2] = 'MANUTENÇÃO';
  c.painel.d[l1][2] = 'SEM NOTA';
  c.painel.d[l1 + 1][2] = 'EM VIAGEM';
  const r = c.g.aplicarStatus_(c.ss, c.painel, l1, l1 + 2, new Date(2027, 0, 10, 8, 0));
  assert.equal(r.abertas, 2);
});

test('o ID continua do maior número, mesmo com linhas fora de ordem', () => {
  const { g } = montar();
  const prox = g.proximoIdParada_(['OCO-01', 'OCO-071', 'OCO-022', '', 'X'], 'OCO-');
  assert.equal(prox(), 'OCO-072');
  assert.equal(prox(), 'OCO-073');
});

test('fórmula com vírgula vira ponto e vírgula sem mexer no texto entre aspas', () => {
  const { g } = montar();
  assert.equal(g.virgulaParaPontoVirgula_('=IF(A1="a,b",1,2)'), '=IF(A1="a,b";1;2)');
});

test('cadastrar placa também coloca no painel', () => {
  const c = configurado();
  c.ui.responder('NOV4A12');
  c.g.cadastrarPlaca();
  assert.ok(linhaDa(c, 'NOV4A12') > 0);
});

test('menu tem o submenu Frota parada com funções públicas', () => {
  const { g, ui } = montar();
  g.onOpen();
  ['configurarParadas', 'atualizarCaminhoesParados', 'cadastrarStatusFrota'].forEach((f) => {
    assert.ok(ui.menu.itens.some(([, fn]) => fn === f), f);
    assert.equal(typeof g[f], 'function');
  });
});

test('onEdit na aba Frota Parada chama o módulo', () => {
  const c = configurado();
  const l = linhaDa(c, 'ZXC5V67');
  c.painel.d[l - 1][2] = 'MANUTENÇÃO';
  c.g.onEdit({ range: c.painel.getRange(l, 3), value: 'MANUTENÇÃO' });
  assert.equal(c.painel.d[l - 1][8], 'MANUTENÇÃO');
  assert.ok(c.ss.avisos.some((a) => a.includes('início da parada')));
});

/** Duas paradas encerradas em janeiro e uma em fevereiro. */
function comParadas() {
  const c = configurado();
  const l1 = linhaDa(c, 'ABC1D23'), l2 = linhaDa(c, 'BRA2E19');
  escolher(c, l1, 'MANUTENÇÃO', new Date(2027, 0, 10, 8, 0));
  c.painel.d[l1 - 1][6] = 'FREIO';
  escolher(c, l1, 'DISPONÍVEL', new Date(2027, 0, 10, 18, 0));   // 10 h
  escolher(c, l2, 'SEM NOTA', new Date(2027, 0, 31, 20, 0));
  escolher(c, l2, 'DISPONÍVEL', new Date(2027, 0, 31, 23, 0));   // 3 h
  escolher(c, l1, 'SEM NOTA', new Date(2027, 1, 2, 8, 0));
  escolher(c, l1, 'DISPONÍVEL', new Date(2027, 1, 2, 10, 0));    // fevereiro
  return c;
}

test('arquivar o mês das paradas: separa, oculta e grava o total em "Paradas por mês"', () => {
  const c = comParadas();
  const arq = c.g.arquivarParadasDoMes_(c.ss, '2027-01');
  assert.equal(arq.getName(), 'Arq. JAN-2027 Paradas');
  assert.equal(arq.linhas().length, 2);
  assert.equal(c.hist.linhas().length, 1);                        // só fevereiro ficou
  const pm = c.ss.getSheetByName('Paradas por mês').linhas();
  assert.equal(pm.length, 1);
  assert.equal(pm[0][0], 'JAN-2027');
  assert.equal(pm[0][1], 2);
  assert.equal(Math.round(pm[0][2] * 24), 13);                     // 10 h + 3 h
  assert.equal(pm[0][3], 13 * 250);
  assert.equal(pm[0][4], 'ABC1D23 (10 h)');
  assert.ok(pm[0][5].includes('MANUTENÇÃO: 10 h') && pm[0][5].includes('SEM NOTA: 3 h'));
  assert.equal(c.g.arquivarParadasDoMes_(c.ss, '2027-01'), null); // de novo: nada para mover
  assert.equal(c.ss.getSheetByName('Paradas por mês').linhas().length, 1);
});

test('menu: arquivar paradas de meses anteriores deixa só o mês atual', () => {
  const c = configurado();
  const l = linhaDa(c, 'ABC1D23');
  const hoje = new Date(), mesPassado = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 15, 8, 0);
  escolher(c, l, 'MANUTENÇÃO', mesPassado);
  escolher(c, l, 'DISPONÍVEL', new Date(mesPassado.getTime() + 3600e3));
  escolher(c, l, 'SEM NOTA', new Date(hoje.getTime() - 7200e3));
  escolher(c, l, 'DISPONÍVEL', hoje);
  c.ui.responder('YES');
  c.g.arquivarParadasAntigas();
  assert.equal(c.hist.linhas().length, 1);
  const arq = c.ss.abas.find((a) => /^Arq\. .* Paradas$/.test(a.nome));
  assert.ok(arq && arq.oculta);
});

test('Fechar mês também fecha as paradas do mês', () => {
  const c = comParadas();
  c.ctrl.d.splice(1);                                               // controle só com janeiro de exemplo
  c.ctrl.d.push(['', 'X']);
  c.ctrl.d[1] = [new Date(2027, 0, 5), 'ANA PEREIRA SOUZA', '1ª', 'ABC1D23', 'HORTO BOA VISTA'];
  c.ui.responder('janeiro');
  c.g.fecharMes();
  const arq = c.ss.getSheetByName('Arq. JAN-2027 Paradas');
  assert.ok(arq && arq.oculta);
  assert.equal(arq.linhas().length, 2);
  assert.equal(c.ss.getSheetByName('Paradas por mês').linhas()[0][0], 'JAN-2027');
});

test('corrigir Início/Fim no Histórico recalcula tempo e custo; na Frota Parada o início corrigido vale ao encerrar', () => {
  const c = configurado();
  const l = linhaDa(c, 'ABC1D23');
  escolher(c, l, 'MANUTENÇÃO', new Date(2027, 0, 10, 8, 0));
  c.painel.d[l - 1][3] = new Date(2027, 0, 10, 6, 0);              // corrigiu o início na Frota Parada
  escolher(c, l, 'DISPONÍVEL', new Date(2027, 0, 10, 10, 0));
  const h = c.hist.linhas()[0];
  assert.equal(Math.round(h[8] * 24), 4);                           // 06:00 -> 10:00
  const lh = c.hist.d.findIndex((r) => r && r[0] === h[0]) + 1;
  c.hist.d[lh - 1][7] = new Date(2027, 0, 10, 12, 0);               // corrigiu o fim no histórico
  c.g.onEdit({ range: c.hist.getRange(lh, 8), value: 'x' });
  assert.equal(Math.round(c.hist.d[lh - 1][8] * 24), 6);
  assert.equal(c.hist.d[lh - 1][10], 6 * 250);
  c.hist.d[lh - 1][6] = new Date(2027, 0, 10, 13, 0);               // início depois do fim: avisa
  c.g.onEdit({ range: c.hist.getRange(lh, 7), value: 'x' });
  assert.equal(c.hist.d[lh - 1][8], '');
  assert.ok(c.ss.avisos.at(-1).includes('Fim antes do início'));
});
