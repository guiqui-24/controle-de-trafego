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

// Controle de Tráfego: A:K digitação | L Status da placa e M Motivo do status (vão para a Frota Parada) | N Status | O:S dados do SGF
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

    if (nome === PARADAS.abas.painel) { paradasAoEditar_(e); return; }
    if (nome === PARADAS.abas.historico) { historicoAoEditar_(e); return; }

    if (nome === ABA.CTRL) {
      registrarEdicao_(e, nome);
      controleAoEditar_(e);   // placa/horário pelo Cadastro e "Status da placa" -> Frota Parada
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
  var esperado = [[CI.GUIA, 'GUIA CEM'], [CI.TALHAO, 'TALHAO'], [CI.OBS, 'OBSERVACAO'], [CTRL_COL_STATUS_PLACA - 1, 'STATUS DA PLACA'],
    [CTRL_COL_MOTIVO_STATUS - 1, 'MOTIVO DO STATUS'], [CTRL_COL_STATUS - 1, 'STATUS']];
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

// ----- 45_paradas.gs -----
// =============================================================================
// FROTA PARADA — status de cada caminhão, tempo parado e histórico de paradas
// =============================================================================
// Aba "Frota Parada": painel colorido no topo e, abaixo, uma linha por caminhão. Quem usa só escolhe o STATUS (e, se quiser,
// escreve Motivo e Observações). O script grava sozinho o início e o fim da parada, e cada
// parada encerrada vira uma linha na aba "Histórico de Paradas".
//
// As opções de status ficam numa tabela na aba Listas (colunas H e I, configurável abaixo):
//   H = nome do status   |   I = "Conta como parada?" (SIM ou NÃO)
// Para criar uma opção nova, basta acrescentar uma linha nessa tabela. A lista suspensa,
// o resumo e o script passam a reconhecer a opção sem mexer no código.

var PARADAS = {
  // Nome do menu principal (só aparece nas mensagens).
  nomeMenu: 'Tráfego',

  abas: { painel: 'Frota Parada', historico: 'Histórico de Paradas', listas: 'Listas', log: 'Log',
    controle: 'Controle de Tráfego', cadastro: 'Cadastro', porMes: 'Paradas por mês' },

  // Coluna do Controle de Tráfego com o "Status da placa" (12 = L, entre a Observação e o Status).
  colStatusControle: 12,

  // Coluna do Controle com o "Motivo do status" (13 = M, logo depois do Status da placa).
  colMotivoControle: 13,

  // Texto gravado quando um status que conta como parada é escolhido no Controle sem motivo
  // (e no histórico, se a parada fechar sem motivo). DISPONÍVEL, EM VIAGEM etc. ficam sem motivo.
  motivoVazio: 'Usuário deixou em branco',

  // Custo estimado de uma hora de caminhão parado (R$). Valor de exemplo: ajuste para a sua empresa (0 = não calcular).
  custoHora: 250,

  // Início do número de cada parada no histórico (OCO-001, OCO-002, ...).
  prefixoId: 'OCO-',

  // Coluna da aba Listas onde começa a tabela de status (8 = H; a coluna seguinte é o "Conta como parada?").
  colStatusListas: 8,

  // Tabela criada na primeira configuração (depois quem manda é a aba Listas).
  statusPadrao: [
    ['DISPONÍVEL', 'NÃO'],
    ['EM VIAGEM', 'NÃO'],
    ['MANUTENÇÃO', 'SIM'],
    ['SEM NOTA', 'SIM'],
    ['SEM MOTORISTA', 'SIM']
  ],

  // Fuso horário que a planilha deve usar (o Configurar avisa se estiver diferente).
  fusoHorario: 'America/Sao_Paulo',

  // Recalcula a planilha a cada minuto para o "Tempo parado" andar sozinho.
  atualizarACadaMinuto: true
};

var PAR_CAB = ['Prefixo', 'Placa', 'Status', 'Início da parada', 'Fim da parada', 'Tempo parado', 'Motivo', 'Observações',
  'Parada aberta (auto)'];
// Linha do cabeçalho da tabela de caminhões (as linhas de cima são o painel).
var PAR_LIN_CAB = 8;
var PC = { PREF: 1, PLACA: 2, STATUS: 3, INI: 4, FIM: 5, TEMPO: 6, MOTIVO: 7, OBS: 8, ABERTA: 9 };
var PAR_NCOLS = 9;

var HIST_CAB = ['ID', 'Registrado em', 'Prefixo', 'Placa', 'Tipo de parada', 'Motivo', 'Início', 'Fim', 'Tempo parado',
  'Observações', 'Custo estimado (R$)'];
var HIST_NCOLS = 11;

var PROTECAO_PARADAS = 'frota-parada:auto';
var FMT_DATA_HORA = 'dd/mm/yyyy hh:mm';

/** 'colunas H e I' conforme a configuração. */
function colunasStatus_() {
  var c = PARADAS.colStatusListas;
  return 'colunas ' + String.fromCharCode(64 + c) + ' e ' + String.fromCharCode(65 + c);
}

// -----------------------------------------------------------------------------
// Apoio (próprio deste arquivo, para não depender de nada do Code.gs)
// -----------------------------------------------------------------------------

/** Texto sem acento, em maiúsculas e com espaços simples. */
function pNorm_(v) {
  return String(v === null || v === undefined ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/\s+/g, ' ').trim();
}
function pTxt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function pData_(d) { return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime()); }
/** 'dd/mm hh:mm' */
function pDataHora_(d) {
  var z = function (n) { return (n < 10 ? '0' : '') + n; };
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
function pToast_(msg) { SpreadsheetApp.getActive().toast(msg, PARADAS.nomeMenu, 8); }

/** Registra na aba Log (se ela existir). */
function pLog_(aba, celula, antes, depois, obs) {
  var sh = SpreadsheetApp.getActive().getSheetByName(PARADAS.abas.log);
  if (sh) sh.appendRow([new Date(), aba, celula, antes, depois, obs || '']);
}
function pLogErro_(err) {
  try { pLog_('(erro)', '', '', '', String(err && err.stack ? err.stack : err)); } catch (x) { /* sem log */ }
}

/** Pergunta um texto; devolve null se cancelar. */
function pPerguntar_(titulo, texto) {
  var ui = SpreadsheetApp.getUi(), resp = ui.prompt(titulo, texto, ui.ButtonSet.OK_CANCEL);
  return resp.getSelectedButton() === ui.Button.OK ? resp.getResponseText() : null;
}

/** Placas de caminhão da aba Listas: a coluna cujo cabeçalho começa com "Placa" (sem PÁTIO). */
function placasDaListas_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.listas);
  if (!sh) return [];
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn() || 1).getValues()[0], col = -1;
  for (var i = 0; i < cab.length; i++) if (pNorm_(cab[i]).indexOf('PLACA') === 0) { col = i + 1; break; }
  if (col < 0) return [];
  return sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).getValues()
    .map(function (r) { return placaLimpa_(r[0]); })
    .filter(function (p) { return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p); });
}

