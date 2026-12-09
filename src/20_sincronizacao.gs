function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet(), nome = sh.getName();
    var r1 = e.range.getRow(), r2 = e.range.getLastRow();
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (r2 < 2) return;

    if (nome === PARADAS.abas.painel) { paradasAoEditar_(e); return; }
    if (nome === PARADAS.abas.historico) { historicoAoEditar_(e); return; }
    if (CONFIG.modulos.carretas && nome === CARRETAS.aba) { carretasAoEditar_(e); return; }

    if (nome === ABA.CTRL) {
      registrarEdicao_(e, nome);
      controleAoEditar_(e);
      if (c2 >= CTRL_COL_STATUS && c1 <= CTRL_COL_STATUS) toast_('A coluna Status é automática e foi recalculada.');
      sincronizar_();
    } else if (nome === ABA.IND) {
      var tocouAuto = false;
      for (var c = c1; c <= c2; c++) { if (c !== IND_COL.PAGAR && c !== IND_COL.OBS) tocouAuto = true; }
      if (c1 <= IND_COL.PAGAR && c2 >= IND_COL.PAGAR) normalizarPagar_(sh, Math.max(r1, 2), r2);
      registrarEdicao_(e, nome);
      if (tocouAuto) {
        if (r1 === r2 && c1 === c2) {
          if (e.oldValue !== undefined) e.range.setValue(e.oldValue); else e.range.clearContent();
        }
        toast_('Na ' + ABA.IND + ' só "Pagar" e "Observação" são digitadas. O resto vem do ' + ABA.CTRL + '.');
        sincronizar_();
      }
    }
  } catch (err) {
    logErro_(err);
    toast_('Erro na automação: ' + err.message + ' (veja a aba ' + ABA.LOG + '). Use o ' + menu_('Sincronizar agora') + '.');
  }
}

function aoAlterarPlanilha(e) {
  try {
    var t = e && e.changeType;
    if (t === 'REMOVE_ROW' || t === 'INSERT_ROW' || t === 'OTHER' || t === 'REMOVE_COLUMN' || t === 'INSERT_COLUMN') sincronizar_();
  } catch (err) { logErro_(err); }
}

function sincronizarAgora() {
  var r = sincronizar_();
  if (r) SpreadsheetApp.getUi().alert('Sincronizado: ' + r.dias + ' dias de motorista na ' + ABA.IND + '.');
}

function sincronizar_() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) {
    toast_('Outra atualização está em andamento. Faça uma pequena edição de novo em alguns segundos.');
    return null;
  }
  try { return sincronizarSemLock_(); } finally { lock.releaseLock(); }
}

function contexto_(ss) {
  var tz = ss.getSpreadsheetTimeZone();
  var ctx = { dateKey: function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); }, motoristas: {}, placas: {}, origens: {} };
  var sh = ss.getSheetByName(ABA.LISTAS);
  if (!sh) return ctx;
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 4).getValues().forEach(function (r) {
    if (txt_(r[LST_COL.MOT - 1])) ctx.motoristas[normTxt_(r[LST_COL.MOT - 1])] = true;
    if (txt_(r[LST_COL.PLACA - 1])) ctx.placas[normPlaca_(r[LST_COL.PLACA - 1])] = true;
    if (txt_(r[LST_COL.ORIG - 1])) ctx.origens[normTxt_(r[LST_COL.ORIG - 1])] = true;
    if (txt_(r[LST_COL.EX - 1])) ctx.motoristas[normTxt_(r[LST_COL.EX - 1])] = true;
  });
  return ctx;
}

