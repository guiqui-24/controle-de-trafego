/*
 * ╔══════════════════════════════════════════════════════════╗
 * ║                                                          ║
 * ║          CONTROLE DE TRÁFEGO  ·  Google Planilhas        ║
 * ║                                                          ║
 * ║                    coded by Guiqui                       ║
 * ║                  made with passion  ♥                    ║
 * ║                                                          ║
 * ╚══════════════════════════════════════════════════════════╝
 */

var CONFIG = {
  nomeMenu: 'Tráfego',

  abas: {
    controle: 'Controle de Tráfego',
    individual: 'Prod. Individual',
    listas: 'Listas',
    log: 'Log',
    backup: '_Backup Pagar (não mexer)',
    resumo: 'Resumo diário',
    frota: 'Cavalos x Carretas',
    importacaoSgf: 'Importação SGF'
  },

  rotuloPatio: 'PÁTIO',

  maxViagensPorDia: 2,
  exigirOrigem: true,

  placasEquivalentes: {},

  padraoPlaca: /^[A-Z]{3}\d[A-Z0-9]\d{2}$/,

  resumo: { metaCargas: 70, baseVolume: 2500 },

  modulos: {
    sgf: true,
    resumo: true,
    conferencia: true,
    painel: true,
    carretas: true
  },

  limiteRestaurarNoLugar: 20,

  opcoes: {
    viagem: ['1ª', '2ª'],
    pagar: ['SIM', 'NÃO'],
    tipoConjunto: ['Bitrem', 'Carreta 4 eixos'],
    situacaoCavalo: ['EM OPERAÇÃO', 'RESERVA', 'TOMBADO', 'MANUTENÇÃO'],
    disponibilidade: ['DISPONÍVEL', 'EM VIAGEM', 'CARREGADO', 'PROGRAMADO', 'EM MANUTENÇÃO']
  }
};

var ABA = {
  CTRL: CONFIG.abas.controle, IND: CONFIG.abas.individual, LISTAS: CONFIG.abas.listas, LOG: CONFIG.abas.log,
  BKP: CONFIG.abas.backup, RESUMO: CONFIG.abas.resumo, FROTA: CONFIG.abas.frota, SGF: CONFIG.abas.importacaoSgf
};
var PATIO = CONFIG.rotuloPatio;

var CI = { DATA: 0, MOT: 1, VIAG: 2, PLACA: 3, ORIG: 4, INI: 5, FIM: 6, CTE: 7, GUIA: 8, TALHAO: 9, OBS: 10 };
var CTRL_COLS_ENTRADA = 11;
var CTRL_COL_STATUS_PLACA = 12;
var CTRL_COL_MOTIVO_STATUS = 13;
var CTRL_COL_STATUS = 14;
var CTRL_COL_SGF = 15;
var CTRL_NCOLS = 19;
var CTRL_SGF_CAB = ['Início descarga (SGF)', 'Fim descarga (SGF)', 'Peso líquido t (SGF)', 'Volume m³ (SGF)', 'Densidade (SGF)'];
var CTRL_CABECALHO = ['Data', 'Motorista', 'Viagem (1ª/2ª)', 'Placa (cavalo)', 'Origem (horto)', 'Início jornada', 'Fim jornada',
  'CTe', 'Guia CEM', 'Talhão', 'Observação (vai para o MOTIVO)', 'Status da placa (vai para a Frota Parada)', 'Motivo do status', 'Status (auto)'].concat(CTRL_SGF_CAB);

var IND_COL = { DATA: 1, PLACA: 2, MOT: 3, PAGAR: 4, HORTO: 5, MOTIVO: 6, OBS: 7, STATUS: 8 };
var IND_NCOLS = 8;

var LST_COL = { MOT: 1, PLACA: 2, ORIG: 3, EX: 4 };

var PROTECAO_AUTO = 'controle-trafego:auto';
var MARCA_RESTAURADA = 'RESTAURADA - a linha tinha sido apagada (confira)';
var BKP_HEAD = ['Chave', 'Data', 'Motorista', 'Pagar', 'Observação'];
var MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

var SGF_CAMPOS = {
  guia: ['guia cem'],
  dataCheg: ['data chegada balanca'], horaCheg: ['hora chegada balanca'],
  dataSaida: ['data saida patio'], horaSaida: ['hora saida patio'],
  peso: ['peso liquido'], volume: ['vlr volume'],
  placa: ['dcr equipamento cavalo'], horto: ['nom projeto'], talhao: ['cd talhao'],
  densidade: ['vlr densidade']
};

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

function processarControle_(rows, ctx) {
  var n = rows.length, info = new Array(n), grupos = {}, ordem = [];
  for (var i = 0; i < n; i++) {
    var r = rows[i], vazia = true;
    for (var c = 0; c < CTRL_COLS_ENTRADA; c++) {
      if (r[c] !== '' && r[c] !== null && r[c] !== undefined) { vazia = false; break; }
    }
    if (vazia) { info[i] = null; continue; }
    var d = r[CI.DATA];
    var x = {
      i: i, dataOk: isDate_(d), data: d,
      mot: normTxt_(r[CI.MOT]), viag: normViagem_(r[CI.VIAG]), placa: normPlaca_(r[CI.PLACA]),
      orig: txt_(r[CI.ORIG]),
      cte: txt_(r[CI.CTE]).replace(/[\s.\-]/g, ''),
      guia: txt_(r[CI.GUIA]).replace(/[\s.\-]/g, '').replace(/^0+(?=\d)/, ''),
      obs: txt_(r[CI.OBS]), ini: r[CI.INI], erros: []
    };
    x.dateKey = x.dataOk ? ctx.dateKey(d) : '';
    x.key = (x.dataOk && x.mot) ? x.dateKey + '|' + x.mot : '';
    info[i] = x;
    if (x.key) {
      if (!grupos[x.key]) { grupos[x.key] = { key: x.key, linhas: [] }; ordem.push(x.key); }
      grupos[x.key].linhas.push(x);
    }
  }

  ordem.forEach(function (k) {
    var g = grupos[k]; g.n1 = 0; g.n2 = 0; g.nViag = 0;
    g.linhas.forEach(function (l) {
      if (l.viag === '1ª') g.n1++;
      if (l.viag === '2ª') g.n2++;
      if (l.placa !== PATIO) g.nViag++;
    });
  });

  var porCte = {}, porGuia = {}, porPlacaHora = {};
  info.forEach(function (x) {
    if (!x) return;
    if (x.cte) porCte[x.cte] = (porCte[x.cte] || 0) + 1;
    if (x.guia) porGuia[x.guia] = (porGuia[x.guia] || 0) + 1;
    if (x.dataOk && x.placa && x.placa !== PATIO && isDate_(x.ini)) {
      x.pk = x.dateKey + '|' + x.placa + '|' + x.ini.getTime();
      porPlacaHora[x.pk] = (porPlacaHora[x.pk] || 0) + 1;
    }
  });

  var status = new Array(n);
  info.forEach(function (x, i) {
    if (!x) { status[i] = ''; return; }
    var e = x.erros;
    if (!x.dataOk) e.push('DATA VAZIA OU INVÁLIDA');
    if (!x.mot) e.push('FALTA MOTORISTA');
    else if (ctx.motoristas && !ctx.motoristas[x.mot]) e.push('MOTORISTA FORA DA LISTA');
    if (x.viag === '') e.push('FALTA VIAGEM (1ª/2ª)');
    else if (x.viag === '?') e.push('VIAGEM DEVE SER 1ª OU 2ª');
    if (!x.placa) e.push('FALTA PLACA (use ' + PATIO + ')');
    else if (x.placa !== PATIO && ctx.placas && !ctx.placas[x.placa]) e.push('PLACA FORA DA LISTA');
    if (x.orig) {
      if (ctx.origens && !ctx.origens[normTxt_(x.orig)]) e.push('ORIGEM FORA DA LISTA');
    } else if (CONFIG.exigirOrigem && x.placa && x.placa !== PATIO && !x.obs) {
      e.push('FALTA ORIGEM (ou explique na Observação)');
    }
    if (x.cte) {
      if (!/^\d+$/.test(x.cte)) e.push('CTE DEVE TER SÓ NÚMEROS');
      if (porCte[x.cte] > 1) e.push('CTE REPETIDO EM OUTRA LINHA');
    }
    if (x.guia) {
      if (!/^\d+$/.test(x.guia)) e.push('GUIA CEM DEVE TER SÓ NÚMEROS');
      if (porGuia[x.guia] > 1) e.push('GUIA CEM REPETIDA EM OUTRA LINHA');
    }
    var g = x.key ? grupos[x.key] : null;
    if (g) {
      if (x.viag === '2ª' && g.n1 === 0) e.push('2ª VIAGEM SEM 1ª');
      if (x.viag === '1ª' && g.n1 > 1) e.push('MAIS DE UMA 1ª VIAGEM NO DIA');
      if (x.viag === '2ª' && g.n2 > 1) e.push('MAIS DE UMA 2ª VIAGEM NO DIA');
      if (g.nViag > CONFIG.maxViagensPorDia) e.push('MAIS DE ' + CONFIG.maxViagensPorDia + ' VIAGENS NO DIA');
    }
    if (x.pk && porPlacaHora[x.pk] > 1) e.push('MESMA PLACA E HORÁRIO EM 2 LINHAS');
    status[i] = e.length ? e.join(' | ') : 'OK';
  });

  var individuais = ordem.map(function (k) {
    var g = grupos[k], l = g.linhas, f = l[0];
    for (var j = 0; j < l.length; j++) { if (l[j].viag === '1ª') { f = l[j]; break; } }
    var motivo;
    if (f.obs) motivo = f.obs;
    else if (f.placa === PATIO) motivo = PATIO;
    else if (g.nViag === 1) motivo = 'UMA VIAGEM';
    else if (g.nViag === 2) motivo = 'DUAS VIAGENS';
    else motivo = g.nViag + ' VIAGENS';
    return {
      key: k, data: f.data, placa: f.placa, mot: f.mot,
      horto: f.placa === PATIO ? PATIO : f.orig, motivo: motivo,
      ok: l.every(function (z) { return z.erros.length === 0; })
    };
  });
  return { status: status, individuais: individuais };
}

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

function limparBackupDoMes_(ss, alvo, chaveMes) {
  var bkp = lerBackup_(ss), mudou = false;
  Object.keys(bkp).forEach(function (k) {
    var d = bkp[k].data;
    if (isDate_(d) ? chaveMes(d) === alvo : k.substring(0, 7) === alvo) { delete bkp[k]; mudou = true; }
  });
  if (mudou) gravarBackup_(ss, mapaParaLinhas_(bkp));
}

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

function infoMes_(chave) {
  var p = chave.split('-'), nome = MESES[Number(p[1]) - 1];
  return { nome: nome, ano: p[0], rotulo: nome.substring(0, 3) + '-' + p[0] };
}

function nomesArquivo_(chave) {
  var r = infoMes_(chave).rotulo;
  return { ctrl: 'Arq. ' + r + ' Controle', ind: 'Arq. ' + r + ' Individual', resumo: 'Arq. ' + r + ' Resumo' };
}

function mesesPresentes_(rows, chaveMes) {
  var cont = {};
  rows.forEach(function (r) { if (isDate_(r[0])) { var k = chaveMes(r[0]); cont[k] = (cont[k] || 0) + 1; } });
  return Object.keys(cont).sort().map(function (k) { return { chave: k, linhas: cont[k] }; });
}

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

function comTrava_(ui, fn) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) { ui.alert('Outra atualização está em andamento. Tente de novo em alguns segundos.'); return null; }
  try { return fn(); } catch (err) { logErro_(err); ui.alert('Erro: ' + err.message + '\nVeja a aba ' + ABA.LOG + '.'); return null; }
  finally { lock.releaseLock(); }
}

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
  var arqP = typeof arquivarParadasDoMes_ === 'function' ? arquivarParadasDoMes_(ss, alvo) : null;
  ss.setActiveSheet(ctrl);
  ocultarArquivos_([arqC, arqI, arqR, arqP]);
  return { ctrl: sc.mes.length, ind: si.mes.length, ficaram: sc.resto.length };
}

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

function ocultarArquivos_(abas) {
  abas.forEach(function (sh) { if (sh) sh.hideSheet(); });
}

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
  var arqP = typeof arquivarParadasDoMes_ === 'function' ? arquivarParadasDoMes_(ss, alvo) : null;
  if (arqP) { ss.setActiveSheet(ctrl); arqP.hideSheet(); }
  return { ctrl: sc.mes.length, revisar: revisar };
}

function linhasResumoMes_(chave, linhaIni, ncols, meta, baseVol) {
  var p = chave.split('-'), a = Number(p[0]), m = Number(p[1]);
  var dias = new Date(a, m, 0).getDate(), out = [];
  for (var d = 1; d <= dias; d++) {
    var r = linhaIni + d - 1, row = [];
    for (var c = 0; c < ncols; c++) row.push('');
    row[0] = new Date(a, m - 1, d);
    row[2] = meta;
    row[3] = '=IF(B' + r + '="","",B' + r + '/C' + r + ')';
    row[4] = '=IF(B' + r + '="","",C' + r + '-B' + r + ')';
    row[10] = baseVol;
    row[11] = '=IF(J' + r + '="","",J' + r + '/K' + r + ')';
    row[13] = '=IF(OR(B' + r + '="",O' + r + '=""),"",B' + r + '/O' + r + ')';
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

var PARADAS = {
  nomeMenu: 'Tráfego',

  abas: { painel: 'Frota Parada', historico: 'Histórico de Paradas', listas: 'Listas', log: 'Log',
    controle: 'Controle de Tráfego', cadastro: 'Cadastro', porMes: 'Paradas por mês' },

  colStatusControle: 12,

  colMotivoControle: 13,

  motivoVazio: 'Usuário deixou em branco',

  custoHora: 250,

  prefixoId: 'OCO-',

  colStatusListas: 8,

  statusPadrao: [
    ['DISPONÍVEL', 'NÃO'],
    ['EM VIAGEM', 'NÃO'],
    ['MANUTENÇÃO', 'SIM'],
    ['SEM NOTA', 'SIM'],
    ['SEM MOTORISTA', 'SIM']
  ],

  fusoHorario: 'America/Sao_Paulo',

  atualizarACadaMinuto: true
};

var PAR_CAB = ['Prefixo', 'Placa', 'Status', 'Início da parada', 'Fim da parada', 'Tempo parado', 'Motivo', 'Observações',
  'Parada aberta (auto)'];
var PAR_LIN_CAB = 8;
var PC = { PREF: 1, PLACA: 2, STATUS: 3, INI: 4, FIM: 5, TEMPO: 6, MOTIVO: 7, OBS: 8, ABERTA: 9 };
var PAR_NCOLS = 9;

var HIST_CAB = ['ID', 'Registrado em', 'Prefixo', 'Placa', 'Tipo de parada', 'Motivo', 'Início', 'Fim', 'Tempo parado',
  'Observações', 'Custo estimado (R$)'];
var HIST_NCOLS = 11;

var PROTECAO_PARADAS = 'frota-parada:auto';
var FMT_DATA_HORA = 'dd/mm/yyyy hh:mm';

function colunasStatus_() {
  var c = PARADAS.colStatusListas;
  return 'colunas ' + String.fromCharCode(64 + c) + ' e ' + String.fromCharCode(65 + c);
}

function pDataHora_(d) {
  var z = function (n) { return (n < 10 ? '0' : '') + n; };
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
function pToast_(msg) { SpreadsheetApp.getActive().toast(msg, PARADAS.nomeMenu, 8); }

function pLog_(aba, celula, antes, depois, obs) {
  var sh = SpreadsheetApp.getActive().getSheetByName(PARADAS.abas.log);
  if (sh) sh.appendRow([new Date(), aba, celula, antes, depois, obs || '']);
}
function pLogErro_(err) {
  try { pLog_('(erro)', '', '', '', String(err && err.stack ? err.stack : err)); } catch (x) { }
}

function placasDaListas_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.listas);
  if (!sh) return [];
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn() || 1).getValues()[0].map(normTxt_), col = colunaQueComeca_(cab, 'PLACA') + 1;
  if (col < 1) return [];
  return sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).getValues()
    .map(function (r) { return placaLimpa_(r[0]); })
    .filter(function (p) { return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p); });
}

function tabelaStatus_(linhas) {
  var t = {};
  (linhas || []).forEach(function (r) {
    var nome = txt_(r[0]);
    if (!nome) return;
    t[normTxt_(nome)] = { nome: nome, parada: /^S/.test(normTxt_(r[1])) };
  });
  return t;
}

function transicaoParada_(aberta, novo, tabela) {
  var a = normTxt_(aberta), n = normTxt_(novo), info = tabela[n];
  var r = { fechar: false, abrir: false, desconhecido: n !== '' && !info, nome: info ? info.nome : txt_(novo) };
  if (a && a === n) return r;
  r.fechar = a !== '';
  r.abrir = !!(info && info.parada);
  return r;
}

function proximoIdParada_(ids, prefixo) {
  var max = 0;
  (ids || []).forEach(function (v) {
    var m = String(v || '').match(/(\d+)\s*$/);
    if (m) max = Math.max(max, Number(m[1]));
  });
  return function () {
    max++;
    var s = String(max);
    while (s.length < 3) s = '0' + s;
    return prefixo + s;
  };
}

function duracaoDias_(ini, fim) {
  if (!isDate_(ini) || !isDate_(fim)) return '';
  return Math.max(0, (fim.getTime() - ini.getTime()) / 86400000);
}

function custoParada_(dias) {
  if (!PARADAS.custoHora || dias === '') return '';
  return Math.round(dias * 24 * PARADAS.custoHora * 100) / 100;
}

function linhaHistorico_(id, agora, p) {
  var dias = duracaoDias_(p.inicio, p.fim);
  return [id, agora, p.prefixo, p.placa, p.tipo, p.motivo || '', p.inicio, p.fim, dias, p.obs || '', custoParada_(dias)];
}

function dataHoraBr_(v) {
  if (isDate_(v)) return v;
  var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
}

function virgulaParaPontoVirgula_(f) {
  var out = '', aspas = false;
  for (var i = 0; i < f.length; i++) {
    var ch = f.charAt(i);
    if (ch === '"') aspas = !aspas;
    out += (ch === ',' && !aspas) ? ';' : ch;
  }
  return out;
}

function lerTabelaStatus_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.listas);
  if (!sh) return {};
  return tabelaStatus_(sh.getRange(2, PARADAS.colStatusListas, Math.max(sh.getMaxRows() - 1, 1), 2).getValues());
}

function paradasAoEditar_(e) {
  var r1 = Math.max(e.range.getRow(), PAR_LIN_CAB + 1), r2 = e.range.getLastRow();
  var c1 = e.range.getColumn(), c2 = e.range.getLastColumn(), toca = function (c) { return c1 <= c && c2 >= c; };
  if (r2 < r1 || (!toca(PC.STATUS) && !toca(PC.MOTIVO))) return;
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(15000)) {
    pToast_('Outra atualização está em andamento. Escolha o status de novo em alguns segundos.');
    return;
  }
  try {
    var ss = SpreadsheetApp.getActive(), painel = e.range.getSheet();
    var res = toca(PC.STATUS) ? aplicarStatus_(ss, painel, r1, r2, new Date()) : { desconhecidos: [], mensagens: [] };
    var placas = painel.getRange(r1, PC.PLACA, r2 - r1 + 1, 1).getValues().map(function (r) { return r[0]; });
    try { refletirNoControle_(ss, placas); } catch (err2) { pLogErro_(err2); }
    if (res.desconhecidos.length) {
      pToast_('Status que não está na tabela da aba ' + PARADAS.abas.listas + ' (' + colunasStatus_() + '): ' + res.desconhecidos.join(', ') +
        '. Ele não conta como parada até ser cadastrado lá.');
    } else if (res.mensagens.length) {
      pToast_(res.mensagens.slice(0, 3).join('\n') + (res.mensagens.length > 3 ? '\n...' : ''));
    }
  } finally {
    lock.releaseLock();
  }
}

function aplicarStatus_(ss, painel, r1, r2, agora) {
  var tabela = lerTabelaStatus_(ss), n = r2 - r1 + 1;
  var v = painel.getRange(r1, 1, n, PAR_NCOLS).getValues();
  var datas = v.map(function (r) { return [r[PC.INI - 1], r[PC.FIM - 1]]; });
  var textos = v.map(function (r) { return [r[PC.MOTIVO - 1], r[PC.OBS - 1]]; });
  var abertas = v.map(function (r) { return [r[PC.ABERTA - 1]]; });
  var hist = [], res = { abertas: 0, fechadas: 0, desconhecidos: [], mensagens: [] }, mudou = false;

  v.forEach(function (r, i) {
    var placa = placaLimpa_(r[PC.PLACA - 1]), prefixo = r[PC.PREF - 1];
    var t = transicaoParada_(r[PC.ABERTA - 1], r[PC.STATUS - 1], tabela);
    var quem = (prefixo ? prefixo + ' ' : '') + (placa || 'linha ' + (r1 + i));
    if (t.desconhecido && res.desconhecidos.indexOf(t.nome) < 0) res.desconhecidos.push(t.nome);
    if (!t.fechar && !t.abrir) return;
    mudou = true;
    if (t.fechar) {
      hist.push({ prefixo: prefixo, placa: placa, tipo: txt_(r[PC.ABERTA - 1]), inicio: dataHoraBr_(r[PC.INI - 1]), fim: agora,
        motivo: txt_(r[PC.MOTIVO - 1]) || PARADAS.motivoVazio, obs: txt_(r[PC.OBS - 1]) });
      datas[i][1] = agora;
      textos[i] = ['', ''];
      abertas[i] = [''];
      res.fechadas++;
      if (!t.abrir) res.mensagens.push('✅ ' + quem + ': parada encerrada e guardada no histórico.');
    }
    if (t.abrir) {
      datas[i] = [agora, ''];
      abertas[i] = [t.nome];
      res.abertas++;
      res.mensagens.push('⏱️ ' + quem + ': início da parada gravado (' + t.nome + ').');
    }
  });

  if (mudou) {
    painel.getRange(r1, PC.INI, n, 2).setValues(datas).setNumberFormat(FMT_DATA_HORA);
    painel.getRange(r1, PC.MOTIVO, n, 2).setValues(textos);
    painel.getRange(r1, PC.ABERTA, n, 1).setValues(abertas);
  }
  if (hist.length) gravarHistoricoParadas_(ss, hist, agora);
  return res;
}

function gravarHistoricoParadas_(ss, paradas, agora) {
  var sh = ss.getSheetByName(PARADAS.abas.historico) || prepararHistorico_(ss);
  var ult = ultimaLinhaCom_(sh, 1);
  var ids = ult >= 2 ? sh.getRange(2, 1, ult - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  var novoId = proximoIdParada_(ids, PARADAS.prefixoId);
  var linhas = paradas.map(function (p) { return linhaHistorico_(novoId(), agora, p); });
  if (ult + linhas.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), linhas.length + 50);
  sh.getRange(ult + 1, 1, linhas.length, HIST_NCOLS).setValues(linhas);
  formatarLinhasHistorico_(sh, ult + 1, linhas.length);
}

function formatarLinhasHistorico_(sh, r, n) {
  sh.getRange(r, 2, n, 1).setNumberFormat(FMT_DATA_HORA);
  sh.getRange(r, 7, n, 2).setNumberFormat(FMT_DATA_HORA);
  sh.getRange(r, 9, n, 1).setNumberFormat('[h]:mm');
  sh.getRange(r, 11, n, 1).setNumberFormat('"R$" #,##0.00');
}

function ultimaLinhaCom_(sh, col) {
  var v = sh.getRange(1, col, sh.getMaxRows(), 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (txt_(v[i][0]) !== '') return i + 1;
  return 1;
}

var COR = {
  marinho: '#1F3864', vermelho: '#C62828', verde: '#2E7D32', laranja: '#EF6C00', roxo: '#6A1B9A', azul: '#1565C0',
  vinho: '#8E0000', cinza: '#455A64',
  vermelhoClaro: '#FDECEA', verdeClaro: '#E8F5E9', laranjaClaro: '#FFF3E0', roxoClaro: '#F3E5F5', azulClaro: '#E3F2FD',
  marinhoClaro: '#E8EAF6', cinzaClaro: '#ECEFF1', linhaParada: '#FFEBEE', zebra: '#F5F7FA', borda: '#CFD8DC'
};
var FONTE = 'Arial';

function setFormulaLocal_(range, f) {
  range.setFormula(f);
  SpreadsheetApp.flush();
  if (/^#(ERROR|NAME)/.test(String(range.getDisplayValue()))) range.setFormula(virgulaParaPontoVirgula_(f));
}

function cabecalho_(sh, linha, titulos, cor) {
  sh.getRange(linha, 1, 1, titulos.length).setValues([titulos])
    .setFontFamily(FONTE).setFontSize(10).setFontWeight('bold').setFontColor('#FFFFFF').setBackground(cor)
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(linha, 34);
  sh.setFrozenRows(linha);
}

function prepararTabelaStatus_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.listas), c = PARADAS.colStatusListas;
  if (!sh) throw new Error('Aba ' + PARADAS.abas.listas + ' não encontrada.');
  var cab = sh.getRange(1, c, 1, 2).getValues()[0];
  var corpo = sh.getRange(2, c, Math.max(sh.getMaxRows() - 1, 1), 2).getValues();
  var vazia = corpo.every(function (r) { return txt_(r[0]) === '' && txt_(r[1]) === ''; });
  if (txt_(cab[0]) !== '' && normTxt_(cab[0]).indexOf('STATUS') !== 0) {
    throw new Error('As ' + colunasStatus_() + ' da aba ' + PARADAS.abas.listas +
      ' já têm outra coisa ("' + cab[0] + '"). Mude PARADAS.colStatusListas no código para colunas livres.');
  }
  sh.getRange(1, c, 1, 2).setValues([['Status da frota', 'Conta como parada? (SIM/NÃO)']])
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground(COR.marinho).setHorizontalAlignment('center').setWrap(true);
  if (vazia) sh.getRange(2, c, PARADAS.statusPadrao.length, 2).setValues(PARADAS.statusPadrao);
  sh.getRange(2, c + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setHorizontalAlignment('center').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['SIM', 'NÃO'], true).setAllowInvalid(false)
      .setHelpText('SIM = o caminhão está parado (conta tempo e vai para o histórico). NÃO = está rodando ou disponível.').build());
  sh.setColumnWidth(c, 260);
  sh.setColumnWidth(c + 1, 130);
  return vazia;
}

