'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, hora } = require('./helpers/cenario');

// Cadastro no mesmo formato da planilha (Bloco, Placa, Observação, Turno, Horário, Motorista fixo, Folguista do bloco, Situação, Chave)
const CAB_CAD = ['Bloco', 'Placa', 'Observação', 'Turno', 'Horário', 'Motorista fixo', 'Folguista do bloco (mesmo turno)', 'Situação / observação', 'Chave (auto)'];
function cadastro() {
  return [CAB_CAD,
    [1, 'ABC1D23', '', 'DIA', hora('06:00'), 'ANA PEREIRA SOUZA', 'FABIO GOMES DIAS', '', 'ABC1D23|DIA'],
    [1, 'ABC1D23', '', 'NOITE', hora('18:00'), 'DIEGO MARTINS ALVES', 'VAGO', '', 'ABC1D23|NOITE'],
    [1, 'BRA2E19', '', 'DIA', hora('06:30'), 'BRUNO COSTA LIMA', 'FABIO GOMES DIAS', '', 'BRA2E19|DIA'],
    [1, 'BRA2E19', '', 'NOITE', hora('18:30'), 'ELIAS FERREIRA NUNES', 'SEM FOLGUISTA', '', 'BRA2E19|NOITE'],
    [2, 'QWE3R45', '', 'DIA', hora('07:00'), 'CARLOS EDUARDO ROCHA', '', '', 'QWE3R45|DIA']];
}

function preparado() {
  const c = montar({ lancamentos: [] });
  c.ss.criarAba('Cadastro', cadastro());
  c.g.configurarParadas();
  c.painel = c.ss.getSheetByName('Frota Parada');
  return c;
}

/** Simula alguém digitando na célula (linha, coluna) do Controle. */
function digitar(c, linha, col, valor) {
  const r = c.ctrl.d[linha - 1] || (c.ctrl.d[linha - 1] = []);
  const antes = r[col - 1];
  r[col - 1] = valor;
  c.g.onEdit({ range: c.ctrl.getRange(linha, col), value: valor, oldValue: antes === '' ? undefined : antes });
}
const hh = (v) => (v instanceof Date ? `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}` : v);

test('lê o Cadastro pelo cabeçalho e ignora VAGO / SEM FOLGUISTA', () => {
  const { g } = montar();
  const cad = g.lerCadastroFrota_(cadastro());
  assert.equal(cad.length, 5);
  assert.equal(cad[1].folguista, '');
  assert.equal(cad[3].folguista, '');
  assert.equal(g.vagasDoMotorista_(cad, 'fabio gomes dias').tipo, 'folguista');
  assert.equal(g.vagasDoMotorista_(cad, 'Ana Pereira Souza').vagas[0].placa, 'ABC1D23');
});

test('motorista fixo: placa e início da jornada vêm sozinhos', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[1][3], 'ABC1D23');
  assert.equal(hh(c.ctrl.d[1][5]), '06:00');
  assert.ok(String(c.ctrl.d[1][13]).length > 0);   // o Status continua sendo calculado
});

test('o que a pessoa digitou à mão não é trocado', () => {
  const c = preparado();
  c.ctrl.d[1] = ['', '', '', 'ZXC5V67', '', hora('09:15')];
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[1][3], 'ZXC5V67');
  assert.equal(hh(c.ctrl.d[1][5]), '09:15');
});

test('alterar a placa ou o horário depois do automático é aceito', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 2, 6, hora('05:40'));               // chegou mais cedo
  assert.equal(hh(c.ctrl.d[1][5]), '05:40');
  digitar(c, 2, 4, 'RTY4U56');                    // rodou em outro caminhão
  assert.equal(c.ctrl.d[1][3], 'RTY4U56');
  assert.equal(hh(c.ctrl.d[1][5]), '05:40');      // horário digitado continua
});

test('trocar o motorista troca só o que era automático', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 2, 2, 'BRUNO COSTA LIMA');
  assert.equal(c.ctrl.d[1][3], 'BRA2E19');
  assert.equal(hh(c.ctrl.d[1][5]), '06:30');
  digitar(c, 2, 6, hora('07:10'));                 // corrigido à mão
  digitar(c, 2, 2, 'CARLOS EDUARDO ROCHA');
  assert.equal(c.ctrl.d[1][3], 'QWE3R45');
  assert.equal(hh(c.ctrl.d[1][5]), '07:10');       // o horário digitado ficou
});