// -----------------------------------------------------------------------------
// Regras (funções puras, testadas fora do Google)
// -----------------------------------------------------------------------------

/** Linhas [status, SIM/NÃO] da aba Listas -> { 'NOME NORMALIZADO': { nome, parada } } */
function tabelaStatus_(linhas) {
  var t = {};
  (linhas || []).forEach(function (r) {
    var nome = pTxt_(r[0]);
    if (!nome) return;
    t[pNorm_(nome)] = { nome: nome, parada: /^S/.test(pNorm_(r[1])) };
  });
  return t;
}

/**
 * O que fazer quando o status de um caminhão muda.
 * aberta = status que abriu a parada em andamento ('' se não há), novo = status escolhido.
 */
function transicaoParada_(aberta, novo, tabela) {
  var a = pNorm_(aberta), n = pNorm_(novo), info = tabela[n];
  var r = { fechar: false, abrir: false, desconhecido: n !== '' && !info, nome: info ? info.nome : pTxt_(novo) };
  if (a && a === n) return r;            // escolheu de novo o mesmo status: nada muda
  r.fechar = a !== '';                    // havia parada aberta e o status mudou: encerra
  r.abrir = !!(info && info.parada);      // o status novo conta como parada: abre outra
  return r;
}

/** Próximo ID do histórico a partir dos que já existem (pega o maior número). */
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

/** Duração em dias (o formato [h]:mm do Google mostra em horas). */
function duracaoDias_(ini, fim) {
  if (!pData_(ini) || !pData_(fim)) return '';
  return Math.max(0, (fim.getTime() - ini.getTime()) / 86400000);
}

function custoParada_(dias) {
  if (!PARADAS.custoHora || dias === '') return '';
  return Math.round(dias * 24 * PARADAS.custoHora * 100) / 100;
}

/** Linha pronta para o histórico. */
function linhaHistorico_(id, agora, p) {
  var dias = duracaoDias_(p.inicio, p.fim);
  return [id, agora, p.prefixo, p.placa, p.tipo, p.motivo || '', p.inicio, p.fim, dias, p.obs || '', custoParada_(dias)];
}

/** "27/11/2026 20:07" ou Date -> Date (ou null). */
function dataHoraBr_(v) {
  if (pData_(v)) return v;
  var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
}

/** Placa sem espaço nem traço: 'ABC-1D23' -> 'ABC1D23'. */
function placaLimpa_(v) { return pNorm_(v).replace(/[\s-]/g, ''); }

/** Troca as vírgulas que separam argumentos por ponto e vírgula (fora das aspas). */
function virgulaParaPontoVirgula_(f) {
  var out = '', aspas = false;
  for (var i = 0; i < f.length; i++) {
    var ch = f.charAt(i);
    if (ch === '"') aspas = !aspas;
    out += (ch === ',' && !aspas) ? ';' : ch;
  }
  return out;
}

// -----------------------------------------------------------------------------
// Edição do status (chamado pelo onEdit)
// -----------------------------------------------------------------------------

function lerTabelaStatus_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.listas);
  if (!sh) return {};
  return tabelaStatus_(sh.getRange(2, PARADAS.colStatusListas, Math.max(sh.getMaxRows() - 1, 1), 2).getValues());
}

/** Chamado pelo onEdit quando a edição é na aba Frota Parada. */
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
    try { refletirNoControle_(ss, placas); } catch (err2) { pLogErro_(err2); }   // Frota Parada -> Controle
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