function abrirEspacoParaPainel_(sh) {
  if (PAR_LIN_CAB <= 1 || normTxt_(sh.getRange(1, PC.PLACA).getValue()) !== 'PLACA') return false;
  var faixa = sh.getRange(1, 11, Math.min(60, sh.getMaxRows()), Math.max(sh.getMaxColumns() - 10, 1));
  faixa.breakApart();
  faixa.clear();
  sh.insertRowsBefore(1, PAR_LIN_CAB - 1);
  return true;
}

function prepararPainel_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.painel);
  if (!sh) { sh = ss.insertSheet(PARADAS.abas.painel); sh.setTabColor(COR.vermelho); }
  abrirEspacoParaPainel_(sh);
  var L1 = PAR_LIN_CAB + 1, n = sh.getMaxRows() - PAR_LIN_CAB;
  var nc = Math.min(sh.getMaxColumns(), 20);

  sh.getRange(1, 1, sh.getMaxRows(), nc).setFontFamily(FONTE).setVerticalAlignment('middle');
  sh.getRange(L1, 1, n, PAR_NCOLS).setFontSize(10).setFontColor('#263238').setBackground(null).setFontWeight('normal');
  sh.setRowHeights(L1, n, 24);
  cabecalho_(sh, PAR_LIN_CAB, PAR_CAB, COR.marinho);
  sh.getRange(PAR_LIN_CAB, PC.TEMPO).setBackground(COR.cinza);
  sh.getRange(PAR_LIN_CAB, PC.ABERTA).setBackground(COR.cinza);
  sh.getRange(L1, PC.PREF, n, 5).setHorizontalAlignment('center');
  sh.getRange(L1, PC.PLACA, n, 1).setFontWeight('bold');
  sh.getRange(L1, PC.STATUS, n, 1).setFontWeight('bold').setFontSize(9);
  sh.getRange(L1, PC.INI, n, 2).setNumberFormat(FMT_DATA_HORA);
  sh.getRange(L1, PC.TEMPO, n, 1).setNumberFormat('[h]:mm').setBackground(COR.cinzaClaro).setFontWeight('bold');
  sh.getRange(L1, PC.MOTIVO, n, 2).setWrap(true);
  sh.getRange(L1, PC.TEMPO).setValue('');
  setFormulaLocal_(sh.getRange(L1, PC.TEMPO),
    '=ARRAYFORMULA(IF(B' + L1 + ':B="","",IF(D' + L1 + ':D="","-",IF(E' + L1 + ':E="",NOW()-D' + L1 + ':D,E' + L1 + ':E-D' + L1 + ':D))))');

  var listas = ss.getSheetByName(PARADAS.abas.listas), c = PARADAS.colStatusListas;
  sh.getRange(L1, PC.STATUS, n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(listas.getRange(2, c, Math.max(listas.getMaxRows() - 1, 1), 1), true).setAllowInvalid(false)
    .setHelpText('Escolha o status. Opção nova: menu ' + PARADAS.nomeMenu + ' > Frota parada > Cadastrar status.').build());

  var I = '$I' + L1, C = '$C' + L1, regra = function (f) { return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(f); };
  sh.setConditionalFormatRules([
    regra('=' + I + '<>""').setBackground(COR.vermelho).setFontColor('#FFFFFF').setRanges([sh.getRange(L1, PC.STATUS, n, 1)]).build(),
    regra('=AND(' + I + '<>"",$F' + L1 + '>=1)').setFontColor(COR.vermelho).setRanges([sh.getRange(L1, PC.TEMPO, n, 1)]).build(),
    regra('=' + I + '<>""').setBackground(COR.linhaParada)
      .setRanges([sh.getRange(L1, 1, n, 2), sh.getRange(L1, PC.INI, n, 2), sh.getRange(L1, PC.MOTIVO, n, 2)]).build(),
    regra('=' + C + '="DISPONÍVEL"').setBackground(COR.verdeClaro).setFontColor(COR.verde).setRanges([sh.getRange(L1, PC.STATUS, n, 1)]).build(),
    regra('=' + C + '<>""').setBackground(COR.azulClaro).setFontColor(COR.azul).setRanges([sh.getRange(L1, PC.STATUS, n, 1)]).build(),
    regra('=AND($B' + L1 + '<>"",ISEVEN(ROW()))').setBackground(COR.zebra)
      .setRanges([sh.getRange(L1, 1, n, 2), sh.getRange(L1, PC.INI, n, 2), sh.getRange(L1, PC.MOTIVO, n, 2)]).build()
  ]);

  montarPainelTopo_(sh);
  [75, 95, 290, 130, 130, 85, 220, 220, 150].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.hideColumns(PC.ABERTA);
  sh.setHiddenGridlines(true);
  bordasTabela_(sh);
  return sh;
}

function bordasTabela_(sh) {
  var S = SpreadsheetApp.BorderStyle, ult = ultimaLinhaPainel_(sh), nc = PAR_NCOLS - 1;
  var resto = sh.getMaxRows() - ult;
  if (resto > 0) sh.getRange(ult + 1, 1, resto, nc).setBorder(false, false, false, false, false, false);
  var t = sh.getRange(PAR_LIN_CAB, 1, ult - PAR_LIN_CAB + 1, nc);
  t.setBorder(true, true, true, true, true, true, COR.borda, S.SOLID);
  t.setBorder(true, true, true, true, null, null, COR.marinho, S.SOLID_MEDIUM);
  sh.getRange(PAR_LIN_CAB, 1, 1, nc).setBorder(null, null, true, null, true, null, '#FFFFFF', S.SOLID);
  sh.getRange(1, 1, PAR_LIN_CAB - 1, nc).setBorder(true, true, true, true, null, null, COR.marinho, S.SOLID_MEDIUM);
}

function cartao_(sh, linha, col, ncols, titulo, formula, cor, corClara, formato) {
  desenharCartao_(sh, linha, col, ncols, titulo, cor, corClara, { formato: formato });
  setFormulaLocal_(sh.getRange(linha + 1, col), formula);
}

function montarPainelTopo_(sh) {
  var topo = sh.getRange(1, 1, PAR_LIN_CAB - 1, PAR_NCOLS - 1), L1 = PAR_LIN_CAB + 1;
  topo.breakApart();
  topo.clear();
  var H = "'" + PARADAS.abas.historico.replace(/'/g, "''") + "'!", Ls = "'" + PARADAS.abas.listas.replace(/'/g, "''") + "'!";
  var cs = String.fromCharCode(64 + PARADAS.colStatusListas), mes = '">="&(EOMONTH(TODAY(),-1)+1)';
  var B = 'B' + L1 + ':B', D = 'D' + L1 + ':D', I = 'I' + L1 + ':I', Cc = 'C' + L1 + ':C';

  sh.getRange(1, 1, 1, PAR_NCOLS - 1).merge().setValue('🚛   PAINEL DA FROTA PARADA')
    .setBackground(COR.marinho).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(16).setHorizontalAlignment('center');
  sh.setRowHeight(1, 40);

  cartao_(sh, 2, 1, 2, 'CAMINHÕES', '=COUNTA(' + B + ')', COR.marinho, COR.marinhoClaro, '0');
  cartao_(sh, 2, 3, 1, 'PARADOS AGORA', '=COUNTIF(' + I + ',"?*")', COR.vermelho, COR.vermelhoClaro, '0');
  cartao_(sh, 2, 4, 2, 'RODANDO / DISPONÍVEIS', '=A3-C3', COR.verde, COR.verdeClaro, '0');
  cartao_(sh, 2, 6, 2, 'TAXA DE PARADOS', '=IF(A3=0,0,C3/A3)', COR.laranja, COR.laranjaClaro, '0%');
  cartao_(sh, 2, 8, 1, 'PARADA MAIS LONGA AGORA', '=IFERROR(MAX(FILTER(NOW()-' + D + ',' + I + '<>"")),0)', COR.roxo, COR.roxoClaro, '[h]:mm');
  cartao_(sh, 4, 1, 2, 'PARADAS NO MÊS', '=COUNTIFS(' + H + 'H2:H,' + mes + ')', COR.azul, COR.azulClaro, '0');
  cartao_(sh, 4, 3, 1, 'HORAS PARADAS NO MÊS', '=SUMIFS(' + H + 'I2:I,' + H + 'H2:H,' + mes + ')', COR.azul, COR.azulClaro, '[h]:mm');
  cartao_(sh, 4, 4, 2, 'CUSTO ESTIMADO NO MÊS', '=SUMIFS(' + H + 'K2:K,' + H + 'H2:H,' + mes + ')', COR.vinho, COR.vermelhoClaro, '"R$" #,##0');
  cartao_(sh, 4, 6, 2, 'ENCERRADAS HOJE', '=COUNTIFS(' + H + 'H2:H,">="&TODAY())', COR.verde, COR.verdeClaro, '0');
  cartao_(sh, 4, 8, 1, 'ATUALIZADO EM', '=NOW()', COR.cinza, COR.cinzaClaro, 'dd/mm hh:mm');
  [2, 4].forEach(function (r) { sh.setRowHeight(r, 22); sh.setRowHeight(r + 1, 46); });

  var f = function (x) { return 'FILTER(' + x + ',' + I + '<>"")'; };
  var faixa = function (linha, rotulo, cor, corClara, formula, altura) {
    sh.getRange(linha, 1, 1, 2).merge().setValue(rotulo).setBackground(cor).setFontColor('#FFFFFF').setFontWeight('bold')
      .setFontSize(10).setHorizontalAlignment('center').setWrap(true);
    sh.getRange(linha, 3, 1, PAR_NCOLS - 3).merge().setBackground(corClara).setFontColor(cor).setFontWeight('bold')
      .setFontSize(10).setWrap(true).setHorizontalAlignment('left');
    setFormulaLocal_(sh.getRange(linha, 3), formula);
    sh.setRowHeight(linha, altura);
  };
  faixa(6, '🔴 PARADOS AGORA', COR.vermelho, COR.vermelhoClaro, '=IFERROR(TEXTJOIN("     •     ",TRUE,SORT(' +
    f(B + '&"  ("&' + I + '&", há "&TEXT(NOW()-' + D + ',"[h]:mm")&"h)"') + ',' + f(D) + ',TRUE,' + f(B) + ',TRUE)),"Nenhum caminhão parado ✅")', 48);
  faixa(7, '📊 POR STATUS', COR.marinho, COR.marinhoClaro, '=TEXTJOIN("     •     ",TRUE,ARRAYFORMULA(IF(' + Ls + cs + '2:' + cs +
    '="","",' + Ls + cs + '2:' + cs + '&": "&COUNTIF(' + Cc + ',' + Ls + cs + '2:' + cs + '))))', 30);
}

function prepararHistorico_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.historico);
  if (!sh) { sh = ss.insertSheet(PARADAS.abas.historico); sh.setTabColor(COR.vinho); }
  cabecalho_(sh, 1, HIST_CAB, COR.marinho);
  var n = sh.getMaxRows() - 1;
  sh.getRange(2, 1, n, HIST_NCOLS).setFontFamily(FONTE).setFontSize(10).setVerticalAlignment('middle');
  sh.getRange(2, 1, n, 5).setHorizontalAlignment('center');
  sh.getRange(2, 7, n, 3).setHorizontalAlignment('center');
  sh.getRange(2, 1, n, 1).setFontWeight('bold');
  sh.getRange(2, 9, n, 1).setFontWeight('bold');
  sh.getRange(2, 11, n, 1).setFontColor(COR.vinho);
  sh.getBandings().forEach(function (b) { b.remove(); });
  sh.getRange(1, 1, sh.getMaxRows(), HIST_NCOLS).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(COR.marinho).setFirstRowColor('#FFFFFF').setSecondRowColor('#F5F7FA');
  [90, 130, 75, 95, 220, 230, 135, 135, 95, 280, 130].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  return sh;
}

function protegerParadas_(ss) {
  var painel = ss.getSheetByName(PARADAS.abas.painel), hist = ss.getSheetByName(PARADAS.abas.historico);
  [painel, hist].forEach(function (sh) {
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
      if (p.getDescription() === PROTECAO_PARADAS) p.remove();
    });
  });
  var L1 = PAR_LIN_CAB + 1, n = painel.getMaxRows() - PAR_LIN_CAB;
  [
    painel.getRange(1, 1, PAR_LIN_CAB, PAR_NCOLS),
    painel.getRange(L1, PC.TEMPO, n, 1),
    painel.getRange(L1, PC.ABERTA, n, 1),
    hist.getRange(1, 1, hist.getMaxRows(), HIST_NCOLS)
  ].forEach(function (r) { r.protect().setDescription(PROTECAO_PARADAS).setWarningOnly(true); });
}

function ultimaLinhaPainel_(painel) { return Math.max(ultimaLinhaCom_(painel, PC.PLACA), PAR_LIN_CAB); }

function incluirPlacasNoPainel_(ss) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  var ja = {}, L1 = PAR_LIN_CAB + 1;
  var ult = ultimaLinhaPainel_(painel);
  if (ult >= L1) painel.getRange(L1, PC.PLACA, ult - L1 + 1, 1).getValues().forEach(function (r) { ja[placaLimpa_(r[0])] = true; });
  var novas = placasDaListas_(ss).filter(function (p) {
    if (!p || ja[p]) return false;
    ja[p] = true;
    return true;
  });
  if (novas.length) {
    if (ult + novas.length > painel.getMaxRows()) painel.insertRowsAfter(painel.getMaxRows(), novas.length + 20);
    painel.getRange(ult + 1, PC.PLACA, novas.length, 2).setValues(novas.map(function (p) { return [p, 'DISPONÍVEL']; }));
    bordasTabela_(painel);
  }
  return novas.length;
}

function adicionarMenuParadas_(menu) {
  var sub = SpreadsheetApp.getUi().createMenu('Frota parada')
    .addItem('Cadastrar status', 'cadastrarStatusFrota')
    .addItem('Incluir placas novas da aba Listas', 'atualizarCaminhoesParados')
    .addItem('Reaplicar Status da placa das linhas selecionadas (Controle)', 'reaplicarStatusSelecionado')
    .addSeparator()
    .addItem('Arquivar paradas de meses anteriores', 'arquivarParadasAntigas')
    .addItem('Configurar / refazer o visual', 'configurarParadas');
  return menu.addSeparator().addSubMenu(sub);
}

function cadastrarStatusFrota() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(PARADAS.abas.listas), c = PARADAS.colStatusListas;
  if (!sh || normTxt_(sh.getRange(1, c).getValue()).indexOf('STATUS') !== 0) {
    ui.alert('Rode antes: menu ' + PARADAS.nomeMenu + ' > Frota parada > Configurar.');
    return;
  }
  var t = perguntar_('Cadastrar status da frota', 'Digite o nome do status (ex.: BORRACHARIA, AGUARDANDO PEÇA):');
  if (t === null) return;
  var nome = txt_(t).toUpperCase().replace(/\s+/g, ' ');
  if (normTxt_(nome).length < 3) { ui.alert('Digite um nome com pelo menos 3 letras.'); return; }
  var tabela = lerTabelaStatus_(ss), chave = normTxt_(nome);
  if (tabela[chave]) {
    ui.alert('Este status já existe: ' + tabela[chave].nome + ' (conta como parada: ' + (tabela[chave].parada ? 'SIM' : 'NÃO') + ').\n\n' +
      'Para mudar o SIM/NÃO, altere na aba ' + PARADAS.abas.listas + ' (' + colunasStatus_() + ').');
    return;
  }
  var parecidos = Object.keys(tabela).filter(function (k) { return distancia_(k, chave) <= 2; }).map(function (k) { return tabela[k].nome; });
  if (parecidos.length && ui.alert('Status parecido já existe', parecidos.join('\n') + '\n\nÉ outro status mesmo?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  var r = ui.alert('"' + nome + '" conta como parada?',
    'SIM: o caminhão está PARADO. Conta o tempo, aparece em "Parados agora" e vai para o histórico (ex.: MANUTENÇÃO).\n\n' +
    'NÃO: o caminhão está rodando ou disponível (ex.: EM VIAGEM).', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES && r !== ui.Button.NO) return;
  var v = sh.getRange(2, c, Math.max(sh.getMaxRows() - 1, 1), 1).getValues(), linha = -1;
  for (var i = 0; i < v.length; i++) { if (txt_(v[i][0]) === '') { linha = i + 2; break; } }
  if (linha < 0) { sh.insertRowsAfter(sh.getMaxRows(), 10); linha = v.length + 2; }
  var conta = r === ui.Button.YES ? 'SIM' : 'NÃO';
  sh.getRange(linha, c, 1, 2).setValues([[nome, conta]]);
  pLog_(PARADAS.abas.listas, String.fromCharCode(64 + c) + linha, '', nome + ' / ' + conta, 'Status da frota cadastrado');
  ui.alert('Status cadastrado: ' + nome + ' (conta como parada: ' + conta + ').\nJá aparece na lista suspensa da aba ' + PARADAS.abas.painel + '.');
}

function conferirFuso_(ss, ui) {
  var fuso = ss.getSpreadsheetTimeZone(), certo = PARADAS.fusoHorario;
  if (!certo || fuso === certo) return;
  var r = ui.alert('Fuso horário da planilha',
    'Esta planilha está no fuso "' + fuso + '", e por isso os horários aparecem errados (ex.: o início da parada).\n\n' +
    'Mudar para "' + certo + '" (horário de Brasília)?', ui.ButtonSet.YES_NO);
  if (r === ui.Button.YES) {
    ss.setSpreadsheetTimeZone(certo);
    pLog_('(planilha)', '', fuso, certo, 'Fuso horário corrigido');
  }
}

function configurarParadas() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  try {
    conferirFuso_(ss, ui);
    var tabelaNova = prepararTabelaStatus_(ss);
    prepararHistorico_(ss);
    prepararPainel_(ss);
    protegerParadas_(ss);
    var placas = incluirPlacasNoPainel_(ss);
    var colControle = prepararColunaStatusControle_(ss);
    if (PARADAS.atualizarACadaMinuto && ss.setRecalculationInterval) {
      ss.setRecalculationInterval(SpreadsheetApp.RecalculationInterval.MINUTE);
    }
    pLog_(PARADAS.abas.painel, '', '', '', 'Frota parada configurada');
    ui.alert('Frota parada configurada',
      'Abas "' + PARADAS.abas.painel + '" e "' + PARADAS.abas.historico + '" prontas.\n' +
      (tabelaNova ? 'Tabela de status criada na aba ' + PARADAS.abas.listas + ' (' + colunasStatus_() + '). Confira o SIM/NÃO de cada opção.\n' : '') +
      (placas ? placas + ' placa(s) da aba ' + PARADAS.abas.listas + ' incluída(s) no painel.\n' : '') +
      (colControle ? 'Coluna "Status da placa" pronta no ' + PARADAS.abas.controle + ' (coluna ' + String.fromCharCode(64 + PARADAS.colStatusControle) + ').\n' : '') +
      '\nPróximo passo: escolha o status de cada caminhão na aba ' + PARADAS.abas.painel + ' ou na coluna Status da placa do ' + PARADAS.abas.controle + '.',
      ui.ButtonSet.OK);
  } catch (err) {
    pLogErro_(err);
    ui.alert('Não deu para configurar', err.message, ui.ButtonSet.OK);
  }
}

function atualizarCaminhoesParados() {
  var n = incluirPlacasNoPainel_(SpreadsheetApp.getActive());
  SpreadsheetApp.getUi().alert(n ? n + ' placa(s) incluída(s) no painel.' : 'Todas as placas da aba ' + PARADAS.abas.listas + ' já estão no painel.');
}

var CT = { MOT: 2, PLACA: 4, INI: 6, OBS: 11 };
var NOMES_VAZIOS = ['', 'VAGO', 'SEM FOLGUISTA', '-'];
var CAB_STATUS_CONTROLE = 'Status da placa (vai para a Frota Parada)';

function nomeCadastro_(v) { var n = normTxt_(v); return NOMES_VAZIOS.indexOf(n) >= 0 ? '' : n; }

function hhmm_(v) {
  var h, m;
  if (isDate_(v)) { h = v.getHours(); m = v.getMinutes(); }
  else if (typeof v === 'number' && v >= 0 && v < 1) { var t = Math.round(v * 1440); h = Math.floor(t / 60); m = t % 60; }
  else {
    var x = String(v === null || v === undefined ? '' : v).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!x) return '';
    h = Number(x[1]); m = Number(x[2]);
  }
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function lerCadastroFrota_(linhas) {
  if (!linhas || linhas.length < 2) return [];
  var cab = linhas[0].map(normTxt_);
  var achar = function (txt) { return colunaQueComeca_(cab, txt); };
  var c = { placa: achar('PLACA'), turno: achar('TURNO'), hora: achar('HORARIO'), fixo: achar('MOTORISTA'), folg: achar('FOLGUISTA') };
  if (c.placa < 0 || c.fixo < 0) return [];
  return linhas.slice(1).map(function (r) {
    return {
      placa: placaLimpa_(r[c.placa]), turno: c.turno >= 0 ? txt_(r[c.turno]) : '',
      horario: c.hora >= 0 && hhmm_(r[c.hora]) ? r[c.hora] : '',
      fixo: nomeCadastro_(r[c.fixo]), folguista: c.folg >= 0 ? nomeCadastro_(r[c.folg]) : ''
    };
  }).filter(function (x) { return x.placa && (x.fixo || x.folguista); });
}

function vagasDoMotorista_(cad, mot) {
  var n = normTxt_(mot);
  if (!n) return { tipo: '', vagas: [] };
  var f = cad.filter(function (x) { return x.fixo === n; });
  if (f.length) return { tipo: 'fixo', vagas: f };
  var g = cad.filter(function (x) { return x.folguista === n; });
  return { tipo: g.length ? 'folguista' : '', vagas: g };
}

function placasUnicas_(vagas) {
  var u = [];
  vagas.forEach(function (v) { if (u.indexOf(v.placa) < 0) u.push(v.placa); });
  return u;
}

function sugestaoCadastro_(cad, linha, motAnterior, editouMot, editouPlaca) {
  var out = { aviso: '' }, v = vagasDoMotorista_(cad, linha.mot);
  var ant = motAnterior ? vagasDoMotorista_(cad, motAnterior).vagas : [];
  var placaAtual = placaLimpa_(linha.placa), iniAtual = hhmm_(linha.ini);
  var placaFinal = placaAtual;

  if (editouMot) {
    var placaEraAuto = placaAtual === '' || ant.some(function (a) { return a.placa === placaAtual; });
    var u = placasUnicas_(v.vagas);
    if (placaEraAuto) {
      if (u.length === 1) placaFinal = u[0];
      else if (placaAtual !== '') placaFinal = '';
    }
    if (placaFinal !== placaAtual) out.placa = placaFinal;
    var iniEraAuto = iniAtual === '' || ant.some(function (a) { return hhmm_(a.horario) === iniAtual; });
    var vaga = v.vagas.filter(function (x) { return x.placa === placaFinal; });
    if (iniEraAuto) {
      if (vaga.length === 1 && vaga[0].horario && hhmm_(vaga[0].horario) !== iniAtual) out.ini = vaga[0].horario;
      else if (!vaga.length && iniAtual !== '' && ant.length) out.ini = '';
    }
    if (v.tipo === 'folguista' && u.length > 1 && !placaFinal) {
      out.aviso = linha.mot + ' é folguista: escolha a placa (' + v.vagas.map(function (x) {
        return x.placa + (x.horario ? ' ' + hhmm_(x.horario) : '');
      }).join(', ') + ').';
    }
  } else if (editouPlaca && placaAtual) {
    var vg = v.vagas.filter(function (x) { return x.placa === placaAtual; });
    var iniAuto = iniAtual === '' || v.vagas.some(function (a) { return hhmm_(a.horario) === iniAtual; });
    if (vg.length === 1 && vg[0].horario && iniAuto && hhmm_(vg[0].horario) !== iniAtual) out.ini = vg[0].horario;
  }
  return out;
}

function controleAoEditar_(e) {
  try {
    var ss = SpreadsheetApp.getActive(), sh = e.range.getSheet();
    var r1 = Math.max(e.range.getRow(), 2), r2 = e.range.getLastRow(), c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (r2 < r1) return;
    var toca = function (c) { return c1 <= c && c2 >= c; }, msgs = [], placaMudou = {};
    if (toca(CT.MOT) || toca(CT.PLACA)) {
      var unica = r1 === r2 && c1 === c2, rf = Math.min(r2, r1 + 499);
      var pc = preencherPeloCadastro_(ss, sh, r1, rf, toca(CT.MOT), toca(CT.PLACA), unica ? e.oldValue : '');
      msgs = msgs.concat(pc.avisos);
      pc.linhasPlaca.forEach(function (l) { placaMudou[l] = true; });
      if (toca(CT.PLACA)) for (var l = r1; l <= rf; l++) placaMudou[l] = true;
    }
    if (toca(PARADAS.colStatusControle)) {
      msgs = msgs.concat(statusPeloControle_(ss, sh, r1, r2));
    } else if (toca(PARADAS.colMotivoControle)) {
      msgs = msgs.concat(motivoPeloControle_(ss, sh, r1, r2));
    } else {
      var linhas = Object.keys(placaMudou).map(Number);
      if (linhas.length) msgs = msgs.concat(trazerStatusDaPlaca_(ss, sh, linhas));
    }
    if (msgs.length) pToast_(msgs.slice(0, 3).join('\n') + (msgs.length > 3 ? '\n...' : ''));
  } catch (err) {
    pLogErro_(err);
  }
}

