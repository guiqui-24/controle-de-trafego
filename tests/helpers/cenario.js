'use strict';
// Monta uma planilha de exemplo (dados inventados) para os testes.
const { Planilha, carregarScript } = require('./planilha-falsa');

const CAB_CTRL = ['Data', 'Motorista', 'Viagem (1ª/2ª)', 'Placa (cavalo)', 'Origem (horto)', 'Início jornada', 'Fim jornada', 'CTe', 'Guia CEM',
  'Talhão', 'Observação (vai para o MOTIVO)', 'Status da placa (vai para a Frota Parada)', 'Motivo do status', 'Status (auto)', 'Início descarga (SGF)', 'Fim descarga (SGF)', 'Peso líquido t (SGF)',
  'Volume m³ (SGF)', 'Densidade (SGF)'];
const CAB_IND = ['Data', 'Placa', 'Motorista', 'Pagar (gerente)', 'Horto', 'Motivo', 'Observação (gerente)', 'Status (auto)'];
const CAB_RESUMO = ['Data', 'Cargas', 'Meta', '% cargas', 'Diferença', 'Notas', 'Horto', 'Peso líq.', 'Média peso', 'Volume',
  'Base vol.', '% volume', 'Impactos', 'Giro', 'Disponível', 'Manutenção'];

const MOTORISTAS = ['ANA PEREIRA SOUZA', 'BRUNO COSTA LIMA', 'CARLOS EDUARDO ROCHA', 'DIEGO MARTINS ALVES', 'ELIAS FERREIRA NUNES', 'FABIO GOMES DIAS'];
const EX_MOTORISTAS = ['JOAO ANTIGO SILVA'];
const PLACAS = ['PÁTIO', 'ABC1D23', 'BRA2E19', 'QWE3R45', 'RTY4U56', 'ZXC5V67', 'KLM6N78'];
const ORIGENS = ['FAZENDA SANTA CLARA', 'HORTO BOA VISTA', 'HORTO SERRA AZUL', 'PÁTIO', 'ASSUMIR NO HORTO', 'PARADA DE 24H'];

/** 'aaaa-mm-dd' -> Date à meia-noite local */
const dia = (s) => new Date(s + 'T00:00:00');
/** 'hh:mm' -> Date de hora (como o Google devolve uma célula só de horário) */
const hora = (s) => { const [h, m] = s.split(':').map(Number); return new Date(1899, 11, 30, h, m, 0); };

/** Linha do Controle (19 colunas). */
function lanc(o) {
  return [dia(o.data), o.mot || '', o.viag || '', o.placa || '', o.orig || '', o.ini ? hora(o.ini) : '', o.fim ? hora(o.fim) : '',
    o.cte || '', o.guia || '', o.tal || '', o.obs || '', '', '', '', '', '', '', '', ''];
}

function listas() {
  const n = Math.max(MOTORISTAS.length, PLACAS.length, ORIGENS.length);
  const d = [['Motoristas (ativos)', 'Placas (cavalos)', 'Origem (horto) / opções', 'Ex-motoristas (só histórico)']];
  for (let i = 0; i < n; i++) d.push([MOTORISTAS[i] || '', PLACAS[i] || '', ORIGENS[i] || '', EX_MOTORISTAS[i] || '']);
  return d;
}

/** Lançamentos de 3 dias de janeiro/2027. */
function lancamentosPadrao() {
  return [
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', ini: '07:00', fim: '19:00', cte: '1001', guia: '500101', tal: '012A' }),
    lanc({ data: '2027-01-04', mot: 'ANA PEREIRA SOUZA', viag: '2ª', placa: 'ABC1D23', orig: 'HORTO BOA VISTA', ini: '13:00', cte: '1002', guia: '500102', tal: '012A' }),
    lanc({ data: '2027-01-04', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'FAZENDA SANTA CLARA', ini: '19:00', fim: '07:00', cte: '1003', guia: '500103' }),
    lanc({ data: '2027-01-04', mot: 'CARLOS EDUARDO ROCHA', viag: '1ª', placa: 'PÁTIO' }),
    lanc({ data: '2027-01-05', mot: 'ANA PEREIRA SOUZA', viag: '1ª', placa: 'ABC1D23', orig: 'HORTO SERRA AZUL', ini: '07:00', cte: '1004', guia: '500104' }),
    lanc({ data: '2027-01-05', mot: 'DIEGO MARTINS ALVES', viag: '1ª', placa: 'QWE3R45', obs: 'MANUTENÇÃO DO FREIO' }),
    lanc({ data: '2027-01-06', mot: 'BRUNO COSTA LIMA', viag: '1ª', placa: 'BRA2E19', orig: 'HORTO BOA VISTA', ini: '19:00', cte: '1005', guia: '500105' })
  ];
}

/** Planilha completa + script carregado. opcoes: { lancamentos, resumo: bool, frota: bool, dist: bool } */
function montar(opcoes = {}) {
  const ss = new Planilha();
  ss.criarAba('Controle de Tráfego', [CAB_CTRL.slice()].concat(opcoes.lancamentos || lancamentosPadrao()), 4000);
  ss.criarAba('Prod. Individual', [CAB_IND.slice()], 3000);
  ss.criarAba('Listas', listas(), 300);
  ss.criarAba('Log', [['Data/hora', 'Aba', 'Célula', 'Valor anterior', 'Valor novo', 'Observação']], 1000);
  if (opcoes.resumo !== false) {
    const r = [CAB_RESUMO.slice()];
    for (let d = 1; d <= 31; d++) r.push([new Date(2027, 0, d), d <= 6 ? 60 + d : '', 70, '', '', '', '', '', '', d <= 6 ? 2400 : '', 2500, '', '', '', 30, '']);
    ss.criarAba('Resumo diário', r, 40);
  }
  if (opcoes.frota) {
    ss.criarAba('Cavalos x Carretas', [['título'], ['Prefixo', 'Cavalo', 'Tipo', 'Implemento 1', 'Implemento 2', 'Situação do cavalo', 'Disponibilidade']], 60);
  }
  const g = require('./planilha-falsa').carregarScript(ss, { dist: opcoes.dist, outras: opcoes.outras });
  return { ss, g, ui: g.__ui, ctrl: ss.getSheetByName('Controle de Tráfego'), ind: ss.getSheetByName('Prod. Individual'), sync: () => g.sincronizarSemLock_() };
}

/** Linha da Individual por 'aaaa-mm-dd|MOTORISTA' */
function porChave(ind) {
  const pad = (n) => String(n).padStart(2, '0');
  const m = {};
  ind.linhas().forEach((r, i) => {
    if (Object.prototype.toString.call(r[0]) !== '[object Date]') return;
    const k = `${r[0].getFullYear()}-${pad(r[0].getMonth() + 1)}-${pad(r[0].getDate())}|${r[2]}`;
    if (!(k in m)) m[k] = { linha: r, pos: i };
  });
  return m;
}

module.exports = { montar, lanc, dia, hora, porChave, CAB_CTRL, CAB_IND, MOTORISTAS, PLACAS, ORIGENS, carregarScript };