/** Aplica a mudança de status nas linhas r1..r2 do painel. Devolve o que foi feito. */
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
      hist.push({ prefixo: prefixo, placa: placa, tipo: pTxt_(r[PC.ABERTA - 1]), inicio: dataHoraBr_(r[PC.INI - 1]), fim: agora,
        motivo: pTxt_(r[PC.MOTIVO - 1]) || PARADAS.motivoVazio, obs: pTxt_(r[PC.OBS - 1]) });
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

/** Acrescenta paradas encerradas no fim do histórico. */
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

/** Última linha com algo escrito na coluna (ignora fórmulas que devolvem vazio). */
function ultimaLinhaCom_(sh, col) {
  var v = sh.getRange(1, col, sh.getMaxRows(), 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (pTxt_(v[i][0]) !== '') return i + 1;
  return 1;
}

// -----------------------------------------------------------------------------
// Montagem das abas
// -----------------------------------------------------------------------------

// Cores (azul-marinho + cores de alerta).
var COR = {
  marinho: '#1F3864', vermelho: '#C62828', verde: '#2E7D32', laranja: '#EF6C00', roxo: '#6A1B9A', azul: '#1565C0',
  vinho: '#8E0000', cinza: '#455A64',
  vermelhoClaro: '#FDECEA', verdeClaro: '#E8F5E9', laranjaClaro: '#FFF3E0', roxoClaro: '#F3E5F5', azulClaro: '#E3F2FD',
  marinhoClaro: '#E8EAF6', cinzaClaro: '#ECEFF1', linhaParada: '#FFEBEE', zebra: '#F5F7FA', borda: '#CFD8DC'
};
var FONTE = 'Arial';

/** Grava uma fórmula escrita com vírgulas; se a planilha recusar, tenta com ponto e vírgula. */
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
  var vazia = corpo.every(function (r) { return pTxt_(r[0]) === '' && pTxt_(r[1]) === ''; });
  if (pTxt_(cab[0]) !== '' && pNorm_(cab[0]).indexOf('STATUS') !== 0) {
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

/** Aba no formato antigo (cabeçalho na linha 1)? Desce a tabela para abrir espaço para o painel. */
function abrirEspacoParaPainel_(sh) {
  if (PAR_LIN_CAB <= 1 || pNorm_(sh.getRange(1, PC.PLACA).getValue()) !== 'PLACA') return false;
  var faixa = sh.getRange(1, 11, Math.min(60, sh.getMaxRows()), Math.max(sh.getMaxColumns() - 10, 1));   // resumo antigo (K:P)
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

  // Letras e alturas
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

  // Cores dos status (a aba é só desta automação, então as regras são refeitas do zero)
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

/** Bordas da tabela de caminhões (até a última placa) e moldura do painel. */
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

/** Cartão colorido: título numa linha, número grande na de baixo. */
function cartao_(sh, linha, col, ncols, titulo, formula, cor, corClara, formato) {
  var t = sh.getRange(linha, col, 1, ncols), v = sh.getRange(linha + 1, col, 1, ncols);
  t.merge().setValue(titulo).setBackground(cor).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(9)
    .setHorizontalAlignment('center');
  v.merge().setBackground(corClara).setFontColor(cor).setFontWeight('bold').setFontSize(24).setHorizontalAlignment('center');
  if (formato) v.setNumberFormat(formato);
  setFormulaLocal_(sh.getRange(linha + 1, col), formula);
  t.setBorder(true, true, null, true, null, null, '#FFFFFF', SpreadsheetApp.BorderStyle.SOLID_THICK);
  v.setBorder(null, true, true, true, null, null, '#FFFFFF', SpreadsheetApp.BorderStyle.SOLID_THICK);
}

/** Painel no topo da aba Frota Parada (linhas 1 a PAR_LIN_CAB - 1). Só fórmulas: atualiza sozinho. */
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

  // 1ª fileira: como está a frota agora
  cartao_(sh, 2, 1, 2, 'CAMINHÕES', '=COUNTA(' + B + ')', COR.marinho, COR.marinhoClaro, '0');
  cartao_(sh, 2, 3, 1, 'PARADOS AGORA', '=COUNTIF(' + I + ',"?*")', COR.vermelho, COR.vermelhoClaro, '0');
  cartao_(sh, 2, 4, 2, 'RODANDO / DISPONÍVEIS', '=A3-C3', COR.verde, COR.verdeClaro, '0');
  cartao_(sh, 2, 6, 2, 'TAXA DE PARADOS', '=IF(A3=0,0,C3/A3)', COR.laranja, COR.laranjaClaro, '0%');
  cartao_(sh, 2, 8, 1, 'PARADA MAIS LONGA AGORA', '=IFERROR(MAX(FILTER(NOW()-' + D + ',' + I + '<>"")),0)', COR.roxo, COR.roxoClaro, '[h]:mm');
  // 2ª fileira: o mês
  cartao_(sh, 4, 1, 2, 'PARADAS NO MÊS', '=COUNTIFS(' + H + 'H2:H,' + mes + ')', COR.azul, COR.azulClaro, '0');
  cartao_(sh, 4, 3, 1, 'HORAS PARADAS NO MÊS', '=SUMIFS(' + H + 'I2:I,' + H + 'H2:H,' + mes + ')', COR.azul, COR.azulClaro, '[h]:mm');
  cartao_(sh, 4, 4, 2, 'CUSTO ESTIMADO NO MÊS', '=SUMIFS(' + H + 'K2:K,' + H + 'H2:H,' + mes + ')', COR.vinho, COR.vermelhoClaro, '"R$" #,##0');
  cartao_(sh, 4, 6, 2, 'ENCERRADAS HOJE', '=COUNTIFS(' + H + 'H2:H,">="&TODAY())', COR.verde, COR.verdeClaro, '0');
  cartao_(sh, 4, 8, 1, 'ATUALIZADO EM', '=NOW()', COR.cinza, COR.cinzaClaro, 'dd/mm hh:mm');
  [2, 4].forEach(function (r) { sh.setRowHeight(r, 22); sh.setRowHeight(r + 1, 46); });

  // Quem está parado (mais antigo primeiro) e quantos em cada status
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

/** Última linha da tabela de caminhões (no mínimo a linha do cabeçalho). */
function ultimaLinhaPainel_(painel) { return Math.max(ultimaLinhaCom_(painel, PC.PLACA), PAR_LIN_CAB); }

/** Coloca no painel as placas da aba Listas que ainda não estão lá. Devolve quantas entraram. */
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

// -----------------------------------------------------------------------------
// Menu
// -----------------------------------------------------------------------------

/** Acrescenta o submenu "Frota parada" ao menu principal (chamado no onOpen). */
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

/** Distância de Levenshtein (quantas letras mudam de um texto para o outro). */
function pDist_(a, b) {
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

/** Menu: Frota parada > Cadastrar status */
function cadastrarStatusFrota() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(PARADAS.abas.listas), c = PARADAS.colStatusListas;
  if (!sh || pNorm_(sh.getRange(1, c).getValue()).indexOf('STATUS') !== 0) {
    ui.alert('Rode antes: menu ' + PARADAS.nomeMenu + ' > Frota parada > Configurar.');
    return;
  }
  var t = pPerguntar_('Cadastrar status da frota', 'Digite o nome do status (ex.: BORRACHARIA, AGUARDANDO PEÇA):');
  if (t === null) return;
  var nome = pTxt_(t).toUpperCase().replace(/\s+/g, ' ');
  if (pNorm_(nome).length < 3) { ui.alert('Digite um nome com pelo menos 3 letras.'); return; }
  var tabela = lerTabelaStatus_(ss), chave = pNorm_(nome);
  if (tabela[chave]) {
    ui.alert('Este status já existe: ' + tabela[chave].nome + ' (conta como parada: ' + (tabela[chave].parada ? 'SIM' : 'NÃO') + ').\n\n' +
      'Para mudar o SIM/NÃO, altere na aba ' + PARADAS.abas.listas + ' (' + colunasStatus_() + ').');
    return;
  }
  var parecidos = Object.keys(tabela).filter(function (k) { return pDist_(k, chave) <= 2; }).map(function (k) { return tabela[k].nome; });
  if (parecidos.length && ui.alert('Status parecido já existe', parecidos.join('\n') + '\n\nÉ outro status mesmo?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  var r = ui.alert('"' + nome + '" conta como parada?',
    'SIM: o caminhão está PARADO. Conta o tempo, aparece em "Parados agora" e vai para o histórico (ex.: MANUTENÇÃO).\n\n' +
    'NÃO: o caminhão está rodando ou disponível (ex.: EM VIAGEM).', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES && r !== ui.Button.NO) return;
  var v = sh.getRange(2, c, Math.max(sh.getMaxRows() - 1, 1), 1).getValues(), linha = -1;
  for (var i = 0; i < v.length; i++) { if (pTxt_(v[i][0]) === '') { linha = i + 2; break; } }
  if (linha < 0) { sh.insertRowsAfter(sh.getMaxRows(), 10); linha = v.length + 2; }
  var conta = r === ui.Button.YES ? 'SIM' : 'NÃO';
  sh.getRange(linha, c, 1, 2).setValues([[nome, conta]]);
  pLog_(PARADAS.abas.listas, String.fromCharCode(64 + c) + linha, '', nome + ' / ' + conta, 'Status da frota cadastrado');
  ui.alert('Status cadastrado: ' + nome + ' (conta como parada: ' + conta + ').\nJá aparece na lista suspensa da aba ' + PARADAS.abas.painel + '.');
}

/** Com o fuso errado, os horários gravados aparecem deslocados. Oferece corrigir. */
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

/** Menu: Frota parada > Configurar */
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

/** Menu: Frota parada > Incluir placas novas */
function atualizarCaminhoesParados() {
  var n = incluirPlacasNoPainel_(SpreadsheetApp.getActive());
  SpreadsheetApp.getUi().alert(n ? n + ' placa(s) incluída(s) no painel.' : 'Todas as placas da aba ' + PARADAS.abas.listas + ' já estão no painel.');
}

// =============================================================================
// CONTROLE DE TRÁFEGO: preenchimento pelo Cadastro e coluna "Status da placa"
// =============================================================================
// Ao escolher o motorista no Controle, a placa e o início da jornada vêm da aba Cadastro.
// Só é preenchido o que está vazio ou o que tinha vindo do cadastro do motorista anterior:
// o que a pessoa digitou à mão nunca é trocado.
// A coluna "Status da placa" manda o status para a Frota Parada (como se fosse escolhido lá) e a
// coluna "Motivo do status" vira o motivo da parada (em branco: "Usuário deixou em branco").

var CT = { MOT: 2, PLACA: 4, INI: 6, OBS: 11 };
var NOMES_VAZIOS = ['', 'VAGO', 'SEM FOLGUISTA', '-'];
var CAB_STATUS_CONTROLE = 'Status da placa (vai para a Frota Parada)';

function nomeCadastro_(v) { var n = pNorm_(v); return NOMES_VAZIOS.indexOf(n) >= 0 ? '' : n; }

/** 'hh:mm' de um horário (Date, fração do dia ou texto). '' se vazio ou inválido. */
function hhmm_(v) {
  var h, m;
  if (pData_(v)) { h = v.getHours(); m = v.getMinutes(); }
  else if (typeof v === 'number' && v >= 0 && v < 1) { var t = Math.round(v * 1440); h = Math.floor(t / 60); m = t % 60; }
  else {
    var x = String(v === null || v === undefined ? '' : v).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!x) return '';
    h = Number(x[1]); m = Number(x[2]);
  }
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

/** Linhas da aba Cadastro (colunas achadas pelo cabeçalho) -> [{ placa, turno, horario, fixo, folguista }] */
function lerCadastroFrota_(linhas) {
  if (!linhas || linhas.length < 2) return [];
  var cab = linhas[0].map(pNorm_);
  var achar = function (txt) { for (var i = 0; i < cab.length; i++) if (cab[i].indexOf(txt) === 0) return i; return -1; };
  var c = { placa: achar('PLACA'), turno: achar('TURNO'), hora: achar('HORARIO'), fixo: achar('MOTORISTA'), folg: achar('FOLGUISTA') };
  if (c.placa < 0 || c.fixo < 0) return [];
  return linhas.slice(1).map(function (r) {
    return {
      placa: placaLimpa_(r[c.placa]), turno: c.turno >= 0 ? pTxt_(r[c.turno]) : '',
      horario: c.hora >= 0 && hhmm_(r[c.hora]) ? r[c.hora] : '',
      fixo: nomeCadastro_(r[c.fixo]), folguista: c.folg >= 0 ? nomeCadastro_(r[c.folg]) : ''
    };
  }).filter(function (x) { return x.placa && (x.fixo || x.folguista); });
}

/** Onde o motorista trabalha: como fixo; se não for fixo, as vagas do bloco em que é folguista. */
function vagasDoMotorista_(cad, mot) {
  var n = pNorm_(mot);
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

/**
 * O que preencher numa linha do Controle.
 * linha = { mot, placa, ini }; motAnterior = motorista que estava antes (troca numa célula só).
 * Devolve { placa?, ini?, aviso } — só vem a chave que deve ser gravada.
 */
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
      else if (placaAtual !== '') placaFinal = '';     // era a placa do motorista anterior: não serve mais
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

/** Chamado pelo onEdit do Controle de Tráfego (antes da sincronização). Nunca impede o resto de rodar. */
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
      msgs = msgs.concat(statusPeloControle_(ss, sh, r1, r2));   // a pessoa escolheu o status: vale o dela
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
    if (!pTxt_(r[CT.MOT - 1])) return;
    var s = sugestaoCadastro_(cad, { mot: r[CT.MOT - 1], placa: r[CT.PLACA - 1], ini: r[CT.INI - 1] }, motAnterior, editouMot, editouPlaca);
    if ('placa' in s) { placas[i] = [s.placa]; mudouP = true; linhasPlaca.push(r1 + i); }
    if ('ini' in s) { inis[i] = [s.ini]; mudouI = true; }
    if (s.aviso) avisos.push(s.aviso);
  });
  if (mudouP) ctrl.getRange(r1, CT.PLACA, n, 1).setValues(placas);
  if (mudouI) ctrl.getRange(r1, CT.INI, n, 1).setValues(inis);
  return { avisos: avisos, linhasPlaca: linhasPlaca };
}

/** Linhas da aba Cadastro já lidas (lista vazia se não houver a aba). */
function cadastroDaPlanilha_(ss) {
  var sh = ss.getSheetByName(PARADAS.abas.cadastro);
  return sh ? lerCadastroFrota_(sh.getDataRange().getValues()) : [];
}

/**
 * Qual caminhão uma linha do Controle quer dizer. Com placa de verdade, é ela. Com PÁTIO (ou vazio),
 * o motorista ficou no pátio e o status é do caminhão dele: a placa escrita no Motivo do status,
 * senão o caminhão do motorista no Cadastro. Devolve { placa, origem } ou { placa: '', aviso }.
 */
function caminhaoDaLinha_(placa, motorista, motivo, cad) {
  var p = placaLimpa_(placa);
  if (p && p !== 'PATIO' && p !== 'PÁTIO') return { placa: p, origem: 'placa' };
  var m = pNorm_(motivo).match(/(^|[^A-Z0-9])([A-Z]{3})-?(\d[A-Z0-9]\d{2})(?![A-Z0-9])/);
  if (m) return { placa: m[2] + m[3], origem: 'motivo' };
  if (!pTxt_(motorista)) return { placa: '', aviso: 'escolha a placa antes do status.' };
  var u = placasUnicas_(vagasDoMotorista_(cad, motorista).vagas);
  if (u.length === 1) return { placa: u[0], origem: 'cadastro' };
  if (u.length > 1) return { placa: '', aviso: pTxt_(motorista) + ' é folguista de ' + u.join(' e ') + ': escreva a placa no Motivo do status.' };
  return { placa: '', aviso: pTxt_(motorista) + ' não tem caminhão no Cadastro: escolha a placa ou escreva-a no Motivo do status.' };
}

/**
 * Frota Parada -> Controle: a ÚLTIMA linha de cada placa no Controle passa a mostrar o status (L) e o motivo (M)
 * atuais da Frota Parada. As linhas mais antigas não mudam: são o registro do que foi lançado em cada dia.
 * Gravado pelo script, não dispara o onEdit (não volta para a Frota Parada).
 */
function refletirNoControle_(ss, placas) {
  var ctrl = ss.getSheetByName(PARADAS.abas.controle), painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!ctrl || !painel || !placas || !placas.length) return 0;
  var cs = PARADAS.colStatusControle, cm = PARADAS.colMotivoControle;
  if (pNorm_(ctrl.getRange(1, cs).getValue()).indexOf('STATUS DA PLACA') !== 0) return 0;
  var ult = ctrl.getLastRow();
  if (ult < 2) return 0;
  var alvo = {};
  placas.forEach(function (p) { if (placaLimpa_(p)) alvo[placaLimpa_(p)] = true; });
  var v = ctrl.getRange(2, 1, ult - 1, cm).getValues(), cad = cadastroDaPlanilha_(ss), ultima = {};
  for (var i = v.length - 1; i >= 0; i--) {
    var r = v[i];
    if (!pTxt_(r[CT.MOT - 1]) && !pTxt_(r[CT.PLACA - 1])) continue;
    var p = caminhaoDaLinha_(r[CT.PLACA - 1], r[CT.MOT - 1], r[cm - 1], cad).placa;
    if (p && alvo[p] && !(p in ultima)) ultima[p] = i;
  }
  var atual = statusAtualDasPlacas_(painel), n = 0;
  Object.keys(ultima).forEach(function (p) {
    var a = atual[p];
    if (!a) return;
    var i = ultima[p], L = pTxt_(v[i][cs - 1]), M = pTxt_(v[i][cm - 1]);
    var novoM = a.aberta ? (a.motivo || '') : (L === a.status ? M : '');   // sem parada aberta e mesmo status: mantém o texto
    if (L === a.status && M === novoM) return;
    ctrl.getRange(i + 2, cs, 1, 2).setValues([[a.status, novoM]]);
    n++;
  });
  return n;
}

/** Status atual de cada placa na Frota Parada: { PLACA: { status, aberta, inicio } } */
function statusAtualDasPlacas_(painel) {
  var m = {}, L1 = PAR_LIN_CAB + 1, ult = ultimaLinhaPainel_(painel);
  if (ult < L1) return m;
  painel.getRange(L1, 1, ult - L1 + 1, PAR_NCOLS).getValues().forEach(function (r) {
    var p = placaLimpa_(r[PC.PLACA - 1]);
    if (p) m[p] = { status: pTxt_(r[PC.STATUS - 1]), aberta: pTxt_(r[PC.ABERTA - 1]), inicio: r[PC.INI - 1], motivo: pTxt_(r[PC.MOTIVO - 1]) };
  });
  return m;
}

/**
 * Quando a placa entra (ou muda) numa linha do Controle, mostra na coluna "Status da placa" o status
 * que ela tem agora na Frota Parada. Gravado pelo script, isso não muda nada na frota: só muda
 * se a pessoa escolher outro status.
 */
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
    if (pTxt_(st[i][0]) === novo && pTxt_(st[i][1]) === motivo) return;
    st[i] = [novo, motivo];
    mudou = true;
    if (a && a.aberta) {
      msgs.push('⚠️ ' + p + ' está em ' + a.aberta + (pData_(a.inicio) ? ' desde ' + pDataHora_(a.inicio) : '') + '.');
    }
  });
  if (mudou) faixa.setValues(st);
  return msgs;
}

