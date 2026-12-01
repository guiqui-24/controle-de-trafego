/*
 * ╔══════════════════════════════════════════════════════════╗
 * ║                                                          ║
 * ║          CONTROLE DE TRÁFEGO  ·  Google Planilhas        ║
 * ║                                                          ║
 * ║                    coded by Guiqui                       ║
 * ║                  made with passion  ♥                    ║
 * ║                                                          ║
 * ╚══════════════════════════════════════════════════════════╝
 *
 * Planilha de controle de tráfego para transportadoras: você lança as viagens no
 * "Controle de Tráfego" e o script preenche sozinho a produtividade individual,
 * confere os lançamentos, guarda o histórico de cada mês e importa os dados do SGF.
 *
 * Licença MIT. Código-fonte, planilha modelo e documentação: veja o README do projeto.
 */

// =============================================================================
// CONFIGURAÇÃO — é aqui que você adapta a planilha para a sua empresa
// =============================================================================
var CONFIG = {
  // Nome do menu que aparece na barra da planilha (ex.: o nome da sua empresa).
  nomeMenu: 'Tráfego',

  // Nomes das abas. Se renomear uma aba na planilha, renomeie aqui também.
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

  // Texto usado no lugar da placa quando o motorista ficou no pátio (sem viagem).
  rotuloPatio: 'PÁTIO',

  // Regras de conferência do Status.
  maxViagensPorDia: 2,          // acima disso o Status avisa
  exigirOrigem: true,           // viagem com placa e sem Origem (e sem Observação) é avisada

  // Placas que podem aparecer no lugar de outra (ex.: caminhão reserva cobrindo um que está
  // na manutenção). Formato: { 'PLACA_QUE_RODOU': 'PLACA_DO_CADASTRO' }. Usado na conferência do SGF.
  placasEquivalentes: {},

  // Formato de placa aceito no cadastro (Mercosul e antiga).
  padraoPlaca: /^[A-Z]{3}\d[A-Z0-9]\d{2}$/,

  // Valores iniciais do Resumo diário quando um mês novo é aberto.
  resumo: { metaCargas: 70, baseVolume: 2500 },

  // Módulos que podem ser desligados.
  modulos: {
    sgf: true,      // menu "Importar SGF" (cubo de transporte / Guias de CEM)
    resumo: true    // arquivar e preparar o "Resumo diário" no fechamento do mês
  },

  // Acima desse número de linhas apagadas de uma vez, a restauração coloca as linhas no fim
  // da Prod. Individual (mais rápido) em vez de no lugar de cada data.
  limiteRestaurarNoLugar: 20,

  // Opções das listas suspensas fixas.
  opcoes: {
    viagem: ['1ª', '2ª'],
    pagar: ['SIM', 'NÃO'],
    tipoConjunto: ['Bitrem', 'Carreta 4 eixos'],
    situacaoCavalo: ['EM OPERAÇÃO', 'RESERVA', 'TOMBADO', 'MANUTENÇÃO'],
    disponibilidade: ['DISPONÍVEL', 'EM VIAGEM', 'CARREGADO', 'PROGRAMADO', 'EM MANUTENÇÃO']
  }
};

// =============================================================================
// ESTRUTURA DAS ABAS — só mude se alterar as colunas da planilha modelo
// =============================================================================
var ABA = {
  CTRL: CONFIG.abas.controle, IND: CONFIG.abas.individual, LISTAS: CONFIG.abas.listas, LOG: CONFIG.abas.log,
  BKP: CONFIG.abas.backup, RESUMO: CONFIG.abas.resumo, FROTA: CONFIG.abas.frota, SGF: CONFIG.abas.importacaoSgf
};
var PATIO = CONFIG.rotuloPatio;

// Controle de Tráfego: A:K digitação | L Status | M:Q dados do SGF
var CI = { DATA: 0, MOT: 1, VIAG: 2, PLACA: 3, ORIG: 4, INI: 5, FIM: 6, CTE: 7, GUIA: 8, TALHAO: 9, OBS: 10 };
var CTRL_COLS_ENTRADA = 11;
var CTRL_COL_STATUS = 12;
var CTRL_COL_SGF = 13;
var CTRL_NCOLS = 17;
var CTRL_SGF_CAB = ['Início descarga (SGF)', 'Fim descarga (SGF)', 'Peso líquido t (SGF)', 'Volume m³ (SGF)', 'Densidade (SGF)'];
var CTRL_CABECALHO = ['Data', 'Motorista', 'Viagem (1ª/2ª)', 'Placa (cavalo)', 'Origem (horto)', 'Início jornada', 'Fim jornada',
  'CTe', 'Guia CEM', 'Talhão', 'Observação (vai para o MOTIVO)', 'Status (auto)'].concat(CTRL_SGF_CAB);