test('folguista de mais de um caminhão: avisa as opções e o horário vem quando escolhe a placa', () => {
  const c = preparado();
  digitar(c, 2, 2, 'FABIO GOMES DIAS');
  assert.equal(c.ctrl.d[1][3] || '', '');
  assert.ok(c.ss.avisos.some((a) => a.includes('folguista') && a.includes('ABC1D23 06:00') && a.includes('BRA2E19 06:30')));
  digitar(c, 2, 4, 'BRA2E19');
  assert.equal(hh(c.ctrl.d[1][5]), '06:30');
  digitar(c, 2, 4, 'ABC1D23');                     // trocou de caminhão: o horário automático acompanha
  assert.equal(hh(c.ctrl.d[1][5]), '06:00');
});

test('motorista fora do Cadastro: não preenche nada e não dá erro', () => {
  const c = preparado();
  digitar(c, 2, 2, 'FULANO DE TAL');
  assert.equal(c.ctrl.d[1][3] || '', '');
  assert.ok(!c.ss.getSheetByName('Log').d.some((r) => r && r[1] === '(erro)'));
});

test('sem aba Cadastro: segue funcionando como antes', () => {
  const c = montar({ lancamentos: [] });
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[1][3] || '', '');
});

test('Status da placa no Controle vai para a Frota Parada (abre e encerra a parada)', () => {
  const c = preparado();
  assert.equal(c.ctrl.d[0][11], 'Status da placa (vai para a Frota Parada)');
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  c.ctrl.d[1][12] = 'VAZAMENTO DE AR';
  digitar(c, 2, 12, 'MANUTENÇÃO');
  const linha = c.painel.d.find((r) => r && r[1] === 'ABC1D23');
  assert.equal(linha[2], 'MANUTENÇÃO');
  assert.equal(linha[8], 'MANUTENÇÃO');
  assert.equal(linha[6], 'VAZAMENTO DE AR');       // o Motivo do status (coluna M) vira o motivo
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 3, 12, 'DISPONÍVEL');
  const h = c.ss.getSheetByName('Histórico de Paradas').linhas();
  assert.equal(h.length, 1);
  assert.equal(h[0][3], 'ABC1D23');
  assert.equal(h[0][5], 'VAZAMENTO DE AR');
});

test('Status da placa sem placa: avisa e não mexe na frota', () => {
  const c = preparado();
  digitar(c, 2, 12, 'MANUTENÇÃO');
  assert.ok(c.ss.avisos.some((a) => a.includes('escolha a placa antes')));
  assert.ok(!c.painel.d.slice(8).some((r) => r && r[8]));
});

test('placa que não estava no painel entra sozinha', () => {
  const c = preparado();
  c.ctrl.d[1] = ['', 'X', '', 'NOV4A12'];
  digitar(c, 2, 12, 'SEM NOTA');
  const linha = c.painel.d.find((r) => r && r[1] === 'NOV4A12');
  assert.ok(linha && linha[8] === 'SEM NOTA');
});

test('placa colocada traz o status atual dela na coluna L, sem mexer na frota', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[1][11], 'DISPONÍVEL');
  digitar(c, 2, 12, 'MANUTENÇÃO');                         // a pessoa escolheu: vai para a frota
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');                   // linha nova com a mesma placa
  assert.equal(c.ctrl.d[2][11], 'MANUTENÇÃO');             // vem o status atual
  assert.ok(c.ss.avisos.at(-1).includes('ABC1D23 está em MANUTENÇÃO'));
  const linha = c.painel.d.find((r) => r && r[1] === 'ABC1D23');
  assert.equal(linha[8], 'MANUTENÇÃO');                    // continua parada, sem reiniciar
  assert.equal(c.ss.getSheetByName('Histórico de Paradas').linhas().length, 0);
});

test('trocar a placa à mão troca o status mostrado; escolher o status depois manda para a frota', () => {
  const c = preparado();
  const bra = c.painel.d.findIndex((r) => r && r[1] === 'BRA2E19') + 1;
  c.painel.d[bra - 1][2] = 'SEM NOTA';
  c.g.aplicarStatus_(c.ss, c.painel, bra, bra, new Date());
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[1][11], 'DISPONÍVEL');
  digitar(c, 2, 4, 'BRA2E19');
  assert.equal(c.ctrl.d[1][11], 'SEM NOTA');
  digitar(c, 2, 12, 'DISPONÍVEL');
  assert.equal(c.painel.d[bra - 1][8], '');
  assert.equal(c.ss.getSheetByName('Histórico de Paradas').linhas().length, 1);
});

