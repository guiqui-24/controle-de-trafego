'use strict';
// Simulação mínima do Google Planilhas (SpreadsheetApp e companhia) para rodar o script
// no Node. Cobre só o que o código usa. Os testes carregam os arquivos de src/ num contexto
// isolado com estas peças no lugar das do Google.
process.env.TZ = 'America/Sao_Paulo';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const vazio = (v) => v === '' || v === null || v === undefined;
const ehData = (v) => Object.prototype.toString.call(v) === '[object Date]';
const copiaValor = (v) => (ehData(v) ? new Date(v.getTime()) : v);

function colNum(letras) {
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

class Faixa {
  constructor(aba, r, c, nr, nc) { Object.assign(this, { aba, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const linha = this.aba.d[this.r - 1 + i] || [];
      const row = [];
      for (let j = 0; j < this.nc; j++) { const v = linha[this.c - 1 + j]; row.push(vazio(v) ? '' : copiaValor(v)); }
      out.push(row);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(v) {
    if (v.length !== this.nr || v.some((row) => row.length !== this.nc)) {
      throw new Error(`setValues: dimensões ${v.length}x${v[0] && v[0].length} diferentes da faixa ${this.nr}x${this.nc}`);
    }
    for (let i = 0; i < this.nr; i++) {
      const idx = this.r - 1 + i;
      this.aba.d[idx] = this.aba.d[idx] || [];
      for (let j = 0; j < this.nc; j++) this.aba.d[idx][this.c - 1 + j] = copiaValor(v[i][j]);
    }
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() {
    for (let i = 0; i < this.nr; i++) {
      const linha = this.aba.d[this.r - 1 + i];
      if (!linha) continue;
      for (let j = 0; j < this.nc; j++) linha[this.c - 1 + j] = '';
    }
    return this;
  }
  sort(col) {
    const rows = this.getValues();
    const k = col - this.c;
    rows.sort((a, b) => {
      if (vazio(a[k]) && vazio(b[k])) return 0;
      if (vazio(a[k])) return 1;
      if (vazio(b[k])) return -1;
      return String(a[k]).localeCompare(String(b[k]));
    });
    return this.setValues(rows);
  }
  setDataValidation(regra) { this.aba.validacoes.push({ r: this.r, c: this.c, nr: this.nr, regra }); return this; }
  setNumberFormat() { return this; }
  copyTo() { return this; }
  protect() { return protecao(); }
  getSheet() { return this.aba; }
  getRow() { return this.r; }
  getColumn() { return this.c; }
  getLastRow() { return this.r + this.nr - 1; }
  getLastColumn() { return this.c + this.nc - 1; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  getA1Notation() { return `R${this.r}C${this.c}`; }
}

function protecao() {
  const p = { setDescription: () => p, setWarningOnly: () => p, getDescription: () => '', remove: () => {} };
  return p;
}

class Aba {
  constructor(planilha, nome, dados = [], linhas = 1000) {
    this.planilha = planilha;
    this.nome = nome;
    this.d = dados.map((r) => (r ? r.slice() : []));
    this.maxRows = Math.max(linhas, this.d.length);
    this.validacoes = [];
    this.oculta = false;
  }
  getName() { return this.nome; }
  setName(n) { this.nome = n; return this; }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return 40; }
  getLastColumn() {
    let m = 0;
    this.d.forEach((r) => { if (r) for (let j = r.length - 1; j >= 0; j--) if (!vazio(r[j])) { m = Math.max(m, j + 1); break; } });
    return m;
  }
  getRange(a, b, c, d) {
    if (typeof a === 'string') {
      const m = a.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
      const c1 = colNum(m[1]), r1 = Number(m[2]), c2 = colNum(m[3]), r2 = Number(m[4]);
      return new Faixa(this, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
    }
    return new Faixa(this, a, b, c || 1, d || 1);
  }
  getDataRange() {
    let nr = 0;
    this.d.forEach((r, i) => { if (r && r.some((v) => !vazio(v))) nr = i + 1; });
    return this.getRange(1, 1, Math.max(nr, 1), Math.max(this.getLastColumn(), 1));
  }
  insertRowsAfter(_pos, n) { this.maxRows += n; return this; }
  insertRowAfter(pos) { this.d.splice(pos, 0, []); this.maxRows++; return this; }
  insertColumnsAfter() { return this; }
  appendRow(r) { this.d.push(r.slice()); this.maxRows = Math.max(this.maxRows, this.d.length); return this; }
  clearContents() { this.d = []; return this; }
  copyTo(planilha) {
    const nova = new Aba(planilha, 'Cópia de ' + this.nome, this.d.map((r) => (r ? r.map(copiaValor) : [])), this.maxRows);
    planilha.abas.push(nova);
    return nova;
  }
  protect() { return protecao(); }
  getProtections() { return []; }
  hideSheet() { this.oculta = true; return this; }
  setTabColor() { return this; }
  setFrozenRows() { return this; }
  setColumnWidth() { return this; }
  /** índice (0-based em d) da primeira linha vazia depois do cabeçalho */
  primeiraVazia() { let i = 1; while (this.d[i] && this.d[i].some((v) => !vazio(v))) i++; return i; }
  /** coloca uma linha na primeira linha vazia (como alguém digitando no fim da lista) */
  acrescentar(linha) { const i = this.primeiraVazia(); this.d[i] = linha.slice(); return i + 1; }
  /** linhas com conteúdo (sem o cabeçalho), útil nos testes */
  linhas() { return this.d.slice(1).filter((r) => r && r.some((v) => !vazio(v))); }
}

class Planilha {
  constructor(tz = 'America/Sao_Paulo') { this.tz = tz; this.abas = []; this.avisos = []; }
  criarAba(nome, dados, linhas) { const a = new Aba(this, nome, dados, linhas); this.abas.push(a); return a; }
  getSheetByName(n) { return this.abas.find((a) => a.nome === n) || null; }
  insertSheet(n) { return this.criarAba(n, [], 1000); }
  getSpreadsheetTimeZone() { return this.tz; }
  toast(msg) { this.avisos.push(msg); }
  setActiveSheet(a) { this.ativa = a; return a; }
  moveActiveSheet() {}
  getNumSheets() { return this.abas.length; }
}

/** Interface (alert/prompt) com respostas programadas pelo teste. */
class InterfaceFalsa {
  constructor() { this.mensagens = []; this.respostas = []; this.Button = { OK: 'OK', CANCEL: 'CANCEL', YES: 'YES', NO: 'NO' }; this.ButtonSet = { OK: 1, OK_CANCEL: 2, YES_NO: 3 }; }
  responder(...r) { this.respostas.push(...r); }
  alert(...a) {
    this.mensagens.push(a.filter((x) => typeof x === 'string').join('\n'));
    return a.length >= 3 && a[2] === this.ButtonSet.YES_NO ? (this.respostas.shift() || 'NO') : 'OK';
  }
  prompt(titulo, texto) {
    this.mensagens.push(titulo + '\n' + texto);
    const r = this.respostas.shift();
    return { getSelectedButton: () => (r === null ? 'CANCEL' : 'OK'), getResponseText: () => (r == null ? '' : r) };
  }
  createMenu(nome) {
    const ui = this, itens = [];
    const m = { addItem: (t, f) => { itens.push([t, f]); return m; }, addSeparator: () => m, addToUi: () => { ui.menu = { nome, itens }; } };
    return m;
  }
}

function formatarData(d, tz, formato) {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  if (formato === 'yyyy-MM') return `${p.year}-${p.month}`;
  if (formato === 'yyyy-MM-dd') return `${p.year}-${p.month}-${p.day}`;
  throw new Error('formato não suportado na simulação: ' + formato);
}

function construtorValidacao() {
  const regra = {};
  const b = {
    setAllowInvalid: (x) => { regra.estrita = !x; return b; },
    setHelpText: (t) => { regra.ajuda = t; return b; },
    requireDate: () => { regra.tipo = 'data'; return b; },
    requireValueInList: (l) => { regra.tipo = 'lista'; regra.valores = l; return b; },
    requireValueInRange: (f) => { regra.tipo = 'faixa'; regra.faixa = f; return b; },
    build: () => regra
  };
  return b;
}

/** Carrega o script (src/*.gs ou dist/Code.gs) num contexto com a planilha falsa. */
function carregarScript(planilha, opcoes = {}) {
  const raiz = path.join(__dirname, '..', '..');
  let codigo;
  if (opcoes.dist) {
    codigo = fs.readFileSync(path.join(raiz, 'dist', 'Code.gs'), 'utf8');
  } else {
    const src = path.join(raiz, 'src');
    codigo = fs.readdirSync(src).filter((f) => f.endsWith('.gs')).sort()
      .map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
  }
  const ui = new InterfaceFalsa();
  const gatilhos = [];
  const ctx = {
    console,
    SpreadsheetApp: {
      getActive: () => planilha, getUi: () => ui, newDataValidation: construtorValidacao,
      ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' }
    },
    Utilities: { formatDate: formatarData },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => gatilhos.slice(),
      deleteTrigger: (t) => gatilhos.splice(gatilhos.indexOf(t), 1),
      newTrigger: (fn) => ({ forSpreadsheet: () => ({ onChange: () => ({ create: () => { const t = { getHandlerFunction: () => fn }; gatilhos.push(t); return t; } }) }) })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx, { filename: opcoes.dist ? 'dist/Code.gs' : 'src/*.gs' });
  ctx.__ui = ui;
  ctx.__gatilhos = gatilhos;
  return ctx;
}

module.exports = { Planilha, Aba, carregarScript, formatarData, ehData };
