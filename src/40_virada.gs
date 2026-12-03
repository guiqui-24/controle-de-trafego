// =============================================================================
// VIRADA DE MÊS — arquiva o mês fechado e deixa a planilha pronta para o próximo
// =============================================================================
// O mês mais antigo do Controle vai para abas "Arq. MMM-AAAA Controle / Individual / Resumo"
// (no fim da planilha, com aviso de proteção). Lançamentos do mês novo já digitados continuam.
// Se alguém lançar um dia de um mês já fechado, rodar de novo move a linha para o arquivo.

/** 'yyyy-MM' -> { nome: 'NOVEMBRO', ano: '2026', rotulo: 'NOV-2026' } */
function infoMes_(chave) {
  var p = chave.split('-'), nome = MESES[Number(p[1]) - 1];
  return { nome: nome, ano: p[0], rotulo: nome.substring(0, 3) + '-' + p[0] };
}

function nomesArquivo_(chave) {
  var r = infoMes_(chave).rotulo;
  return { ctrl: 'Arq. ' + r + ' Controle', ind: 'Arq. ' + r + ' Individual', resumo: 'Arq. ' + r + ' Resumo' };
}

/** Meses presentes na 1ª coluna, do mais antigo ao mais novo, com a quantidade de linhas. */
function mesesPresentes_(rows, chaveMes) {
  var cont = {};
  rows.forEach(function (r) { if (isDate_(r[0])) { var k = chaveMes(r[0]); cont[k] = (cont[k] || 0) + 1; } });
  return Object.keys(cont).sort().map(function (k) { return { chave: k, linhas: cont[k] }; });
}

/** Separa as linhas do mês das demais. Linhas vazias são descartadas; sem data válida ficam no resto. */
function separarPorMes_(rows, chave, chaveMes) {
  var mes = [], resto = [];
  rows.forEach(function (r) {
    if (r.every(function (v) { return v === '' || v === null || v === undefined; })) return;
    if (isDate_(r[0]) && chaveMes(r[0]) === chave) mes.push(r); else resto.push(r);
  });
  return { mes: mes, resto: resto };
}

function chaveMesFn_(ss) {
  var tz = ss.getSpreadsheetTimeZone();
  return function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); };
}

function mesSeguinte_(chave) {
  var p = chave.split('-'), a = Number(p[0]), m = Number(p[1]) + 1;
  if (m > 12) { m = 1; a++; }
  return a + '-' + (m < 10 ? '0' : '') + m;
}

