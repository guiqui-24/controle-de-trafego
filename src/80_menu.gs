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