function preencherPeloCadastro_(ss, ctrl, r1, r2, editouMot, editouPlaca, motAnterior) {
  var cadSh = ss.getSheetByName(PARADAS.abas.cadastro);
  var vazio = { avisos: [], linhasPlaca: [] };
  if (!cadSh) return vazio;
  var cad = lerCadastroFrota_(cadSh.getDataRange().getValues());
  if (!cad.length) return vazio;
  var n = r2 - r1 + 1, v = ctrl.getRange(r1, 1, n, CT.INI).getValues();
  var placas = v.map(function (r) { return [r[CT.PLACA - 1]]; }), inis = v.map(function (r) { return [r[CT.INI - 1]]; });
  var mudouP = false, mudouI = false, avisos = [], linhasPlaca = [];
  v.forEach(function (r, i) {
    if (!txt_(r[CT.MOT - 1])) return;
    var s = sugestaoCadastro_(cad, { mot: r[CT.MOT - 1], placa: r[CT.PLACA - 1], ini: r[CT.INI - 1] }, motAnterior, editouMot, editouPlaca);
    if ('placa' in s) { placas[i] = [s.placa]; mudouP = true; linhasPlaca.push(r1 + i); }
    if ('ini' in s) { inis[i] = [s.ini]; mudouI = true; }
    if (s.aviso) avisos.push(s.aviso);
  });
  if (mudouP) ctrl.getRange(r1, CT.PLACA, n, 1).setValues(placas);
  if (mudouI) ctrl.getRange(r1, CT.INI, n, 1).setValues(inis);
  return { avisos: avisos, linhasPlaca: linhasPlaca };
}

function cadastroDaPlanilha_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.cadastro);
  return sh ? lerCadastroFrota_(sh.getDataRange().getValues()) : [];
}

function caminhaoDaLinha_(placa, motorista, motivo, cad) {
  var p = placaLimpa_(placa);
  if (p && p !== 'PATIO' && p !== 'PÁTIO') return { placa: p, origem: 'placa' };
  var m = normTxt_(motivo).match(/(^|[^A-Z0-9])([A-Z]{3})-?(\d[A-Z0-9]\d{2})(?![A-Z0-9])/);
  if (m) return { placa: m[2] + m[3], origem: 'motivo' };
  if (!txt_(motorista)) return { placa: '', aviso: 'escolha a placa antes do status.' };
  var u = placasUnicas_(vagasDoMotorista_(cad, motorista).vagas);
  if (u.length === 1) return { placa: u[0], origem: 'cadastro' };
  if (u.length > 1) return { placa: '', aviso: txt_(motorista) + ' é folguista de ' + u.join(' e ') + ': escreva a placa no Motivo do status.' };
  return { placa: '', aviso: txt_(motorista) + ' não tem caminhão no Cadastro: escolha a placa ou escreva-a no Motivo do status.' };
}

function refletirNoControle_(ss, placas) {
  var ctrl = ss.getSheetByName(PARADAS.abas.controle), painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!ctrl || !painel || !placas || !placas.length) return 0;
  var cs = PARADAS.colStatusControle, cm = PARADAS.colMotivoControle;
  if (normTxt_(ctrl.getRange(1, cs).getValue()).indexOf('STATUS DA PLACA') !== 0) return 0;
  var ult = ctrl.getLastRow();
  if (ult < 2) return 0;
  var alvo = {};
  placas.forEach(function (p) { if (placaLimpa_(p)) alvo[placaLimpa_(p)] = true; });
  var v = ctrl.getRange(2, 1, ult - 1, cm).getValues(), cad = cadastroDaPlanilha_(ss), ultima = {};
  for (var i = v.length - 1; i >= 0; i--) {
    var r = v[i];
    if (!txt_(r[CT.MOT - 1]) && !txt_(r[CT.PLACA - 1])) continue;
    var p = caminhaoDaLinha_(r[CT.PLACA - 1], r[CT.MOT - 1], r[cm - 1], cad).placa;
    if (p && alvo[p] && !(p in ultima)) ultima[p] = i;
  }
  var atual = statusAtualDasPlacas_(painel), n = 0;
  Object.keys(ultima).forEach(function (p) {
    var a = atual[p];
    if (!a) return;
    var i = ultima[p], L = txt_(v[i][cs - 1]), M = txt_(v[i][cm - 1]);
    var novoM = a.aberta ? (a.motivo || '') : (L === a.status ? M : '');
    if (L === a.status && M === novoM) return;
    ctrl.getRange(i + 2, cs, 1, 2).setValues([[a.status, novoM]]);
    n++;
  });
  return n;
}

function statusAtualDasPlacas_(painel) {
  var m = {}, L1 = PAR_LIN_CAB + 1, ult = ultimaLinhaPainel_(painel);
  if (ult < L1) return m;
  painel.getRange(L1, 1, ult - L1 + 1, PAR_NCOLS).getValues().forEach(function (r) {
    var p = placaLimpa_(r[PC.PLACA - 1]);
    if (p) m[p] = { status: txt_(r[PC.STATUS - 1]), aberta: txt_(r[PC.ABERTA - 1]), inicio: r[PC.INI - 1], motivo: txt_(r[PC.MOTIVO - 1]) };
  });
  return m;
}

function trazerStatusDaPlaca_(ss, ctrl, linhas) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!painel || !linhas.length) return [];
  var atual = statusAtualDasPlacas_(painel), cs = PARADAS.colStatusControle, msgs = [];
  linhas.sort(function (a, b) { return a - b; });
  var r1 = linhas[0], n = linhas[linhas.length - 1] - r1 + 1;
  var placas = ctrl.getRange(r1, CT.PLACA, n, 1).getValues(), mots = ctrl.getRange(r1, CT.MOT, n, 1).getValues();
  var faixa = ctrl.getRange(r1, cs, n, 2), st = faixa.getValues(), mudou = false, cad = cadastroDaPlanilha_(ss);
  linhas.forEach(function (l) {
    var i = l - r1, p = caminhaoDaLinha_(placas[i][0], mots[i][0], '', cad).placa;
    var a = atual[p], novo = a ? a.status : '', motivo = a && a.aberta ? a.motivo : '';
    if (txt_(st[i][0]) === novo && txt_(st[i][1]) === motivo) return;
    st[i] = [novo, motivo];
    mudou = true;
    if (a && a.aberta) {
      msgs.push('⚠️ ' + p + ' está em ' + a.aberta + (isDate_(a.inicio) ? ' desde ' + pDataHora_(a.inicio) : '') + '.');
    }
  });
  if (mudou) faixa.setValues(st);
  return msgs;
}

function statusPeloControle_(ss, ctrl, r1, r2) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!painel) return ['Frota Parada ainda não configurada: menu ' + PARADAS.nomeMenu + ' > Frota parada > Configurar.'];
  var cs = PARADAS.colStatusControle, n = r2 - r1 + 1;
  var placas = ctrl.getRange(r1, CT.PLACA, n, 1).getValues(), mots = ctrl.getRange(r1, CT.MOT, n, 1).getValues();
  var fMotivo = ctrl.getRange(r1, PARADAS.colMotivoControle, n, 1), motivos = fMotivo.getValues(), motivoMudou = false;
  var status = ctrl.getRange(r1, cs, n, 1).getValues(), msgs = [], porPlaca = {}, ordem = [], cad = null, tabela = lerTabelaStatus_(ss);
  var contaParada = function (st) { var t = tabela[normTxt_(st)]; return !!(t && t.parada); };
  for (var i = 0; i < n; i++) {
    var st = txt_(status[i][0]);
    if (!st) continue;
    var mot = txt_(motivos[i][0]);
    if (cad === null) cad = cadastroDaPlanilha_(ss);
    var cam = caminhaoDaLinha_(placas[i][0], mots[i][0], mot, cad);
    if (!cam.placa) { msgs.push('Linha ' + (r1 + i) + ': ' + cam.aviso); continue; }
    if (!mot && contaParada(st)) { mot = PARADAS.motivoVazio; motivos[i][0] = mot; motivoMudou = true; }
    if (!(cam.placa in porPlaca)) ordem.push(cam.placa);
    porPlaca[cam.placa] = { placa: cam.placa, status: st, motivo: mot,
      nota: cam.origem === 'cadastro' ? ' (caminhão de ' + txt_(mots[i][0]) + ' pelo Cadastro)' : cam.origem === 'motivo' ? ' (placa do Motivo)' : '' };
  }
  if (motivoMudou) fMotivo.setValues(motivos);
  var pedidos = ordem.map(function (p) { return porPlaca[p]; });
  if (!pedidos.length) return msgs;
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(15000)) return msgs.concat(['Outra atualização está em andamento. Escolha o status de novo em alguns segundos.']);
  try {
    var L1 = PAR_LIN_CAB + 1, ult = ultimaLinhaPainel_(painel), onde = {};
    if (ult >= L1) painel.getRange(L1, PC.PLACA, ult - L1 + 1, 1).getValues().forEach(function (r, k) { onde[placaLimpa_(r[0])] = L1 + k; });
    var agora = new Date();
    pedidos.forEach(function (q) {
      var linha = onde[q.placa];
      if (!linha) {
        linha = ultimaLinhaPainel_(painel) + 1;
        if (linha > painel.getMaxRows()) painel.insertRowsAfter(painel.getMaxRows(), 20);
        painel.getRange(linha, PC.PLACA).setValue(q.placa);
        onde[q.placa] = linha;
        bordasTabela_(painel);
      }
      painel.getRange(linha, PC.STATUS).setValue(q.status);
      var res = aplicarStatus_(ss, painel, linha, linha, agora);
      if (txt_(painel.getRange(linha, PC.ABERTA).getValue())) painel.getRange(linha, PC.MOTIVO).setValue(q.motivo);
      if (res.desconhecidos.length) msgs.push('Status "' + q.status + '" não está cadastrado (menu ' + PARADAS.nomeMenu + ' > Frota parada > Cadastrar status).');
      else if (res.mensagens.length) msgs = msgs.concat(res.mensagens.map(function (m) { return m + q.nota; }));
      else msgs.push(q.placa + ': Frota Parada atualizada (' + q.status + ')' + q.nota + '.');
    });
    refletirNoControle_(ss, ordem);
  } finally {
    lock.releaseLock();
  }
  return msgs;
}

function motivoPeloControle_(ss, ctrl, r1, r2) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!painel) return [];
  var n = r2 - r1 + 1, cm = PARADAS.colMotivoControle;
  var placas = ctrl.getRange(r1, CT.PLACA, n, 1).getValues(), status = ctrl.getRange(r1, PARADAS.colStatusControle, n, 1).getValues();
  var mots = ctrl.getRange(r1, CT.MOT, n, 1).getValues(), cad = cadastroDaPlanilha_(ss), tabela = lerTabelaStatus_(ss);
  var fMotivo = ctrl.getRange(r1, cm, n, 1), motivos = fMotivo.getValues(), motivoMudou = false, msgs = [], atualizadas = [];
  var L1 = PAR_LIN_CAB + 1, ult = ultimaLinhaPainel_(painel), onde = {};
  if (ult >= L1) painel.getRange(L1, 1, ult - L1 + 1, PAR_NCOLS).getValues().forEach(function (r, k) {
    onde[placaLimpa_(r[PC.PLACA - 1])] = { linha: L1 + k, aberta: txt_(r[PC.ABERTA - 1]) };
  });
  for (var i = 0; i < n; i++) {
    var st = txt_(status[i][0]), p = caminhaoDaLinha_(placas[i][0], mots[i][0], motivos[i][0], cad).placa;
    if (!st || !p) continue;
    var mot = txt_(motivos[i][0]), t = tabela[normTxt_(st)];
    if (!mot && t && t.parada) { mot = PARADAS.motivoVazio; motivos[i][0] = mot; motivoMudou = true; }
    var o = onde[p];
    if (o && o.aberta && normTxt_(o.aberta) === normTxt_(st)) {
      painel.getRange(o.linha, PC.MOTIVO).setValue(mot);
      msgs.push(p + ': motivo atualizado na Frota Parada.');
      atualizadas.push(p);
    }
  }
  if (motivoMudou) fMotivo.setValues(motivos);
  if (atualizadas.length) refletirNoControle_(ss, atualizadas);
  return msgs;
}

function prepararColunaStatusControle_(ss) {
  var ctrl = ss.getSheetByName(PARADAS.abas.controle);
  if (!ctrl) return false;
  var c = PARADAS.colStatusControle;
  var tem = function () {
    return normTxt_(ctrl.getRange(1, c).getValue()).indexOf('STATUS DA PLACA') === 0 &&
      normTxt_(ctrl.getRange(1, PARADAS.colMotivoControle).getValue()).indexOf('MOTIVO DO STATUS') === 0;
  };
  if (!tem() && typeof sincronizar_ === 'function') sincronizar_();
  if (!tem()) {
    throw new Error('As colunas ' + String.fromCharCode(64 + c) + ' e ' + String.fromCharCode(65 + c) + ' do ' + PARADAS.abas.controle +
      ' ainda não são "Status da placa" e "Motivo do status". ' +
      'Confira se o Code.gs foi atualizado junto com este arquivo.');
  }
  ctrl.getRange(1, c).setBackground(COR.vermelho).setFontColor('#FFFFFF').setWrap(true);
  var listas = ss.getSheetByName(PARADAS.abas.listas), cl = PARADAS.colStatusListas;
  ctrl.getRange(2, c, ctrl.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(listas.getRange(2, cl, Math.max(listas.getMaxRows() - 1, 1), 1), true).setAllowInvalid(false)
    .setHelpText('Opcional: o status desta placa vai direto para a aba ' + PARADAS.abas.painel + ' (início da parada, histórico e painel).').build())
    .setHorizontalAlignment('center').setFontWeight('bold');
  ctrl.setColumnWidth(c, 230);
  var cm = PARADAS.colMotivoControle;
  if (normTxt_(ctrl.getRange(1, cm).getValue()).indexOf('MOTIVO DO STATUS') === 0) {
    ctrl.getRange(1, cm).setBackground(COR.vermelho).setFontColor('#FFFFFF').setWrap(true);
    ctrl.getRange(2, cm, ctrl.getMaxRows() - 1, 1).setDataValidation(null).setWrap(true);
    ctrl.setColumnWidth(cm, 230);
  }
  return true;
}

var MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
var CAB_POR_MES = ['Mês', 'Paradas', 'Horas paradas', 'Custo estimado (R$)', 'Caminhão com mais horas paradas', 'Horas por tipo de parada'];

function pChaveMes_(ss) {
  var tz = ss.getSpreadsheetTimeZone();
  return function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); };
}
function rotuloMes_(chave) { var p = chave.split('-'); return MESES_CURTOS[Number(p[1]) - 1] + '-' + p[0]; }
function nomeArqParadas_(chave) { return 'Arq. ' + rotuloMes_(chave) + ' Paradas'; }

function horas_(dias) { return Math.round((Number(dias) || 0) * 24 * 10) / 10; }

function totaisDoMes_(linhas) {
  var t = { paradas: 0, dias: 0, custo: 0, porPlaca: {}, porTipo: {} };
  linhas.forEach(function (r) {
    if (!txt_(r[0]) && !txt_(r[3])) return;
    var d = Number(r[8]) || 0, placa = txt_(r[3]), tipo = txt_(r[4]) || '(sem tipo)';
    t.paradas++;
    t.dias += d;
    t.custo += Number(r[10]) || 0;
    t.porPlaca[placa] = (t.porPlaca[placa] || 0) + d;
    t.porTipo[tipo] = (t.porTipo[tipo] || 0) + d;
  });
  var top = Object.keys(t.porPlaca).sort(function (a, b) { return t.porPlaca[b] - t.porPlaca[a]; })[0];
  t.maisParado = top ? top + ' (' + horas_(t.porPlaca[top]) + ' h)' : '';
  t.tipos = Object.keys(t.porTipo).sort(function (a, b) { return t.porTipo[b] - t.porTipo[a]; })
    .map(function (k) { return k + ': ' + horas_(t.porTipo[k]) + ' h'; }).join('   •   ');
  t.custo = Math.round(t.custo * 100) / 100;
  return t;
}

function arquivarParadasDoMes_(ss, chave) {
  var hist = ss.getSheetByName(PARADAS.abas.historico);
  if (!hist) return null;
  var chaveMes = pChaveMes_(ss), ult = ultimaLinhaCom_(hist, 1);
  if (ult < 2) return null;
  var v = hist.getRange(2, 1, ult - 1, HIST_NCOLS).getValues(), mes = [], resto = [];
  v.forEach(function (r) {
    if (r.every(function (x) { return txt_(x) === ''; })) return;
    var fim = dataHoraBr_(r[7]);
    if (fim && chaveMes(fim) === chave) mes.push(r); else resto.push(r);
  });
  if (!mes.length) return null;

  var nome = nomeArqParadas_(chave), arq = ss.getSheetByName(nome);
  if (!arq) {
    arq = hist.copyTo(ss).setName(nome);
    if (arq.getMaxRows() > 1) arq.getRange(2, 1, arq.getMaxRows() - 1, HIST_NCOLS).clearContent();
    arq.protect().setDescription('Arquivo de mês fechado').setWarningOnly(true);
    arq.setTabColor('#94A3B8');
  }
  var ua = ultimaLinhaCom_(arq, 1);
  if (ua + mes.length > arq.getMaxRows()) arq.insertRowsAfter(arq.getMaxRows(), mes.length + 10);
  arq.getRange(ua + 1, 1, mes.length, HIST_NCOLS).setValues(mes);
  formatarLinhasHistorico_(arq, ua + 1, mes.length);

  hist.getRange(2, 1, ult - 1, HIST_NCOLS).clearContent();
  if (resto.length) {
    hist.getRange(2, 1, resto.length, HIST_NCOLS).setValues(resto);
    formatarLinhasHistorico_(hist, 2, resto.length);
  }
  var todas = arq.getRange(2, 1, Math.max(ultimaLinhaCom_(arq, 1) - 1, 1), HIST_NCOLS).getValues();
  gravarResumoMensal_(ss, chave, totaisDoMes_(todas));
  pLog_(PARADAS.abas.historico, '', '', nome, mes.length + ' parada(s) de ' + rotuloMes_(chave) + ' arquivada(s)');
  return arq;
}

function gravarResumoMensal_(ss, chave, t) {
  var sh = ss.getSheetByName(PARADAS.abas.porMes);
  if (!sh) {
    sh = ss.insertSheet(PARADAS.abas.porMes);
    sh.setTabColor(COR.vinho);
    cabecalho_(sh, 1, CAB_POR_MES, COR.marinho);
    [110, 90, 120, 160, 260, 520].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  var rotulo = rotuloMes_(chave), ult = ultimaLinhaCom_(sh, 1), linha = -1;
  if (ult >= 2) sh.getRange(2, 1, ult - 1, 1).getValues().forEach(function (r, i) { if (txt_(r[0]) === rotulo) linha = i + 2; });
  if (linha < 0) linha = ult + 1;
  if (linha > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 12);
  sh.getRange(linha, 1, 1, CAB_POR_MES.length).setValues([[rotulo, t.paradas, t.dias, t.custo, t.maisParado, t.tipos]]);
  sh.getRange(linha, 1, 1, CAB_POR_MES.length).setFontFamily(FONTE).setFontSize(10).setVerticalAlignment('middle');
  sh.getRange(linha, 1, 1, 4).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(linha, 3).setNumberFormat('[h]:mm');
  sh.getRange(linha, 4).setNumberFormat('"R$" #,##0.00').setFontColor(COR.vinho);
  sh.getRange(linha, 6).setWrap(true);
  sh.getRange(linha, 7).setValue(chave);
  sh.hideColumns(7);
  var n = ultimaLinhaCom_(sh, 1) - 1;
  if (n > 1) sh.getRange(2, 1, n, 7).sort(7);
  sh.getRange(1, 1, n + 1, CAB_POR_MES.length).setBorder(true, true, true, true, true, true, COR.borda, SpreadsheetApp.BorderStyle.SOLID);
}

function arquivarParadasAntigas() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), hist = ss.getSheetByName(PARADAS.abas.historico);
  if (!hist) { ui.alert('Rode antes: menu ' + PARADAS.nomeMenu + ' > Frota parada > Configurar.'); return; }
  var chaveMes = pChaveMes_(ss), atual = chaveMes(new Date()), ult = ultimaLinhaCom_(hist, 1), meses = {};
  if (ult >= 2) hist.getRange(2, 8, ult - 1, 1).getValues().forEach(function (r) {
    var f = dataHoraBr_(r[0]);
    if (f && chaveMes(f) < atual) meses[chaveMes(f)] = (meses[chaveMes(f)] || 0) + 1;
  });
  var chaves = Object.keys(meses).sort();
  if (!chaves.length) { ui.alert('O Histórico de Paradas só tem paradas do mês atual. Nada para arquivar.'); return; }
  var r = ui.alert('Arquivar paradas de meses anteriores', chaves.map(function (k) { return rotuloMes_(k) + ': ' + meses[k] + ' parada(s)'; }).join('\n') +
    '\n\nElas vão para abas "Arq. ... Paradas" (ocultas) e o total de cada mês entra na aba "' + PARADAS.abas.porMes + '". Continuar?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) { ui.alert('Outra atualização está em andamento. Tente de novo em alguns segundos.'); return; }
  var arqs = [];
  try { chaves.forEach(function (k) { arqs.push(arquivarParadasDoMes_(ss, k)); }); } finally { lock.releaseLock(); }
  ss.setActiveSheet(ss.getSheetByName(PARADAS.abas.porMes));
  arqs.forEach(function (a) { if (a) a.hideSheet(); });
  ui.alert('Pronto: ' + chaves.map(rotuloMes_).join(', ') + ' arquivado(s). Os totais estão na aba "' + PARADAS.abas.porMes + '".');
}

function historicoAoEditar_(e) {
  try {
    var sh = e.range.getSheet(), r1 = Math.max(e.range.getRow(), 2), r2 = e.range.getLastRow();
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (r2 < r1 || c2 < 7 || c1 > 8) return;
    var n = r2 - r1 + 1, v = sh.getRange(r1, 7, n, 2).getValues(), out = [], avisos = 0;
    v.forEach(function (r) {
      var ini = dataHoraBr_(r[0]), fim = dataHoraBr_(r[1]);
      if (ini && fim && fim < ini) { avisos++; out.push(['', '']); return; }
      var d = duracaoDias_(ini, fim);
      out.push([d, custoParada_(d)]);
    });
    sh.getRange(r1, 9, n, 1).setValues(out.map(function (x) { return [x[0]]; })).setNumberFormat('[h]:mm');
    sh.getRange(r1, 11, n, 1).setValues(out.map(function (x) { return [x[1]]; })).setNumberFormat('"R$" #,##0.00');
    pToast_(avisos ? '⚠️ Fim antes do início em ' + avisos + ' linha(s): confira as datas.' : 'Tempo parado e custo recalculados.');
  } catch (err) {
    pLogErro_(err);
  }
}

function reaplicarStatusSelecionado() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), sh = ss.getActiveSheet();
  if (!sh || sh.getName() !== PARADAS.abas.controle) {
    ui.alert('Selecione, na aba ' + PARADAS.abas.controle + ', as linhas cujo Status da placa deve ir para a Frota Parada, e rode de novo.');
    return;
  }
  var rg = ss.getActiveRange(), r1 = Math.max(rg.getRow(), 2), r2 = rg.getLastRow();
  if (r2 < r1) { ui.alert('Selecione linhas abaixo do cabeçalho.'); return; }
  var msgs = statusPeloControle_(ss, sh, r1, r2);
  ui.alert('Status da placa reaplicado (linhas ' + r1 + ' a ' + r2 + ')',
    msgs.length ? msgs.slice(0, 20).join('\n') + (msgs.length > 20 ? '\n... e mais ' + (msgs.length - 20) : '') : 'Nenhuma mudança: a Frota Parada já estava igual.',
    ui.ButtonSet.OK);
}

var CONFERENCIA = {
  aba: 'Conferência do Turno',
  trocas: [7, 19],
  diasJanela: 3,
  horasFimJornada: 12,
  horasDocumentos1a: 4,
  cteOrigens: [],
  cteTalhoes: [],
  repetido: /REPETID|MESMA PLACA E HORARIO|MAIS DE UMA|MAIS DE \d+ VIAGENS/,
  toleranciaMinutos: 30,
  escalaAba: 'Escala',
  escalaProp: 'CONF_ESCALA_ID',
  escalaTrabalha: /^(X|APOIO|1.? ?DIA)$/,
  equipes: { inicio: '', nomes: [] }
};

var CONF_CAB = ['Turno que devia lançar', 'Data', 'Motorista', 'Placa', 'O que falta', 'Onde', 'Ir para'];

var CONF_LIN_CAB = 5;

var CONF_CORES = { 'Motorista': '#F3E5F5', 'Repetido': '#FDECEA', 'CTe': '#FFF3E0' };