function migrarControle_(ctrl) {
  var nc = Math.max(ctrl.getLastColumn(), CTRL_NCOLS);
  var cab = ctrl.getRange(1, 1, 1, nc).getValues()[0].map(normTxt_);
  var com = function (i, t) { return (cab[i] || '').indexOf(t) === 0; };
  if (com(CTRL_COL_STATUS_PLACA - 1, 'STATUS DA PLACA')) return false;
  if (!(com(CI.GUIA, 'GUIA CEM') && com(CI.TALHAO, 'TALHAO') && com(CI.OBS, 'OBSERVACAO') && com(CTRL_COLS_ENTRADA, 'STATUS'))) return false;
  var n = Math.max(ctrl.getMaxRows() - 1, 1);
  ctrl.insertColumnBefore(CTRL_COL_STATUS_PLACA);
  ctrl.insertColumnBefore(CTRL_COL_STATUS_PLACA);
  ctrl.getRange(1, CI.OBS + 1).copyTo(ctrl.getRange(1, CTRL_COL_STATUS_PLACA, 1, 2), { formatOnly: true });
  ctrl.getRange(1, CTRL_COL_STATUS_PLACA, 1, 2).setValues([[CTRL_CABECALHO[CTRL_COL_STATUS_PLACA - 1], CTRL_CABECALHO[CTRL_COL_MOTIVO_STATUS - 1]]]);
  ctrl.getRange(2, CTRL_COL_STATUS_PLACA, n, 2).clearContent().setDataValidation(null);
  ctrl.setColumnWidth(CTRL_COL_STATUS_PLACA, 220);
  ctrl.setColumnWidth(CTRL_COL_MOTIVO_STATUS, 230);
  log_(ABA.CTRL, '', '', '', 'Colunas da versão 1 atualizadas: Status da placa (L), Motivo do status (M), Status (N), SGF (O:S)');
  toast_('Controle de Tráfego atualizado para a versão 2: Status da placa em L, Motivo do status em M, Status em N e SGF em O:S. ' +
    'Rode ' + menu_('Frota parada > Configurar / refazer o visual') + ' para criar as listas das colunas novas.');
  return true;
}

function verificarEstrutura_(ctrl) {
  migrarControle_(ctrl);
  var cab = ctrl.getRange(1, 1, 1, CTRL_NCOLS).getValues()[0].map(normTxt_);
  var esperado = [[CI.GUIA, 'GUIA CEM'], [CI.TALHAO, 'TALHAO'], [CI.OBS, 'OBSERVACAO'], [CTRL_COL_STATUS_PLACA - 1, 'STATUS DA PLACA'],
    [CTRL_COL_MOTIVO_STATUS - 1, 'MOTIVO DO STATUS'], [CTRL_COL_STATUS - 1, 'STATUS']];
  var erradas = esperado.filter(function (e) { return (cab[e[0]] || '').indexOf(e[1]) !== 0; });
  if (erradas.length) {
    throw new Error('As colunas do "' + ABA.CTRL + '" não estão no formato esperado (A:K digitação, L Status da placa, M Motivo do status, N Status, O:S SGF). ' +
      'Confira o cabeçalho da linha 1 (esperado: ' + CTRL_CABECALHO.join(' | ') + '). Nada foi alterado.');
  }
}