test('placa fora do painel ou PÁTIO deixa o status vazio', () => {
  const c = preparado();
  digitar(c, 2, 4, 'PÁTIO');
  assert.equal(c.ctrl.d[1][11] || '', '');
});

test('status sem motivo: grava "Usuário deixou em branco" no Controle, na frota e no histórico', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 2, 12, 'MANUTENÇÃO');
  assert.equal(c.ctrl.d[1][12], 'Usuário deixou em branco');
  const linha = () => c.painel.d.find((r) => r && r[1] === 'ABC1D23');
  assert.equal(linha()[6], 'Usuário deixou em branco');
  digitar(c, 2, 13, 'TROCA DE EMBREAGEM');                  // escreveu o motivo depois
  assert.equal(linha()[6], 'TROCA DE EMBREAGEM');
  digitar(c, 2, 13, '');                                    // apagou: volta o texto padrão
  assert.equal(c.ctrl.d[1][12], 'Usuário deixou em branco');
  assert.equal(linha()[6], 'Usuário deixou em branco');
  digitar(c, 2, 13, 'TROCA DE EMBREAGEM');
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');
  assert.equal(c.ctrl.d[2][11], 'MANUTENÇÃO');              // a linha nova traz status e motivo atuais
  assert.equal(c.ctrl.d[2][12], 'TROCA DE EMBREAGEM');
  digitar(c, 3, 12, 'DISPONÍVEL');
  const h = c.ss.getSheetByName('Histórico de Paradas').linhas();
  assert.equal(h.at(-1)[5], 'TROCA DE EMBREAGEM');
});

test('parada encerrada sem motivo vai para o histórico como "Usuário deixou em branco"', () => {
  const c = preparado();
  const l = c.painel.d.findIndex((r) => r && r[1] === 'QWE3R45') + 1;
  c.painel.d[l - 1][2] = 'SEM NOTA';
  c.g.aplicarStatus_(c.ss, c.painel, l, l, new Date(2027, 0, 1, 8, 0));
  c.painel.d[l - 1][2] = 'DISPONÍVEL';
  c.g.aplicarStatus_(c.ss, c.painel, l, l, new Date(2027, 0, 1, 9, 0));
  assert.equal(c.ss.getSheetByName('Histórico de Paradas').linhas()[0][5], 'Usuário deixou em branco');
});

test('placa PÁTIO: o status vai para o caminhão do motorista no Cadastro', () => {
  const c = preparado();
  c.ctrl.d[1] = [new Date(2027, 0, 5), 'BRUNO COSTA LIMA', '1ª', 'PÁTIO'];
  digitar(c, 2, 12, 'SEM NOTA');
  const bra = c.painel.d.find((r) => r && r[1] === 'BRA2E19');
  assert.equal(bra[8], 'SEM NOTA');
  assert.ok(c.ss.avisos.at(-1).includes('caminhão de BRUNO COSTA LIMA pelo Cadastro'));
});

test('placa PÁTIO com a placa escrita no motivo: usa a do motivo', () => {
  const c = preparado();
  c.ctrl.d[1] = [new Date(2027, 0, 5), 'BRUNO COSTA LIMA', '1ª', 'PÁTIO'];
  c.ctrl.d[1][12] = 'QWE-3R45 em outra rota';
  digitar(c, 2, 12, 'MANUTENÇÃO');
  assert.equal(c.painel.d.find((r) => r && r[1] === 'QWE3R45')[8], 'MANUTENÇÃO');
  assert.equal(c.painel.d.find((r) => r && r[1] === 'BRA2E19')[8] || '', '');
});

test('placa PÁTIO de folguista com dois caminhões: avisa e não mexe', () => {
  const c = preparado();
  c.ctrl.d[1] = [new Date(2027, 0, 5), 'FABIO GOMES DIAS', '1ª', 'PÁTIO'];
  digitar(c, 2, 12, 'SEM NOTA');
  assert.ok(c.ss.avisos.at(-1).includes('folguista de ABC1D23 e BRA2E19'));
  assert.ok(!c.painel.d.slice(8).some((r) => r && r[8]));
});