/** Menu: Fechar mês (virada) */
function fecharMes() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), chaveMes = chaveMesFn_(ss);
  sincronizar_();
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  var cv = ctrl.getRange(2, 1, ctrl.getMaxRows() - 1, CTRL_COL_STATUS).getValues();
  var meses = mesesPresentes_(cv, chaveMes);
  if (!meses.length) { ui.alert('Não há lançamentos com data no ' + ABA.CTRL + ' para fechar.'); return; }
  var alvo = meses[0].chave, info = infoMes_(alvo), nomes = nomesArquivo_(alvo);

  if (ss.getSheetByName(nomes.ctrl) && ss.getSheetByName(nomes.ind)) {
    var r0 = ui.prompt('Lançamentos depois do fechamento',
      info.nome + '/' + info.ano + ' já foi fechado, mas há ' + meses[0].linhas + ' lançamento(s) desse mês no ' + ABA.CTRL + '.\n\n' +
      'Eles serão MOVIDOS para "' + nomes.ctrl + '" e a ' + ABA.IND + ' do arquivo será atualizada ' +
      '(o Pagar já digitado no arquivo é mantido; os dias afetados ficam marcados para revisar).\n\n' +
      'Para confirmar, digite: ' + info.nome, ui.ButtonSet.OK_CANCEL);
    if (r0.getSelectedButton() !== ui.Button.OK) return;
    if (normTxt_(r0.getResponseText()) !== normTxt_(info.nome)) { ui.alert('Nome do mês não confere. Nada foi alterado.'); return; }
    var ra = comTrava_(ui, function () { return anexarAoArquivo_(alvo); });
    if (!ra) return;
    sincronizar_();
    log_('(virada)', '', '', info.nome + '/' + info.ano, ra.ctrl + ' lançamento(s) atrasado(s) movido(s) para o arquivo; ' + ra.revisar + ' dia(s) para revisar');
    ui.alert('Feito', ra.ctrl + ' lançamento(s) movido(s) para "' + nomes.ctrl + '".\n' +
      (ra.revisar ? ra.revisar + ' dia(s) na aba "' + nomes.ind + '" estão marcados como REVISAR (confira Motivo e Pagar).\n' : '') +
      'Rode "Fechar mês" de novo se quiser fechar o próximo mês.', ui.ButtonSet.OK);
    return;
  }
  if (ss.getSheetByName(nomes.ctrl) || ss.getSheetByName(nomes.ind)) {
    ui.alert('Encontrei só parte do arquivo de ' + info.nome + '/' + info.ano + '. Renomeie ou apague a aba "Arq. ' + info.rotulo + ' ..." incompleta e tente de novo.');
    return;
  }

  var semPagar = 0, comAviso = 0, dias = 0;
  ind.getRange(2, 1, ind.getMaxRows() - 1, IND_NCOLS).getValues().forEach(function (r) {
    if (isDate_(r[0]) && chaveMes(r[0]) === alvo && txt_(r[2]) !== '') { dias++; if (txt_(r[IND_COL.PAGAR - 1]) === '') semPagar++; }
  });
  cv.forEach(function (r) { if (isDate_(r[0]) && chaveMes(r[0]) === alvo && txt_(r[CTRL_COL_STATUS - 1]) !== 'OK') comAviso++; });
  var outros = meses.slice(1).map(function (m) { return infoMes_(m.chave).nome + ': ' + m.linhas + ' linhas (ficam no ' + ABA.CTRL + ')'; });
  var usaResumo = CONFIG.modulos.resumo && ss.getSheetByName(ABA.RESUMO);
  var msg = 'Fechar ' + info.nome + '/' + info.ano + '\n\n' +
    '• ' + meses[0].linhas + ' lançamentos e ' + dias + ' dias de motorista vão para as abas "Arq. ' + info.rotulo + '" (ficam ocultas).\n' +
    (usaResumo ? '• O ' + ABA.RESUMO + ' é arquivado, zerado e já fica com os dias do mês seguinte.\n' : '') +
    (ss.getSheetByName(PARADAS.abas.historico) ? '• As paradas encerradas no mês vão para "Arq. ' + info.rotulo + ' Paradas" e o total entra na aba "' + PARADAS.abas.porMes + '".\n' : '') +
    (outros.length ? '• ' + outros.join('\n• ') + '\n' : '') +
    '• Cadastros, listas e o Pagar já digitado são mantidos.\n\n' +
    (semPagar ? '⚠ ' + semPagar + ' dias ainda SEM "Pagar" preenchido.\n' : '') +
    (comAviso ? '⚠ ' + comAviso + ' lançamentos com aviso (Status diferente de OK).\n' : '') +
    '\nPara confirmar, digite o nome do mês: ' + info.nome;
  var resp = ui.prompt('Virada de mês', msg, ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  if (normTxt_(resp.getResponseText()) !== normTxt_(info.nome)) { ui.alert('Nome do mês não confere. Nada foi alterado.'); return; }

  var res = comTrava_(ui, function () { return executarVirada_(alvo); });
  if (!res) return;
  sincronizar_();
  log_('(virada)', '', '', info.nome + '/' + info.ano, 'Mês fechado: ' + res.ctrl + ' lançamentos e ' + res.ind + ' dias arquivados; ' + res.ficaram + ' lançamentos ficaram no Controle');
  ui.alert('Mês fechado', info.nome + '/' + info.ano + ' arquivado.\n\n' + res.ctrl + ' lançamentos e ' + res.ind +
    ' dias de motorista estão nas abas "Arq. ' + info.rotulo + '" (ocultas: ' + menu_('Mostrar / ocultar meses fechados') + ').\nA planilha está pronta para o mês novo.', ui.ButtonSet.OK);
}