function adicionarMenuConferencia_(menu) {
  var sub = SpreadsheetApp.getUi().createMenu('Conferência do turno')
    .addItem('Conferir agora', 'conferirTurnoAgora')
    .addItem('Lançar motoristas que faltam', 'abrirLancarMotoristas')
    .addSeparator()
    .addItem('Ligar a planilha da escala dos motoristas', 'configurarEscala');
  return menu.addSeparator().addSubMenu(sub);
}

function conferirTurnoAgora() {
  var ui = SpreadsheetApp.getUi();
  try {
    var r = cfGerar_();
    var t = r.total ? r.resumo + '\n\n' : 'Nada pendente nos últimos ' + CONFERENCIA.diasJanela + ' dias. ✅\n\n';
    if (r.motoristas.length) t += r.motoristas.length + ' viagem(ns) de motorista escalado ainda sem lançamento. Quer abrir a lista para lançar?';
    SpreadsheetApp.getActive().getSheetByName(CONFERENCIA.aba).activate();
    if (r.motoristas.length) {
      if (ui.alert('Conferência do turno', t, ui.ButtonSet.YES_NO) === ui.Button.YES) abrirLancarMotoristas();
    } else {
      ui.alert('Conferência do turno', t, ui.ButtonSet.OK);
    }
  } catch (err) {
    logErro_(err);
    ui.alert('Não foi possível conferir', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function cfLog_(obs) { try { log_('(conferência)', '', '', '', obs); } catch (e) { } }

function cfHH_(h) { return (h < 10 ? '0' : '') + h + ':00'; }

function cfDia_(d, tz) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); }

function cfMontar_(dia, hora, tz) {
  var ref = new Date(dia + 'T12:00:00Z');
  var off = Utilities.formatDate(ref, tz, 'XXX');
  return new Date(dia + 'T' + hora + ':00' + (off === 'Z' ? 'Z' : off));
}

function cfSomarDia_(dia, n, tz) {
  return cfDia_(new Date(cfMontar_(dia, '12:00', tz).getTime() + n * 86400000), tz);
}

function cfHora_(v) {
  var m = String(v === null || v === undefined ? '' : v).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return '';
  return (m[1].length < 2 ? '0' : '') + m[1] + ':' + m[2];
}

function cfTurno_(quando, tz) {
  var a = CONFERENCIA.trocas[0], b = CONFERENCIA.trocas[1];
  var dia = cfDia_(quando, tz), h = Number(Utilities.formatDate(quando, tz, 'H'));
  var noite = h >= b || h < a, ini;
  if (h >= b) ini = cfMontar_(dia, cfHH_(b), tz);
  else if (h >= a) ini = cfMontar_(dia, cfHH_(a), tz);
  else ini = cfMontar_(cfSomarDia_(dia, -1, tz), cfHH_(b), tz);
  var fim = new Date(ini.getTime() + (noite ? 24 - b + a : b - a) * 3600000);
  var t = {
    ini: ini, fim: fim, noite: noite, chave: ini.toISOString(),
    diaIni: cfDia_(ini, tz), diaFim: cfDia_(new Date(fim.getTime() - 1), tz)
  };
  t.rotulo = Utilities.formatDate(ini, tz, 'dd/MM') + (noite ? ' Noite' : ' Dia') +
    ' (' + Utilities.formatDate(ini, tz, 'HH') + 'h–' + Utilities.formatDate(fim, tz, 'HH') + 'h)';
  t.equipe = cfEquipe_(t, tz);
  t.nome = t.rotulo + (t.equipe ? ' · ' + t.equipe : '');
  return t;
}

function cfEquipe_(t, tz) {
  var eq = CONFERENCIA.equipes || {}, nomes = eq.nomes || [];
  if (!nomes.length || !/^\d{4}-\d{2}-\d{2}$/.test(String(eq.inicio || ''))) return '';
  var dias = Math.round((cfMontar_(t.diaIni, '12:00', tz).getTime() - cfMontar_(eq.inicio, '12:00', tz).getTime()) / 86400000);
  var n = dias * 2 + (t.noite ? 1 : 0);
  return String(nomes[((n % nomes.length) + nomes.length) % nomes.length]);
}

function cfTurnoAnterior_(t, tz) { return cfTurno_(new Date(t.ini.getTime() - 60000), tz); }

function cfLerControle_(ss, tz) {
  var ctrl = ss.getSheetByName(ABA.CTRL);
  var n = Math.max(ctrl.getLastRow() - 1, 0), linhas = [];
  if (!n) return { sh: ctrl, linhas: linhas, status: [] };
  var v = ctrl.getRange(2, 1, n, CTRL_NCOLS).getValues();
  var dIni = ctrl.getRange(2, CI.INI + 1, n, 1).getDisplayValues();
  var dFim = ctrl.getRange(2, CI.FIM + 1, n, 1).getDisplayValues();
  var res = processarControle_(v.map(function (r) { return r.slice(0, CTRL_COLS_ENTRADA); }), contexto_(ss));
  v.forEach(function (r, i) {
    if (!res.status[i]) { linhas.push(null); return; }
    var dataOk = isDate_(r[CI.DATA]), dia = dataOk ? cfDia_(r[CI.DATA], tz) : '';
    var hIni = cfHora_(dIni[i][0]);
    var ini = dataOk && hIni ? cfMontar_(dia, hIni, tz) : null;
    linhas.push({
      linha: i + 2, dia: dia, data: r[CI.DATA], mot: normTxt_(r[CI.MOT]), motTxt: txt_(r[CI.MOT]), viag: normViagem_(r[CI.VIAG]),
      placa: normPlaca_(r[CI.PLACA]), placaTxt: txt_(r[CI.PLACA]), hIni: hIni, ini: ini,
      fim: txt_(dFim[i][0]) !== '' || txt_(r[CI.FIM]) !== '',
      orig: txt_(r[CI.ORIG]), cte: txt_(r[CI.CTE]), guia: txt_(r[CI.GUIA]), talhao: txt_(r[CI.TALHAO]),
      statusPlaca: txt_(r[CTRL_COL_STATUS_PLACA - 1]), motivoStatus: txt_(r[CTRL_COL_MOTIVO_STATUS - 1]),
      status: res.status[i],
      turno: ini ? cfTurno_(ini, tz) : null
    });
  });
  return { sh: ctrl, linhas: linhas };
}

function cfPrecisaCte_(x) {
  var o = (CONFERENCIA.cteOrigens || []).map(normTxt_), t = (CONFERENCIA.cteTalhoes || []).map(normTalhao_);
  if (!o.length && !t.length) return true;
  return o.indexOf(normTxt_(x.orig)) >= 0 || (x.talhao !== '' && t.indexOf(normTalhao_(x.talhao)) >= 0);
}

function cfPendenciasControle_(lc, agora, tz, diaMin, diaMax) {
  var out = [];
  lc.linhas.forEach(function (x) {
    if (!x || !x.dia || x.dia < diaMin || x.dia > diaMax) return;
    var idade = x.ini ? (agora.getTime() - x.ini.getTime()) / 3600000 : null;
    var item = function (tipo, falta, horas, col) {
      var turno = x.ini ? cfTurno_(new Date(x.ini.getTime() + (horas || 0) * 3600000), tz) : null;
      out.push({
        tipo: tipo, turno: turno ? turno.nome : Utilities.formatDate(cfMontar_(x.dia, '12:00', tz), tz, 'dd/MM') + ' (sem início da jornada)',
        ordem: turno ? turno.ini.getTime() : cfMontar_(x.dia, '00:00', tz).getTime(), chaveTurno: turno ? turno.chave : '',
        data: x.dia, mot: x.motTxt, placa: x.placaTxt, falta: falta, onde: ABA.CTRL + ' linha ' + x.linha,
        sh: lc.sh, linha: x.linha, col: col
      });
    };
    var rep = String(x.status || '').split(' | ').filter(function (m) { return CONFERENCIA.repetido.test(normTxt_(m)); });
    if (rep.length) item('Repetido', 'Repetido: ' + rep.join(' · '), 0, CTRL_COL_STATUS);
    if (x.placa && x.placa !== PATIO && !x.cte && cfPrecisaCte_(x)) {
      var limite = x.viag === '2ª' ? CONFERENCIA.horasFimJornada : CONFERENCIA.horasDocumentos1a;
      var vencido = x.fim || (idade !== null && idade >= limite) || (idade === null && x.dia < cfDia_(agora, tz));
      if (vencido) item('CTe', 'Falta CTe' + (x.orig ? ' (' + x.orig + (x.talhao ? ', talhão ' + x.talhao : '') + ')' : ''), limite, CI.CTE + 1);
    }
  });
  return out;
}

function configurarEscala() {
  var ui = SpreadsheetApp.getUi(), props = PropertiesService.getDocumentProperties();
  var atual = props.getProperty(CONFERENCIA.escalaProp);
  var resp = ui.prompt('Planilha da escala dos motoristas',
    'Cole o link da planilha da escala (a que tem a aba "' + CONFERENCIA.escalaAba + '").\n' +
    (atual ? 'Hoje está ligada a: https://docs.google.com/spreadsheets/d/' + atual + '\n' : '') +
    'Deixe em branco e clique OK para usar uma aba "' + CONFERENCIA.escalaAba + '" desta planilha.', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var txt = String(resp.getResponseText() || '').trim();
  if (!txt) {
    props.deleteProperty(CONFERENCIA.escalaProp);
    ui.alert('A conferência vai usar a aba "' + CONFERENCIA.escalaAba + '" desta planilha.');
    return;
  }
  var m = txt.match(/\/d\/([a-zA-Z0-9_-]{20,})/) || txt.match(/^([a-zA-Z0-9_-]{20,})$/);
  if (!m) { ui.alert('Não reconheci o link. Copie o endereço da planilha da escala na barra do navegador.'); return; }
  try {
    var esc = SpreadsheetApp.openById(m[1]), sh = esc.getSheetByName(CONFERENCIA.escalaAba);
    if (!sh) { ui.alert('A planilha "' + esc.getName() + '" não tem a aba "' + CONFERENCIA.escalaAba + '".'); return; }
    props.setProperty(CONFERENCIA.escalaProp, m[1]);
    var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone(), hoje = cfDia_(new Date(), tz);
    var e = cfLerEscala_(SpreadsheetApp.getActive(), [hoje]);
    cfLog_('Escala ligada: ' + esc.getName());
    ui.alert('Escala ligada ✅', 'Planilha: ' + esc.getName() + '\nCaminhões na escala: ' + (e ? e.vagas : 0) +
      '\nMotoristas trabalhando hoje: ' + (e && e.porDia[hoje] ? e.porDia[hoje].length : 0) +
      (e && !e.temDia[hoje] ? '\n\n⚠️ A escala não tem a coluna de hoje.' : ''), ui.ButtonSet.OK);
  } catch (err) {
    ui.alert('Não consegui abrir a planilha da escala', 'Confira se esta conta tem acesso a ela.\n\n' + String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function cfAbaEscala_(ss) {
  var achar = function (planilha) {
    var sh = planilha.getSheetByName(CONFERENCIA.escalaAba);
    if (sh) return sh;
    var alvo = normTxt_(CONFERENCIA.escalaAba), lista = planilha.getSheets();
    for (var i = 0; i < lista.length; i++) if (normTxt_(lista[i].getName()) === alvo) return lista[i];
    return null;
  };
  var id = PropertiesService.getDocumentProperties().getProperty(CONFERENCIA.escalaProp);
  if (id) {
    try {
      var sh = achar(SpreadsheetApp.openById(id));
      if (sh) return sh;
    } catch (e) { logErro_(e); }
  }
  return achar(ss);
}

function cfPlacaEscala_(v) {
  var m = normTxt_(v).replace(/[\s-]/g, '').match(/[A-Z]{3}\d[A-Z0-9]\d{2}/);
  return m ? m[0] : '';
}

function cfHorasTexto_(v) {
  var out = [], re = /(\d{1,2}):(\d{2})/g, m;
  while ((m = re.exec(String(v || '')))) out.push(cfHora_(m[0]));
  return out.filter(function (h) { return h; });
}

function cfLerEscala_(ss, dias) {
  var sh = cfAbaEscala_(ss);
  if (!sh) return null;
  var tzE = sh.getParent().getSpreadsheetTimeZone();
  var nl = sh.getLastRow(), nc = sh.getLastColumn();
  if (nl < 2 || nc < 7) return null;
  var topo = sh.getRange(1, 1, Math.min(6, nl), nc).getValues(), r0 = -1, c = {};
  for (var i = 0; i < topo.length && r0 < 0; i++) {
    var cab = topo[i].map(normTxt_);
    var achar = function (t) { return colunaQueComeca_(cab, t); };
    if (achar('MOTORISTA') >= 0 && achar('HORARIO') >= 0) {
      r0 = i; c = { placa: achar('PLACA'), hora: achar('HORARIO'), mot: achar('MOTORISTA') };
    }
  }
  if (r0 < 0) return null;
  var colDia = {}, temDia = {};
  topo[r0].forEach(function (v, k) { if (isDate_(v)) colDia[cfDia_(v, tzE)] = k; });
  var largura = Math.max(c.placa, c.hora, c.mot) + 1;
  var n = nl - r0 - 1;
  var base = sh.getRange(r0 + 2, 1, n, largura).getValues();
  var horasDisp = sh.getRange(r0 + 2, c.hora + 1, n, 1).getDisplayValues();
  var valDia = {};
  dias.forEach(function (d) {
    if (colDia[d] === undefined) return;
    temDia[d] = true;
    valDia[d] = sh.getRange(r0 + 2, colDia[d] + 1, n, 1).getDisplayValues();
  });
  var blocos = [], bloco = null, ultPlaca = '';
  for (var j = 0; j < n; j++) {
    var r = base[j], nome = txt_(r[c.mot]), horas = cfHorasTexto_(horasDisp[j][0]);
    var placa = c.placa >= 0 ? cfPlacaEscala_(r[c.placa]) : '';
    if (!horas.length) { bloco = null; ultPlaca = ''; continue; }
    if (!bloco) { bloco = { vagas: [], folguistas: [] }; blocos.push(bloco); ultPlaca = ''; }
    if (placa) ultPlaca = placa;
    var p = { linha: r0 + 2 + j, nome: nome, horas: horas };
    if (horas.length > 1) bloco.folguistas.push(p);
    else if (ultPlaca) { p.placa = ultPlaca; p.hora = horas[0]; bloco.vagas.push(p); }
  }
  var trabalha = function (d, p) {
    if (!p.nome || !valDia[d]) return false;
    return CONFERENCIA.escalaTrabalha.test(normTxt_(valDia[d][p.linha - r0 - 2][0]).replace(/\s+/g, ' '));
  };
  var porDia = {}, vagas = 0;
  blocos.forEach(function (b) { vagas += b.vagas.length; });
  dias.forEach(function (d) {
    var lista = [];
    if (!valDia[d]) { porDia[d] = lista; return; }
    blocos.forEach(function (b) {
      var descobertas = [];
      b.vagas.forEach(function (v) {
        if (trabalha(d, v)) lista.push({ dia: d, hora: v.hora, placas: [v.placa], nome: v.nome, tipo: 'fixo' });
        else descobertas.push(v);
      });
      b.folguistas.forEach(function (f) {
        if (!trabalha(d, f)) return;
        var cand = descobertas.filter(function (v) { return f.horas.indexOf(v.hora) >= 0; });
        if (!cand.length) return;
        if (cand.length === 1) lista.push({ dia: d, hora: cand[0].hora, placas: [cand[0].placa], nome: f.nome, tipo: 'folguista', cobre: cand[0].nome });
        else lista.push({ dia: d, hora: cand[0].hora, placas: cand.map(function (v) { return v.placa; }), horasPorPlaca: cand.map(function (v) { return v.hora; }),
          nome: f.nome, tipo: 'folguista', cobre: cand.map(function (v) { return v.nome || 'vaga'; }).join(' / ') });
      });
    });
    porDia[d] = lista;
  });
  return { porDia: porDia, temDia: temDia, vagas: vagas, fonte: sh.getParent().getName() };
}

function cfNomesLista_(ss) {
  var m = {};
  try {
    var sh = ss.getSheetByName(ABA.LISTAS);
    if (!sh) return m;
    sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().forEach(function (r) {
      var t = txt_(r[0]);
      if (t) m[normTxt_(t)] = t;
    });
  } catch (e) { }
  return m;
}

function cfAcharNome_(nome, lista) {
  var n = normTxt_(nome);
  if (!n) return '';
  if (lista[n]) return lista[n];
  var tn = n.split(' '), achados = [];
  Object.keys(lista).forEach(function (k) {
    var tk = k.split(' ');
    var curto = tn.length <= tk.length ? tn : tk, longo = tn.length <= tk.length ? tk : tn;
    var contido = curto.every(function (t) { return longo.indexOf(t) >= 0; });
    var pontas = tn[0] === tk[0] && tn[tn.length - 1] === tk[tk.length - 1] && tn.length > 1 && tk.length > 1;
    var perto = typeof distancia_ === 'function' && distancia_(n, k) <= 2;
    if ((contido && curto.length >= 2) || pontas || perto) achados.push(k);
  });
  return achados.length === 1 ? lista[achados[0]] : '';
}

function cfEsperadosEscala_(esc, t, tz, lista) {
  var out = [];
  [t.diaIni, t.diaFim].filter(function (d, i, a) { return a.indexOf(d) === i; }).forEach(function (d) {
    (esc.porDia[d] || []).forEach(function (x) {
      var quando = cfMontar_(d, x.hora, tz);
      if (quando < t.ini || quando >= t.fim) return;
      var naLista = cfAcharNome_(x.nome, lista);
      var opc = naLista || txt_(x.nome);
      out.push({
        id: [d, x.hora, x.placas.join('+'), normTxt_(x.nome)].join('|'), dia: d, hora: x.hora, quando: quando, turno: t,
        placas: x.placas, horasPorPlaca: x.horasPorPlaca || null, opcoes: [opc], nomes: [normTxt_(opc), normTxt_(x.nome)],
        porPlaca: x.placas.length === 1,
        aviso: (x.tipo === 'folguista' ? 'folguista no lugar de ' + (x.cobre || 'vaga') : '') +
          (naLista ? '' : (x.tipo === 'folguista' ? ' · ' : '') + 'nome não está na aba Listas'),
        semLista: !naLista
      });
    });
  });
  return out;
}

function cfMesmoNome_(a, b) {
  a = normTxt_(a); b = normTxt_(b);
  if (!a || !b) return false;
  if (a === b) return true;
  var ta = a.split(' '), tb = b.split(' ');
  var curto = ta.length <= tb.length ? ta : tb, longo = ta.length <= tb.length ? tb : ta;
  if (curto.length === 1) return curto[0] === longo[0] && curto[0].length > 3;
  if (curto.every(function (t) { return longo.indexOf(t) >= 0; })) return true;
  if (ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1]) return true;
  return typeof distancia_ === 'function' && distancia_(a, b) <= 2;
}

function cfFoiLancado_(e, lc) {
  var alvo = e.quando ? e.quando.getTime() : null;
  var perto = function (l, horas) { return alvo !== null && l.ini && Math.abs(l.ini.getTime() - alvo) <= horas * 3600000; };
  return lc.linhas.some(function (l) {
    if (!l || !l.mot) return false;
    var nome = e.nomes.some(function (n) { return cfMesmoNome_(n, l.mot); });
    if (nome && (l.dia === e.dia || perto(l, 6))) return true;
    if (e.porPlaca && l.placa && l.placa !== PATIO && e.placas.indexOf(l.placa) >= 0 && perto(l, 4)) return true;
    return false;
  });
}

function cfFrotaAtual_(ss) {
  try {
    if (typeof statusAtualDasPlacas_ !== 'function') return {};
    if (typeof PARADAS === 'undefined') return {};
    var painel = ss.getSheetByName(PARADAS.abas.painel);
    return painel ? statusAtualDasPlacas_(painel) : {};
  } catch (e) { return {}; }
}

function cfMotoristasFaltando_(ss, lc, agora, tz) {
  var atual = cfTurno_(agora, tz), anterior = cfTurnoAnterior_(atual, tz), frota = cfFrotaAtual_(ss);
  var dias = [anterior.diaIni, anterior.diaFim, atual.diaIni, atual.diaFim].filter(function (d, i, a) { return a.indexOf(d) === i; });
  var esc = null;
  try { esc = cfLerEscala_(ss, dias); } catch (e) { logErro_(e); }
  if (!esc) throw new Error('A escala dos motoristas não está ligada. Use o ' + menu_('Conferência do turno > Ligar a planilha da escala') + ' e cole o link da planilha da escala, ou crie uma aba "' + CONFERENCIA.escalaAba + '" nesta planilha.');
  if (!dias.some(function (d) { return esc.temDia[d]; })) throw new Error('A escala "' + esc.fonte + '" não tem as colunas de ' + dias.join(', ') + '. Atualize a escala.');
  var nomes = cfNomesLista_(ss);
  var lista = cfEsperadosEscala_(esc, anterior, tz, nomes).concat(cfEsperadosEscala_(esc, atual, tz, nomes));
  var limite = agora.getTime() - CONFERENCIA.toleranciaMinutos * 60000;
  return lista.filter(function (e) { return !cfFoiLancado_(e, lc); }).map(function (e) {
    var avisos = e.aviso ? [e.aviso] : [];
    e.placas.forEach(function (p) { var f = frota[p]; if (f && f.aberta) avisos.push(p + ' em ' + f.aberta); });
    e.aviso = avisos.join(' · ');
    e.parado = avisos.some(function (a) { return / em /.test(a) && !/folguista/.test(a); });
    e.jaPassou = !e.quando || e.quando.getTime() <= limite;
    e.anterior = e.turno.chave === anterior.chave;
    e.chaveTurno = e.turno.chave;
    e.ordem = e.quando ? e.quando.getTime() : e.turno.ini.getTime();
    e.fonte = 'Escala';
    return e;
  }).sort(function (a, b) { return a.ordem - b.ordem || (a.placas[0] < b.placas[0] ? -1 : 1); });
}

function cfGerar_() {
  var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone(), agora = new Date();
  var atual = cfTurno_(agora, tz), anterior = cfTurnoAnterior_(atual, tz);
  var diaMax = cfDia_(agora, tz), diaMin = cfSomarDia_(diaMax, -CONFERENCIA.diasJanela, tz);
  var lc = cfLerControle_(ss, tz);
  var pend = cfPendenciasControle_(lc, agora, tz, diaMin, diaMax);
  var mot = [], erroEscala = '';
  try { mot = cfMotoristasFaltando_(ss, lc, agora, tz).filter(function (m) { return m.jaPassou; }); }
  catch (err) { erroEscala = String(err && err.message ? err.message : err); }
  var itensMot = mot.map(function (m) {
    return {
      tipo: 'Motorista', turno: m.turno.nome, ordem: m.ordem, chaveTurno: m.chaveTurno, data: m.dia,
      mot: m.opcoes.join(' / '), placa: m.placas.join(' ou '),
      falta: 'Viagem para lançar (início ' + (m.hora || 'do turno') + ', pela ' + m.fonte + ')' + (m.aviso ? ' · ' + m.aviso : '') +
        '. Use Conferência do turno > Lançar motoristas que faltam',
      onde: m.fonte, sh: null, linha: 0, col: 0
    };
  });
  if (erroEscala) itensMot.push({ tipo: 'Motorista', turno: '', ordem: 0, chaveTurno: '', data: '', mot: '', placa: '',
    falta: 'Não foi possível conferir as viagens para lançar: ' + erroEscala, onde: 'Escala', sh: null, linha: 0, col: 0 });
  var todos = itensMot.concat(pend);
  todos.sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0) || (a.linha || 0) - (b.linha || 0); });
  var doAnterior = todos.filter(function (p) { return p.chaveTurno === anterior.chave; }).length;
  var cont = {};
  todos.forEach(function (p) { cont[p.tipo] = (cont[p.tipo] || 0) + 1; });
  var partes = [];
  ['Motorista', 'Repetido', 'CTe'].forEach(function (k) {
    if (!cont[k]) return;
    partes.push(cont[k] + (k === 'Motorista' ? ' viagem(ns) para lançar' : k === 'Repetido' ? ' repetido(s)' : ' sem CTe'));
  });
  var resumo = todos.length + ' pendência(s)' + (partes.length ? ': ' + partes.join(' · ') : '') +
    (todos.length ? ' · ' + doAnterior + ' do turno ' + anterior.nome : '');
  cfEscreverAba_(ss, tz, agora, atual, anterior, resumo, todos);
  try { cfLimparMarcas_(lc.sh); } catch (e) { logErro_(e); }
  cfLog_('Turno ' + anterior.rotulo + ' → ' + atual.rotulo + ' · ' + resumo);
  return { total: todos.length, resumo: resumo, motoristas: mot };
}

function cfEscreverAba_(ss, tz, agora, atual, anterior, resumo, itens) {
  var sh = ss.getSheetByName(CONFERENCIA.aba), nova = !sh;
  if (!sh) sh = ss.insertSheet(CONFERENCIA.aba);
  var nc = CONF_CAB.length, precisa = CONF_LIN_CAB + Math.max(itens.length, 1) + 2;
  if (sh.getMaxRows() < precisa) sh.insertRowsAfter(sh.getMaxRows(), precisa - sh.getMaxRows());
  if (sh.getMaxColumns() < nc) sh.insertColumnsAfter(sh.getMaxColumns(), nc - sh.getMaxColumns());
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart().clear();
  var eq = function (t) { return t.equipe ? ' · ' + t.equipe : ''; };
  sh.getRange(1, 1, 1, nc).merge().setValue('CONFERÊNCIA DE FIM DE TURNO')
    .setFontFamily('Arial').setFontSize(14).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F3864').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
  sh.getRange(2, 1, 1, nc).merge().setValue(
    'Gerada em ' + Utilities.formatDate(agora, tz, 'dd/MM/yyyy HH:mm') +
    '   ·   Turno que terminou: ' + anterior.rotulo + eq(anterior) + '   ·   Turno atual: ' + atual.rotulo + eq(atual))
    .setFontFamily('Arial').setFontSize(10).setFontColor('#455A64');
  sh.getRange(3, 1, 1, nc).merge().setValue(resumo)
    .setFontFamily('Arial').setFontSize(11).setFontWeight('bold').setFontColor(itens.length ? '#C62828' : '#2E7D32');
  sh.getRange(4, 1, 1, nc).merge().setValue('Últimos ' + CONFERENCIA.diasJanela + ' dias. Esta aba é refeita a cada conferência: corrija na aba de origem (clique em "Ir para") e use o ' + menu_('Conferência do turno > Conferir agora') + ' para atualizar.')
    .setFontFamily('Arial').setFontSize(9).setFontStyle('italic').setFontColor('#607D8B').setWrap(true);
  sh.getRange(CONF_LIN_CAB, 1, 1, nc).setValues([CONF_CAB])
    .setFontFamily('Arial').setFontSize(10).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F3864')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setFrozenRows(CONF_LIN_CAB);
  if (itens.length) {
    var vals = itens.map(function (p) {
      return [p.turno, p.data ? Utilities.formatDate(cfMontar_(p.data, '12:00', tz), tz, 'dd/MM/yyyy') : '', p.mot, p.placa, p.falta, p.onde, ''];
    });
    var rg = sh.getRange(CONF_LIN_CAB + 1, 1, vals.length, nc);
    rg.setNumberFormat('@').setValues(vals).setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle').setWrap(true);
    var fundos = itens.map(function (p) { var c = CONF_CORES[p.tipo] || '#FFFFFF'; return CONF_CAB.map(function () { return c; }); });
    rg.setBackgrounds(fundos);
    var links = itens.map(function (p) {
      var b = SpreadsheetApp.newRichTextValue();
      if (p.sh) {
        var a1 = p.sh.getRange(p.linha, Math.max(p.col, 1)).getA1Notation();
        b.setText('Ir para ' + a1).setLinkUrl('#gid=' + p.sh.getSheetId() + '&range=' + a1);
      } else {
        b.setText('—');
      }
      return [b.build()];
    });
    sh.getRange(CONF_LIN_CAB + 1, nc, links.length, 1).setRichTextValues(links);
    rg.setBorder(true, true, true, true, true, true, '#CFD8DC', SpreadsheetApp.BorderStyle.SOLID);
  } else {
    sh.getRange(CONF_LIN_CAB + 1, 1, 1, nc).merge().setValue('Nada pendente ✅').setFontFamily('Arial').setFontColor('#2E7D32')
      .setHorizontalAlignment('center');
  }
  if (nova) {
    sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 90); sh.setColumnWidth(3, 190); sh.setColumnWidth(4, 85);
    sh.setColumnWidth(5, 520); sh.setColumnWidth(6, 190); sh.setColumnWidth(7, 110);
    sh.setTabColor('#EF6C00');
    try { sh.protect().setDescription('Conferência do turno (automática)').setWarningOnly(true); } catch (e) { }
  }
}

