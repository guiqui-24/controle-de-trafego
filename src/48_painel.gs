var PAINEL = {
  aba: 'Painel do Mês',
  origensSemViagem: [CONFIG.rotuloPatio],
  maxMotivos: 12,
  maxGraficoMotoristas: 15,
  ncols: 9
};

var PM_ABAS = { ctrl: CONFIG.abas.controle, ind: CONFIG.abas.individual, frota: PARADAS.abas.painel, hist: PARADAS.abas.historico };
var PM_MESES = MESES;

var PM_COR = {
  marinho: '#1F3864', marinhoClaro: '#E8EAF6', laranja: '#EF6C00', laranjaClaro: '#FFF3E0', verde: '#2E7D32', verdeClaro: '#E8F5E9',
  vermelho: '#C62828', vermelhoClaro: '#FDECEA', vinho: '#8E0000', roxo: '#6A1B9A', roxoClaro: '#F3E5F5', azul: '#1565C0',
  azulClaro: '#E3F2FD', cinza: '#455A64', cinzaClaro: '#ECEFF1', zebra: '#F5F7FA', borda: '#CFD8DC', texto: '#263238'
};

function adicionarMenuPainel_(menu) {
  return menu.addSeparator().addItem('📅 Painel do mês', 'painelDoMes');
}

function pmNorm_(v) {
  return String(v === null || v === undefined ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/\s+/g, ' ').trim();
}
function pmTxt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function pmEhData_(d) { return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime()); }
function pmPlaca_(v) { return pmNorm_(v).replace(/[\s-]/g, ''); }

function pmData_(v) {
  if (pmEhData_(v)) return v;
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(pmTxt_(v));
  if (!m) return null;
  var a = Number(m[3]); if (a < 100) a += 2000;
  var d = new Date(a, Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
  return isNaN(d.getTime()) ? null : d;
}

function pmNum_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = pmTxt_(v).replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  var n = Number(s);
  return isFinite(n) ? n : 0;
}

function pmCol_(cab, re, padrao) {
  for (var i = 0; i < cab.length; i++) if (re.test(pmNorm_(cab[i]))) return i;
  return padrao === undefined ? -1 : padrao;
}
function pmVal_(r, i) { return i >= 0 && i < r.length ? r[i] : ''; }

function pmRedondo_(n, casas) { var f = Math.pow(10, casas || 0); return Math.round((Number(n) || 0) * f) / f; }

function pmGrupo_(mapa, chave, rotulo, novo) {
  if (!mapa[chave]) { mapa[chave] = novo(); mapa[chave].rotulo = rotulo; }
  return mapa[chave];
}

