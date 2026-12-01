// =============================================================================
// UTILITÁRIOS — funções puras (sem acesso à planilha), testadas fora do Google
// =============================================================================

/** Texto sem acento, em maiúsculas e com espaços simples. */
function normTxt_(s) {
  return String(s === null || s === undefined ? '' : s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/\s+/g, ' ').trim();
}

function normPlaca_(s) {
  var n = normTxt_(s).replace(/\s+/g, '');
  return n === normTxt_(PATIO).replace(/\s+/g, '') ? PATIO : n;
}

/** '1', '1a', '1ª VIAGEM' -> '1ª'; vazio -> ''; outro -> '?' */
function normViagem_(s) {
  var n = normTxt_(s);
  if (n === '') return '';
  if (/^1/.test(n)) return '1ª';
  if (/^2/.test(n)) return '2ª';
  return '?';
}

function normPagar_(v) {
  var n = normTxt_(v);
  if (n === '') return '';
  if (n === 'SIM' || n === 'S') return 'SIM';
  if (n === 'NAO' || n === 'N') return 'NÃO';
  return null;   // inválido
}

/** 'TALHÃO 029C', '29C' e '029C' são o mesmo talhão. */
function normTalhao_(s) {
  return normTxt_(s).replace(/TALHAO/g, '').replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\w)/, '');
}

/** Só os dígitos, sem zeros à esquerda ('000.123.456' -> '123456'). */
function soDigitos_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

function isDate_(d) {
  return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime());
}

function txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }

/** Distância de Levenshtein (quantas letras mudam de um texto para o outro). */
function distancia_(a, b) {
  var m = a.length, n = b.length, d = [], i, j;
  for (i = 0; i <= m; i++) d[i] = [i];
  for (j = 1; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) {
    for (j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    }
  }
  return d[m][n];
}

/** Nomes parecidos: até 3 letras de diferença ou 2 palavras em comum. */
function parecido_(a, b) {
  if (distancia_(a, b) <= 3) return true;
  var ta = a.split(' '), tb = b.split(' '), comuns = 0;
  ta.forEach(function (t) { if (t.length > 2 && tb.indexOf(t) >= 0) comuns++; });
  return comuns >= 2;
}

/** Duas placas são a mesma (ou equivalentes pela configuração)? */
function mesmaPlaca_(a, b) {
  if (a === b) return true;
  var eq = CONFIG.placasEquivalentes || {};
  return eq[a] === b || eq[b] === a;
}

/** Texto "menu Tráfego > Item" para as mensagens. */
function menu_(item) { return 'menu ' + CONFIG.nomeMenu + ' > ' + item; }

/** Número em formato brasileiro ou americano: 38.910,5 / 38910.5 / 38,91. */
function numBr_(v) {
  if (typeof v === 'number') return v;
  var t = String(v === null || v === undefined ? '' : v).trim().replace(/\s/g, '');
  if (!t) return null;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  var n = Number(t);
  return isNaN(n) ? null : n;
}

// =============================================================================
// LOG E AVISOS
// =============================================================================
function logSheet_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA.LOG);
  if (!sh) {
    sh = ss.insertSheet(ABA.LOG);
    sh.appendRow(['Data/hora', 'Aba', 'Célula', 'Valor anterior', 'Valor novo', 'Observação']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function log_(aba, celula, antes, depois, obs) {
  logSheet_().appendRow([new Date(), aba, celula, antes, depois, obs || '']);
}

function logErro_(err) {
  try { log_('(erro)', '', '', '', String(err && err.stack ? err.stack : err)); } catch (x) { /* sem log */ }
}

function toast_(msg) { SpreadsheetApp.getActive().toast(msg, CONFIG.nomeMenu, 8); }