// Prod. Individual (colunas a partir de 1)
var IND_COL = { DATA: 1, PLACA: 2, MOT: 3, PAGAR: 4, HORTO: 5, MOTIVO: 6, OBS: 7, STATUS: 8 };
var IND_NCOLS = 8;

// Listas (colunas a partir de 1): motoristas ativos, placas, origens, ex-motoristas (só histórico)
var LST_COL = { MOT: 1, PLACA: 2, ORIG: 3, EX: 4 };

var PROTECAO_AUTO = 'controle-trafego:auto';
var MARCA_RESTAURADA = 'RESTAURADA - a linha tinha sido apagada (confira)';
var BKP_HEAD = ['Chave', 'Data', 'Motorista', 'Pagar', 'Observação'];
var MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

// Colunas do cubo de transporte do SGF (nomes do cabeçalho, sem acento e em minúsculas)
var SGF_CAMPOS = {
  guia: ['guia cem'],
  dataCheg: ['data chegada balanca'], horaCheg: ['hora chegada balanca'],
  dataSaida: ['data saida patio'], horaSaida: ['hora saida patio'],
  peso: ['peso liquido'], volume: ['vlr volume'],
  placa: ['dcr equipamento cavalo'], horto: ['nom projeto'], talhao: ['cd talhao'],
  densidade: ['vlr densidade']
};

// ----- 01_util.gs -----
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

// ----- 10_regras.gs -----
// =============================================================================
// REGRAS DO CONTROLE — confere cada lançamento e monta a produtividade do dia
// =============================================================================

/**
 * Lê as linhas do Controle (A:K) e devolve:
 *   status[i]   -> 'OK', mensagens separadas por ' | ' ou '' (linha vazia)
 *   individuais -> [{ key, data, placa, mot, horto, motivo, ok }], uma por motorista por dia
 * ctx = { dateKey: function(Date) -> 'yyyy-MM-dd', motoristas: {}, placas: {}, origens: {} }
 * (as listas podem ser null para não conferir)
 */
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

// ----- 20_sincronizacao.gs -----
// =============================================================================
// SINCRONIZAÇÃO — Controle de Tráfego -> Prod. Individual
// =============================================================================
// Uma linha da Prod. Individual por MOTORISTA POR DIA (chave = data + motorista).
// O script grava só as colunas automáticas; "Pagar" e "Observação" são da gerência
// e nunca são apagadas nem alteradas. Como a ligação é pela chave, ordenar, filtrar
// ou inserir linhas não desalinha nada.

/** Gatilho simples: roda a cada edição feita à mão. */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet(), nome = sh.getName();
    var r1 = e.range.getRow(), r2 = e.range.getLastRow();
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (r2 < 2) return;

    if (nome === ABA.CTRL) {
      registrarEdicao_(e, nome);
      if (c2 >= CTRL_COL_STATUS && c1 <= CTRL_COL_STATUS) toast_('A coluna Status é automática e foi recalculada.');
      sincronizar_();
    } else if (nome === ABA.IND) {
      var tocouAuto = false;
      for (var c = c1; c <= c2; c++) { if (c !== IND_COL.PAGAR && c !== IND_COL.OBS) tocouAuto = true; }
      if (c1 <= IND_COL.PAGAR && c2 >= IND_COL.PAGAR) normalizarPagar_(sh, Math.max(r1, 2), r2);
      registrarEdicao_(e, nome);
      if (tocouAuto) {
        if (r1 === r2 && c1 === c2) {   // desfaz a edição de uma célula automática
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

/** Gatilho instalável (criado em "Configurar"): pega exclusão/inserção de linhas e ordenações.
 *  Precisa ser pública (sem "_" no fim) para o Google conseguir chamar. */
function aoAlterarPlanilha(e) {
  try {
    var t = e && e.changeType;
    if (t === 'REMOVE_ROW' || t === 'INSERT_ROW' || t === 'OTHER' || t === 'REMOVE_COLUMN' || t === 'INSERT_COLUMN') sincronizar_();
  } catch (err) { logErro_(err); }
}

/** Menu: Sincronizar agora */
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

/** Listas de conferência + função de data no fuso da planilha. */
function contexto_(ss) {
  var tz = ss.getSpreadsheetTimeZone();
  var ctx = { dateKey: function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); }, motoristas: {}, placas: {}, origens: {} };
  var sh = ss.getSheetByName(ABA.LISTAS);
  if (!sh) return ctx;
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 4).getValues().forEach(function (r) {
    if (txt_(r[LST_COL.MOT - 1])) ctx.motoristas[normTxt_(r[LST_COL.MOT - 1])] = true;
    if (txt_(r[LST_COL.PLACA - 1])) ctx.placas[normPlaca_(r[LST_COL.PLACA - 1])] = true;
    if (txt_(r[LST_COL.ORIG - 1])) ctx.origens[normTxt_(r[LST_COL.ORIG - 1])] = true;
    if (txt_(r[LST_COL.EX - 1])) ctx.motoristas[normTxt_(r[LST_COL.EX - 1])] = true;   // ex-motoristas: só histórico
  });
  return ctx;
}

