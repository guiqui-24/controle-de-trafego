/*
 * ╔══════════════════════════════════════════════════════════╗
 * ║                                                          ║
 * ║          CONTROLE DE TRÁFEGO  ·  Google Planilhas        ║
 * ║                                                          ║
 * ║                    coded by Guiqui                       ║
 * ║                  made with passion  ♥                    ║
 * ║                                                          ║
 * ╚══════════════════════════════════════════════════════════╝
 */

var CONFIG = {
  nomeMenu: 'Tráfego',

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

  rotuloPatio: 'PÁTIO',

  maxViagensPorDia: 2,
  exigirOrigem: true,

  placasEquivalentes: {},

  padraoPlaca: /^[A-Z]{3}\d[A-Z0-9]\d{2}$/,

  resumo: { metaCargas: 70, baseVolume: 2500 },

  modulos: {
    sgf: true,
    resumo: true,
    conferencia: true,
    painel: true,
    carretas: true
  },

  limiteRestaurarNoLugar: 20,

  opcoes: {
    viagem: ['1ª', '2ª'],
    pagar: ['SIM', 'NÃO'],
    tipoConjunto: ['Bitrem', 'Carreta 4 eixos'],
    situacaoCavalo: ['EM OPERAÇÃO', 'RESERVA', 'TOMBADO', 'MANUTENÇÃO'],
    disponibilidade: ['DISPONÍVEL', 'EM VIAGEM', 'CARREGADO', 'PROGRAMADO', 'EM MANUTENÇÃO']
  }
};

var ABA = {
  CTRL: CONFIG.abas.controle, IND: CONFIG.abas.individual, LISTAS: CONFIG.abas.listas, LOG: CONFIG.abas.log,
  BKP: CONFIG.abas.backup, RESUMO: CONFIG.abas.resumo, FROTA: CONFIG.abas.frota, SGF: CONFIG.abas.importacaoSgf
};
var PATIO = CONFIG.rotuloPatio;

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

var IND_COL = { DATA: 1, PLACA: 2, MOT: 3, PAGAR: 4, HORTO: 5, MOTIVO: 6, OBS: 7, STATUS: 8 };
var IND_NCOLS = 8;

var LST_COL = { MOT: 1, PLACA: 2, ORIG: 3, EX: 4 };

var PROTECAO_AUTO = 'controle-trafego:auto';
var MARCA_RESTAURADA = 'RESTAURADA - a linha tinha sido apagada (confira)';
var BKP_HEAD = ['Chave', 'Data', 'Motorista', 'Pagar', 'Observação'];
var MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

var SGF_CAMPOS = {
  guia: ['guia cem'],
  dataCheg: ['data chegada balanca'], horaCheg: ['hora chegada balanca'],
  dataSaida: ['data saida patio'], horaSaida: ['hora saida patio'],
  peso: ['peso liquido'], volume: ['vlr volume'],
  placa: ['dcr equipamento cavalo'], horto: ['nom projeto'], talhao: ['cd talhao'],
  densidade: ['vlr densidade']
};
