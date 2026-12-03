'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar, lanc } = require('./helpers/cenario');
const { cuboTexto, cuboConvertido } = require('./fixtures/cubo-sgf');

const ehData = (v) => Object.prototype.toString.call(v) === '[object Date]';
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function importar(cubo) {
  const c = montar();
  c.sync();
  c.ss.criarAba('Importação SGF', cubo, 1000);
  c.res = c.g.executarImportacaoSgf_();
  c.porGuia = {};
  c.ctrl.linhas().forEach((l) => { if (l[8]) c.porGuia[l[8]] = l; });
  return c;
}

for (const [nome, cubo] of [['texto do .xls', cuboTexto], ['valores convertidos pelo Google', cuboConvertido]]) {
  test(`importa o cubo do SGF (${nome})`, () => {
    const { res, porGuia, ss } = importar(cubo());
    assert.equal(res.ok, true);
    assert.equal(res.lidas, 5);            // subtotal ignorado
    assert.equal(res.preenchidas, 4);      // 500101..500104 (a 500105 não está no arquivo)
    const l = porGuia['500101'];
    assert.ok(ehData(l[14]) && ehData(l[15]));
    assert.equal(hm(l[14]), '10:05');      // início = chegada na balança
    assert.equal(hm(l[15]), '10:52');      // fim = saída do pátio
    assert.equal(l[16], 38.77);
    assert.equal(l[17], 46.37);
    assert.equal(l[18], 410.5);            // densidade do SGF
    assert.equal(porGuia['500102'][16], 38.91, 'peso em kg vira toneladas');
    assert.equal(porGuia['500102'][18], 410.5, 'densidade repetida para as linhas do grupo');
    assert.equal(porGuia['500103'][15].getDate(), 5, 'descarga que vira a meia-noite');
    assert.equal(porGuia['500104'][18], 495.2, 'novo grupo, nova densidade');
    assert.equal(ss.getSheetByName('Importação SGF').linhas().length, 0, 'aba de importação limpa');
  });
}

test('avisos da importação: placa, talhão, guias sem par', () => {
  const { res, porGuia } = importar(cuboTexto());
  assert.deepEqual(JSON.parse(JSON.stringify(res.placaDiferente.map((p) => [p.guia, p.controle, p.sgf]))), [['500103', 'BRA2E19', 'KLM6N78']]);
  assert.deepEqual(JSON.parse(JSON.stringify(res.talhaoDiferente.map((p) => [p.guia, p.controle, p.sgf]))), [['500102', '012A', '013B']]);
  assert.equal(porGuia['500104'][9], '021C', 'talhão vazio preenchido pelo SGF');
  assert.equal(porGuia['500101'][9], '012A', 'talhão igual continua');
  assert.deepEqual([...res.naoAchadas.map((p) => p.guia)], ['500105']);
  assert.deepEqual([...res.foraDoControle], ['500199']);
});

test('placas equivalentes da configuração não geram aviso', () => {
  const c = montar();
  c.g.CONFIG.placasEquivalentes = { KLM6N78: 'BRA2E19' };
  c.sync();
  c.ss.criarAba('Importação SGF', cuboTexto(), 1000);
  assert.equal(c.g.executarImportacaoSgf_().placaDiferente.length, 0);
});

test('importar de novo não muda nada e não apaga o que foi digitado', () => {
  const c = importar(cuboTexto());
  const antes = JSON.stringify(c.ctrl.linhas());
  c.ss.getSheetByName('Importação SGF').d = cuboTexto();
  c.g.executarImportacaoSgf_();
  c.sync();
  assert.equal(JSON.stringify(c.ctrl.linhas()), antes);
});

test('arquivo que não é o cubo é recusado com aviso', () => {
  const c = montar();
  c.ss.criarAba('Importação SGF', [['Placa', 'Peso'], ['ABC1D23', '10']], 1000);
  const r = c.g.executarImportacaoSgf_();
  assert.equal(r.ok, false);
  assert.match(r.erro, /Guia CEM/);
});

test('Guia CEM repetida no Controle aparece no Status', () => {
  const c = montar({ lancamentos: [
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', guia: '500101' }),
    lanc({ data: '2027-01-04', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'HORTO BOA VISTA', guia: '500.101' })
  ] });
  c.sync();
  c.ctrl.linhas().forEach((l) => assert.match(l[13], /GUIA CEM REPETIDA/));
});