/** Leva o "Status da placa" escolhido no Controle para a Frota Parada. */
function statusPeloControle_(ss, ctrl, r1, r2) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!painel) return ['Frota Parada ainda não configurada: menu ' + PARADAS.nomeMenu + ' > Frota parada > Configurar.'];
  var cs = PARADAS.colStatusControle, n = r2 - r1 + 1;
  var placas = ctrl.getRange(r1, CT.PLACA, n, 1).getValues(), mots = ctrl.getRange(r1, CT.MOT, n, 1).getValues();
  var fMotivo = ctrl.getRange(r1, PARADAS.colMotivoControle, n, 1), motivos = fMotivo.getValues(), motivoMudou = false;
  var status = ctrl.getRange(r1, cs, n, 1).getValues(), msgs = [], porPlaca = {}, ordem = [], cad = null, tabela = lerTabelaStatus_(ss);
  var contaParada = function (st) { var t = tabela[pNorm_(st)]; return !!(t && t.parada); };
  for (var i = 0; i < n; i++) {
    var st = pTxt_(status[i][0]);
    if (!st) continue;
    var mot = pTxt_(motivos[i][0]);
    if (cad === null) cad = cadastroDaPlanilha_(ss);
    var cam = caminhaoDaLinha_(placas[i][0], mots[i][0], mot, cad);
    if (!cam.placa) { msgs.push('Linha ' + (r1 + i) + ': ' + cam.aviso); continue; }
    if (!mot && contaParada(st)) { mot = PARADAS.motivoVazio; motivos[i][0] = mot; motivoMudou = true; }   // só parada pede motivo
    if (!(cam.placa in porPlaca)) ordem.push(cam.placa);
    porPlaca[cam.placa] = { placa: cam.placa, status: st, motivo: mot,   // várias linhas da mesma placa: vale a última
      nota: cam.origem === 'cadastro' ? ' (caminhão de ' + pTxt_(mots[i][0]) + ' pelo Cadastro)' : cam.origem === 'motivo' ? ' (placa do Motivo)' : '' };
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
      if (pTxt_(painel.getRange(linha, PC.ABERTA).getValue())) painel.getRange(linha, PC.MOTIVO).setValue(q.motivo);
      if (res.desconhecidos.length) msgs.push('Status "' + q.status + '" não está cadastrado (menu ' + PARADAS.nomeMenu + ' > Frota parada > Cadastrar status).');
      else if (res.mensagens.length) msgs = msgs.concat(res.mensagens.map(function (m) { return m + q.nota; }));
      else msgs.push(q.placa + ': Frota Parada atualizada (' + q.status + ')' + q.nota + '.');
    });
    refletirNoControle_(ss, ordem);   // a última linha de cada placa no Controle mostra o status atual
  } finally {
    lock.releaseLock();
  }
  return msgs;
}

