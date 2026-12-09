function normTxt_(s) {
  return String(s === null || s === undefined ? '' : s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/\s+/g, ' ').trim();
}

function normPlaca_(s) {
  var n = normTxt_(s).replace(/\s+/g, '');
  return n === normTxt_(PATIO).replace(/\s+/g, '') ? PATIO : n;
}

function placaLimpa_(s) { return normTxt_(s).replace(/[\s-]/g, ''); }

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
  return null;
}

function normTalhao_(s) {
  return normTxt_(s).replace(/TALHAO/g, '').replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\w)/, '');
}

function soDigitos_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

function isDate_(d) {
  return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime());
}

function txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }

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

function parecido_(a, b) {
  if (distancia_(a, b) <= 3) return true;
  var ta = a.split(' '), tb = b.split(' '), comuns = 0;
  ta.forEach(function (t) { if (t.length > 2 && tb.indexOf(t) >= 0) comuns++; });
  return comuns >= 2;
}

function mesmaPlaca_(a, b) {
  if (a === b) return true;
  var eq = CONFIG.placasEquivalentes || {};
  return eq[a] === b || eq[b] === a;
}

function colunaQueComeca_(cab, inicio) {
  for (var i = 0; i < cab.length; i++) if (cab[i].indexOf(inicio) === 0) return i;
  return -1;
}

function menu_(item) { return 'menu ' + CONFIG.nomeMenu + ' > ' + item; }

function numBr_(v) {
  if (typeof v === 'number') return v;
  var t = String(v === null || v === undefined ? '' : v).trim().replace(/\s/g, '');
  if (!t) return null;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  var n = Number(t);
  return isNaN(n) ? null : n;
}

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
  try { log_('(erro)', '', '', '', String(err && err.stack ? err.stack : err)); } catch (x) { }
}

function toast_(msg) { SpreadsheetApp.getActive().toast(msg, CONFIG.nomeMenu, 8); }

function desenharCartao_(sh, linha, col, ncols, titulo, cor, corClara, op) {
  op = op || {};
  var t = sh.getRange(linha, col, 1, ncols).merge().setValue(titulo).setBackground(cor).setFontColor('#FFFFFF').setFontWeight('bold')
    .setFontSize(9).setHorizontalAlignment('center');
  var v = sh.getRange(linha + 1, col, 1, ncols).merge().setBackground(corClara).setFontColor(cor).setFontWeight('bold')
    .setFontSize(op.tamanho || 24).setHorizontalAlignment('center');
  if (op.meio) { t.setVerticalAlignment('middle'); v.setVerticalAlignment('middle'); }
  if (op.formato) v.setNumberFormat(op.formato);
  sh.getRange(linha, col, 2, ncols).setBorder(true, true, true, true, null, null, '#FFFFFF', SpreadsheetApp.BorderStyle.SOLID_THICK);
  return v;
}