function cfLimparMarcas_(ctrl) {
  var regras = ctrl.getConditionalFormatRules(), fica = regras.filter(function (r) {
    var c = r.getBooleanCondition();
    if (!c || c.getCriteriaType() !== SpreadsheetApp.BooleanCriteria.CUSTOM_FORMULA) return true;
    return String(c.getCriteriaValues()[0] || '').indexOf('conferencia-turno') < 0;
  });
  if (fica.length !== regras.length) ctrl.setConditionalFormatRules(fica);
}

function abrirLancarMotoristas() {
  var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  var ui = SpreadsheetApp.getUi(), lista;
  try { lista = cfMotoristasFaltando_(ss, cfLerControle_(ss, tz), new Date(), tz); }
  catch (err) { ui.alert('Lançar motoristas', String(err && err.message ? err.message : err), ui.ButtonSet.OK); return; }
  if (!lista.length) {
    ui.alert('Lançar motoristas', 'Todos os motoristas escalados no turno anterior e no atual já estão lançados no Controle. ✅', ui.ButtonSet.OK);
    return;
  }
  var dados = lista.map(function (m) {
    return { id: m.id, turno: m.turno.nome, data: Utilities.formatDate(cfMontar_(m.dia, '12:00', tz), tz, 'dd/MM'), hora: m.hora,
      placas: m.placas, opcoes: m.opcoes, aviso: m.aviso, marcado: m.jaPassou && !m.semLista && !m.parado && m.placas.length === 1, futuro: !m.jaPassou };
  });
  var fonte = lista[0].fonte;
  var html = HtmlService.createHtmlOutput(cfHtmlLancar_(dados, fonte)).setWidth(860).setHeight(540);
  ui.showModalDialog(html, 'Motoristas escalados sem lançamento');
}

function cfHtml_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cfHtmlLancar_(dados, fonte) {
  var sel = function (id, ops, rot) {
    if (ops.length === 1) return cfHtml_(ops[0]) + '<input type="hidden" id="' + id + '" value="' + cfHtml_(ops[0]) + '">';
    return '<select id="' + id + '">' + ops.map(function (o, k) {
      return '<option value="' + cfHtml_(o) + '"' + (k === 0 ? ' selected' : '') + '>' + cfHtml_(o) + (rot && k > 0 ? ' (folguista)' : '') + '</option>';
    }).join('') + '</select>';
  };
  var linhas = dados.map(function (d, i) {
    var obs = [];
    if (d.aviso) obs.push('<span style="color:#C62828">' + cfHtml_(d.aviso) + '</span>');
    if (d.futuro) obs.push('<span style="color:#607D8B">horário ainda não chegou</span>');
    return '<tr' + (d.futuro ? ' style="opacity:.7"' : '') + '><td><input type="checkbox" id="c' + i + '"' + (d.marcado ? ' checked' : '') + '></td>' +
      '<td>' + cfHtml_(d.turno) + '</td><td>' + cfHtml_(d.data) + '</td><td>' + cfHtml_(d.hora || '—') + '</td><td><b>' + sel('p' + i, d.placas, false) + '</b></td>' +
      '<td>' + sel('m' + i, d.opcoes, false) + '</td><td>' + obs.join('<br>') + '</td></tr>';
  }).join('');
  return '<div style="font-family:Arial,sans-serif;font-size:13px">' +
    '<p style="margin:0 0 8px">Motoristas que estão <b>trabalhando</b> pela <b>' + cfHtml_(fonte) + '</b> no turno anterior ou no atual e ainda <b>não têm linha</b> no Controle de Tráfego. ' +
    'Quem está de folga, atestado, falta ou sobre aviso não aparece. ' +
    'Marque e confira. O script cria uma linha nova no fim do Controle com Data, Motorista, 1ª viagem, Placa e Início da jornada; o resto você completa.</p>' +
    '<div style="max-height:360px;overflow:auto;border:1px solid #CFD8DC"><table style="border-collapse:collapse;width:100%">' +
    '<tr style="background:#1F3864;color:#fff;position:sticky;top:0"><th></th><th>Turno que devia lançar</th><th>Data</th><th>Início</th><th>Placa</th><th>Motorista</th><th>Obs.</th></tr>' +
    linhas + '</table></div>' +
    '<p style="margin:10px 0 0"><button id="ok" onclick="lancar()" style="background:#1F3864;color:#fff;border:0;padding:8px 16px;border-radius:4px;cursor:pointer">Lançar marcados</button> ' +
    '<button onclick="google.script.host.close()" style="padding:8px 16px">Cancelar</button> <span id="msg" style="margin-left:8px"></span></p>' +
    '<style>td,th{padding:5px 6px;border-bottom:1px solid #ECEFF1;text-align:left}tr:nth-child(even) td{background:#F5F7FA}</style>' +
    '<script>var D=' + JSON.stringify(dados.map(function (d) { return d.id; })).replace(/</g, '\\u003c') + ';' +
    'function v(id){return document.getElementById(id).value;}' +
    'function lancar(){var e=[];for(var i=0;i<D.length;i++){if(document.getElementById("c"+i).checked)e.push({id:D[i],mot:v("m"+i),placa:v("p"+i)});}' +
    'if(!e.length){document.getElementById("msg").textContent="Marque pelo menos um.";return;}' +
    'document.getElementById("ok").disabled=true;document.getElementById("msg").textContent="Lançando...";' +
    'google.script.run.withSuccessHandler(function(r){document.getElementById("msg").textContent=r;setTimeout(function(){google.script.host.close()},3000);})' +
    '.withFailureHandler(function(err){document.getElementById("ok").disabled=false;document.getElementById("msg").textContent="Erro: "+err.message;}).lancarMotoristasFaltando(e);}' +
    '</script></div>';
}

function lancarMotoristasFaltando(escolhas) {
  var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  if (!escolhas || !escolhas.length) return 'Nada marcado.';
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) throw new Error('Outra atualização está em andamento. Tente de novo em alguns segundos.');
  var criadas = [], pulados = [], ctrl;
  try {
    var lc = cfLerControle_(ss, tz);
    ctrl = lc.sh;
    var mapa = {};
    cfMotoristasFaltando_(ss, lc, new Date(), tz).forEach(function (m) { mapa[m.id] = m; });
    var novas = [];
    escolhas.forEach(function (e) {
      var m = mapa[e.id];
      if (!m) { pulados.push(String(e.id).split('|')[2] + ' (já foi lançado)'); return; }
      var ip = m.placas.indexOf(e.placa);
      if (ip < 0 || m.opcoes.indexOf(e.mot) < 0) { pulados.push(m.placas.join('/') + ' (dados não conferem com a ' + m.fonte + ')'); return; }
      var horaTxt = m.horasPorPlaca ? m.horasPorPlaca[ip] : m.hora;
      var hora = (m.horaBruta && (isDate_(m.horaBruta) || typeof m.horaBruta === 'number')) ? m.horaBruta : (horaTxt || '');
      novas.push([Utilities.parseDate(m.dia, tz, 'yyyy-MM-dd'), e.mot, CONFIG.opcoes.viagem[0], e.placa, '', hora]);
      criadas.push(e.placa + ' · ' + e.mot);
    });
    if (novas.length) {
      var ult = cfUltimaLinhaUsada_(ctrl), r1 = ult + 1, precisa = r1 + novas.length - 1;
      if (precisa > ctrl.getMaxRows()) ctrl.insertRowsAfter(ctrl.getMaxRows(), precisa - ctrl.getMaxRows() + 20);
      var destino = ctrl.getRange(r1, 1, novas.length, CTRL_NCOLS).getValues();
      var livre = destino.every(function (r) { return r.every(function (c) { return c === '' || c === null; }); });
      if (!livre) throw new Error('As linhas no fim do Controle não estão vazias. Nada foi lançado; tente de novo.');
      ctrl.getRange(r1, 1, novas.length, 6).setValues(novas);
      ctrl.getRange(r1, CI.DATA + 1, novas.length, 1).setNumberFormat('dd/mm/yyyy');
      ctrl.getRange(r1, CI.INI + 1, novas.length, 1).setNumberFormat('hh:mm');
      var linhas = [];
      for (var i = 0; i < novas.length; i++) linhas.push(r1 + i);
      log_(ABA.CTRL, 'A' + r1 + ':F' + (r1 + novas.length - 1), '', criadas.join(' | '), 'Lançados pela Conferência do turno');
      try { if (typeof trazerStatusDaPlaca_ === 'function') trazerStatusDaPlaca_(ss, ctrl, linhas); } catch (e2) { logErro_(e2); }
    }
  } finally {
    lock.releaseLock();
  }
  if (criadas.length) { try { sincronizar_(); } catch (e3) { logErro_(e3); } }
  var msg = criadas.length ? criadas.length + ' linha(s) criada(s) no fim do Controle.' : 'Nenhuma linha criada.';
  if (pulados.length) msg += ' Não lançados: ' + pulados.join(', ') + '.';
  return msg;
}

function cfUltimaLinhaUsada_(sh) {
  var ult = sh.getLastRow();
  if (ult < 2) return 1;
  var v = sh.getRange(1, 1, ult, CTRL_NCOLS).getValues();
  for (var i = v.length - 1; i >= 1; i--) {
    for (var c = 0; c < v[i].length; c++) if (v[i][c] !== '' && v[i][c] !== null) return i + 1;
  }
  return 1;
}

var PAINEL = {
  aba: 'Painel do Mês',
  origensSemViagem: [CONFIG.rotuloPatio],
  maxMotivos: 12,
  maxGraficoMotoristas: 15,
  ncols: 9
};

var PM_ABAS = { ctrl: CONFIG.abas.controle, ind: CONFIG.abas.individual, frota: PARADAS.abas.painel, hist: PARADAS.abas.historico };

var PM_COR = {
  marinho: '#1F3864', marinhoClaro: '#E8EAF6', laranja: '#EF6C00', laranjaClaro: '#FFF3E0', verde: '#2E7D32', verdeClaro: '#E8F5E9',
  vermelho: '#C62828', vermelhoClaro: '#FDECEA', vinho: '#8E0000', roxo: '#6A1B9A', roxoClaro: '#F3E5F5', azul: '#1565C0',
  azulClaro: '#E3F2FD', cinza: '#455A64', cinzaClaro: '#ECEFF1', zebra: '#F5F7FA', borda: '#CFD8DC', texto: '#263238'
};

function adicionarMenuPainel_(menu) {
  return menu.addSeparator().addItem('📅 Painel do mês', 'painelDoMes');
}

function pmData_(v) {
  if (isDate_(v)) return v;
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(txt_(v));
  if (!m) return null;
  var a = Number(m[3]); if (a < 100) a += 2000;
  var d = new Date(a, Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
  return isNaN(d.getTime()) ? null : d;
}

function pmNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = txt_(v).replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  var n = Number(s);
  return isFinite(n) ? n : 0;
}

function pmCol_(cab, re, padrao) {
  for (var i = 0; i < cab.length; i++) if (re.test(normTxt_(cab[i]))) return i;
  return padrao === undefined ? -1 : padrao;
}
function pmVal_(r, i) { return i >= 0 && i < r.length ? r[i] : ''; }

function pmRedondo_(n, casas) { var f = Math.pow(10, casas || 0); return Math.round((Number(n) || 0) * f) / f; }

function pmGrupo_(mapa, chave, rotulo, novo) {
  if (!mapa[chave]) { mapa[chave] = novo(); mapa[chave].rotulo = rotulo; }
  return mapa[chave];
}

function pmAgregar_(e) {
  var semViagem = (e.semViagem || []).map(normTxt_), custoHora = Number(e.custoHora) || 0;
  var mot = {}, placa = {}, horto = {}, dia = {}, tipo = {}, motivo = {};
  var t = { viagens: 0, lancamentos: 0, peso: 0, vol: 0, semSgf: 0, paradas: 0, horas: 0, custo: 0, abertas: 0, motoristas: 0, placas: 0, pagarSim: 0 };
  var novoMot = function () { return { dias: {}, viagens: 0, v1: 0, v2: 0, peso: 0, vol: 0, pagar: 0 }; };
  var novaPlaca = function () { return { viagens: 0, peso: 0, vol: 0, mots: {}, paradas: 0, horas: 0, custo: 0 }; };
  var novoHorto = function () { return { viagens: 0, peso: 0, vol: 0 }; };
  var novoDia = function () { return { viagens: 0, peso: 0, vol: 0, horas: 0 }; };
  var novaParada = function () { return { paradas: 0, horas: 0, custo: 0 }; };

  (e.controle || []).forEach(function (tab) {
    var c = tab.cab, iD = pmCol_(c, /^DATA\b/, 0), iM = pmCol_(c, /^MOTORISTA/, 1), iV = pmCol_(c, /^VIAGEM/), iP = pmCol_(c, /^PLACA/),
      iO = pmCol_(c, /^(ORIGEM|HORTO)/), iPeso = pmCol_(c, /PESO/), iVol = pmCol_(c, /VOLUME/);
    tab.linhas.forEach(function (r) {
      var d = pmData_(pmVal_(r, iD));
      if (!d || e.chaveMes(d) !== e.chave) return;
      var nome = txt_(pmVal_(r, iM)), pl = placaLimpa_(pmVal_(r, iP));
      if (!nome && !pl) return;
      var org = txt_(pmVal_(r, iO)), kd = e.chaveDia(d), peso = pmNum_(pmVal_(r, iPeso)), vol = pmNum_(pmVal_(r, iVol));
      t.lancamentos++;
      var m = nome ? pmGrupo_(mot, normTxt_(nome), nome, novoMot) : null;
      if (m) m.dias[kd] = true;
      if (semViagem.indexOf(normTxt_(org)) >= 0) return;
      var vg = normTxt_(pmVal_(r, iV));
      t.viagens++; t.peso += peso; t.vol += vol;
      if (!(peso > 0)) t.semSgf++;
      if (m) { m.viagens++; m.peso += peso; m.vol += vol; if (/^1/.test(vg)) m.v1++; else if (/^2/.test(vg)) m.v2++; }
      if (pl) { var p = pmGrupo_(placa, pl, pl, novaPlaca); p.viagens++; p.peso += peso; p.vol += vol; if (nome) p.mots[normTxt_(nome)] = true; }
      var h = pmGrupo_(horto, normTxt_(org) || '(SEM ORIGEM)', org || '(sem origem)', novoHorto); h.viagens++; h.peso += peso; h.vol += vol;
      var dd = pmGrupo_(dia, kd, d, novoDia); dd.viagens++; dd.peso += peso; dd.vol += vol;
    });
  });

  (e.individual || []).forEach(function (tab) {
    var c = tab.cab, iD = pmCol_(c, /^DATA\b/, 0), iM = pmCol_(c, /^MOTORISTA/), iPg = pmCol_(c, /^PAGAR/);
    if (iM < 0 || iPg < 0) return;
    tab.linhas.forEach(function (r) {
      var d = pmData_(pmVal_(r, iD)), nome = txt_(pmVal_(r, iM));
      if (!d || !nome || e.chaveMes(d) !== e.chave) return;
      var pg = normTxt_(pmVal_(r, iPg));
      if (pg !== 'SIM' && pg !== 'S') return;
      pmGrupo_(mot, normTxt_(nome), nome, novoMot).pagar++;
      t.pagarSim++;
    });
  });

  var somarParada = function (pl, tp, mtv, horas, custo, quando) {
    t.paradas++; t.horas += horas; t.custo += custo;
    var a = pmGrupo_(tipo, normTxt_(tp) || '(SEM TIPO)', tp || '(sem tipo)', novaParada); a.paradas++; a.horas += horas; a.custo += custo;
    var b = pmGrupo_(motivo, normTxt_(mtv) || '(SEM MOTIVO)', mtv || '(sem motivo)', novaParada); b.paradas++; b.horas += horas; b.custo += custo;
    if (pl) { var p = pmGrupo_(placa, pl, pl, novaPlaca); p.paradas++; p.horas += horas; p.custo += custo; }
    if (quando) pmGrupo_(dia, e.chaveDia(quando), quando, novoDia).horas += horas;
  };

  (e.historico || []).forEach(function (tab) {
    var c = tab.cab, iP = pmCol_(c, /^PLACA/), iT = pmCol_(c, /^TIPO/), iMo = pmCol_(c, /^MOTIVO/), iI = pmCol_(c, /^INICIO/),
      iF = pmCol_(c, /^FIM/), iTe = pmCol_(c, /^TEMPO/), iC = pmCol_(c, /^CUSTO/);
    if (iF < 0) return;
    tab.linhas.forEach(function (r) {
      var fim = pmData_(pmVal_(r, iF));
      if (!fim || e.chaveMes(fim) !== e.chave) return;
      var ini = pmData_(pmVal_(r, iI)), te = pmVal_(r, iTe), horas = 0;
      if (typeof te === 'number' && te > 0) horas = te * 24;
      else if (ini && fim > ini) horas = (fim - ini) / 36e5;
      var cu = pmVal_(r, iC), custo = typeof cu === 'number' && cu > 0 ? cu : horas * custoHora;
      somarParada(placaLimpa_(pmVal_(r, iP)), txt_(pmVal_(r, iT)), txt_(pmVal_(r, iMo)), horas, custo, fim);
    });
  });

  if (e.frota && e.chave === e.chaveMes(e.agora)) {
    var c = e.frota.cab, iP = pmCol_(c, /^PLACA/), iS = pmCol_(c, /^STATUS/), iI = pmCol_(c, /^INICIO/), iF = pmCol_(c, /^FIM/),
      iMo = pmCol_(c, /^MOTIVO/), iA = pmCol_(c, /ABERTA/);
    e.frota.linhas.forEach(function (r) {
      var pl = placaLimpa_(pmVal_(r, iP)), ini = pmData_(pmVal_(r, iI));
      if (!pl || !ini) return;
      var aberta = iA >= 0 ? txt_(pmVal_(r, iA)) !== '' : !pmData_(pmVal_(r, iF));
      if (!aberta) return;
      var de = ini < e.inicioMes ? e.inicioMes : ini, horas = Math.max(0, (e.agora - de) / 36e5);
      t.abertas++;
      somarParada(pl, txt_(pmVal_(r, iS)) || txt_(pmVal_(r, iA)), txt_(pmVal_(r, iMo)) || '(parada em aberto)', horas, horas * custoHora, e.agora);
    });
  }

  var dens = function (p, v) { return v > 0 ? pmRedondo_(p / v, 3) : ''; };
  var porViagem = function (p, n) { return n > 0 ? pmRedondo_(p / n, 2) : ''; };
  var pct = function (a, b) { return b > 0 ? a / b : 0; };

  var lMot = Object.keys(mot).map(function (k) {
    var m = mot[k];
    return [m.rotulo, Object.keys(m.dias).length, m.viagens, m.v1, m.v2, pmRedondo_(m.peso, 2), pmRedondo_(m.vol, 2), porViagem(m.peso, m.viagens), m.pagar];
  }).sort(function (a, b) { return b[5] - a[5] || b[2] - a[2] || String(a[0]).localeCompare(String(b[0])); });

  var lPlaca = Object.keys(placa).map(function (k) {
    var p = placa[k];
    return [p.rotulo, p.viagens, pmRedondo_(p.peso, 2), pmRedondo_(p.vol, 2), Object.keys(p.mots).length, p.paradas, pmRedondo_(p.horas, 1), pmRedondo_(p.custo, 2)];
  }).sort(function (a, b) { return b[1] - a[1] || b[6] - a[6] || String(a[0]).localeCompare(String(b[0])); });

  var lHorto = Object.keys(horto).map(function (k) {
    var h = horto[k];
    return [h.rotulo, h.viagens, pmRedondo_(h.peso, 2), pmRedondo_(h.vol, 2), dens(h.peso, h.vol), porViagem(h.peso, h.viagens), pct(h.peso, t.peso)];
  }).sort(function (a, b) { return b[2] - a[2] || b[1] - a[1]; });

  var linhasParada = function (mapa, limite) {
    var l = Object.keys(mapa).map(function (k) {
      var x = mapa[k];
      return [x.rotulo, x.paradas, pmRedondo_(x.horas, 1), pmRedondo_(x.custo, 2), pct(x.horas, t.horas)];
    }).sort(function (a, b) { return b[2] - a[2] || b[1] - a[1]; });
    if (limite && l.length > limite) {
      var resto = l.slice(limite - 1), o = ['Outros (' + resto.length + ' motivos)', 0, 0, 0, 0];
      resto.forEach(function (r) { o[1] += r[1]; o[2] += r[2]; o[3] += r[3]; o[4] += r[4]; });
      o[2] = pmRedondo_(o[2], 1); o[3] = pmRedondo_(o[3], 2);
      l = l.slice(0, limite - 1).concat([o]);
    }
    return l;
  };

  var lDia = Object.keys(dia).sort().map(function (k) {
    var d = dia[k];
    return [d.rotulo, d.viagens, pmRedondo_(d.peso, 2), pmRedondo_(d.vol, 2), pmRedondo_(d.horas, 1)];
  });

  t.motoristas = lMot.filter(function (r) { return r[1] > 0; }).length;
  t.placas = lPlaca.filter(function (r) { return r[1] > 0; }).length;
  t.peso = pmRedondo_(t.peso, 2); t.vol = pmRedondo_(t.vol, 2); t.horas = pmRedondo_(t.horas, 1); t.custo = pmRedondo_(t.custo, 2);
  t.densidade = dens(t.peso, t.vol);
  t.porViagem = porViagem(t.peso, t.viagens);

  return { totais: t, motoristas: lMot, placas: lPlaca, hortos: lHorto, tipos: linhasParada(tipo), motivos: linhasParada(motivo, e.maxMotivos), dias: lDia };
}

function pmLerAba_(ss, nome, linhaCab) {
  var sh = ss.getSheetByName(nome);
  if (!sh || sh.getLastRow() < 1) return null;
  var v = sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn(), 1)).getValues(), lc = linhaCab || 1;
  if (linhaCab === 0) {
    lc = 1;
    for (var i = 0; i < Math.min(v.length, 25); i++) if (v[i].some(function (x) { return normTxt_(x) === 'PLACA'; })) { lc = i + 1; break; }
  }
  return { cab: v[lc - 1] || [], linhas: v.slice(lc) };
}

function pmRotuloArq_(chave) {
  var p = chave.split('-');
  return MESES[Number(p[1]) - 1].substring(0, 3) + '-' + p[0];
}