function pmAgregar_(e) {
  var semViagem = (e.semViagem || []).map(pmNorm_), custoHora = Number(e.custoHora) || 0;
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
      var nome = pmTxt_(pmVal_(r, iM)), pl = pmPlaca_(pmVal_(r, iP));
      if (!nome && !pl) return;
      var org = pmTxt_(pmVal_(r, iO)), kd = e.chaveDia(d), peso = pmNum_(pmVal_(r, iPeso)), vol = pmNum_(pmVal_(r, iVol));
      t.lancamentos++;
      var m = nome ? pmGrupo_(mot, pmNorm_(nome), nome, novoMot) : null;
      if (m) m.dias[kd] = true;
      if (semViagem.indexOf(pmNorm_(org)) >= 0) return;
      var vg = pmNorm_(pmVal_(r, iV));
      t.viagens++; t.peso += peso; t.vol += vol;
      if (!(peso > 0)) t.semSgf++;
      if (m) { m.viagens++; m.peso += peso; m.vol += vol; if (/^1/.test(vg)) m.v1++; else if (/^2/.test(vg)) m.v2++; }
      if (pl) { var p = pmGrupo_(placa, pl, pl, novaPlaca); p.viagens++; p.peso += peso; p.vol += vol; if (nome) p.mots[pmNorm_(nome)] = true; }
      var h = pmGrupo_(horto, pmNorm_(org) || '(SEM ORIGEM)', org || '(sem origem)', novoHorto); h.viagens++; h.peso += peso; h.vol += vol;
      var dd = pmGrupo_(dia, kd, d, novoDia); dd.viagens++; dd.peso += peso; dd.vol += vol;
    });
  });

  (e.individual || []).forEach(function (tab) {
    var c = tab.cab, iD = pmCol_(c, /^DATA\b/, 0), iM = pmCol_(c, /^MOTORISTA/), iPg = pmCol_(c, /^PAGAR/);
    if (iM < 0 || iPg < 0) return;
    tab.linhas.forEach(function (r) {
      var d = pmData_(pmVal_(r, iD)), nome = pmTxt_(pmVal_(r, iM));
      if (!d || !nome || e.chaveMes(d) !== e.chave) return;
      var pg = pmNorm_(pmVal_(r, iPg));
      if (pg !== 'SIM' && pg !== 'S') return;
      pmGrupo_(mot, pmNorm_(nome), nome, novoMot).pagar++;
      t.pagarSim++;
    });
  });

  var somarParada = function (pl, tp, mtv, horas, custo, quando) {
    t.paradas++; t.horas += horas; t.custo += custo;
    var a = pmGrupo_(tipo, pmNorm_(tp) || '(SEM TIPO)', tp || '(sem tipo)', novaParada); a.paradas++; a.horas += horas; a.custo += custo;
    var b = pmGrupo_(motivo, pmNorm_(mtv) || '(SEM MOTIVO)', mtv || '(sem motivo)', novaParada); b.paradas++; b.horas += horas; b.custo += custo;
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
      somarParada(pmPlaca_(pmVal_(r, iP)), pmTxt_(pmVal_(r, iT)), pmTxt_(pmVal_(r, iMo)), horas, custo, fim);
    });
  });

  if (e.frota && e.chave === e.chaveMes(e.agora)) {
    var c = e.frota.cab, iP = pmCol_(c, /^PLACA/), iS = pmCol_(c, /^STATUS/), iI = pmCol_(c, /^INICIO/), iF = pmCol_(c, /^FIM/),
      iMo = pmCol_(c, /^MOTIVO/), iA = pmCol_(c, /ABERTA/);
    e.frota.linhas.forEach(function (r) {
      var pl = pmPlaca_(pmVal_(r, iP)), ini = pmData_(pmVal_(r, iI));
      if (!pl || !ini) return;
      var aberta = iA >= 0 ? pmTxt_(pmVal_(r, iA)) !== '' : !pmData_(pmVal_(r, iF));
      if (!aberta) return;
      var de = ini < e.inicioMes ? e.inicioMes : ini, horas = Math.max(0, (e.agora - de) / 36e5);
      t.abertas++;
      somarParada(pl, pmTxt_(pmVal_(r, iS)) || pmTxt_(pmVal_(r, iA)), pmTxt_(pmVal_(r, iMo)) || '(parada em aberto)', horas, horas * custoHora, e.agora);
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
    for (var i = 0; i < Math.min(v.length, 25); i++) if (v[i].some(function (x) { return pmNorm_(x) === 'PLACA'; })) { lc = i + 1; break; }
  }
  return { cab: v[lc - 1] || [], linhas: v.slice(lc) };
}

function pmRotuloArq_(chave) {
  var p = chave.split('-');
  return PM_MESES[Number(p[1]) - 1].substring(0, 3) + '-' + p[0];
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
    for (var i = 0; i < 12; i++) if (PM_MESES[i].substring(0, 3) === m[1]) meses[m[2] + '-' + (i < 9 ? '0' : '') + (i + 1)] = true;
  });
  return Object.keys(meses).sort();
}

function pmMesDigitado_(txt, atual) {
  var s = pmNorm_(txt);
  if (!s) return atual;
  var m = /^(\d{1,2})\s*[\/\-.]\s*(\d{2}|\d{4})$/.exec(s);
  if (m) {
    var mes = Number(m[1]), ano = Number(m[2]); if (ano < 100) ano += 2000;
    if (mes >= 1 && mes <= 12) return ano + '-' + (mes < 10 ? '0' : '') + mes;
    return null;
  }
  for (var i = 0; i < 12; i++) {
    var nome = pmNorm_(PM_MESES[i]), r = new RegExp('^(' + nome + '|' + nome.substring(0, 3) + ')\\b\\s*[\\/\\-]?\\s*(\\d{4})?$').exec(s);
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
    pmLogErro_(err);
    ui.alert('Não foi possível montar o painel', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function pmLogErro_(err) {
  try { logErro_(err); } catch (e) { }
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
  sh.getRange(linha, col, 1, 2).merge().setValue(titulo).setBackground(cor).setFontColor('#FFFFFF').setFontWeight('bold')
    .setFontSize(9).setHorizontalAlignment('center').setVerticalAlignment('middle');
  var v = sh.getRange(linha + 1, col, 1, 2).merge().setValue(valor).setBackground(corClara).setFontColor(cor).setFontWeight('bold')
    .setFontSize(20).setHorizontalAlignment('center').setVerticalAlignment('middle');
  if (formato) v.setNumberFormat(formato);
  sh.getRange(linha, col, 2, 2).setBorder(true, true, true, true, null, null, '#FFFFFF', SpreadsheetApp.BorderStyle.SOLID_THICK);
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

  sh.getRange(1, 1, 1, nc).merge().setValue('📅   PAINEL DO MÊS  ·  ' + PM_MESES[Number(p[1]) - 1] + ' / ' + p[0])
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