/** Motivo digitado (ou apagado) depois do status: atualiza o motivo da parada aberta daquela placa. */
function motivoPeloControle_(ss, ctrl, r1, r2) {
  var painel = ss.getSheetByName(PARADAS.abas.painel);
  if (!painel) return [];
  var n = r2 - r1 + 1, cm = PARADAS.colMotivoControle;
  var placas = ctrl.getRange(r1, CT.PLACA, n, 1).getValues(), status = ctrl.getRange(r1, PARADAS.colStatusControle, n, 1).getValues();
  var mots = ctrl.getRange(r1, CT.MOT, n, 1).getValues(), cad = cadastroDaPlanilha_(ss), tabela = lerTabelaStatus_(ss);
  var fMotivo = ctrl.getRange(r1, cm, n, 1), motivos = fMotivo.getValues(), motivoMudou = false, msgs = [], atualizadas = [];
  var L1 = PAR_LIN_CAB + 1, ult = ultimaLinhaPainel_(painel), onde = {};
  if (ult >= L1) painel.getRange(L1, 1, ult - L1 + 1, PAR_NCOLS).getValues().forEach(function (r, k) {
    onde[placaLimpa_(r[PC.PLACA - 1])] = { linha: L1 + k, aberta: pTxt_(r[PC.ABERTA - 1]) };
  });
  for (var i = 0; i < n; i++) {
    var st = pTxt_(status[i][0]), p = caminhaoDaLinha_(placas[i][0], mots[i][0], motivos[i][0], cad).placa;
    if (!st || !p) continue;
    var mot = pTxt_(motivos[i][0]), t = tabela[pNorm_(st)];
    if (!mot && t && t.parada) { mot = PARADAS.motivoVazio; motivos[i][0] = mot; motivoMudou = true; }
    var o = onde[p];
    if (o && o.aberta && pNorm_(o.aberta) === pNorm_(st)) {
      painel.getRange(o.linha, PC.MOTIVO).setValue(mot);
      msgs.push(p + ': motivo atualizado na Frota Parada.');
      atualizadas.push(p);
    }
  }
  if (motivoMudou) fMotivo.setValues(motivos);
  if (atualizadas.length) refletirNoControle_(ss, atualizadas);
  return msgs;
}