/** Roda uma operação com a trava da planilha; avisa e registra erros. */
function comTrava_(ui, fn) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) { ui.alert('Outra atualização está em andamento. Tente de novo em alguns segundos.'); return null; }
  try { return fn(); } catch (err) { logErro_(err); ui.alert('Erro: ' + err.message + '\nVeja a aba ' + ABA.LOG + '.'); return null; }
  finally { lock.releaseLock(); }
}

/** Faz a virada (sem interface). */
function executarVirada_(alvo) {
  var ss = SpreadsheetApp.getActive(), chaveMes = chaveMesFn_(ss), nomes = nomesArquivo_(alvo);
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  if (ss.getSheetByName(nomes.ctrl) || ss.getSheetByName(nomes.ind)) throw new Error('O arquivo desse mês já existe.');

  var nC = ctrl.getMaxRows() - 1, nI = ind.getMaxRows() - 1;
  var sc = separarPorMes_(ctrl.getRange(2, 1, nC, CTRL_NCOLS).getValues(), alvo, chaveMes);
  var si = separarPorMes_(ind.getRange(2, 1, nI, IND_NCOLS).getValues(), alvo, chaveMes);

  var arqC = copiarComDados_(ss, ctrl, nomes.ctrl, sc.mes, CTRL_NCOLS);
  var arqI = copiarComDados_(ss, ind, nomes.ind, si.mes, IND_NCOLS);
  var arqR = null, resumo = CONFIG.modulos.resumo ? ss.getSheetByName(ABA.RESUMO) : null;
  if (resumo) arqR = virarResumo_(ss, resumo, alvo, chaveMes, nomes.resumo);
  [arqC, arqI, arqR].forEach(function (sh) {
    if (!sh) return;
    sh.protect().setDescription('Arquivo de mês fechado').setWarningOnly(true);
    sh.setTabColor('#94A3B8');
    ss.setActiveSheet(sh); ss.moveActiveSheet(ss.getNumSheets());
  });

  regravar_(ctrl, sc.resto, CTRL_NCOLS, nC);
  regravar_(ind, si.resto, IND_NCOLS, nI);
  limparBackupDoMes_(ss, alvo, chaveMes);
  var arqP = typeof arquivarParadasDoMes_ === 'function' ? arquivarParadasDoMes_(ss, alvo) : null;   // Frota parada
  ss.setActiveSheet(ctrl);
  ocultarArquivos_([arqC, arqI, arqR, arqP]);   // mês fechado sai oculto (menu: Mostrar / ocultar meses fechados)
  return { ctrl: sc.mes.length, ind: si.mes.length, ficaram: sc.resto.length };
}

/** Menu: Mostrar / ocultar meses fechados (abas "Arq. ..."). */
function alternarMesesFechados() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  var arqs = ss.getSheets().filter(function (sh) { return /^Arq\. /.test(sh.getName()); });
  if (!arqs.length) { ui.alert('Ainda não há meses fechados.'); return; }
  var algumVisivel = arqs.some(function (sh) { return !sh.isSheetHidden(); });
  if (algumVisivel) {
    var ativa = ss.getActiveSheet();
    if (ativa && arqs.some(function (sh) { return sh.getName() === ativa.getName(); })) ss.setActiveSheet(ss.getSheetByName(ABA.CTRL));
    arqs.forEach(function (sh) { sh.hideSheet(); });
    ss.toast(arqs.length + ' aba(s) de meses fechados ocultada(s).', 'Meses fechados', 5);
  } else {
    arqs.forEach(function (sh) { sh.showSheet(); });
    ss.toast(arqs.length + ' aba(s) de meses fechados à mostra (no fim da barra de abas).', 'Meses fechados', 5);
  }
}

/** Esconde as abas de arquivo recém-criadas (depois de voltar para o Controle). */
function ocultarArquivos_(abas) {
  abas.forEach(function (sh) { if (sh) sh.hideSheet(); });
}


