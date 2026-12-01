'use strict';
// Cubo de transporte (Guias de CEM) do SGF com DADOS INVENTADOS, no mesmo formato do arquivo
// real: duas linhas de título, cabeçalho na 3ª linha, valores como texto em pt-BR, a coluna
// "Vlr Densidade" só na 1ª linha de cada grupo e linhas de subtotal sem Guia CEM.

const CAB = ['Cd Local Consumo', '', 'Dcr Entrega', '', 'Num Quadra Destino', '', 'Num Pilha Destino', 'Abrev Local Consumo',
  'Vlr Densidade', 'Data Emissao', 'Data Saida Patio', 'Dcr Equipamento Cavalo', 'Dcr Equipamento', 'Vlr Distancia',
  'Hora Chegada Balanca', 'Hora Saida Patio', 'Abrev Imp1', 'Abrev Imp2', 'Dcr Localidade', 'Id Projeto', 'Guia CEM',
  'Data Chegada Balanca', 'Dcr Fornecedor', 'Nom Projeto', 'Cd Talhao', 'Abrev Especie', 'Tara', 'Pct Estrada Chao',
  'Altura Prevista (m)', 'Altura Real (m)', 'Flag Pagar Frete', 'Dcr Tip Reg Tara', 'Dcr Tip Reg Peso Bruto',
  'Liginia Insoluvel', 'Liginia Soluvel', 'Liginia Total', 'Modo de Início da Viagem', 'Usuário Início da Viagem',
  'Qtd. Impressões Geradas', 'Peso Bruto', 'Peso Liquido', 'Vlr Volume'];
const I = Object.fromEntries(CAB.map((h, i) => [h, i]).filter(([h]) => h));

function linha(v) {
  const r = CAB.map(() => '');
  Object.entries(v).forEach(([k, x]) => { r[I[k]] = x; });
  return r;
}

const viagem = (guia, placa, emissao, dataCheg, hCheg, dataSaida, hSaida, horto, talhao, peso, volume, dens) => linha({
  'Vlr Densidade': dens || '', 'Data Emissao': emissao, 'Data Saida Patio': dataSaida, 'Dcr Equipamento Cavalo': placa,
  'Dcr Equipamento': 'GRUA-01', 'Vlr Distancia': '95', 'Hora Chegada Balanca': hCheg, 'Hora Saida Patio': hSaida,
  'Abrev Imp1': 'CAR1A11', 'Abrev Imp2': 'CAR2B22', 'Dcr Localidade': 'CIDADE EXEMPLO', 'Id Projeto': '010', 'Guia CEM': guia,
  'Data Chegada Balanca': dataCheg, 'Dcr Fornecedor': 'TRANSPORTADORA EXEMPLO LTDA', 'Nom Projeto': horto, 'Cd Talhao': talhao,
  'Abrev Especie': 'EUC', 'Tara': '21,30', 'Peso Bruto': '60,10', 'Peso Liquido': peso, 'Vlr Volume': volume
});

/** O arquivo como ele vem do SGF (tudo texto). */
function cuboTexto() {
  const titulo1 = CAB.map(() => ''); titulo1[0] = 'Peso Bruto'; titulo1[1] = 'Peso Liquido'; titulo1[3] = 'Vlr Volume';
  const titulo2 = CAB.map(() => ''); titulo2[39] = 'Total';
  const subtotal = linha({ 'Vlr Densidade': '410,50', 'Peso Bruto': '180,30', 'Peso Liquido': '116,40', 'Vlr Volume': '139,60' });
  return [
    titulo1, titulo2, CAB.slice(),
    viagem('500.101', 'ABC1D23', '04/01/2027', '04/01/2027', '10:05', '04/01/2027', '10:52', 'HORTO BOA VISTA', '012A', '38,77', '46,37', '410,50'),
    viagem('500.102', 'ABC1D23', '04/01/2027', '04/01/2027', '16:40', '04/01/2027', '17:31', 'HORTO BOA VISTA', '013B', '38.910,00', '46,90'),
    viagem('500.103', 'KLM6N78', '04/01/2027', '04/01/2027', '23:34', '05/01/2027', '00:25', 'FAZENDA SANTA CLARA', '002A', '38,72', '46,33'),
    subtotal,
    viagem('500.104', 'ABC1D23', '05/01/2027', '05/01/2027', '11:10', '05/01/2027', '12:02', 'HORTO SERRA AZUL', '021C', '39,89', '44,88', '495,20'),
    viagem('500.199', 'RTY4U56', '05/01/2027', '05/01/2027', '14:00', '05/01/2027', '14:48', 'HORTO SERRA AZUL', '021C', '37,29', '45,33')
  ];
}

/** O mesmo arquivo depois de colado no Google Planilhas em português (datas, horas e números convertidos). */
function cuboConvertido() {
  const conv = (v) => {
    if (typeof v !== 'string') return v;
    const t = v.trim();
    let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = t.match(/^(\d{1,2}):(\d{2})$/);
    if (m) return new Date(1899, 11, 30, +m[1], +m[2]);
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
    if (/^-?\d+(\.\d{3})*(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
    return v;
  };
  return cuboTexto().map((r) => r.map(conv));
}

module.exports = { cuboTexto, cuboConvertido };
