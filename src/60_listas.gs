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
