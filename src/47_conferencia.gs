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
    cfLogErro_(err);
    ui.alert('Não foi possível conferir', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function cfLog_(obs) { try { log_('(conferência)', '', '', '', obs); } catch (e) { } }

function cfLogErro_(err) { try { logErro_(err); } catch (e) { } }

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
    } catch (e) { cfLogErro_(e); }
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
    var achar = function (t) { for (var k = 0; k < cab.length; k++) if (cab[k].indexOf(t) === 0) return k; return -1; };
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
  try { esc = cfLerEscala_(ss, dias); } catch (e) { cfLogErro_(e); }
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
  try { cfLimparMarcas_(lc.sh); } catch (e) { cfLogErro_(e); }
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
      try { if (typeof trazerStatusDaPlaca_ === 'function') trazerStatusDaPlaca_(ss, ctrl, linhas); } catch (e2) { cfLogErro_(e2); }
    }
  } finally {
    lock.releaseLock();
  }
  if (criadas.length) { try { sincronizar_(); } catch (e3) { cfLogErro_(e3); } }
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
