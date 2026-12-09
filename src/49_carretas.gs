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