/** Move lançamentos de um mês já fechado para as abas de arquivo dele. */
function anexarAoArquivo_(alvo) {
  var ss = SpreadsheetApp.getActive(), chaveMes = chaveMesFn_(ss), nomes = nomesArquivo_(alvo);
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  var arqC = ss.getSheetByName(nomes.ctrl), arqI = ss.getSheetByName(nomes.ind);
  var tz = ss.getSpreadsheetTimeZone();
  var chaveDia = function (r) { return Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') + '|' + normTxt_(r[2]); };
  var nC = ctrl.getMaxRows() - 1, nI = ind.getMaxRows() - 1;
  var sc = separarPorMes_(ctrl.getRange(2, 1, nC, CTRL_NCOLS).getValues(), alvo, chaveMes);
  var si = separarPorMes_(ind.getRange(2, 1, nI, IND_NCOLS).getValues(), alvo, chaveMes);

  acrescentarPorCabecalho_(arqC, ctrl.getRange(1, 1, 1, CTRL_NCOLS).getValues()[0], sc.mes);

  var nA = arqI.getMaxRows() - 1, av = arqI.getRange(2, 1, nA, IND_NCOLS).getValues(), pos = {}, novos = [], revisar = 0;
  var marca = 'REVISAR: lançamento incluído depois do fechamento';
  av.forEach(function (r, i) { if (isDate_(r[0]) && txt_(r[2])) pos[chaveDia(r)] = i; });
  si.mes.forEach(function (r) {
    var i = pos[chaveDia(r)];
    revisar++;
    if (i === undefined) { r[IND_COL.STATUS - 1] = marca; novos.push(r); return; }
    var a = av[i];
    if (txt_(a[IND_COL.PAGAR - 1]) === '' && txt_(r[IND_COL.PAGAR - 1]) !== '') a[IND_COL.PAGAR - 1] = r[IND_COL.PAGAR - 1];
    if (txt_(r[IND_COL.OBS - 1]) !== '' && txt_(a[IND_COL.OBS - 1]).indexOf(txt_(r[IND_COL.OBS - 1])) < 0) {
      a[IND_COL.OBS - 1] = txt_(a[IND_COL.OBS - 1]) ? a[IND_COL.OBS - 1] + ' / ' + r[IND_COL.OBS - 1] : r[IND_COL.OBS - 1];
    }
    a[IND_COL.STATUS - 1] = marca;
  });
  arqI.getRange(2, 1, nA, IND_NCOLS).setValues(av);
  acrescentar_(arqI, novos, IND_NCOLS);
  regravar_(ctrl, sc.resto, CTRL_NCOLS, nC);
  regravar_(ind, si.resto, IND_NCOLS, nI);
  limparBackupDoMes_(ss, alvo, chaveMes);
  var arqP = typeof arquivarParadasDoMes_ === 'function' ? arquivarParadasDoMes_(ss, alvo) : null;   // Frota parada
  if (arqP) { ss.setActiveSheet(ctrl); arqP.hideSheet(); }
  return { ctrl: sc.mes.length, revisar: revisar };
}

// ---------- Resumo diário ----------

/** Linhas do Resumo para os dias do mês (metas iniciais + fórmulas). */
function linhasResumoMes_(chave, linhaIni, ncols, meta, baseVol) {
  var p = chave.split('-'), a = Number(p[0]), m = Number(p[1]);
  var dias = new Date(a, m, 0).getDate(), out = [];
  for (var d = 1; d <= dias; d++) {
    var r = linhaIni + d - 1, row = [];
    for (var c = 0; c < ncols; c++) row.push('');
    row[0] = new Date(a, m - 1, d);
    row[2] = meta;                                                         // C  META
    row[3] = '=IF(B' + r + '="","",B' + r + '/C' + r + ')';                // D  % cargas
    row[4] = '=IF(B' + r + '="","",C' + r + '-B' + r + ')';                // E  diferença
    row[10] = baseVol;                                                     // K  base de volume
    row[11] = '=IF(J' + r + '="","",J' + r + '/K' + r + ')';               // L  % volume
    row[13] = '=IF(OR(B' + r + '="",O' + r + '=""),"",B' + r + '/O' + r + ')'; // N  giro
    out.push(row);
  }
  return out;
}

function virarResumo_(ss, resumo, alvo, chaveMes, nomeArq) {
  var nR = resumo.getMaxRows() - 1, nc = Math.max(resumo.getLastColumn(), 16);
  var sep = separarPorMes_(resumo.getRange(2, 1, nR, nc).getValues(), alvo, chaveMes);
  var arq = copiarComDados_(ss, resumo, nomeArq, sep.mes, nc);
  var meta = CONFIG.resumo.metaCargas, baseVol = CONFIG.resumo.baseVolume;
  sep.mes.forEach(function (r) { if (r[2] !== '') meta = r[2]; if (r[10] !== '') baseVol = r[10]; });
  var prox = mesSeguinte_(alvo);
  var linhas = sep.resto.slice();
  if (!sep.resto.some(function (r) { return isDate_(r[0]) && chaveMes(r[0]) === prox; })) {
    linhas = linhas.concat(linhasResumoMes_(prox, 2 + linhas.length, nc, meta, baseVol));
  }
  if (linhas.length > nR) {
    resumo.insertRowsAfter(resumo.getMaxRows(), linhas.length - nR);
    resumo.getRange(2, 1, 1, nc).copyTo(resumo.getRange(nR + 2, 1, linhas.length - nR, nc), { formatOnly: true });
  }
  regravar_(resumo, linhas, nc, Math.max(nR, linhas.length));
  return arq;
}

// ---------- auxiliares de cópia ----------

function copiarComDados_(ss, origem, nome, linhas, ncols) {
  var sh = origem.copyTo(ss).setName(nome);
  var n = sh.getMaxRows() - 1;
  sh.getRange(2, 1, n, ncols).clearContent();
  if (linhas.length > n) sh.insertRowsAfter(sh.getMaxRows(), linhas.length - n);
  if (linhas.length) sh.getRange(2, 1, linhas.length, ncols).setValues(linhas);
  return sh;
}

function regravar_(sh, linhas, ncols, n) {
  sh.getRange(2, 1, n, ncols).clearContent();
  if (linhas.length) sh.getRange(2, 1, linhas.length, ncols).setValues(linhas);
}

function acrescentar_(sh, linhas, ncols) {
  if (!linhas.length) return;
  var n = sh.getMaxRows() - 1, v = sh.getRange(2, 1, n, ncols).getValues(), ult = 0;
  for (var i = 0; i < n; i++) { if (v[i].some(function (x) { return x !== '' && x !== null; })) ult = i + 1; }
  var precisa = ult + linhas.length - n;
  if (precisa > 0) sh.insertRowsAfter(sh.getMaxRows(), precisa);
  sh.getRange(ult + 2, 1, linhas.length, ncols).setValues(linhas);
}

/** Acrescenta casando as colunas pelo nome do cabeçalho (cria no fim as que faltarem). */
function acrescentarPorCabecalho_(arq, cabOrigem, linhas) {
  if (!linhas.length) return;
  var nc = arq.getLastColumn(), cabArq = arq.getRange(1, 1, 1, nc).getValues()[0].map(normTxt_);
  var mapa = cabOrigem.map(function (h) {
    var n = normTxt_(h);
    if (!n) return -1;
    var i = cabArq.indexOf(n);
    if (i < 0) {
      if (nc + 1 > arq.getMaxColumns()) arq.insertColumnsAfter(arq.getMaxColumns(), nc + 1 - arq.getMaxColumns());
      nc++; arq.getRange(1, nc).setValue(h); cabArq.push(n); i = nc - 1;
    }
    return i;
  });
  var out = linhas.map(function (r) {
    var o = [];
    for (var c = 0; c < nc; c++) o.push('');
    mapa.forEach(function (i, j) { if (i >= 0) o[i] = r[j]; });
    return o;
  });
  acrescentar_(arq, out, nc);
}