function sincronizarSemLock_() {
  var ss = SpreadsheetApp.getActive();
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  verificarEstrutura_(ctrl);
  var ctx = contexto_(ss);

  var nC = ctrl.getMaxRows() - 1;
  var res = processarControle_(ctrl.getRange(2, 1, nC, CTRL_COLS_ENTRADA).getValues(), ctx);
  ctrl.getRange(2, CTRL_COL_STATUS, nC, 1).setValues(res.status.map(function (s) { return [s]; }));

  var maxI = ind.getMaxRows(), nI = maxI - 1;
  var iv = ind.getRange(2, 1, nI, IND_NCOLS).getValues();
  var existentes = {}, dup = {}, semChave = {}, ultima = 0, k;
  for (k = 0; k < nI; k++) {
    var rr = iv[k], temData = isDate_(rr[0]), mot = normTxt_(rr[2]);
    var usada = temData || mot !== '' || txt_(rr[3]) !== '' || txt_(rr[6]) !== '' || txt_(rr[1]) !== '';
    if (!usada) continue;
    ultima = k + 1;
    if (temData && mot) {
      var key = ctx.dateKey(rr[0]) + '|' + mot;
      if (existentes[key] === undefined) existentes[key] = k; else dup[k] = true;
    } else semChave[k] = true;
  }

  var bkp = lerBackup_(ss), restaurar = [], novos = [];
  res.individuais.forEach(function (it) {
    if (existentes[it.key] !== undefined) return;
    if (bkp[it.key]) restaurar.push(it); else novos.push(it);
  });
  var restaurarNoFim = restaurar.length > CONFIG.limiteRestaurarNoLugar;
  restaurar.sort(function (a, b) { return a.key < b.key ? -1 : 1; });
  if (restaurarNoFim) novos = restaurar.concat(novos);

  var total = Math.max(nI, ultima + novos.length);
  if (total > nI) {
    ind.insertRowsAfter(maxI, total - nI);
    for (var z = nI; z < total; z++) iv.push(['', '', '', '', '', '', '', '']);
  }
  var primeiroNovo = ultima;
  novos.forEach(function (it) {
    var p = ultima++, b = bkp[it.key];
    existentes[it.key] = p;
    if (b) { iv[p][IND_COL.PAGAR - 1] = b.pagar; iv[p][IND_COL.OBS - 1] = b.obs; }
  });

  var usados = {};
  res.individuais.forEach(function (it) {
    var p = existentes[it.key];
    if (p === undefined) return;
    usados[p] = true;
    iv[p][0] = it.data; iv[p][1] = it.placa; iv[p][2] = it.mot;
    iv[p][4] = it.horto; iv[p][5] = it.motivo;
    iv[p][7] = (bkp[it.key] && restaurarNoFim && restaurar.indexOf(it) >= 0) ? MARCA_RESTAURADA :
      (it.ok ? 'OK' : 'REVISAR LANÇAMENTO NO CONTROLE');
  });
  for (k = 0; k < ultima; k++) {
    if (usados[k]) continue;
    if (dup[k]) iv[k][7] = 'LINHA REPETIDA (mesmo dia e motorista) - revisar';
    else if (semChave[k]) iv[k][7] = 'LINHA SEM DATA OU MOTORISTA - preencher ou apagar';
    else if (txt_(iv[k][2]) !== '') iv[k][7] = 'SEM LANÇAMENTO NO CONTROLE';
  }
  var colA = [], colEF = [], colH = [];
  for (k = 0; k < total; k++) {
    colA.push([iv[k][0], iv[k][1], iv[k][2]]);
    colEF.push([iv[k][4], iv[k][5]]);
    colH.push([iv[k][7]]);
  }
  ind.getRange(2, 1, total, 3).setValues(colA);
  ind.getRange(2, 5, total, 2).setValues(colEF);
  ind.getRange(2, 8, total, 1).setValues(colH);
  if (novos.length) {
    ind.getRange(primeiroNovo + 2, 1, novos.length, 1).setNumberFormat('dd/mm/yyyy');
    if (restaurarNoFim) {
      ind.getRange(primeiroNovo + 2, IND_COL.PAGAR, novos.length, 1).setValues(novos.map(function (it) { return [iv[existentes[it.key]][IND_COL.PAGAR - 1]]; }));
      ind.getRange(primeiroNovo + 2, IND_COL.OBS, novos.length, 1).setValues(novos.map(function (it) { return [iv[existentes[it.key]][IND_COL.OBS - 1]]; }));
    }
  }
  if (!restaurarNoFim) restaurar.forEach(function (it) { restaurarNoLugar_(ind, it, bkp[it.key], ctx); });
  restaurar.forEach(function (it) {
    var b = bkp[it.key], dia = it.key.split('|')[0];
    log_(ABA.IND, dia, '(linha apagada)', 'Pagar: ' + (b.pagar || '-') + (b.obs ? ' | Obs: ' + b.obs : ''), 'Linha restaurada: ' + it.mot + ' em ' + dia);
  });
  if (restaurar.length) toast_(restaurar.length + ' linha(s) apagada(s) da ' + ABA.IND + ' foram restauradas com o Pagar (veja a aba ' + ABA.LOG + ').');

  salvarBackup_(ss, bkp, iv.slice(0, ultima), ctx);
  return { dias: res.individuais.length, novos: novos.length - (restaurarNoFim ? restaurar.length : 0), restauradas: restaurar.length };
}

function normalizarPagar_(sh, r1, r2) {
  var rg = sh.getRange(r1, IND_COL.PAGAR, r2 - r1 + 1, 1), v = rg.getValues(), mudou = false, invalido = false;
  for (var i = 0; i < v.length; i++) {
    var n = normPagar_(v[i][0]);
    if (n === null) { v[i][0] = ''; mudou = true; invalido = true; }
    else if (n !== v[i][0]) { v[i][0] = n; mudou = true; }
  }
  if (mudou) rg.setValues(v);
  if (invalido) toast_('"Pagar" aceita apenas SIM ou NÃO.');
}

function registrarEdicao_(e, aba) {
  var rg = e.range, n = rg.getNumRows() * rg.getNumColumns();
  if (n > 1) { log_(aba, rg.getA1Notation(), '', '', n + ' células alteradas de uma vez (colagem ou exclusão em bloco)'); return; }
  var col = rg.getColumn();
  if (aba === ABA.IND) {
    if (col !== IND_COL.PAGAR && col !== IND_COL.OBS) return;
    log_(aba, rg.getA1Notation(), e.oldValue === undefined ? '' : e.oldValue, e.value === undefined ? '(apagado)' : e.value, col === IND_COL.PAGAR ? 'Pagar' : 'Observação');
  } else if (e.oldValue !== undefined) {
    log_(aba, rg.getA1Notation(), e.oldValue, e.value === undefined ? '(apagado)' : e.value, 'Alteração de lançamento');
  }
}