/** Prepara a coluna "Status da placa" do Controle de Tráfego (lista de status e destaque). */
function prepararColunaStatusControle_(ss) {
  var ctrl = ss.getSheetByName(PARADAS.abas.controle);
  if (!ctrl) return false;
  var c = PARADAS.colStatusControle;
  var tem = function () {
    return pNorm_(ctrl.getRange(1, c).getValue()).indexOf('STATUS DA PLACA') === 0 &&
      pNorm_(ctrl.getRange(1, PARADAS.colMotivoControle).getValue()).indexOf('MOTIVO DO STATUS') === 0;
  };
  if (!tem() && typeof sincronizar_ === 'function') sincronizar_();   // o Code.gs cria a coluna (com trava)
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
  if (pNorm_(ctrl.getRange(1, cm).getValue()).indexOf('MOTIVO DO STATUS') === 0) {
    ctrl.getRange(1, cm).setBackground(COR.vermelho).setFontColor('#FFFFFF').setWrap(true);
    ctrl.getRange(2, cm, ctrl.getMaxRows() - 1, 1).setDataValidation(null).setWrap(true);
    ctrl.setColumnWidth(cm, 230);
  }
  return true;
}

// =============================================================================
// FECHAMENTO DO MÊS DAS PARADAS
// =============================================================================
// No "Fechar mês", as paradas encerradas naquele mês saem do Histórico de Paradas e vão para a aba
// "Arq. MMM-AAAA Paradas" (oculta). A aba "Paradas por mês" guarda o total de cada mês fechado:
// quantas paradas, horas paradas e custo estimado.

var MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
var CAB_POR_MES = ['Mês', 'Paradas', 'Horas paradas', 'Custo estimado (R$)', 'Caminhão com mais horas paradas', 'Horas por tipo de parada'];

function pChaveMes_(ss) {
  var tz = ss.getSpreadsheetTimeZone();
  return function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); };
}
function rotuloMes_(chave) { var p = chave.split('-'); return MESES_CURTOS[Number(p[1]) - 1] + '-' + p[0]; }
function nomeArqParadas_(chave) { return 'Arq. ' + rotuloMes_(chave) + ' Paradas'; }

/** Horas (com 1 casa) de uma duração em dias. */
function horas_(dias) { return Math.round((Number(dias) || 0) * 24 * 10) / 10; }

/** Totais de um mês a partir das linhas do histórico (mesmo formato do Histórico de Paradas). */
function totaisDoMes_(linhas) {
  var t = { paradas: 0, dias: 0, custo: 0, porPlaca: {}, porTipo: {} };
  linhas.forEach(function (r) {
    if (!pTxt_(r[0]) && !pTxt_(r[3])) return;
    var d = Number(r[8]) || 0, placa = pTxt_(r[3]), tipo = pTxt_(r[4]) || '(sem tipo)';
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

/**
 * Move as paradas encerradas no mês "chave" ('aaaa-mm') para a aba de arquivo e atualiza "Paradas por mês".
 * Devolve a aba de arquivo (ou null se não havia nada). Pode rodar de novo: acrescenta sem duplicar a linha do mês.
 */
function arquivarParadasDoMes_(ss, chave) {
  var hist = ss.getSheetByName(PARADAS.abas.historico);
  if (!hist) return null;
  var chaveMes = pChaveMes_(ss), ult = ultimaLinhaCom_(hist, 1);
  if (ult < 2) return null;
  var v = hist.getRange(2, 1, ult - 1, HIST_NCOLS).getValues(), mes = [], resto = [];
  v.forEach(function (r) {
    if (r.every(function (x) { return pTxt_(x) === ''; })) return;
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

/** Cria (se preciso) a aba "Paradas por mês" e grava/atualiza a linha do mês. */
function gravarResumoMensal_(ss, chave, t) {
  var sh = ss.getSheetByName(PARADAS.abas.porMes);
  if (!sh) {
    sh = ss.insertSheet(PARADAS.abas.porMes);
    sh.setTabColor(COR.vinho);
    cabecalho_(sh, 1, CAB_POR_MES, COR.marinho);
    [110, 90, 120, 160, 260, 520].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  var rotulo = rotuloMes_(chave), ult = ultimaLinhaCom_(sh, 1), linha = -1;
  if (ult >= 2) sh.getRange(2, 1, ult - 1, 1).getValues().forEach(function (r, i) { if (pTxt_(r[0]) === rotulo) linha = i + 2; });
  if (linha < 0) linha = ult + 1;
  if (linha > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 12);
  sh.getRange(linha, 1, 1, CAB_POR_MES.length).setValues([[rotulo, t.paradas, t.dias, t.custo, t.maisParado, t.tipos]]);
  sh.getRange(linha, 1, 1, CAB_POR_MES.length).setFontFamily(FONTE).setFontSize(10).setVerticalAlignment('middle');
  sh.getRange(linha, 1, 1, 4).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(linha, 3).setNumberFormat('[h]:mm');
  sh.getRange(linha, 4).setNumberFormat('"R$" #,##0.00').setFontColor(COR.vinho);
  sh.getRange(linha, 6).setWrap(true);
  // mantém em ordem de mês (a chave aaaa-mm fica escondida na coluna G para ordenar)
  sh.getRange(linha, 7).setValue(chave);
  sh.hideColumns(7);
  var n = ultimaLinhaCom_(sh, 1) - 1;
  if (n > 1) sh.getRange(2, 1, n, 7).sort(7);
  sh.getRange(1, 1, n + 1, CAB_POR_MES.length).setBorder(true, true, true, true, true, true, COR.borda, SpreadsheetApp.BorderStyle.SOLID);
}

/** Menu: Frota parada > Arquivar paradas de meses anteriores (as que ainda estão no histórico). */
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

/** Chamado pelo onEdit na aba Histórico de Paradas: corrigiu Início ou Fim, recalcula Tempo e Custo da linha. */
function historicoAoEditar_(e) {
  try {
    var sh = e.range.getSheet(), r1 = Math.max(e.range.getRow(), 2), r2 = e.range.getLastRow();
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (r2 < r1 || c2 < 7 || c1 > 8) return;   // só Início (G) e Fim (H)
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

/** Menu: Frota parada > Reaplicar Status da placa das linhas selecionadas (aba Controle de Tráfego). */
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

/** Cruza o cubo com o Controle (sobre matrizes). entradas = A:K, sgfAtual = O:S. */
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
    .addItem('Mostrar / ocultar meses fechados', 'alternarMesesFechados');
  adicionarMenuParadas_(m);
  m.addSeparator()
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
