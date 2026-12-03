// Roda o script de verdade (com a planilha simulada dos testes) sobre os dados de exemplo
// e grava o Status e a Prod. Individual que a planilha modelo vai mostrar.
// Uso: node tools/modelo/calcular.js entrada.json saida.json
'use strict';
const fs = require('fs');
const { Planilha, carregarScript } = require('../../tests/helpers/planilha-falsa');

const [, , entrada, saida] = process.argv;
const D = JSON.parse(fs.readFileSync(entrada, 'utf8'));
const data = (s) => (s ? new Date(s + 'T00:00:00') : '');
const hora = (s) => { if (!s) return ''; const [h, m] = s.split(':').map(Number); return new Date(1899, 11, 30, h, m); };

const ss = new Planilha();
ss.criarAba('Controle de Tráfego', [D.cabControle].concat(D.controle.map((l) =>
  [data(l[0]), l[1], l[2], l[3], l[4], hora(l[5]), hora(l[6]), l[7], l[8], l[9], l[10], '', '', '', '', '', '', '', ''])), 4000);
ss.criarAba('Prod. Individual', [D.cabIndividual], 3000);
const n = Math.max(...Object.values(D.listas).map((x) => x.length));
const L = [['Motoristas (ativos)', 'Placas (cavalos)', 'Origem (horto) / opções', 'Ex-motoristas (só histórico)']];
for (let i = 0; i < n; i++) L.push([D.listas.motoristas[i] || '', D.listas.placas[i] || '', D.listas.origens[i] || '', D.listas.ex[i] || '']);
ss.criarAba('Listas', L, 300);
ss.criarAba('Log', [['Data/hora', 'Aba', 'Célula', 'Valor anterior', 'Valor novo', 'Observação']], 1000);

const g = carregarScript(ss);
g.sincronizarSemLock_();
const iso = (d) => (Object.prototype.toString.call(d) === '[object Date]' ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : d);
const out = {
  status: ss.getSheetByName('Controle de Tráfego').linhas().map((r) => r[13]),
  individual: ss.getSheetByName('Prod. Individual').linhas().map((r) => [iso(r[0]), r[1], r[2], r[3], r[4], r[5], r[6], r[7]])
};
fs.writeFileSync(saida, JSON.stringify(out, null, 1));
console.log(`${out.status.length} lançamentos, ${out.individual.length} dias de motorista`);
