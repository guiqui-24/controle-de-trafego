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