test('menu reaplicar: linhas selecionadas vão para a frota; a mesma placa vale a última linha', () => {
  const c = preparado();
  c.ctrl.d[1] = [new Date(2027, 0, 5), 'ANA PEREIRA SOUZA', '1ª', 'ABC1D23'];
  c.ctrl.d[1][11] = 'MANUTENÇÃO';
  c.ctrl.d[2] = [new Date(2027, 0, 5), 'BRUNO COSTA LIMA', '1ª', 'PÁTIO'];
  c.ctrl.d[2][11] = 'SEM NOTA';
  c.ctrl.d[3] = [new Date(2027, 0, 6), 'ANA PEREIRA SOUZA', '1ª', 'ABC1D23'];
  c.ctrl.d[3][11] = 'DISPONÍVEL';
  c.ss.ativa = c.ctrl;
  c.ss.faixaAtiva = c.ctrl.getRange(2, 1, 3, 5);
  c.g.reaplicarStatusSelecionado();
  assert.equal(c.painel.d.find((r) => r && r[1] === 'ABC1D23')[8] || '', '');     // ficou DISPONÍVEL (última linha)
  assert.equal(c.painel.d.find((r) => r && r[1] === 'BRA2E19')[8], 'SEM NOTA');
  assert.equal(c.ss.getSheetByName('Histórico de Paradas').linhas().length, 0);    // sem parada de 0 minuto
  c.g.onOpen();
  assert.ok(c.ui.menu.itens.some(([, f]) => f === 'reaplicarStatusSelecionado'));
});

test('Frota Parada -> Controle: mudou na Frota, a última linha da placa no Controle acompanha', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');                    // linha antiga: ABC1D23
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');                    // última linha: ABC1D23
  c.ctrl.d[4] = [new Date(2027, 0, 5), 'BRUNO COSTA LIMA', '1ª', 'PÁTIO'];   // PÁTIO: caminhão dele é BRA2E19
  const l = c.painel.d.findIndex((r) => r && r[1] === 'ABC1D23') + 1;
  c.painel.d[l - 1][2] = 'MANUTENÇÃO';
  c.g.onEdit({ range: c.painel.getRange(l, 3), value: 'MANUTENÇÃO' });
  assert.equal(c.ctrl.d[2][11], 'MANUTENÇÃO');               // última linha
  assert.equal(c.ctrl.d[1][11], 'DISPONÍVEL');               // linha antiga fica como estava
  c.painel.d[l - 1][6] = 'FREIO TRAVADO';                    // motivo escrito na Frota Parada
  c.g.onEdit({ range: c.painel.getRange(l, 7), value: 'FREIO TRAVADO' });
  assert.equal(c.ctrl.d[2][12], 'FREIO TRAVADO');
  c.painel.d[l - 1][2] = 'DISPONÍVEL';
  c.g.onEdit({ range: c.painel.getRange(l, 3), value: 'DISPONÍVEL' });
  assert.equal(c.ctrl.d[2][11], 'DISPONÍVEL');
  assert.equal(c.ctrl.d[2][12], '');
  const b = c.painel.d.findIndex((r) => r && r[1] === 'BRA2E19') + 1;
  c.painel.d[b - 1][2] = 'SEM NOTA';
  c.g.onEdit({ range: c.painel.getRange(b, 3), value: 'SEM NOTA' });
  assert.equal(c.ctrl.d[4][11], 'SEM NOTA');                 // linha PÁTIO do motorista do BRA2E19
});

test('Controle numa linha antiga: a frota muda e a última linha da placa acompanha', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 2, 12, 'SEM NOTA');                             // mexeu na linha antiga
  assert.equal(c.painel.d.find((r) => r && r[1] === 'ABC1D23')[8], 'SEM NOTA');
  assert.equal(c.ctrl.d[2][11], 'SEM NOTA');
  assert.equal(c.ctrl.d[2][12], 'Usuário deixou em branco');
});

test('DISPONÍVEL (não conta como parada) não ganha "Usuário deixou em branco"', () => {
  const c = preparado();
  digitar(c, 2, 2, 'ANA PEREIRA SOUZA');
  digitar(c, 2, 12, 'MANUTENÇÃO');
  assert.equal(c.ctrl.d[1][12], 'Usuário deixou em branco');
  digitar(c, 3, 2, 'ANA PEREIRA SOUZA');
  c.ctrl.d[2][12] = '';
  digitar(c, 3, 12, 'DISPONÍVEL');
  assert.equal(c.ctrl.d[2][12] || '', '');
  digitar(c, 3, 12, 'EM VIAGEM');
  assert.equal(c.ctrl.d[2][12] || '', '');
});
