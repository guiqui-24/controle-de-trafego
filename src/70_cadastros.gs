// =============================================================================
// CADASTROS — qualquer pessoa cadastra, o script confere duplicados e parecidos
// =============================================================================

function lerLista_(col) {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA.LISTAS);
  return sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).getValues()
    .map(function (r) { return txt_(r[0]); }).filter(function (x) { return x; });
}

function gravarLista_(col, valor) {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA.LISTAS);
  var v = sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).getValues(), linha = -1;
  for (var i = 0; i < v.length; i++) { if (txt_(v[i][0]) === '') { linha = i + 2; break; } }
  if (linha < 0) { sh.insertRowsAfter(sh.getMaxRows(), 20); linha = v.length + 2; }
  sh.getRange(linha, col).setValue(valor);
  sh.getRange(2, col, sh.getMaxRows() - 1, 1).sort(1);
}

/** Pergunta um texto; devolve null se cancelar. */
function perguntar_(titulo, texto) {
  var ui = SpreadsheetApp.getUi(), resp = ui.prompt(titulo, texto, ui.ButtonSet.OK_CANCEL);
  return resp.getSelectedButton() === ui.Button.OK ? resp.getResponseText() : null;
}

/** Mostra os parecidos e pergunta se é outro mesmo. */
function confirmarParecidos_(titulo, parecidos, pergunta) {
  if (!parecidos.length) return true;
  var ui = SpreadsheetApp.getUi();
  return ui.alert(titulo, parecidos.slice(0, 8).join('\n') + '\n\n' + pergunta, ui.ButtonSet.YES_NO) === ui.Button.YES;
}

/** Menu: Cadastrar motorista */
function cadastrarMotorista() {
  var ui = SpreadsheetApp.getUi(), t = perguntar_('Cadastrar motorista', 'Digite o NOME COMPLETO, como será usado na escala:');
  if (t === null) return;
  var nome = normTxt_(t);
  if (nome.length < 5 || nome.indexOf(' ') < 0) { ui.alert('Digite nome e sobrenome.'); return; }
  var lista = lerLista_(LST_COL.MOT).map(normTxt_);
  if (lista.indexOf(nome) >= 0) { ui.alert('Este motorista já está cadastrado.'); return; }
  if (!confirmarParecidos_('Nomes parecidos já cadastrados', lista.filter(function (x) { return parecido_(x, nome); }),
    'É outra pessoa mesmo? (Se for a mesma, escolha NÃO e use o nome que já existe.)')) return;
  gravarLista_(LST_COL.MOT, nome);
  log_(ABA.LISTAS, 'A', '', nome, 'Motorista cadastrado');
  ui.alert('Motorista cadastrado: ' + nome);
}

/** Menu: Cadastrar placa */
function cadastrarPlaca() {
  var ui = SpreadsheetApp.getUi(), t = perguntar_('Cadastrar placa', 'Digite a placa do cavalo (ex.: ABC1D23):');
  if (t === null) return;
  var p = normPlaca_(t);
  if (!CONFIG.padraoPlaca.test(p)) { ui.alert('Placa inválida. Formato esperado: 3 letras, 1 número, 1 letra ou número e 2 números.'); return; }
  var lista = lerLista_(LST_COL.PLACA).map(normPlaca_);
  if (lista.indexOf(p) >= 0) { ui.alert('Esta placa já está cadastrada.'); return; }
  if (!confirmarParecidos_('Placa parecida com outra já cadastrada',
    lista.filter(function (x) { return x.length === p.length && distancia_(x, p) === 1; }), 'É outra placa mesmo?')) return;
  gravarLista_(LST_COL.PLACA, p);
  log_(ABA.LISTAS, 'B', '', p, 'Placa cadastrada');
  if (SpreadsheetApp.getActive().getSheetByName(PARADAS.abas.painel)) incluirPlacasNoPainel_(SpreadsheetApp.getActive());
  ui.alert('Placa cadastrada: ' + p);
}

/** Menu: Cadastrar origem (horto) / opção */
function cadastrarOrigem() {
  var ui = SpreadsheetApp.getUi(), t = perguntar_('Cadastrar origem', 'Digite o nome do horto/fazenda ou da opção (ex.: ASSUMIR NO HORTO):');
  if (t === null) return;
  var f = normTxt_(t);
  if (f.length < 3) { ui.alert('Digite um nome com pelo menos 3 letras.'); return; }
  if (f === normTxt_(PATIO)) f = PATIO;
  var lista = lerLista_(LST_COL.ORIG).map(normTxt_);
  if (lista.indexOf(normTxt_(f)) >= 0) { ui.alert('Esta opção já existe.'); return; }
  if (!confirmarParecidos_('Opção parecida já existe', lista.filter(function (x) { return distancia_(x, f) <= 2; }), 'É outra opção mesmo?')) return;
  gravarLista_(LST_COL.ORIG, f);
  log_(ABA.LISTAS, 'C', '', f, 'Origem cadastrada');
  ui.alert('Cadastrado: ' + f);
}
