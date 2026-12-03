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