function pmMesesDisponiveis_(ss, chaveMes) {
  var meses = {}, ctrl = pmLerAba_(ss, PM_ABAS.ctrl, 1);
  if (ctrl) {
    var iD = pmCol_(ctrl.cab, /^DATA\b/, 0);
    ctrl.linhas.forEach(function (r) { var d = pmData_(r[iD]); if (d) meses[chaveMes(d)] = true; });
  }
  ss.getSheets().forEach(function (sh) {
    var m = /^Arq\. ([A-ZÇ]{3})-(\d{4}) Controle$/.exec(sh.getName());
    if (!m) return;
    for (var i = 0; i < 12; i++) if (MESES[i].substring(0, 3) === m[1]) meses[m[2] + '-' + (i < 9 ? '0' : '') + (i + 1)] = true;
  });
  return Object.keys(meses).sort();
}

function pmMesDigitado_(txt, atual) {
  var s = normTxt_(txt);
  if (!s) return atual;
  var m = /^(\d{1,2})\s*[\/\-.]\s*(\d{2}|\d{4})$/.exec(s);
  if (m) {
    var mes = Number(m[1]), ano = Number(m[2]); if (ano < 100) ano += 2000;
    if (mes >= 1 && mes <= 12) return ano + '-' + (mes < 10 ? '0' : '') + mes;
    return null;
  }
  for (var i = 0; i < 12; i++) {
    var nome = normTxt_(MESES[i]), r = new RegExp('^(' + nome + '|' + nome.substring(0, 3) + ')\\b\\s*[\\/\\-]?\\s*(\\d{4})?$').exec(s);
    if (r) return (r[2] || atual.split('-')[0]) + '-' + (i < 9 ? '0' : '') + (i + 1);
  }
  return null;
}

function pmFormatarMes_(chave) { var p = chave.split('-'); return p[1] + '/' + p[0]; }

function painelDoMes() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  try {
    var tz = ss.getSpreadsheetTimeZone(), chaveMes = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); };
    var agora = new Date(), atual = chaveMes(agora), disp = pmMesesDisponiveis_(ss, chaveMes);
    var resp = ui.prompt('📅 Painel do mês',
      'De qual mês? Digite MM/AAAA (ex.: ' + pmFormatarMes_(atual) + ').\nDeixe em branco para o mês atual (' + pmFormatarMes_(atual) + ').' +
      (disp.length ? '\n\nMeses com dados: ' + disp.map(pmFormatarMes_).join(', ') : ''), ui.ButtonSet.OK_CANCEL);
    if (resp.getSelectedButton() !== ui.Button.OK) return;
    var chave = pmMesDigitado_(resp.getResponseText(), atual);
    if (!chave) { ui.alert('Mês não reconhecido', 'Digite o mês como MM/AAAA, por exemplo ' + pmFormatarMes_(atual) + '.', ui.ButtonSet.OK); return; }
    var r = pmGerar_(ss, chave, agora);
    ss.setActiveSheet(r.sh);
    var t = r.dados.totais;
    if (!t.lancamentos && !t.paradas) {
      ui.alert('📅 Painel do mês', 'Não há lançamentos nem paradas em ' + pmFormatarMes_(chave) + '. O painel foi montado vazio.', ui.ButtonSet.OK);
    } else {
      ss.toast(t.viagens + ' viagem(ns), ' + pmRedondo_(t.peso, 1) + ' t, ' + t.paradas + ' parada(s).', 'Painel de ' + pmFormatarMes_(chave), 8);
    }
  } catch (err) {
    logErro_(err);
    ui.alert('Não foi possível montar o painel', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function pmGerar_(ss, chave, agora) {
  var tz = ss.getSpreadsheetTimeZone(), rot = pmRotuloArq_(chave), p = chave.split('-');
  var juntar = function (nomes, linhaCab) { return nomes.map(function (n) { return pmLerAba_(ss, n, linhaCab); }).filter(Boolean); };
  var custoHora = Number(PARADAS.custoHora) || 0;
  var dados = pmAgregar_({
    chave: chave, agora: agora, inicioMes: new Date(Number(p[0]), Number(p[1]) - 1, 1),
    chaveMes: function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); },
    chaveDia: function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); },
    controle: juntar([PM_ABAS.ctrl, 'Arq. ' + rot + ' Controle'], 1),
    individual: juntar([PM_ABAS.ind, 'Arq. ' + rot + ' Individual'], 1),
    historico: juntar([PM_ABAS.hist, 'Arq. ' + rot + ' Paradas'], 1),
    frota: pmLerAba_(ss, PM_ABAS.frota, 0),
    custoHora: custoHora, semViagem: PAINEL.origensSemViagem, maxMotivos: PAINEL.maxMotivos
  });
  var sh = pmEscrever_(ss, chave, agora, tz, dados, custoHora);
  return { sh: sh, dados: dados };
}

function pmPrepararAba_(ss) {
  var sh = ss.getSheetByName(PAINEL.aba), nova = !sh;
  if (!sh) sh = ss.insertSheet(PAINEL.aba);
  sh.getCharts().forEach(function (c) { sh.removeChart(c); });
  sh.setConditionalFormatRules([]);
  sh.setFrozenRows(0);
  var tudo = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  tudo.breakApart();
  tudo.clear();
  tudo.clearDataValidations();
  if (sh.getMaxColumns() < 20) sh.insertColumnsAfter(sh.getMaxColumns(), 20 - sh.getMaxColumns());
  return { sh: sh, nova: nova };
}

function pmGarantirLinhas_(sh, n) {
  if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows());
}

function pmCartao_(sh, linha, col, titulo, valor, formato, cor, corClara) {
  desenharCartao_(sh, linha, col, 2, titulo, cor, corClara, { tamanho: 20, meio: true, formato: formato }).setValue(valor);
}

function pmSecao_(sh, linha, titulo, cab, linhas, formatos, total, cor, vazio) {
  var nc = PAINEL.ncols, S = SpreadsheetApp.BorderStyle;
  pmGarantirLinhas_(sh, linha + linhas.length + 4);
  sh.getRange(linha, 1, 1, nc).merge().setValue(titulo).setBackground(cor).setFontColor('#FFFFFF').setFontWeight('bold')
    .setFontSize(11).setVerticalAlignment('middle');
  sh.setRowHeight(linha, 28);
  var h = sh.getRange(linha + 1, 1, 1, cab.length);
  h.setValues([cab]).setBackground(PM_COR.cinza).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(9)
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(linha + 1, 32);
  var ini = linha + 2;
  if (!linhas.length) {
    sh.getRange(ini, 1, 1, nc).merge().setValue(vazio || 'Sem dados neste mês.').setFontStyle('italic').setFontColor(PM_COR.cinza)
      .setHorizontalAlignment('center');
    return { fim: ini, ini: ini, n: 0 };
  }
  var corpo = sh.getRange(ini, 1, linhas.length, cab.length);
  corpo.setValues(linhas).setFontSize(10).setFontColor(PM_COR.texto).setVerticalAlignment('middle');
  sh.getRange(ini, 2, linhas.length, cab.length - 1).setHorizontalAlignment('center');
  sh.getRange(ini, 1, linhas.length, 1).setFontWeight('bold');
  formatos.forEach(function (f, i) { if (f) sh.getRange(ini, i + 1, linhas.length, 1).setNumberFormat(f); });
  corpo.setBackgrounds(linhas.map(function (r, i) { return cab.map(function () { return i % 2 ? PM_COR.zebra : '#FFFFFF'; }); }));
  var fim = ini + linhas.length - 1;
  if (total) {
    fim++;
    var tr = sh.getRange(fim, 1, 1, cab.length);
    tr.setValues([total]).setFontWeight('bold').setBackground(PM_COR.marinhoClaro).setFontColor(PM_COR.marinho).setHorizontalAlignment('center');
    sh.getRange(fim, 1).setHorizontalAlignment('left');
    formatos.forEach(function (f, i) { if (f) sh.getRange(fim, i + 1).setNumberFormat(f); });
    tr.setBorder(true, null, null, null, null, null, PM_COR.marinho, S.SOLID_MEDIUM);
  }
  sh.getRange(linha + 1, 1, fim - linha, cab.length).setBorder(true, true, true, true, true, true, PM_COR.borda, S.SOLID);
  return { fim: fim, ini: ini, n: linhas.length };
}

function pmGrafico_(sh, tipo, faixas, titulo, cor, linha, col, opcoes) {
  var b = sh.newChart().setChartType(tipo).setNumHeaders(1).setPosition(linha, col, 10, 0)
    .setOption('title', titulo).setOption('titleTextStyle', { color: PM_COR.marinho, fontSize: 13, bold: true })
    .setOption('legend', { position: 'none' }).setOption('colors', [cor]).setOption('fontName', 'Arial')
    .setOption('width', 640).setOption('height', 340).setOption('backgroundColor', '#FFFFFF');
  faixas.forEach(function (f) { b.addRange(f); });
  Object.keys(opcoes || {}).forEach(function (k) { b.setOption(k, opcoes[k]); });
  sh.insertChart(b.build());
  return (opcoes && opcoes.height) || 340;
}

function pmSoma_(linhas, i) { return linhas.reduce(function (s, r) { return s + (Number(r[i]) || 0); }, 0); }

function pmEscrever_(ss, chave, agora, tz, d, custoHora) {
  var prep = pmPrepararAba_(ss), sh = prep.sh, nc = PAINEL.ncols, t = d.totais, p = chave.split('-'), C = PM_COR;
  var mesAtual = Utilities.formatDate(agora, tz, 'yyyy-MM') === chave;
  pmGarantirLinhas_(sh, 12);
  sh.setRowHeights(1, sh.getMaxRows(), 21);
  sh.getRange(1, 1, sh.getMaxRows(), 20).setFontFamily('Arial').setVerticalAlignment('middle');

  sh.getRange(1, 1, 1, nc).merge().setValue('📅   PAINEL DO MÊS  ·  ' + MESES[Number(p[1]) - 1] + ' / ' + p[0])
    .setBackground(C.marinho).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(16).setHorizontalAlignment('center');
  sh.setRowHeight(1, 42);
  sh.getRange(2, 1, 1, nc).merge().setValue('Gerado em ' + Utilities.formatDate(agora, tz, 'dd/MM/yyyy HH:mm') +
    (mesAtual ? '  ·  mês em andamento (paradas abertas contadas até agora)' : '') +
    '  ·  Esta aba é refeita a cada clique em ' + CONFIG.nomeMenu + ' > Painel do mês: não digite aqui.')
    .setFontSize(9).setFontStyle('italic').setFontColor(C.cinza).setHorizontalAlignment('center');

  var R = '"R$" #,##0', T = '#,##0.0" t"', M = '#,##0.0" m³"', H = '#,##0.0" h"';
  pmCartao_(sh, 3, 1, 'VIAGENS', t.viagens, '#,##0', C.marinho, C.marinhoClaro);
  pmCartao_(sh, 3, 3, 'TONELADAS', t.peso, T, C.verde, C.verdeClaro);
  pmCartao_(sh, 3, 5, 'VOLUME', t.vol, M, C.azul, C.azulClaro);
  pmCartao_(sh, 3, 7, 'DENSIDADE MÉDIA', t.densidade === '' ? '—' : t.densidade, '0.000', C.roxo, C.roxoClaro);
  sh.getRange(3, 9, 2, 1).merge().setValue('t por viagem\n' + (t.porViagem === '' ? '—' : String(t.porViagem).replace('.', ',')))
    .setBackground(C.cinzaClaro).setFontColor(C.cinza).setFontWeight('bold').setFontSize(10).setHorizontalAlignment('center').setWrap(true);
  pmCartao_(sh, 5, 1, 'MOTORISTAS', t.motoristas, '0', C.marinho, C.marinhoClaro);
  pmCartao_(sh, 5, 3, 'PLACAS RODANDO', t.placas, '0', C.marinho, C.marinhoClaro);
  pmCartao_(sh, 5, 5, 'VIAGENS SEM SGF', t.semSgf, '0', t.semSgf ? C.laranja : C.verde, t.semSgf ? C.laranjaClaro : C.verdeClaro);
  pmCartao_(sh, 5, 7, 'DIAS COM PAGAR SIM', t.pagarSim, '0', C.verde, C.verdeClaro);
  pmCartao_(sh, 7, 1, 'PARADAS', t.paradas, '0', C.vermelho, C.vermelhoClaro);
  pmCartao_(sh, 7, 3, 'HORAS PARADAS', t.horas, H, C.vermelho, C.vermelhoClaro);
  pmCartao_(sh, 7, 5, 'CUSTO ESTIMADO', t.custo, R, C.vinho, C.vermelhoClaro);
  pmCartao_(sh, 7, 7, mesAtual ? 'PARADOS AGORA' : 'CUSTO POR HORA', mesAtual ? t.abertas : custoHora, mesAtual ? '0' : R, C.laranja, C.laranjaClaro);
  sh.getRange(5, 9, 4, 1).merge().setValue('Custo: R$ ' + custoHora + ' por hora parada.\nViagem = lançamento fora do ' + CONFIG.rotuloPatio + '.')
    .setBackground(C.cinzaClaro).setFontColor(C.cinza).setFontSize(8).setHorizontalAlignment('center').setWrap(true);
  [3, 5, 7].forEach(function (r) { sh.setRowHeight(r, 22); sh.setRowHeight(r + 1, 44); });

  var linha = 10, graf = [], colG = nc + 2;

  var s1 = pmSecao_(sh, linha, '👤  POR MOTORISTA',
    ['Motorista', 'Dias trabalhados', 'Viagens', '1ª viagem', '2ª viagem', 'Toneladas', 'Volume m³', 't por viagem', 'Dias com Pagar SIM'],
    d.motoristas, ['', '0', '0', '0', '0', '#,##0.00', '#,##0.00', '0.00', '0'],
    ['TOTAL', '', t.viagens, pmSoma_(d.motoristas, 3), pmSoma_(d.motoristas, 4), t.peso, t.vol, t.porViagem, t.pagarSim], C.marinho);
  if (s1.n) graf.push({ ini: linha, f: function (l) {
    var n = Math.min(s1.n, PAINEL.maxGraficoMotoristas);
    return pmGrafico_(sh, Charts.ChartType.BAR, [sh.getRange(s1.ini - 1, 1, n + 1, 1), sh.getRange(s1.ini - 1, 6, n + 1, 1)],
      'Toneladas por motorista' + (s1.n > n ? ' (top ' + n + ')' : ''), C.marinho, l, colG, { height: Math.max(340, 26 * n + 90) });
  } });
  linha = s1.fim + 3;

  var s2 = pmSecao_(sh, linha, '🚛  POR PLACA',
    ['Placa', 'Viagens', 'Toneladas', 'Volume m³', 'Motoristas', 'Paradas', 'Horas paradas', 'Custo das paradas'],
    d.placas, ['', '0', '#,##0.00', '#,##0.00', '0', '0', H, '"R$" #,##0.00'],
    ['TOTAL', t.viagens, t.peso, t.vol, '', t.paradas, t.horas, t.custo], C.marinho);
  if (s2.n) graf.push({ ini: linha, f: function (l) {
    return pmGrafico_(sh, Charts.ChartType.COLUMN, [sh.getRange(s2.ini - 1, 1, s2.n + 1, 1), sh.getRange(s2.ini - 1, 2, s2.n + 1, 1)],
      'Viagens por placa', C.laranja, l, colG);
  } });
  linha = s2.fim + 3;

  var s3 = pmSecao_(sh, linha, '🌲  POR HORTO (ORIGEM)',
    ['Origem', 'Viagens', 'Toneladas', 'Volume m³', 'Densidade média', 't por viagem', '% das toneladas'],
    d.hortos, ['', '0', '#,##0.00', '#,##0.00', '0.000', '0.00', '0.0%'],
    ['TOTAL', t.viagens, t.peso, t.vol, t.densidade, t.porViagem, t.peso > 0 ? 1 : 0], C.verde);
  if (s3.n) graf.push({ ini: linha, f: function (l) {
    return pmGrafico_(sh, Charts.ChartType.PIE, [sh.getRange(s3.ini - 1, 1, s3.n + 1, 1), sh.getRange(s3.ini - 1, 3, s3.n + 1, 1)],
      'Toneladas por horto', C.verde, l, colG,
      { legend: { position: 'right' }, colors: [C.verde, C.marinho, C.laranja, C.azul, C.roxo, C.vinho, C.cinza], pieHole: 0.4 });
  } });
  linha = s3.fim + 3;

  var semParada = 'Nenhuma parada encerrada neste mês.', linhaTipos = linha;
  var s4 = pmSecao_(sh, linha, '⛔  PARADAS POR TIPO (STATUS)', ['Tipo de parada', 'Paradas', 'Horas paradas', 'Custo estimado', '% das horas'],
    d.tipos, ['', '0', H, '"R$" #,##0.00', '0.0%'], ['TOTAL', t.paradas, t.horas, t.custo, t.horas > 0 ? 1 : 0], C.vermelho, semParada);
  linha = s4.fim + 3;

  var s5 = pmSecao_(sh, linha, '🔧  PARADAS POR MOTIVO', ['Motivo', 'Paradas', 'Horas paradas', 'Custo estimado', '% das horas'],
    d.motivos, ['', '0', H, '"R$" #,##0.00', '0.0%'], ['TOTAL', t.paradas, t.horas, t.custo, t.horas > 0 ? 1 : 0], C.vermelho, semParada);
  if (s5.n) graf.push({ ini: linhaTipos, f: function (l) {
    return pmGrafico_(sh, Charts.ChartType.BAR, [sh.getRange(s5.ini - 1, 1, s5.n + 1, 1), sh.getRange(s5.ini - 1, 4, s5.n + 1, 1)],
      'Custo estimado das paradas por motivo (R$)', C.vermelho, l, colG, { height: Math.max(340, 30 * s5.n + 90) });
  } });
  sh.getRange(s5.ini, 1, Math.max(s5.n, 1), 1).setWrap(true);
  linha = s5.fim + 3;

  var s6 = pmSecao_(sh, linha, '📆  POR DIA', ['Data', 'Viagens', 'Toneladas', 'Volume m³', 'Horas paradas'],
    d.dias, ['dd/mm (ddd)', '0', '#,##0.00', '#,##0.00', H], ['TOTAL', t.viagens, t.peso, t.vol, t.horas], C.azul);
  if (s6.n) graf.push({ ini: linha, f: function (l) {
    return pmGrafico_(sh, Charts.ChartType.COLUMN, [sh.getRange(s6.ini - 1, 1, s6.n + 1, 1), sh.getRange(s6.ini - 1, 3, s6.n + 1, 1)],
      'Toneladas por dia', C.azul, l, colG, { width: 760 });
  } });

  var proxima = 1;
  graf.forEach(function (g) {
    var l = Math.max(g.ini, proxima);
    var h = g.f(l);
    proxima = l + Math.ceil(Number(h) / 21) + 1;
  });

  sh.setColumnWidth(1, 230);
  for (var c = 2; c <= nc; c++) sh.setColumnWidth(c, 105);
  sh.setColumnWidth(nc + 1, 24);
  sh.setFrozenRows(2);
  sh.setHiddenGridlines(true);
  if (prep.nova) {
    sh.setTabColor(C.marinho);
    try { sh.protect().setDescription('Painel do mês (automático)').setWarningOnly(true); } catch (e) { }
  }
  return sh;
}

var CARRETAS = {
  aba: 'Carretas Atreladas',
  abaHist: 'Histórico de Carretas',
  tipos: { 1: 'Carreta 4 eixos', 2: 'Bitrem' },
  diasSemViagem: 3,
  linhaCab: 11,
  form: { titulo: 6, rotulos: 7, campos: 8, msg: 9 },
  ncols: 10
};

var CA_CAB = ['Prefixo', 'Cavalo', 'Carreta 1', 'Carreta 2', 'Tipo', 'Atrelado desde', 'Última viagem (SGF)', 'Horto', 'Guia CEM', 'Situação'];
var CA_HIST_CAB = ['Registrado em', 'Viagem (SGF)', 'Prefixo', 'Cavalo', 'Antes', 'Depois', 'Guia CEM', 'Observação'];

var CA_SIT = {
  ok: '✔ Confirmado pelo SGF',
  nova: '🆕 1ª leitura do SGF',
  trocou: '🔄 Trocou nesta atualização',
  perdeu: '⚠ Carreta foi para outro cavalo',
  manual: '✏ Alterado à mão',
  semViagem: '• Sem viagem no SGF',
  parado: '⏸ Sem viagem há dias'
};

var CA_COR = {
  marinho: '#1F3864', marinhoClaro: '#E8EAF6', laranja: '#EF6C00', laranjaClaro: '#FFF3E0', verde: '#2E7D32', verdeClaro: '#E8F5E9',
  vermelho: '#C62828', vermelhoClaro: '#FDECEA', azul: '#1565C0', azulClaro: '#E3F2FD', amarelo: '#F9A825', amareloClaro: '#FFF8E1',
  amareloZebra: '#FFECB3', amareloTexto: '#7A5C00', roxo: '#6A1B9A', roxoClaro: '#F3E5F5', cinza: '#455A64', cinzaClaro: '#ECEFF1',
  zebra: '#F5F7FA', borda: '#CFD8DC', texto: '#263238'
};

function adicionarMenuCarretas_(menu) {
  return menu.addSubMenu(SpreadsheetApp.getUi().createMenu('🚛 Carretas atreladas')
    .addItem('Atualizar pelo SGF colado', 'atualizarCarretas')
    .addItem('Enviar a troca manual do quadro', 'enviarTrocaCarreta')
    .addItem('Refazer o visual', 'refazerVisualCarretas'));
}