/** Confere se as colunas do Controle estão onde o script espera (evita gravar no lugar errado). */
function verificarEstrutura_(ctrl) {
  var cab = ctrl.getRange(1, 1, 1, CTRL_NCOLS).getValues()[0].map(normTxt_);
  var esperado = [[CI.GUIA, 'GUIA CEM'], [CI.TALHAO, 'TALHAO'], [CI.OBS, 'OBSERVACAO'], [CTRL_COL_STATUS - 1, 'STATUS']];
  var erradas = esperado.filter(function (e) { return (cab[e[0]] || '').indexOf(e[1]) !== 0; });
  if (erradas.length) {
    throw new Error('As colunas do "' + ABA.CTRL + '" não estão no formato esperado (A:K digitação, L Status, M:Q SGF). ' +
      'Confira o cabeçalho da linha 1 (esperado: ' + CTRL_CABECALHO.join(' | ') + '). Nada foi alterado.');
  }
}

function sincronizarSemLock_() {
  var ss = SpreadsheetApp.getActive();
  var ctrl = ss.getSheetByName(ABA.CTRL), ind = ss.getSheetByName(ABA.IND);
  verificarEstrutura_(ctrl);
  var ctx = contexto_(ss);

  // 1) confere o Controle e grava o Status
  var nC = ctrl.getMaxRows() - 1;
  var res = processarControle_(ctrl.getRange(2, 1, nC, CTRL_COLS_ENTRADA).getValues(), ctx);
  ctrl.getRange(2, CTRL_COL_STATUS, nC, 1).setValues(res.status.map(function (s) { return [s]; }));

  // 2) lê a Prod. Individual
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

  // 3) dias que faltam: com backup = linha apagada (restaurar), sem backup = dia novo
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

  // 4) atualiza só as colunas automáticas (nunca Pagar nem Observação)
  var usados = {};
  res.individuais.forEach(function (it) {
    var p = existentes[it.key];
    if (p === undefined) return;     // restaurado no lugar: gravado depois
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

  // 5) backup do Pagar/Observação com o estado atual
  salvarBackup_(ss, bkp, iv.slice(0, ultima), ctx);
  return { dias: res.individuais.length, novos: novos.length - (restaurarNoFim ? restaurar.length : 0), restauradas: restaurar.length };
}

/** Aceita s/n/sim/não/nao e grava SIM ou NÃO; qualquer outra coisa é apagada. */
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

// ----- 30_backup.gs -----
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

// ----- 40_virada.gs -----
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
    '• ' + meses[0].linhas + ' lançamentos e ' + dias + ' dias de motorista vão para as abas "Arq. ' + info.rotulo + '".\n' +
    (usaResumo ? '• O ' + ABA.RESUMO + ' é arquivado, zerado e já fica com os dias do mês seguinte.\n' : '') +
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
    ' dias de motorista estão nas abas "Arq. ' + info.rotulo + '".\nA planilha está pronta para o mês novo.', ui.ButtonSet.OK);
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
  ss.setActiveSheet(ctrl);
  return { ctrl: sc.mes.length, ind: si.mes.length, ficaram: sc.resto.length };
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

// ----- 50_sgf.gs -----
// =============================================================================
// IMPORTAÇÃO DO SGF — cubo de transporte (Guias de CEM)
// =============================================================================
// A pessoa cola o relatório do SGF na aba "Importação SGF" e o script preenche, pela
// Guia CEM de cada viagem do Controle: Início descarga (chegada na balança), Fim descarga
// (saída do pátio), Peso líquido, Volume, Densidade e, se estiver vazio, o Talhão.
// Lê o arquivo tanto como texto (ex.: '38,77', '1.909.518') quanto como valores já convertidos.

/** Data (Date ou 'dd/mm/aaaa') -> [ano, mês 0-11, dia] */
function partesData_(v) {
  if (isDate_(v)) return [v.getFullYear(), v.getMonth(), v.getDate()];
  var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  var a = Number(m[3]);
  if (a < 100) a += 2000;
  return [a, Number(m[2]) - 1, Number(m[1])];
}

/** Hora (Date, fração do dia ou 'hh:mm[:ss]') -> [h, m, s] */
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

/** Lê o cubo colado. Devolve { ok, erro, porGuia: { guia: {...} }, lidas, semGuia, faltandoColunas }. */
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
    // a densidade só vem na 1ª linha de cada grupo do relatório: vale para as linhas de baixo
    if (C.densidade >= 0 && txt_(L[C.densidade]) !== '') densAtual = numBr_(L[C.densidade]);
    if (!g) { if (L.some(function (v) { return txt_(v) !== ''; })) semGuia++; continue; }   // subtotais e totais
    lidas++;
    var peso = C.peso >= 0 ? numBr_(L[C.peso]) : null;
    if (peso !== null && peso > 1000) peso = peso / 1000;   // kg -> t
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

/** Cruza o cubo com o Controle (sobre matrizes). entradas = A:K, sgfAtual = M:Q. */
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

/** Importa o que estiver colado na aba "Importação SGF" (sem interface). */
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
  aba.clearContents();
  log_(ABA.SGF, '', '', cubo.lidas + ' guias no arquivo',
    'Importação SGF: ' + res.preenchidas + ' viagens preenchidas; ' + res.naoAchadas.length + ' guias do Controle fora do arquivo; ' +
    res.foraDoControle.length + ' guias do arquivo sem lançamento; ' + res.placaDiferente.length + ' placas diferentes');
  return res;
}

