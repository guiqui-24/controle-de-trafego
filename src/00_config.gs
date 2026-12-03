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