function caData_(v) {
  if (isDate_(v)) return v;
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(txt_(v));
  if (!m) return null;
  var a = Number(m[3]); if (a < 100) a += 2000;
  return new Date(a, Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
}
function caTempo_(d) { return isDate_(d) ? d.getTime() : 0; }
function caManual_(a) { return String(a.situacao || '').indexOf(CA_SIT.manual) === 0; }
function caRef_(a) { return Math.max(caTempo_(a.ultima), caManual_(a) ? caTempo_(a.desde) : 0); }

function caCol_(cab, nomes) {
  for (var j = 0; j < nomes.length; j++) {
    var i = cab.indexOf(nomes[j]);
    if (i >= 0) return i;
  }
  return -1;
}

function caLerCubo_(linhas) {
  var hdr = -1;
  for (var i = 0; i < Math.min(linhas.length, 25); i++) {
    var n = (linhas[i] || []).map(function (x) { return normTxt_(x); });
    if (n.indexOf('DCR EQUIPAMENTO CAVALO') >= 0 && n.indexOf('ABREV IMP1') >= 0) { hdr = i; break; }
  }
  if (hdr < 0) return { ok: false, erro: 'Não achei as colunas "Dcr Equipamento Cavalo" e "Abrev Imp1" no arquivo colado. Confira se é o cubo de transporte (Guias de CEM) do SGF.' };
  var cab = linhas[hdr].map(function (x) { return normTxt_(x); });
  var C = {
    cavalo: caCol_(cab, ['DCR EQUIPAMENTO CAVALO']), imp1: caCol_(cab, ['ABREV IMP1']), imp2: caCol_(cab, ['ABREV IMP2']),
    dSaida: caCol_(cab, ['DATA SAIDA PATIO']), hSaida: caCol_(cab, ['HORA SAIDA PATIO']),
    dCheg: caCol_(cab, ['DATA CHEGADA BALANCA']), hCheg: caCol_(cab, ['HORA CHEGADA BALANCA']),
    dEmissao: caCol_(cab, ['DATA EMISSAO']), guia: caCol_(cab, ['GUIA CEM']), horto: caCol_(cab, ['NOM PROJETO'])
  };
  var v = function (L, i) { return i >= 0 ? L[i] : ''; };
  var viagens = [];
  for (var r = hdr + 1; r < linhas.length; r++) {
    var L = linhas[r] || [], cavalo = placaLimpa_(v(L, C.cavalo));
    if (!cavalo) continue;
    var carretas = [placaLimpa_(v(L, C.imp1)), placaLimpa_(v(L, C.imp2))].filter(Boolean);
    if (!carretas.length) continue;
    var quando = dataHora_(v(L, C.dSaida), v(L, C.hSaida)) || dataHora_(v(L, C.dCheg), v(L, C.hCheg)) || dataHora_(v(L, C.dEmissao), null);
    viagens.push({ cavalo: cavalo, carretas: carretas, quando: quando, guia: soDigitos_(v(L, C.guia)), horto: txt_(v(L, C.horto)), ordem: r });
  }
  return { ok: true, viagens: viagens };
}

function caMesmasCarretas_(a, b) {
  var x = (a || []).filter(Boolean).slice().sort().join('|'), y = (b || []).filter(Boolean).slice().sort().join('|');
  return x === y;
}
function caRotulo_(carretas) { var c = (carretas || []).filter(Boolean); return c.length ? c.join(' + ') : '(nenhuma)'; }

function caCalcular_(e) {
  var atual = {}, ordem = [], trocas = [], agora = e.agora, fmt = e.fmt || function (d) { return String(d); };
  (e.atual || []).forEach(function (a) {
    if (!a.cavalo || atual[a.cavalo]) return;
    atual[a.cavalo] = {
      cavalo: a.cavalo, prefixo: a.prefixo || '', carretas: (a.carretas || []).filter(Boolean), desde: a.desde || null,
      ultima: a.ultima || null, horto: a.horto || '', guia: a.guia || '', situacao: a.situacao || ''
    };
    var s = atual[a.cavalo];
    if ((e.viagens || []).length && s.situacao.indexOf(CA_SIT.perdeu) !== 0 && !caManual_(s)) s.situacao = s.carretas.length ? CA_SIT.ok : CA_SIT.semViagem;
    ordem.push(a.cavalo);
  });
  var ultimaPorCavalo = {};
  (e.viagens || []).forEach(function (v) {
    var u = ultimaPorCavalo[v.cavalo];
    if (!u || caTempo_(v.quando) > caTempo_(u.quando) || (caTempo_(v.quando) === caTempo_(u.quando) && v.ordem > u.ordem)) ultimaPorCavalo[v.cavalo] = v;
  });
  var lidos = 0, antigos = 0;
  Object.keys(ultimaPorCavalo).forEach(function (cav) {
    var v = ultimaPorCavalo[cav], a = atual[cav];
    lidos++;
    if (!a) {
      a = atual[cav] = { cavalo: cav, prefixo: '', carretas: [], desde: null, ultima: null, horto: '', guia: '', situacao: '' };
      ordem.push(cav);
    }
    if (caRef_(a) && caTempo_(v.quando) <= caRef_(a)) { antigos++; return; }
    if (!a.carretas.length) {
      var tinha = a.ultima || a.situacao.indexOf(CA_SIT.perdeu) === 0;
      a.desde = v.quando;
      a.situacao = tinha ? CA_SIT.trocou : CA_SIT.nova;
    } else if (!caMesmasCarretas_(a.carretas, v.carretas)) {
      trocas.push({ quando: v.quando, cavalo: cav, antes: caRotulo_(a.carretas), depois: caRotulo_(v.carretas), guia: v.guia, obs: 'Troca de carreta' });
      a.desde = v.quando;
      a.situacao = CA_SIT.trocou;
    } else {
      if (!a.desde) a.desde = v.quando;
      a.situacao = CA_SIT.ok;
    }
    a.carretas = v.carretas.slice();
    a.ultima = v.quando;
    a.horto = v.horto;
    a.guia = v.guia;
  });
  var dono = {}, conflitos = [];
  ordem.forEach(function (cav) {
    atual[cav].carretas.forEach(function (c) {
      var o = dono[c];
      if (!o) { dono[c] = cav; return; }
      var vence = caRef_(atual[cav]) > caRef_(atual[o]) ? cav : o, perde = vence === cav ? o : cav;
      dono[c] = vence;
      conflitos.push({ carreta: c, perde: perde, vence: vence });
    });
  });
  var grupos = {}, ordemG = [];
  conflitos.forEach(function (k) {
    var g = k.perde + '>' + k.vence;
    if (!grupos[g]) { grupos[g] = { perde: k.perde, vence: k.vence, carretas: [] }; ordemG.push(g); }
    if (grupos[g].carretas.indexOf(k.carreta) < 0) grupos[g].carretas.push(k.carreta);
  });
  ordemG.forEach(function (g) {
    var k = grupos[g], p = atual[k.perde], w = atual[k.vence];
    var saem = k.carretas.filter(function (c) { return p.carretas.indexOf(c) >= 0; });
    if (!saem.length) return;
    var antes = caRotulo_(p.carretas), rot = saem.join(' + ');
    p.carretas = p.carretas.filter(function (c) { return saem.indexOf(c) < 0; });
    p.situacao = CA_SIT.perdeu + ' (' + rot + ' → ' + k.vence + ')';
    p.desde = null;
    var quando = caManual_(w) && caTempo_(w.desde) > caTempo_(w.ultima) ? w.desde : w.ultima;
    trocas.push({ quando: quando, cavalo: k.perde, antes: antes, depois: caRotulo_(p.carretas),
      guia: w.guia, obs: (saem.length > 1 ? 'Carretas ' : 'Carreta ') + rot + (saem.length > 1 ? ' apareceram' : ' apareceu') + ' no cavalo ' + k.vence + (quando ? ' em ' + fmt(quando) : '') });
  });
  (e.frota || []).forEach(function (f) {
    if (!f.placa) return;
    if (!atual[f.placa]) {
      atual[f.placa] = { cavalo: f.placa, prefixo: f.prefixo || '', carretas: [], desde: null, ultima: null, horto: '', guia: '', situacao: CA_SIT.semViagem };
      ordem.push(f.placa);
    } else if (f.prefixo) atual[f.placa].prefixo = f.prefixo;
  });
  var limite = agora ? caTempo_(agora) - (e.diasSemViagem || 3) * 86400000 : 0;
  var linhas = ordem.map(function (cav) {
    var a = atual[cav];
    if (!a.ultima && !a.carretas.length) a.situacao = CA_SIT.semViagem;
    else if (a.ultima && limite && caRef_(a) < limite && a.situacao.indexOf(CA_SIT.perdeu) !== 0 && a.situacao !== CA_SIT.trocou && !caManual_(a)) a.situacao = CA_SIT.parado;
    return a;
  });
  var pref = function (a) { var n = Number(String(a.prefixo).replace(/\D/g, '')); return a.prefixo && !isNaN(n) ? n : 1e9; };
  linhas.sort(function (x, y) { return pref(x) - pref(y) || (x.cavalo < y.cavalo ? -1 : x.cavalo > y.cavalo ? 1 : 0); });
  return { linhas: linhas, trocas: trocas, lidos: lidos, antigos: antigos, conflitos: conflitos.length };
}

function caLerAtual_(ss) {
  var sh = ss.getSheetByName(CARRETAS.aba);
  if (!sh || sh.getLastRow() <= CARRETAS.linhaCab) return [];
  var dados = sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn(), CARRETAS.ncols)).getValues(), hdr = -1;
  for (var i = 0; i < dados.length; i++) {
    var n = dados[i].map(function (x) { return normTxt_(x); });
    if (n.indexOf('CAVALO') >= 0 && n.indexOf('CARRETA 1') >= 0) { hdr = i; break; }
  }
  if (hdr < 0) return [];
  var cab = dados[hdr].map(function (x) { return normTxt_(x); }), col = function (nome) { return cab.indexOf(normTxt_(nome)); };
  var C = { pref: col('Prefixo'), cav: col('Cavalo'), c1: col('Carreta 1'), c2: col('Carreta 2'), desde: col('Atrelado desde'),
    ult: col('Última viagem (SGF)'), horto: col('Horto'), guia: col('Guia CEM'), sit: col('Situação') };
  var v = function (L, i) { return i >= 0 ? L[i] : ''; };
  return dados.slice(hdr + 1).map(function (L) {
    return { prefixo: txt_(v(L, C.pref)), cavalo: placaLimpa_(v(L, C.cav)), carretas: [placaLimpa_(v(L, C.c1)), placaLimpa_(v(L, C.c2))].filter(Boolean),
      desde: caData_(v(L, C.desde)), ultima: caData_(v(L, C.ult)), horto: txt_(v(L, C.horto)), guia: soDigitos_(v(L, C.guia)), situacao: txt_(v(L, C.sit)) };
  }).filter(function (a) { return a.cavalo; });
}

function caLerFrota_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.painel);
  if (!sh || sh.getLastRow() < 2) return [];
  var dados = sh.getRange(1, 1, sh.getLastRow(), Math.min(sh.getLastColumn(), 10)).getValues(), hdr = -1;
  for (var i = 0; i < Math.min(dados.length, 20); i++) {
    var n = dados[i].map(function (x) { return normTxt_(x); });
    if (n.indexOf('PLACA') >= 0 && n.indexOf('PREFIXO') >= 0) { hdr = i; break; }
  }
  if (hdr < 0) return [];
  var cp = dados[hdr].map(function (x) { return normTxt_(x); }).indexOf('PREFIXO'), cl = dados[hdr].map(function (x) { return normTxt_(x); }).indexOf('PLACA');
  return dados.slice(hdr + 1).map(function (L) { return { prefixo: txt_(L[cp]), placa: placaLimpa_(L[cl]) }; })
    .filter(function (f) { return f.placa && f.placa !== 'PATIO'; });
}

function carretasDoCubo_(ss, linhas) {
  var cubo = caLerCubo_(linhas);
  if (!cubo.ok) return cubo;
  var tz = ss.getSpreadsheetTimeZone(), agora = new Date();
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'dd/MM HH:mm'); };
  var r = caCalcular_({ atual: caLerAtual_(ss), viagens: cubo.viagens, frota: caLerFrota_(ss), agora: agora, fmt: fmt, diasSemViagem: CARRETAS.diasSemViagem });
  var prefixos = {};
  r.linhas.forEach(function (a) { prefixos[a.cavalo] = a.prefixo; });
  caEscrever_(ss, r.linhas, agora);
  caGravarHistorico_(ss, r.trocas, prefixos, agora);
  r.ok = true;
  r.viagens = cubo.viagens.length;
  r.resumo = r.lidos + ' cavalos no arquivo, ' + r.trocas.length + ' troca(s) de carreta' + (r.antigos ? ', ' + r.antigos + ' com viagem mais antiga que a já registrada (ignorados)' : '');
  log_(CARRETAS.aba, '', '', r.viagens + ' viagens no arquivo', 'Carretas atreladas: ' + r.resumo);
  return r;
}

function atualizarCarretas() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  var aba = ss.getSheetByName(ABA.SGF);
  var dados = aba ? aba.getDataRange().getValues() : [];
  if (dados.length < 2) {
    if (!aba) { aba = ss.insertSheet(ABA.SGF); aba.setTabColor('#16A34A'); }
    ss.setActiveSheet(aba);
    ui.alert('🚛 Carretas atreladas',
      'Cole o cubo de transporte (Guias de CEM) do SGF na célula A1 da aba "' + ABA.SGF + '" e rode de novo.\n\n' +
      'Dica: ' + menu_('Importar SGF') + ' já atualiza as carretas junto com o ' + ABA.CTRL + '.', ui.ButtonSet.OK);
    return;
  }
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) { ui.alert('Outra atualização está em andamento. Tente de novo em alguns segundos.'); return; }
  var r;
  try { r = carretasDoCubo_(ss, dados); } catch (err) { logErro_(err); ui.alert('Erro ao atualizar as carretas: ' + err.message); return; }
  finally { lock.releaseLock(); }
  if (!r.ok) { ui.alert('🚛 Carretas atreladas', r.erro, ui.ButtonSet.OK); return; }
  ss.setActiveSheet(ss.getSheetByName(CARRETAS.aba));
  ui.alert('🚛 Carretas atreladas', caTextoResultado_(r) +
    '\n\nO arquivo continua na aba "' + ABA.SGF + '". Rode "Importar SGF" se quiser preencher o Controle com ele também.', ui.ButtonSet.OK);
}

function caTextoResultado_(r) {
  var t = '✔ ' + r.resumo + '.';
  if (r.trocas.length) {
    t += '\n\nTrocas:\n' + r.trocas.slice(0, 12).map(function (k) { return '• ' + k.cavalo + ': ' + k.antes + ' → ' + k.depois; }).join('\n') +
      (r.trocas.length > 12 ? '\n... e mais ' + (r.trocas.length - 12) + ' (veja a aba ' + CARRETAS.abaHist + ')' : '');
  }
  return t;
}

function refazerVisualCarretas() {
  var ss = SpreadsheetApp.getActive();
  try {
    caEscrever_(ss, caCalcular_({ atual: caLerAtual_(ss), viagens: [], frota: caLerFrota_(ss), agora: new Date(), diasSemViagem: CARRETAS.diasSemViagem }).linhas, null);
    caAbaHistorico_(ss);
    ss.setActiveSheet(ss.getSheetByName(CARRETAS.aba));
    ss.toast('Visual refeito.', '🚛 Carretas atreladas', 5);
  } catch (err) {
    logErro_(err);
    SpreadsheetApp.getUi().alert('Não foi possível refazer o visual: ' + err.message);
  }
}

function caCartao_(sh, linha, col, titulo, valor, cor, corClara) {
  desenharCartao_(sh, linha, col, 2, titulo, cor, corClara, { meio: true, tamanho: 20 }).setValue(valor);
}

function caCorSituacao_(s) {
  if (s.indexOf(CA_SIT.trocou) === 0) return [CA_COR.azulClaro, CA_COR.azul];
  if (s.indexOf(CA_SIT.manual) === 0) return [CA_COR.amareloClaro, CA_COR.amareloTexto];
  if (s.indexOf(CA_SIT.perdeu) === 0) return [CA_COR.vermelhoClaro, CA_COR.vermelho];
  if (s.indexOf(CA_SIT.parado) === 0) return ['#FFEDD5', '#C2410C'];
  if (s.indexOf(CA_SIT.semViagem) === 0) return [CA_COR.cinzaClaro, CA_COR.cinza];
  return [CA_COR.verdeClaro, CA_COR.verde];
}

function caEscrever_(ss, linhas, agora) {
  var sh = ss.getSheetByName(CARRETAS.aba), nc = CARRETAS.ncols, L0 = CARRETAS.linhaCab, S = SpreadsheetApp.BorderStyle;
  var tz = ss.getSpreadsheetTimeZone();
  var atualizadoAntes = '';
  if (!sh) sh = ss.insertSheet(CARRETAS.aba);
  else if (!agora) atualizadoAntes = txt_(sh.getRange(2, 1).getDisplayValue());
  sh.setConditionalFormatRules([]);
  sh.setFrozenRows(0);
  var tudo = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  tudo.breakApart();
  tudo.clear();
  tudo.clearDataValidations();
  if (sh.getMaxColumns() < nc) sh.insertColumnsAfter(sh.getMaxColumns(), nc - sh.getMaxColumns());
  if (sh.getMaxColumns() > nc) sh.deleteColumns(nc + 1, sh.getMaxColumns() - nc);
  var precisa = L0 + Math.max(linhas.length, 1) + 2;
  if (sh.getMaxRows() < precisa) sh.insertRowsAfter(sh.getMaxRows(), precisa - sh.getMaxRows());
  sh.setHiddenGridlines(true);

  sh.getRange(1, 1, 1, nc).merge().setValue('🚛  CARRETAS ATRELADAS AOS CAVALOS')
    .setBackground(CA_COR.marinho).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(15).setVerticalAlignment('middle').setHorizontalAlignment('center');
  sh.setRowHeight(1, 40);
  sh.getRange(1, 1, 1, nc).setBorder(null, null, true, null, null, null, CA_COR.laranja, S.SOLID_THICK);
  sh.setTabColor(CA_COR.laranja);
  var sub = agora ? 'Atualizado pelo SGF em ' + Utilities.formatDate(agora, tz, 'dd/MM/yyyy HH:mm') : (atualizadoAntes || 'Atualize pelo ' + menu_('Importar SGF'));
  sh.getRange(2, 1, 1, nc).merge().setValue(sub).setBackground(CA_COR.marinhoClaro).setFontColor(CA_COR.marinho)
    .setFontStyle('italic').setFontSize(9).setHorizontalAlignment('center');

  var conta = function (f) { return linhas.filter(f).length; };
  var comCarreta = function (n) { return function (a) { return a.carretas.length === n && a.situacao.indexOf(CA_SIT.perdeu) !== 0; }; };
  var sit = function (p) { return function (a) { return a.situacao.indexOf(p) === 0; }; };
  caCartao_(sh, 3, 1, 'CAVALOS', linhas.length, CA_COR.marinho, CA_COR.marinhoClaro);
  caCartao_(sh, 3, 3, 'BITRENS (2 CARRETAS)', conta(comCarreta(2)), CA_COR.laranja, CA_COR.laranjaClaro);
  caCartao_(sh, 3, 5, 'CARRETA 4 EIXOS (1)', conta(comCarreta(1)), CA_COR.cinza, CA_COR.cinzaClaro);
  caCartao_(sh, 3, 7, 'TROCARAM AGORA', conta(function (a) { return sit(CA_SIT.trocou)(a) || sit(CA_SIT.manual)(a); }), CA_COR.verde, CA_COR.verdeClaro);
  caCartao_(sh, 3, 9, 'CONFERIR', conta(function (a) { return a.situacao.indexOf(CA_SIT.perdeu) === 0 || a.situacao.indexOf(CA_SIT.parado) === 0 || a.situacao.indexOf(CA_SIT.semViagem) === 0; }),
    CA_COR.amareloTexto, CA_COR.amareloClaro);
  sh.setRowHeight(3, 22);
  sh.setRowHeight(4, 38);
  caDesenharForm_(sh, linhas.length);

  sh.getRange(L0, 1, 1, nc).setValues([CA_CAB]).setBackground(CA_COR.marinho).setFontColor('#FFFFFF').setFontWeight('bold')
    .setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.getRange(L0, 3, 1, 2).setBackground(CA_COR.amarelo).setFontColor(CA_COR.marinho);
  sh.setRowHeight(L0, 34);
  sh.setFrozenRows(L0);

  var ini = L0 + 1;
  if (!linhas.length) {
    sh.getRange(ini, 1, 1, nc).merge().setValue('Nenhum cavalo ainda. Cole o cubo do SGF na aba "' + ABA.SGF + '" e use o ' + menu_('Importar SGF') + '.')
      .setFontStyle('italic').setFontColor(CA_COR.cinza).setHorizontalAlignment('center');
  } else {
    var valores = linhas.map(function (a) {
      return [a.prefixo, a.cavalo, a.carretas[0] || '', a.carretas[1] || '', a.situacao.indexOf(CA_SIT.perdeu) === 0 ? '' : CARRETAS.tipos[a.carretas.length] || '',
        a.desde || '', a.ultima || '', a.horto, a.guia ? Number(a.guia) : '', a.situacao];
    });
    var corpo = sh.getRange(ini, 1, valores.length, nc);
    corpo.setValues(valores).setFontSize(10).setFontColor(CA_COR.texto).setVerticalAlignment('middle').setHorizontalAlignment('center');
    sh.getRange(ini, 6, valores.length, 2).setNumberFormat('dd/mm/yyyy hh:mm');
    sh.getRange(ini, 9, valores.length, 1).setNumberFormat('0');
    sh.getRange(ini, 2, valores.length, 1).setFontWeight('bold').setFontColor(CA_COR.marinho);
    sh.getRange(ini, 3, valores.length, 2).setFontWeight('bold').setFontSize(11).setFontColor(CA_COR.marinho);
    sh.getRange(ini, nc, valores.length, 1).setHorizontalAlignment('left').setFontWeight('bold');
    var fundos = [], cores = [];
    linhas.forEach(function (a, i) {
      var z = i % 2 ? CA_COR.zebra : '#FFFFFF', cs = caCorSituacao_(a.situacao), linha = [];
      for (var c = 0; c < nc; c++) linha.push(c === 2 || c === 3 ? (i % 2 ? CA_COR.amareloZebra : CA_COR.amareloClaro) : z);
      linha[nc - 1] = cs[0];
      fundos.push(linha);
      cores.push(cs[1]);
    });
    corpo.setBackgrounds(fundos);
    sh.getRange(ini, nc, valores.length, 1).setFontColors(cores.map(function (c) { return [c]; }));
    sh.getRange(L0, 1, valores.length + 1, nc).setBorder(true, true, true, true, true, true, CA_COR.borda, S.SOLID);
    sh.getRange(ini, 3, valores.length, 2).setBorder(null, true, null, true, null, null, CA_COR.amarelo, S.SOLID_MEDIUM);
    sh.setRowHeights(ini, valores.length, 24);
  }
  [70, 95, 105, 105, 115, 125, 125, 140, 85, 290].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  return sh;
}

function caAbaHistorico_(ss) {
  var sh = ss.getSheetByName(CARRETAS.abaHist), nc = CA_HIST_CAB.length;
  if (!sh) {
    sh = ss.insertSheet(CARRETAS.abaHist);
    sh.setTabColor(CA_COR.laranja);
  }
  sh.getRange(1, 1, 1, nc).setValues([CA_HIST_CAB]).setBackground(CA_COR.marinho).setFontColor('#FFFFFF').setFontWeight('bold')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(1, 30);
  sh.setFrozenRows(1);
  sh.setHiddenGridlines(true);
  [130, 130, 70, 95, 170, 170, 85, 340].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  return sh;
}

function caGravarHistorico_(ss, trocas, prefixos, agora) {
  var sh = caAbaHistorico_(ss);
  if (!trocas.length) return;
  var linhas = trocas.slice().sort(function (a, b) { return caTempo_(a.quando) - caTempo_(b.quando); }).map(function (k) {
    return [agora, k.quando || '', prefixos[k.cavalo] || '', k.cavalo, k.antes, k.depois, k.guia ? Number(k.guia) : '', k.obs];
  });
  var ini = Math.max(sh.getLastRow(), 1) + 1, nc = CA_HIST_CAB.length;
  if (sh.getMaxRows() < ini + linhas.length) sh.insertRowsAfter(sh.getMaxRows(), ini + linhas.length - sh.getMaxRows());
  var r = sh.getRange(ini, 1, linhas.length, nc);
  r.setValues(linhas).setFontSize(10).setFontColor(CA_COR.texto).setVerticalAlignment('middle').setHorizontalAlignment('center');
  sh.getRange(ini, 1, linhas.length, 2).setNumberFormat('dd/mm/yyyy hh:mm');
  sh.getRange(ini, 7, linhas.length, 1).setNumberFormat('0');
  sh.getRange(ini, 4, linhas.length, 1).setFontWeight('bold').setFontColor(CA_COR.marinho);
  sh.getRange(ini, 6, linhas.length, 1).setFontWeight('bold').setFontColor(CA_COR.laranja);
  sh.getRange(ini, nc, linhas.length, 1).setHorizontalAlignment('left');
  r.setBackgrounds(linhas.map(function (l, i) { return CA_HIST_CAB.map(function () { return (ini + i) % 2 ? '#FFFFFF' : CA_COR.zebra; }); }));
  r.setBorder(true, true, true, true, true, true, CA_COR.borda, SpreadsheetApp.BorderStyle.SOLID);
}

function caDesenharForm_(sh, nLinhas) {
  var F = CARRETAS.form, nc = CARRETAS.ncols, L0 = CARRETAS.linhaCab, S = SpreadsheetApp.BorderStyle;
  sh.getRange(F.titulo, 1, 1, nc).merge().setValue('✏  TROCA MANUAL DE CARRETA  ·  escolha o cavalo, digite as carretas novas e o motivo, depois marque ENVIAR')
    .setBackground(CA_COR.roxo).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.setRowHeight(F.titulo, 26);
  sh.getRange(F.rotulos, 1, 1, nc).setValues([['', 'Cavalo ▼', 'Nova carreta 1', 'Nova carreta 2', 'Motivo da troca', '', '', '', '', 'ENVIAR ✔']])
    .setBackground(CA_COR.roxoClaro).setFontColor(CA_COR.roxo).setFontWeight('bold').setFontSize(9).setHorizontalAlignment('center');
  sh.getRange(F.rotulos, 5, 1, 5).merge();
  sh.getRange(F.campos, 5, 1, 5).merge().setHorizontalAlignment('left');
  sh.getRange(F.campos, 1).setValue('Preencha →').setFontColor(CA_COR.roxo).setFontStyle('italic').setFontSize(9).setHorizontalAlignment('right');
  sh.getRange(F.campos, 2, 1, 8).setBackground('#FFFFFF').setFontSize(11).setFontWeight('bold').setFontColor(CA_COR.texto);
  sh.getRange(F.campos, 2, 1, 3).setHorizontalAlignment('center');
  var ultima = L0 + Math.max(nLinhas, 1) + 50;
  sh.getRange(F.campos, 2).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(sh.getRange(L0 + 1, 2, ultima - L0, 1), true).setAllowInvalid(true)
    .setHelpText('Escolha o cavalo. As carretas atuais dele aparecem ao lado para você trocar.').build());
  sh.getRange(F.campos, nc).insertCheckboxes().setValue(false).setBackground(CA_COR.verdeClaro).setHorizontalAlignment('center');
  sh.setRowHeight(F.campos, 30);
  sh.getRange(F.rotulos, 1, 2, nc).setBorder(true, true, true, true, null, null, CA_COR.roxo, S.SOLID_MEDIUM);
  sh.getRange(F.campos, 2, 1, nc - 1).setBorder(true, true, true, true, true, null, CA_COR.borda, S.SOLID);
  sh.getRange(F.msg, 1, 1, nc).merge().setValue('').setFontSize(9).setFontStyle('italic').setFontColor(CA_COR.cinza).setHorizontalAlignment('center');
  sh.setRowHeight(F.msg + 1, 8);
}

function caMsgForm_(sh, texto, erro) {
  sh.getRange(CARRETAS.form.msg, 1).setValue(texto).setFontColor(erro ? CA_COR.vermelho : CA_COR.verde).setFontWeight('bold');
}

function caAplicarTroca_(dados, i, depois, antesRotulo, motivo, agora, fmt, trocas, tocadas) {
  var L = dados[i], cav = placaLimpa_(L[1]);
  L[2] = depois[0] || ''; L[3] = depois[1] || '';
  L[4] = CARRETAS.tipos[depois.length] || '';
  L[5] = agora;
  L[9] = CA_SIT.manual + ' em ' + fmt(agora) + (motivo ? ' · ' + motivo : '');
  tocadas[i] = true;
  trocas.push({ quando: agora, cavalo: cav, antes: antesRotulo, depois: caRotulo_(depois), guia: '',
    obs: 'Alteração manual' + (motivo ? ' · Motivo: ' + motivo : ' (direto na tabela, sem motivo)') });
  dados.forEach(function (O, j) {
    if (j === i || tocadas[j]) return;
    var oc = [placaLimpa_(O[2]), placaLimpa_(O[3])], saem = oc.filter(function (x) { return x && depois.indexOf(x) >= 0; });
    if (!saem.length) return;
    var resto = oc.filter(function (x) { return x && saem.indexOf(x) < 0; }), rot = saem.join(' + ');
    trocas.push({ quando: agora, cavalo: placaLimpa_(O[1]), antes: caRotulo_(oc), depois: caRotulo_(resto), guia: '',
      obs: (saem.length > 1 ? 'Carretas ' : 'Carreta ') + rot + ' colocada' + (saem.length > 1 ? 's' : '') + ' à mão no cavalo ' + cav + (motivo ? ' · Motivo: ' + motivo : '') });
    O[2] = resto[0] || ''; O[3] = resto[1] || ''; O[4] = ''; O[5] = '';
    O[9] = CA_SIT.perdeu + ' (' + rot + ' → ' + cav + ')';
  });
}