/** Menu: Importar SGF (colar arquivo) */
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
  t += '\nA aba "' + ABA.SGF + '" foi limpa para a próxima importação.';
  ui.alert('Importação do SGF concluída', t, ui.ButtonSet.OK);
}

// ----- 60_listas.gs -----
// =============================================================================
// LISTAS SUSPENSAS — escolher em vez de digitar
// =============================================================================

/** [aba, linha inicial, coluna, tipo ('data' | 'lista' | 'faixa'), opções ou faixa na aba Listas, ajuda] */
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

/** Menu: Recriar listas suspensas */
function recriarListasSuspensas() {
  var feitas = aplicarListasSuspensas_(SpreadsheetApp.getActive());
  log_('(listas)', '', '', '', 'Listas suspensas recriadas: ' + feitas.length);
  SpreadsheetApp.getUi().alert('Listas suspensas criadas', feitas.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

// ----- 70_cadastros.gs -----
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

// ----- 80_menu.gs -----
// =============================================================================
// MENU, CONFERÊNCIA E CONFIGURAÇÃO
// =============================================================================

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
    .addSeparator()
    .addItem('Recriar listas suspensas', 'recriarListasSuspensas')
    .addItem('Configurar (fazer uma vez)', 'configurar')
    .addItem('Sobre', 'sobre')
    .addToUi();
}

/** Menu: Conferir lançamentos — resumo dos avisos sem alterar nada. */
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

/** Menu: Configurar (fazer uma vez) — proteções de aviso, gatilho, listas e 1ª sincronização. */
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
  // Proteção só de AVISO: com uma conta compartilhada não dá para bloquear por pessoa.
  [
    ctrl.getRange(1, 1, 1, CTRL_NCOLS),
    ctrl.getRange(2, CTRL_COL_STATUS, ctrl.getMaxRows() - 1, 1),
    ctrl.getRange(2, CTRL_COL_SGF, ctrl.getMaxRows() - 1, CTRL_SGF_CAB.length),
    ind.getRange(1, 1, 1, IND_NCOLS),
    ind.getRange(2, 1, ind.getMaxRows() - 1, 3),
    ind.getRange(2, 5, ind.getMaxRows() - 1, 2),
    ind.getRange(2, 8, ind.getMaxRows() - 1, 1)
  ].forEach(function (r) { r.protect().setDescription(PROTECAO_AUTO).setWarningOnly(true); });

  // Gatilho de exclusão/inserção de linhas e ordenação (a função precisa ser pública).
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

/** Menu: Sobre */
function sobre() {
  SpreadsheetApp.getUi().alert('Controle de Tráfego',
    'Planilha de controle de tráfego para transportadoras.\n\ncoded by Guiqui · made with passion\nLicença MIT',
    SpreadsheetApp.getUi().ButtonSet.OK);
}
