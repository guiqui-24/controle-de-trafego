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
