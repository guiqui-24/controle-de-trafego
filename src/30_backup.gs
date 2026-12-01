// =============================================================================
// BACKUP DO PAGAR / OBSERVAÇÃO — devolve linhas apagadas da Prod. Individual
// =============================================================================
// O Pagar e a Observação de cada dia ficam copiados numa aba oculta. Se alguém apagar
// uma linha da Prod. Individual (ou o conteúdo dela), a sincronização recria o dia perto
// das outras linhas da mesma data, com o Pagar de volta, e registra no Log.

function abaBackup_(ss) {
  var sh = ss.getSheetByName(ABA.BKP);
  if (!sh) {
    sh = ss.insertSheet(ABA.BKP);
    sh.getRange(1, 1, 1, BKP_HEAD.length).setValues([BKP_HEAD]);
    sh.protect().setDescription('Backup automático do Pagar').setWarningOnly(true);
    sh.hideSheet();
  }
  return sh;
}

/** chave 'yyyy-MM-dd|MOTORISTA' -> { data, mot, pagar, obs } */
function lerBackup_(ss) {
  var sh = ss.getSheetByName(ABA.BKP), m = {};
  if (!sh) return m;
  var n = sh.getMaxRows() - 1;
  if (n < 1) return m;
  sh.getRange(2, 1, n, BKP_HEAD.length).getValues().forEach(function (r) {
    if (txt_(r[0])) m[txt_(r[0])] = { data: r[1], mot: r[2], pagar: r[3], obs: r[4] };
  });
  return m;
}

/** Atualiza o mapa com o que está na Individual agora.
 *  Dia presente com Pagar/Obs -> guarda; presente e vazio -> remove (foi limpo de propósito);
 *  dia ausente -> mantém (é o que permite restaurar uma linha apagada). */
function atualizarMapaBackup_(bkp, linhasInd, dateKey) {
  var visto = {};
  linhasInd.forEach(function (r) {
    if (!isDate_(r[0]) || !txt_(r[2])) return;
    var k = dateKey(r[0]) + '|' + normTxt_(r[2]);
    if (visto[k]) return;
    visto[k] = true;
    var pagar = txt_(r[IND_COL.PAGAR - 1]), obs = txt_(r[IND_COL.OBS - 1]);
    if (pagar || obs) bkp[k] = { data: r[0], mot: normTxt_(r[2]), pagar: pagar, obs: obs };
    else delete bkp[k];
  });
  return bkp;
}

function salvarBackup_(ss, bkp, linhasInd, ctx) {
  var antes = JSON.stringify(mapaParaLinhas_(bkp));
  atualizarMapaBackup_(bkp, linhasInd, ctx.dateKey);
  var linhas = mapaParaLinhas_(bkp);
  if (JSON.stringify(linhas) === antes && ss.getSheetByName(ABA.BKP)) return;
  gravarBackup_(ss, linhas);
}

function mapaParaLinhas_(bkp) {
  return Object.keys(bkp).sort().map(function (k) { var b = bkp[k]; return [k, b.data, b.mot, b.pagar, b.obs]; });
}

function gravarBackup_(ss, linhas) {
  var sh = abaBackup_(ss), n = sh.getMaxRows() - 1;
  if (linhas.length > n) { sh.insertRowsAfter(sh.getMaxRows(), linhas.length - n); n = linhas.length; }
  if (n > 0) sh.getRange(2, 1, n, BKP_HEAD.length).clearContent();
  if (linhas.length) sh.getRange(2, 1, linhas.length, BKP_HEAD.length).setValues(linhas);
}

/** Tira do backup os dias de um mês fechado (eles já estão no arquivo do mês). */
function limparBackupDoMes_(ss, alvo, chaveMes) {
  var bkp = lerBackup_(ss), mudou = false;
  Object.keys(bkp).forEach(function (k) {
    var d = bkp[k].data;
    if (isDate_(d) ? chaveMes(d) === alvo : k.substring(0, 7) === alvo) { delete bkp[k]; mudou = true; }
  });
  if (mudou) gravarBackup_(ss, mapaParaLinhas_(bkp));
}

/** Índice (0-based) da última linha com data <= dia; -1 se nenhuma. */
function posicaoPorData_(datas, chaveDia, dateKey) {
  var pos = -1;
  for (var i = 0; i < datas.length; i++) {
    if (isDate_(datas[i]) && dateKey(datas[i]) <= chaveDia) pos = i;
  }
  return pos;
}

function restaurarNoLugar_(ind, it, b, ctx) {
  var n = ind.getMaxRows() - 1;
  var datas = ind.getRange(2, 1, n, 1).getValues().map(function (r) { return r[0]; });
  var linhaFolha = posicaoPorData_(datas, it.key.split('|')[0], ctx.dateKey) + 2;
  ind.insertRowAfter(linhaFolha);
  var r = linhaFolha + 1;
  ind.getRange(r, 1, 1, IND_NCOLS).setValues([[it.data, it.placa, it.mot, b.pagar, it.horto, it.motivo, b.obs, MARCA_RESTAURADA]]);
  ind.getRange(r, 1).setNumberFormat('dd/mm/yyyy');
}