function caSalvarTrocas_(ss, sh, faixa, dados, trocas, agora) {
  var L0 = CARRETAS.linhaCab, nc = CARRETAS.ncols;
  faixa.setValues(dados);
  sh.getRange(L0 + 1, 6, dados.length, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  var cores = dados.map(function (L) { return caCorSituacao_(txt_(L[9])); });
  sh.getRange(L0 + 1, nc, dados.length, 1).setBackgrounds(cores.map(function (c) { return [c[0]]; })).setFontColors(cores.map(function (c) { return [c[1]]; }));
  var prefixos = {};
  dados.forEach(function (L) { prefixos[placaLimpa_(L[1])] = txt_(L[0]); });
  caGravarHistorico_(ss, trocas, prefixos, agora);
}

function caDadosTabela_(sh) {
  var L0 = CARRETAS.linhaCab, ultima = sh.getLastRow();
  if (ultima <= L0) return null;
  var faixa = sh.getRange(L0 + 1, 1, ultima - L0, CARRETAS.ncols);
  return { faixa: faixa, dados: faixa.getValues() };
}

function carretasAoEditar_(e) {
  var sh = e.range.getSheet(), F = CARRETAS.form;
  var r1 = e.range.getRow(), r2 = e.range.getLastRow(), c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (r1 <= F.campos && r2 >= F.campos) {
    if (c1 <= CARRETAS.ncols && c2 >= CARRETAS.ncols && e.range.getNumRows() === 1) { caEnviarForm_(sh); return; }
    if (c1 <= 2 && c2 >= 2) caPreencherForm_(sh);
    return;
  }
  caEditarTabela_(e, sh, Math.max(r1, CARRETAS.linhaCab + 1), r2, c1, c2);
}

function caPreencherForm_(sh) {
  var F = CARRETAS.form, cav = placaLimpa_(sh.getRange(F.campos, 2).getValue()), t = caDadosTabela_(sh);
  if (!cav || !t) return;
  sh.getRange(F.campos, 2).setValue(cav);
  var L = t.dados.filter(function (x) { return placaLimpa_(x[1]) === cav; })[0];
  if (L) {
    sh.getRange(F.campos, 3, 1, 2).setValues([[placaLimpa_(L[2]), placaLimpa_(L[3])]]);
    caMsgForm_(sh, 'Carretas atuais do ' + cav + ': ' + caRotulo_([placaLimpa_(L[2]), placaLimpa_(L[3])]) + '. Troque o que precisar, escreva o motivo e marque ENVIAR.', false);
  } else {
    caMsgForm_(sh, cav + ' ainda não está na tabela. Ao enviar, ele entra como cavalo novo.', false);
  }
}

function caEnviarForm_(sh) {
  var F = CARRETAS.form, nc = CARRETAS.ncols, caixa = sh.getRange(F.campos, nc);
  if (caixa.getValue() !== true) return;
  var ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), agora = new Date();
  ss.toast('Enviando a troca...', '✏ Troca manual', 3);
  caMsgForm_(sh, '⏳ Enviando...', false);
  SpreadsheetApp.flush();
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'dd/MM HH:mm'); };
  var v = sh.getRange(F.campos, 1, 1, nc).getValues()[0];
  var cav = placaLimpa_(v[1]), depois = [placaLimpa_(v[2]), placaLimpa_(v[3])].filter(Boolean), motivo = txt_(v[4]);
  var falha = function (m) { caixa.setValue(false); caMsgForm_(sh, '⚠ ' + m, true); ss.toast(m, '✏ Troca não enviada', 6); };
  if (!cav) return falha('Escolha o cavalo.');
  if (!motivo) return falha('Escreva o motivo da troca.');
  if (depois.length === 2 && depois[0] === depois[1]) return falha('A mesma carreta foi digitada duas vezes.');
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return falha('Outra atualização está em andamento. Tente de novo em alguns segundos.');
  try {
    var t = caDadosTabela_(sh), dados = t ? t.dados : [], i = -1;
    dados.forEach(function (L, j) { if (i < 0 && placaLimpa_(L[1]) === cav) i = j; });
    var nova = i < 0;
    if (nova) {
      sh.insertRowAfter(CARRETAS.linhaCab + dados.length);
      dados.push(['', cav, '', '', '', '', '', '', '', '']);
      i = dados.length - 1;
      t = { faixa: sh.getRange(CARRETAS.linhaCab + 1, 1, dados.length, nc) };
    }
    var antes = [placaLimpa_(dados[i][2]), placaLimpa_(dados[i][3])].filter(Boolean);
    if (!nova && caMesmasCarretas_(antes, depois)) return falha(cav + ' já está com ' + caRotulo_(depois) + '. Nada mudou.');
    var trocas = [];
    caAplicarTroca_(dados, i, depois, caRotulo_(antes), motivo, agora, fmt, trocas, {});
    caSalvarTrocas_(ss, sh, t.faixa, dados, trocas, agora);
    sh.getRange(F.campos, 2, 1, 8).clearContent();
    caixa.setValue(false);
    caMsgForm_(sh, '✔ Enviado às ' + Utilities.formatDate(agora, tz, 'HH:mm') + ': ' + cav + ' ' + caRotulo_(antes) + ' → ' + caRotulo_(depois) +
      (trocas.length > 1 ? ' (' + (trocas.length - 1) + ' outro(s) cavalo(s) perderam a carreta)' : '') + '. Registrado no ' + CARRETAS.abaHist + '.', false);
    ss.toast(cav + ': ' + caRotulo_(depois), '✏ Troca enviada', 6);
  } finally { lock.releaseLock(); }
}

function caEditarTabela_(e, sh, r1, r2, c1, c2) {
  var L0 = CARRETAS.linhaCab;
  if (r2 < r1 || c2 < 3 || c1 > 4) return;
  var ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), agora = new Date();
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'dd/MM HH:mm'); };
  var t = caDadosTabela_(sh);
  if (!t) return;
  var dados = t.dados, unica = r1 === r2 && c1 === c2, trocas = [], tocadas = {};
  for (var r = r1; r <= r2 && r - L0 - 1 < dados.length; r++) {
    var i = r - L0 - 1, L = dados[i];
    if (!placaLimpa_(L[1])) continue;
    var antesCar = [placaLimpa_(L[2]), placaLimpa_(L[3])];
    if (unica) antesCar[c1 - 3] = placaLimpa_(e.oldValue);
    var depois = [placaLimpa_(L[2]), placaLimpa_(L[3])].filter(Boolean);
    if (unica && caMesmasCarretas_(antesCar, depois)) continue;
    caAplicarTroca_(dados, i, depois, unica ? caRotulo_(antesCar) : '(alteração em várias linhas)', '', agora, fmt, trocas, tocadas);
  }
  if (!trocas.length) return;
  caSalvarTrocas_(ss, sh, t.faixa, dados, trocas, agora);
  ss.toast('Para registrar o motivo, use o quadro TROCA MANUAL no topo da aba.', '✏ Carreta alterada à mão', 6);
}

function enviarTrocaCarreta() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(CARRETAS.aba);
  if (!sh) { SpreadsheetApp.getUi().alert('A aba ' + CARRETAS.aba + ' ainda não existe. Rode Importar SGF ou Refazer o visual.'); return; }
  ss.setActiveSheet(sh);
  try {
    sh.getRange(CARRETAS.form.campos, CARRETAS.ncols).setValue(true);
    caEnviarForm_(sh);
  } catch (err) {
    logErro_(err);
    SpreadsheetApp.getUi().alert('Erro ao enviar a troca: ' + err.message);
  }
}

function partesData_(v) {
  if (isDate_(v)) return [v.getFullYear(), v.getMonth(), v.getDate()];
  var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  var a = Number(m[3]);
  if (a < 100) a += 2000;
  return [a, Number(m[2]) - 1, Number(m[1])];
}

function partesHora_(v) {
  if (isDate_(v)) return [v.getHours(), v.getMinutes(), v.getSeconds()];
  if (typeof v === 'number' && v >= 0 && v < 1) {
    var t = Math.round(v * 86400);
    return [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60];
  }
  var m = String(v || '').trim().match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null;
}

function dataHora_(d, h) {
  var pd = partesData_(d);
  if (!pd) return null;
  var ph = partesHora_(h) || (isDate_(d) ? [d.getHours(), d.getMinutes(), d.getSeconds()] : [0, 0, 0]);
  return new Date(pd[0], pd[1], pd[2], ph[0], ph[1], ph[2]);
}

function cabecalhoSgf_(s) { return normTxt_(s).toLowerCase(); }

function lerCuboSgf_(linhas) {
  var hdr = -1;
  for (var i = 0; i < Math.min(linhas.length, 25); i++) {
    if ((linhas[i] || []).some(function (c) { return cabecalhoSgf_(c) === 'guia cem'; })) { hdr = i; break; }
  }
  if (hdr < 0) return { ok: false, erro: 'Não achei a coluna "Guia CEM" nas primeiras 25 linhas. Confira se é o cubo de transporte (Guias de CEM) do SGF.' };
  var cab = linhas[hdr].map(cabecalhoSgf_), C = {};
  Object.keys(SGF_CAMPOS).forEach(function (k) {
    C[k] = -1;
    SGF_CAMPOS[k].forEach(function (nome) { if (C[k] < 0) C[k] = cab.indexOf(nome); });
  });
  var porGuia = {}, lidas = 0, semGuia = 0, densAtual = null;
  for (var r = hdr + 1; r < linhas.length; r++) {
    var L = linhas[r] || [], g = soDigitos_(L[C.guia]);
    if (C.densidade >= 0 && txt_(L[C.densidade]) !== '') densAtual = numBr_(L[C.densidade]);
    if (!g) { if (L.some(function (v) { return txt_(v) !== ''; })) semGuia++; continue; }
    lidas++;
    var peso = C.peso >= 0 ? numBr_(L[C.peso]) : null;
    if (peso !== null && peso > 1000) peso = peso / 1000;
    var vol = C.volume >= 0 ? numBr_(L[C.volume]) : null;
    porGuia[g] = {
      inicio: C.dataCheg >= 0 ? dataHora_(L[C.dataCheg], C.horaCheg >= 0 ? L[C.horaCheg] : null) : null,
      fim: C.dataSaida >= 0 ? dataHora_(L[C.dataSaida], C.horaSaida >= 0 ? L[C.horaSaida] : null) : null,
      peso: peso === null ? '' : Math.round(peso * 1000) / 1000,
      volume: vol === null ? '' : Math.round(vol * 1000) / 1000,
      densidade: densAtual === null ? '' : Math.round(densAtual * 100) / 100,
      placa: C.placa >= 0 ? normPlaca_(L[C.placa]) : '',
      horto: C.horto >= 0 ? txt_(L[C.horto]) : '',
      talhao: C.talhao >= 0 ? txt_(L[C.talhao]) : ''
    };
  }
  return { ok: true, porGuia: porGuia, lidas: lidas, semGuia: semGuia, faltandoColunas: Object.keys(C).filter(function (k) { return C[k] < 0; }) };
}

function cruzarSgf_(entradas, sgfAtual, porGuia) {
  var usadas = {}, preenchidas = 0, naoAchadas = [], placaDif = [], talhaoDif = [], talhoes = [];
  var sgf = sgfAtual.map(function (r, i) {
    var g = soDigitos_(entradas[i][CI.GUIA]);
    if (!g) return r;
    var d = porGuia[g];
    if (!d) { naoAchadas.push({ linha: i + 2, guia: g }); return r; }
    usadas[g] = true; preenchidas++;
    var tal = txt_(entradas[i][CI.TALHAO]);
    if (d.talhao) {
      if (!tal) talhoes.push({ i: i, valor: d.talhao });
      else if (normTalhao_(tal) !== normTalhao_(d.talhao)) talhaoDif.push({ linha: i + 2, guia: g, controle: tal, sgf: d.talhao });
    }
    var pl = normPlaca_(entradas[i][CI.PLACA]);
    if (d.placa && pl && !mesmaPlaca_(d.placa, pl)) placaDif.push({ linha: i + 2, guia: g, controle: pl, sgf: d.placa });
    return [d.inicio || '', d.fim || '', d.peso, d.volume, d.densidade];
  });
  return {
    sgf: sgf, preenchidas: preenchidas, naoAchadas: naoAchadas, placaDiferente: placaDif,
    foraDoControle: Object.keys(porGuia).filter(function (g) { return !usadas[g]; }),
    talhoes: talhoes, talhoesPreenchidos: talhoes.length, talhaoDiferente: talhaoDif
  };
}

function executarImportacaoSgf_() {
  var ss = SpreadsheetApp.getActive(), aba = ss.getSheetByName(ABA.SGF);
  if (!aba) return { ok: false, vazio: true };
  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return { ok: false, vazio: true };
  var cubo = lerCuboSgf_(dados);
  if (!cubo.ok) return cubo;
  var ctrl = ss.getSheetByName(ABA.CTRL);
  verificarEstrutura_(ctrl);
  var n = ctrl.getMaxRows() - 1;
  var entradas = ctrl.getRange(2, 1, n, CTRL_COLS_ENTRADA).getValues();
  var faixa = ctrl.getRange(2, CTRL_COL_SGF, n, CTRL_SGF_CAB.length);
  var res = cruzarSgf_(entradas, faixa.getValues(), cubo.porGuia);
  faixa.setValues(res.sgf);
  if (res.talhoes.length) {
    var colT = ctrl.getRange(2, CI.TALHAO + 1, n, 1), vt = colT.getValues();
    res.talhoes.forEach(function (t) { vt[t.i][0] = t.valor; });
    colT.setValues(vt);
  }
  res.ok = true; res.lidas = cubo.lidas; res.faltandoColunas = cubo.faltandoColunas;
  if (CONFIG.modulos.carretas) {
    try { res.carretas = carretasDoCubo_(ss, dados); } catch (errCarretas) { logErro_(errCarretas); res.carretas = { ok: false, erro: errCarretas.message }; }
  }
  aba.clearContents();
  log_(ABA.SGF, '', '', cubo.lidas + ' guias no arquivo',
    'Importação SGF: ' + res.preenchidas + ' viagens preenchidas; ' + res.naoAchadas.length + ' guias do Controle fora do arquivo; ' +
    res.foraDoControle.length + ' guias do arquivo sem lançamento; ' + res.placaDiferente.length + ' placas diferentes');
  return res;
}

function importarSgf() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  var aba = ss.getSheetByName(ABA.SGF);
  if (!aba) { aba = ss.insertSheet(ABA.SGF); aba.setTabColor('#16A34A'); }
  if (aba.getDataRange().getValues().length < 2) {
    ss.setActiveSheet(aba);
    ui.alert('Importar SGF',
      '1. Abra o arquivo do cubo de transporte (Guias de CEM) baixado do SGF.\n' +
      '2. Selecione tudo (Ctrl+A) e copie (Ctrl+C).\n' +
      '3. Nesta aba "' + ABA.SGF + '", clique na célula A1 e cole (Ctrl+V).\n' +
      '4. Rode de novo: ' + menu_('Importar SGF') + '.\n\n' +
      'O script preenche, pela Guia CEM: Início descarga (chegada na balança), Fim descarga (saída do pátio), ' +
      'Peso líquido, Volume e Densidade (e o Talhão, se estiver vazio).', ui.ButtonSet.OK);
    return;
  }
  var r = comTrava_(ui, executarImportacaoSgf_);
  if (!r) return;
  if (!r.ok) { ui.alert('Importar SGF', r.erro || 'A aba está vazia.', ui.ButtonSet.OK); return; }
  var lista = function (arr, f) { return arr.slice(0, 10).map(f).join('\n') + (arr.length > 10 ? '\n... e mais ' + (arr.length - 10) : ''); };
  var dif = function (p) { return 'Linha ' + p.linha + ': Guia ' + p.guia + ' - Controle ' + p.controle + ' / SGF ' + p.sgf; };
  var t = r.lidas + ' guias no arquivo.\n✔ ' + r.preenchidas + ' viagens do ' + ABA.CTRL + ' preenchidas.\n';
  if (r.talhoesPreenchidos) t += '✔ ' + r.talhoesPreenchidos + ' talhões preenchidos (estavam vazios).\n';
  if (r.placaDiferente.length) t += '\n⚠ Placa diferente do SGF (confira):\n' + lista(r.placaDiferente, dif) + '\n';
  if (r.talhaoDiferente.length) t += '\n⚠ Talhão diferente do SGF (confira):\n' + lista(r.talhaoDiferente, dif) + '\n';
  if (r.naoAchadas.length) t += '\n⚠ Guias do Controle que não estavam no arquivo:\n' + lista(r.naoAchadas, function (p) { return 'Linha ' + p.linha + ': ' + p.guia; }) + '\n';
  if (r.foraDoControle.length) t += '\n• ' + r.foraDoControle.length + ' guias do arquivo ainda sem lançamento (ex.: ' + r.foraDoControle.slice(0, 5).join(', ') + ').\n';
  if (r.faltandoColunas && r.faltandoColunas.length) t += '\nColunas não encontradas no arquivo: ' + r.faltandoColunas.join(', ') + '.\n';
  if (r.carretas) t += r.carretas.ok ? '\n🚛 Carretas atreladas: ' + r.carretas.resumo + '.\n' : '\n⚠ Carretas atreladas não atualizadas: ' + r.carretas.erro + '\n';
  t += '\nA aba "' + ABA.SGF + '" foi limpa para a próxima importação.';
  ui.alert('Importação do SGF concluída', t, ui.ButtonSet.OK);
}

function regrasListas_() {
  var o = CONFIG.opcoes;
  return [
    [ABA.CTRL, 2, CI.DATA + 1, 'data', null, 'Clique duas vezes para escolher a data no calendário.'],
    [ABA.CTRL, 2, CI.MOT + 1, 'faixa', 'A2:A500', 'Escolha o motorista. Motorista novo: ' + menu_('Cadastrar motorista') + '.'],
    [ABA.CTRL, 2, CI.VIAG + 1, 'lista', o.viagem, 'Escolha 1ª ou 2ª viagem.'],
    [ABA.CTRL, 2, CI.PLACA + 1, 'faixa', 'B2:B500', 'Escolha a placa (ou ' + PATIO + '). Placa nova: ' + menu_('Cadastrar placa') + '.'],
    [ABA.CTRL, 2, CI.ORIG + 1, 'faixa', 'C2:C200', 'Escolha a origem. Opção nova: ' + menu_('Cadastrar origem') + '.'],
    [ABA.IND, 2, IND_COL.PAGAR, 'lista', o.pagar, 'Pagar: SIM ou NÃO (decisão da gerência).'],
    [ABA.FROTA, 3, 3, 'lista', o.tipoConjunto, 'Tipo do conjunto.'],
    [ABA.FROTA, 3, 6, 'lista', o.situacaoCavalo, 'Situação do cavalo.'],
    [ABA.FROTA, 3, 7, 'lista', o.disponibilidade, 'Disponibilidade.']
  ];
}

function aplicarListasSuspensas_(ss) {
  var listas = ss.getSheetByName(ABA.LISTAS), feitas = [];
  regrasListas_().forEach(function (g) {
    var sh = ss.getSheetByName(g[0]);
    if (!sh) return;
    var n = sh.getMaxRows() - g[1] + 1;
    if (n < 1) return;
    var b = SpreadsheetApp.newDataValidation().setAllowInvalid(false).setHelpText(g[5]);
    if (g[3] === 'data') b = b.requireDate();
    else if (g[3] === 'lista') b = b.requireValueInList(g[4], true);
    else { if (!listas) return; b = b.requireValueInRange(listas.getRange(g[4]), true); }
    sh.getRange(g[1], g[2], n, 1).setDataValidation(b.build());
    feitas.push(g[0] + ' / ' + sh.getRange(g[1] - 1, g[2]).getValue());
  });
  return feitas;
}

function recriarListasSuspensas() {
  var feitas = aplicarListasSuspensas_(SpreadsheetApp.getActive());
  log_('(listas)', '', '', '', 'Listas suspensas recriadas: ' + feitas.length);
  SpreadsheetApp.getUi().alert('Listas suspensas criadas', feitas.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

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

function perguntar_(titulo, texto) {
  var ui = SpreadsheetApp.getUi(), resp = ui.prompt(titulo, texto, ui.ButtonSet.OK_CANCEL);
  return resp.getSelectedButton() === ui.Button.OK ? resp.getResponseText() : null;
}

function confirmarParecidos_(titulo, parecidos, pergunta) {
  if (!parecidos.length) return true;
  var ui = SpreadsheetApp.getUi();
  return ui.alert(titulo, parecidos.slice(0, 8).join('\n') + '\n\n' + pergunta, ui.ButtonSet.YES_NO) === ui.Button.YES;
}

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

function onOpen() {
  var m = SpreadsheetApp.getUi().createMenu(CONFIG.nomeMenu)
    .addItem('Sincronizar agora', 'sincronizarAgora')
    .addItem('Conferir lançamentos', 'conferirLancamentos');
  if (CONFIG.modulos.sgf) m.addItem('Importar SGF (colar arquivo)', 'importarSgf');
  m.addSeparator()
    .addItem('Cadastrar motorista', 'cadastrarMotorista')
    .addItem('Cadastrar placa', 'cadastrarPlaca')
    .addItem('Cadastrar origem', 'cadastrarOrigem')
    .addSeparator()
    .addItem('Fechar mês (virada)', 'fecharMes')
    .addItem('Mostrar / ocultar meses fechados', 'alternarMesesFechados');
  adicionarMenuParadas_(m);
  if (CONFIG.modulos.conferencia) adicionarMenuConferencia_(m);
  if (CONFIG.modulos.painel) adicionarMenuPainel_(m);
  if (CONFIG.modulos.carretas) adicionarMenuCarretas_(m);
  m.addSeparator()
    .addItem('Recriar listas suspensas', 'recriarListasSuspensas')
    .addItem('Configurar (fazer uma vez)', 'configurar')
    .addItem('Sobre', 'sobre')
    .addToUi();
}

function conferirLancamentos() {
  var ss = SpreadsheetApp.getActive(), ctx = contexto_(ss);
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  var res = processarControle_(ctrl.getRange(2, 1, ctrl.getMaxRows() - 1, CTRL_COLS_ENTRADA).getValues(), ctx);
  var probs = [], contagem = {};
  res.status.forEach(function (s, i) {
    if (s && s !== 'OK') {
      probs.push('Linha ' + (i + 2) + ': ' + s);
      s.split(' | ').forEach(function (m) { contagem[m] = (contagem[m] || 0) + 1; });
    }
  });
  var semPagar = 0, orfas = 0;
  ind.getRange(2, 1, ind.getMaxRows() - 1, IND_NCOLS).getValues().forEach(function (r) {
    if (isDate_(r[0]) && txt_(r[2]) !== '') {
      if (txt_(r[IND_COL.PAGAR - 1]) === '') semPagar++;
      if (/SEM LAN|REPETIDA|SEM DATA/.test(String(r[IND_COL.STATUS - 1]))) orfas++;
    }
  });
  var t = 'Lançamentos com aviso: ' + probs.length + '\n';
  Object.keys(contagem).sort(function (a, b) { return contagem[b] - contagem[a]; }).slice(0, 8)
    .forEach(function (m) { t += '  • ' + m + ': ' + contagem[m] + '\n'; });
  if (probs.length) t += '\nPrimeiras linhas:\n' + probs.slice(0, 12).join('\n') + (probs.length > 12 ? '\n...' : '') + '\n';
  t += '\n' + ABA.IND + ':\n  • Dias sem "Pagar" preenchido: ' + semPagar + '\n  • Linhas sem lançamento / repetidas: ' + orfas;
  SpreadsheetApp.getUi().alert('Conferência', t, SpreadsheetApp.getUi().ButtonSet.OK);
}

function configurar() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  logSheet_();
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  verificarEstrutura_(ctrl);
  [ctrl, ind].forEach(function (sh) {
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
      if (p.getDescription() === PROTECAO_AUTO) p.remove();
    });
  });
  [
    ctrl.getRange(1, 1, 1, CTRL_NCOLS),
    ctrl.getRange(2, CTRL_COL_STATUS, ctrl.getMaxRows() - 1, 1),
    ctrl.getRange(2, CTRL_COL_SGF, ctrl.getMaxRows() - 1, CTRL_SGF_CAB.length),
    ind.getRange(1, 1, 1, IND_NCOLS),
    ind.getRange(2, 1, ind.getMaxRows() - 1, 3),
    ind.getRange(2, 5, ind.getMaxRows() - 1, 2),
    ind.getRange(2, 8, ind.getMaxRows() - 1, 1)
  ].forEach(function (r) { r.protect().setDescription(PROTECAO_AUTO).setWarningOnly(true); });

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'aoAlterarPlanilha') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('aoAlterarPlanilha').forSpreadsheet(ss).onChange().create();

  aplicarListasSuspensas_(ss);
  var r = sincronizar_();
  ui.alert('Configuração concluída',
    'Avisos de proteção ativados nas colunas automáticas e cabeçalhos.\n' +
    'Gatilho de exclusão/inserção de linhas ativo.\nListas suspensas criadas.\n' +
    (r ? 'Sincronizado: ' + r.dias + ' dias de motorista.' : ''), ui.ButtonSet.OK);
}

function sobre() {
  SpreadsheetApp.getUi().alert('Controle de Tráfego',
    'Planilha de controle de tráfego para transportadoras.\n\ncoded by Guiqui · made with passion\nLicença MIT',
    SpreadsheetApp.getUi().ButtonSet.OK);
}
