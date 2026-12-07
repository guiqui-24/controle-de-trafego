"""Gera modelo/Controle_de_Trafego_MODELO.xlsx com DADOS INVENTADOS.

O Status e a Prod. Individual de exemplo são calculados pelo próprio script (tools/modelo/calcular.js),
então a planilha modelo mostra exatamente o que a automação faz.

Uso (na raiz do projeto):  python3 tools/modelo/gerar_modelo.py
Precisa de: Python 3 + openpyxl, Node 18+.
"""
import copy
import datetime as dt
import json
import os
import subprocess
import tempfile

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as CL
from openpyxl.worksheet.datavalidation import DataValidation

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SAIDA = os.path.join(RAIZ, 'modelo', 'Controle_de_Trafego_MODELO.xlsx')

# ---------------------------------------------------------------- tema (troque à vontade)
TEMA = dict(digitar='1F2937', auto='64748B', gerencia='FACC15', texto_gerencia='1F2937',
            auto_claro='F1F5F9', gerencia_claro='FEF9C3', borda='E2E8F0', erro='FEE2E2', erro_texto='991B1B')
FONTE = 'Arial'

# ---------------------------------------------------------------- dados inventados
MES = (2027, 1)
CAVALOS = ['ABC1D23', 'BRA2E19', 'QWE3R45', 'RTY4U56', 'ZXC5V67', 'KLM6N78']
RESERVA = 'NOV4A12'
FIXOS = {  # placa: (dia, noite)
    'ABC1D23': ('ANA PEREIRA SOUZA', 'DIEGO MARTINS ALVES'),
    'BRA2E19': ('BRUNO COSTA LIMA', 'ELIAS FERREIRA NUNES'),
    'QWE3R45': ('CARLOS EDUARDO ROCHA', 'FABIO GOMES DIAS'),
    'RTY4U56': ('GABRIELA NUNES PRADO', 'JULIANA REIS CAMPOS'),
    'ZXC5V67': ('HELIO SANTOS MOURA', 'KLEBER VIANA PORTO'),
    'KLM6N78': ('IGOR TAVARES LEAL', 'LUCAS MENDES BRITO'),
}
BLOCOS = {1: CAVALOS[:3], 2: CAVALOS[3:]}
FOLGUISTAS = {(1, 'DIA'): 'MARCOS ALVES TEIXEIRA', (1, 'NOITE'): 'NELSON PIRES CUNHA',
              (2, 'DIA'): 'OTAVIO RAMOS SILVA', (2, 'NOITE'): 'PAULO DUARTE LOPES'}
EX = ['ROBERTO ANTIGO MELO']
ORIGENS = ['FAZENDA SANTA CLARA', 'HORTO BOA VISTA', 'HORTO SERRA AZUL', 'PÁTIO', 'ASSUMIR NO HORTO', 'FOI BUSCAR NO HORTO', 'PARADA DE 24H']
TALHOES = ['012A', '013B', '021C', '030E']
CAB_CTRL = ['Data', 'Motorista', 'Viagem (1ª/2ª)', 'Placa (cavalo)', 'Origem (horto)', 'Início jornada', 'Fim jornada', 'CTe', 'Guia CEM', 'Talhão',
            'Observação (vai para o MOTIVO)', 'Status da placa (vai para a Frota Parada)', 'Motivo do status', 'Status (auto)', 'Início descarga (SGF)', 'Fim descarga (SGF)', 'Peso líquido t (SGF)',
            'Volume m³ (SGF)', 'Densidade (SGF)']
CAB_IND = ['Data', 'Placa', 'Motorista', 'Pagar (gerente)', 'Horto', 'Motivo', 'Observação (gerente)', 'Status (auto)']
TODOS = sorted({m for p in FIXOS.values() for m in p} | set(FOLGUISTAS.values()))


def lancamentos():
    """4 dias de operação, com folguista cobrindo folga, pátio, manutenção e 1 erro proposital."""
    out, guia, cte = [], 600001, 2001
    hortos = ['HORTO BOA VISTA', 'HORTO SERRA AZUL', 'FAZENDA SANTA CLARA']
    for d in range(4, 8):
        data = f'{MES[0]}-{MES[1]:02d}-{d:02d}'
        for i, placa in enumerate(CAVALOS):
            bloco = 1 if placa in BLOCOS[1] else 2
            for turno, mot in zip(('DIA', 'NOITE'), FIXOS[placa]):
                if ((d + i) % 5 == 0 and turno == 'DIA') or ((d + i) % 7 == 0 and turno == 'NOITE'):   # folga: folguista assume
                    mot = FOLGUISTAS[(bloco, turno)]
                ini, fim = ('07:00', '19:00') if turno == 'DIA' else ('19:00', '07:00')
                if d == 5 and placa == 'QWE3R45' and turno == 'DIA':
                    out.append([data, mot, '1ª', placa, '', ini, fim, '', '', '', 'MANUTENÇÃO PREVENTIVA'])
                    continue
                if d == 6 and placa == 'KLM6N78' and turno == 'NOITE':
                    out.append([data, mot, '1ª', 'PÁTIO', '', ini, fim, '', '', '', ''])
                    continue
                horto = hortos[(d + i) % 3]
                viagens = 2 if (d + i + (turno == 'NOITE')) % 3 else 1
                for v in range(viagens):
                    out.append([data, mot, '1ª' if v == 0 else '2ª', placa, horto, ini if v == 0 else '', fim if v == 0 else '',
                                str(cte), str(guia), TALHOES[(guia + i) % 4] if v == 0 else '', ''])
                    guia += 1
                    cte += 1
    out[7][8] = out[3][8]          # erro proposital: mesma Guia CEM em duas linhas (o Status mostra em vermelho)
    return out


def calcular(controle):
    entrada = dict(cabControle=CAB_CTRL, cabIndividual=CAB_IND, controle=controle,
                   listas=dict(motoristas=TODOS, placas=['PÁTIO'] + CAVALOS + [RESERVA], origens=ORIGENS, ex=EX))
    with tempfile.TemporaryDirectory() as tmp:
        e, s = os.path.join(tmp, 'e.json'), os.path.join(tmp, 's.json')
        json.dump(entrada, open(e, 'w', encoding='utf-8'), ensure_ascii=False)
        subprocess.run(['node', os.path.join(RAIZ, 'tools', 'modelo', 'calcular.js'), e, s], check=True)
        return json.load(open(s, encoding='utf-8'))


# ---------------------------------------------------------------- estilo
def fill(c):
    return PatternFill(start_color=c, end_color=c, fill_type='solid')


LINHA = Side(style='thin', color=TEMA['borda'])
CAIXA = Border(left=LINHA, right=LINHA, top=LINHA, bottom=LINHA)


def cabecalho(ws, cols, tipo='digitar', linha=1):
    bg = TEMA[tipo]
    cor = TEMA['texto_gerencia'] if tipo == 'gerencia' else 'FFFFFF'
    for c in cols:
        x = ws.cell(linha, c)
        x.fill, x.border = fill(bg), CAIXA
        x.font = Font(name=FONTE, bold=True, color=cor, size=10)
        x.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    ws.row_dimensions[linha].height = 32


def corpo(ws, r1, r2, c1, c2, bg=None, fmt=None, centro=False):
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            x = ws.cell(r, c)
            x.font, x.border = Font(name=FONTE, size=10), CAIXA
            if bg:
                x.fill = fill(bg)
            if fmt:
                x.number_format = fmt
            x.alignment = Alignment(horizontal='center' if centro else None, vertical='center')


def larguras(ws, ws_larguras):
    for i, w in enumerate(ws_larguras, 1):
        ws.column_dimensions[CL(i)].width = w


def lista(ws, faixa, formula, titulo, msg):
    v = DataValidation(type='list', formula1=formula, allow_blank=True, showErrorMessage=True, errorStyle='stop', errorTitle=titulo, error=msg)
    v.add(faixa)
    ws.add_data_validation(v)


VERMELHO = dict(fill=fill(TEMA['erro']), font=Font(name=FONTE, bold=True, color=TEMA['erro_texto']))


def d(s):
    return dt.datetime.strptime(s, '%Y-%m-%d')


def h(s):
    return dt.time(*map(int, s.split(':'))) if s else None


# ---------------------------------------------------------------- planilha
def gerar():
    controle = lancamentos()
    calc = calcular(controle)
    wb = Workbook()
    wb.remove(wb.active)

    # Instruções
    ins = wb.create_sheet('Instruções')
    ins['A1'] = 'Controle de Tráfego — planilha modelo (dados inventados)'
    ins.merge_cells('A1:B1')
    ins['A1'].font = Font(name=FONTE, bold=True, size=15, color='FFFFFF')
    ins['A1'].fill = fill(TEMA['digitar'])
    ins['A1'].alignment = Alignment(vertical='center', indent=1)
    ins.row_dimensions[1].height = 34
    linhas = [
        ('Assunto', 'Como funciona'),
        ('Primeiro uso', 'Extensões > Apps Script > cole o conteúdo de dist/Code.gs > Salvar > recarregue a planilha > menu Tráfego > Configurar (fazer uma vez) e autorize. Depois apague os dados de exemplo e cadastre os seus na aba Listas.'),
        ('Onde digitar', 'Só no "Controle de Tráfego", colunas A a K (cabeçalho escuro): Data, Motorista, Viagem, Placa, Origem, Início/Fim jornada, CTe, Guia CEM, Talhão e Observação. As colunas L (Status da placa) e M (Motivo do status) são opcionais e vão para a Frota Parada. A coluna N (Status) e as colunas O a S (dados do SGF) são automáticas.'),
        ('Uma linha por viagem', '1ª e 2ª viagem do mesmo motorista no mesmo dia ficam em linhas separadas. Dia sem viagem: Placa = PÁTIO e, se for o caso, explique na Observação.'),
        ('Prod. Individual', 'Preenchida sozinha: uma linha por motorista por dia. Só "Pagar" e "Observação" (cabeçalho amarelo) são digitadas pela gerência, e o script nunca as altera.'),
        ('Status vermelho', 'Avisa motorista, placa ou origem fora da lista, 2ª viagem sem 1ª, mais de uma 1ª no dia, viagens demais, mesma placa e horário, CTe ou Guia CEM repetidos. Neste modelo há um erro proposital: a mesma Guia CEM em duas linhas.'),
        ('Linha apagada', 'Se alguém apagar uma linha da Prod. Individual, ela volta sozinha com o Pagar (backup em aba oculta) e o Log registra.'),
        ('Importar SGF', 'Menu Tráfego > Importar SGF: cole o cubo de transporte (Guias de CEM) na aba "Importação SGF" e rode o menu de novo. O script preenche Início/Fim de descarga, Peso, Volume e Densidade pela Guia CEM.'),
        ('Fechar o mês', 'Menu Tráfego > Fechar mês: o mês mais antigo vai para abas "Arq. MMM-AAAA" e o Controle, a Individual e o Resumo ficam prontos para o mês seguinte.'),
        ('Cadastros', 'Menu Tráfego > Cadastrar motorista / placa / origem. O script avisa se o nome ou a placa forem parecidos com algo que já existe.'),
        ('Conferência do turno', 'Menu Tráfego > Conferência do turno > Conferir agora: compara a aba Escala (ou a planilha da escala ligada pelo menu) com o Controle e lista as viagens que faltam lançar, os lançamentos repetidos e os CTe que faltam, com o turno que devia lançar. Só roda quando você clica.'),
        ('Personalizar', 'Nome do menu, nomes das abas, metas e regras ficam no bloco CONFIG, no começo do código.'),
        ('Créditos', 'coded by Guiqui · made with passion — Licença MIT'),
    ]
    for r in linhas:
        ins.append(r)
    cabecalho(ins, [1, 2], linha=2)
    for row in ins.iter_rows(min_row=3):
        row[0].font = Font(name=FONTE, bold=True, size=10)
        row[1].font = Font(name=FONTE, size=10)
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical='top')
            c.border = CAIXA
    larguras(ins, [24, 110])

    # Controle de Tráfego
    ws = wb.create_sheet('Controle de Tráfego')
    ws.append(CAB_CTRL)
    larguras(ws, [11, 30, 9, 13, 22, 11, 11, 10, 12, 9, 34, 26, 30, 40, 17, 17, 11, 11, 11])
    cabecalho(ws, range(1, 14))
    cabecalho(ws, range(14, 20), 'auto')
    N = 4000
    corpo(ws, 2, N, 1, 1, fmt='dd/mm/yyyy', centro=True)
    corpo(ws, 2, N, 2, 2)
    corpo(ws, 2, N, 3, 5, centro=True)
    corpo(ws, 2, N, 6, 7, fmt='hh:mm', centro=True)
    corpo(ws, 2, N, 8, 10, fmt='@', centro=True)
    corpo(ws, 2, N, 11, 11)
    corpo(ws, 2, N, 12, 12, centro=True)
    corpo(ws, 2, N, 13, 13)
    corpo(ws, 2, N, 14, 14, bg=TEMA['auto_claro'])
    corpo(ws, 2, N, 15, 16, bg=TEMA['auto_claro'], fmt='dd/mm/yyyy hh:mm', centro=True)
    corpo(ws, 2, N, 17, 19, bg=TEMA['auto_claro'], fmt='0.00', centro=True)
    dens = {}
    for i, (l, st) in enumerate(zip(controle, calc['status']), 2):
        vals = [d(l[0]), l[1], l[2], l[3], l[4] or None, h(l[5]), h(l[6]), l[7] or None, l[8] or None, l[9] or None, l[10] or None, None, None, st]
        for c, v in enumerate(vals, 1):
            ws.cell(i, c).value = v
        if l[8] and l[0] <= '2027-01-05':          # dois primeiros dias já importados do SGF (exemplo)
            g = int(l[8])
            base = d(l[0]) + dt.timedelta(hours=8 if l[5] == '07:00' or (not l[5] and g % 2) else 21, minutes=(g * 7) % 50)
            ws.cell(i, 15).value = base
            ws.cell(i, 16).value = base + dt.timedelta(minutes=45 + g % 15)
            peso = round(37 + (g % 30) / 10, 2)
            vol = round(44 + (g % 35) / 10, 2)
            ws.cell(i, 17).value, ws.cell(i, 18).value = peso, vol
            ws.cell(i, 19).value = dens.setdefault(l[4], 410.5 if 'BOA' in l[4] else 495.2 if 'SERRA' in l[4] else 452.8)
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = f'A1:S{N}'
    lista(ws, f'C2:C{N}', '"1ª,2ª"', 'Viagem', 'Use 1ª ou 2ª.')
    lista(ws, f'B2:B{N}', '=Listas!$A$2:$A$500', 'Motorista', 'Escolha da lista. Novo: menu Tráfego > Cadastrar motorista.')
    lista(ws, f'D2:D{N}', '=Listas!$B$2:$B$500', 'Placa', 'Escolha da lista (ou PÁTIO). Nova: menu Tráfego > Cadastrar placa.')
    lista(ws, f'E2:E{N}', '=Listas!$C$2:$C$200', 'Origem', 'Escolha da lista. Nova: menu Tráfego > Cadastrar origem.')
    ws.conditional_formatting.add(f'N2:N{N}', FormulaRule(formula=['AND($N2<>"",$N2<>"OK")'], **VERMELHO))
    ws.conditional_formatting.add(f'A2:K{N}', FormulaRule(formula=['AND($N2<>"",$N2<>"OK")'], fill=fill('FFF1F2')))

    # Prod. Individual
    ind = wb.create_sheet('Prod. Individual')
    ind.append(CAB_IND)
    larguras(ind, [11, 11, 30, 11, 22, 30, 32, 40])
    cabecalho(ind, [1, 2, 3, 5, 6, 8], 'auto')
    cabecalho(ind, [4, 7], 'gerencia')
    M = 3000
    corpo(ind, 2, M, 1, 1, fmt='dd/mm/yyyy', centro=True)
    corpo(ind, 2, M, 2, 3)
    corpo(ind, 2, M, 4, 4, bg=TEMA['gerencia_claro'], centro=True)
    corpo(ind, 2, M, 5, 6)
    corpo(ind, 2, M, 7, 7, bg=TEMA['gerencia_claro'])
    corpo(ind, 2, M, 8, 8, bg=TEMA['auto_claro'])
    for i, r in enumerate(calc['individual'], 2):
        pagar = None
        if r[0] < '2027-01-07':
            pagar = 'NÃO' if r[5] in ('PÁTIO', 'MANUTENÇÃO PREVENTIVA') else 'SIM'
        for c, v in enumerate([d(r[0]), r[1], r[2], pagar, r[4], r[5], None, r[7]], 1):
            ind.cell(i, c).value = v
    ind.freeze_panes = 'D2'
    ind.auto_filter.ref = f'A1:H{M}'
    lista(ind, f'D2:D{M}', '"SIM,NÃO"', 'Pagar', 'Use SIM ou NÃO.')
    ind.conditional_formatting.add(f'H2:H{M}', FormulaRule(formula=['AND($H2<>"",$H2<>"OK")'], **VERMELHO))
    ind.conditional_formatting.add(f'D2:D{M}', FormulaRule(formula=['AND($C2<>"",$D2="")'], fill=fill(TEMA['gerencia'])))

    # Cadastro
    cad = wb.create_sheet('Cadastro')
    cad.append(['Bloco', 'Placa', 'Observação', 'Turno', 'Horário', 'Motorista fixo', 'Folguista do bloco', 'Situação', 'Chave (auto)'])
    larguras(cad, [8, 11, 22, 9, 9, 30, 30, 14, 18])
    cabecalho(cad, range(1, 9))
    cabecalho(cad, [9], 'auto')
    r = 2
    for b, placas in BLOCOS.items():
        for j, p in enumerate(placas):
            for t, mot in zip(('DIA', 'NOITE'), FIXOS[p]):
                cad.append([b, p, 'Carreta 4 eixos' if p == 'QWE3R45' else None, t, dt.time(6 + j if t == 'DIA' else 18 + j, 0), mot,
                            FOLGUISTAS[(b, t)], 'ATIVO', f'=IF(B{r}="","",B{r}&"|"&D{r})'])
                r += 1
    corpo(cad, 2, r - 1, 1, 9, centro=False)
    for rr in range(2, r):
        cad.cell(rr, 5).number_format = 'hh:mm'
        cad.cell(rr, 9).fill = fill(TEMA['auto_claro'])

    # Cavalos x Carretas
    cav = wb.create_sheet('Cavalos x Carretas')
    cav['A1'] = 'Composição da frota (exemplo). Atualize quando trocar carreta.'
    cav.merge_cells('A1:K1')
    cav['A1'].font = Font(name=FONTE, bold=True, color='FFFFFF')
    cav['A1'].fill = fill(TEMA['auto'])
    hdr = ['Prefixo', 'Cavalo', 'Tipo', 'Implemento 1', 'Implemento 2', 'Situação do cavalo', 'Disponibilidade', 'Motorista DIA (auto)',
           'Motorista NOITE (auto)', 'Observação', 'Alerta (auto)']
    for c, t in enumerate(hdr, 1):
        cav.cell(2, c).value = t
    cabecalho(cav, range(1, 8), linha=2)
    cabecalho(cav, [8, 9, 11], 'auto', linha=2)
    cabecalho(cav, [10], linha=2)
    larguras(cav, [9, 11, 16, 13, 13, 16, 16, 28, 28, 26, 26])
    frota = [(100 + i, p, 'Carreta 4 eixos' if p == 'QWE3R45' else 'Bitrem', f'CAR{i}A0{i}', None if p == 'QWE3R45' else f'CAR{i}B0{i}',
              'EM OPERAÇÃO', 'DISPONÍVEL') for i, p in enumerate(CAVALOS, 1)]
    frota.append((None, RESERVA, 'Bitrem', 'CAR7A07', 'CAR7B07', 'RESERVA', 'DISPONÍVEL'))
    F = 60
    for i, linha in enumerate(frota, 3):
        for c, v in enumerate(linha, 1):
            cav.cell(i, c).value = v
    for rr in range(3, F + 1):
        cav.cell(rr, 8).value = f'=IF(B{rr}="","",IFERROR(INDEX(Cadastro!$F:$F,MATCH(B{rr}&"|DIA",Cadastro!$I:$I,0)),""))'
        cav.cell(rr, 9).value = f'=IF(B{rr}="","",IFERROR(INDEX(Cadastro!$F:$F,MATCH(B{rr}&"|NOITE",Cadastro!$I:$I,0)),""))'
        cav.cell(rr, 11).value = (f'=IF(B{rr}="","",IF(AND(F{rr}="EM OPERAÇÃO",D{rr}=""),"SEM IMPLEMENTO",'
                                  f'IF(AND(C{rr}="Bitrem",D{rr}<>"",E{rr}=""),"BITREM SEM 2º IMPLEMENTO",'
                                  f'IF(OR(AND(D{rr}<>"",COUNTIF($D$3:$E${F},D{rr})>1),AND(E{rr}<>"",COUNTIF($D$3:$E${F},E{rr})>1)),"IMPLEMENTO EM 2 LUGARES",""))))')
    corpo(cav, 3, F, 1, 7, centro=True)
    corpo(cav, 3, F, 8, 9, bg=TEMA['auto_claro'])
    corpo(cav, 3, F, 10, 10)
    corpo(cav, 3, F, 11, 11, bg=TEMA['auto_claro'])
    lista(cav, f'C3:C{F}', '"Bitrem,Carreta 4 eixos"', 'Tipo', 'Bitrem ou Carreta 4 eixos.')
    lista(cav, f'F3:F{F}', '"EM OPERAÇÃO,RESERVA,TOMBADO,MANUTENÇÃO"', 'Situação', 'Escolha da lista.')
    lista(cav, f'G3:G{F}', '"DISPONÍVEL,EM VIAGEM,CARREGADO,PROGRAMADO,EM MANUTENÇÃO"', 'Disponibilidade', 'Escolha da lista.')
    cav.conditional_formatting.add(f'K3:K{F}', FormulaRule(formula=['$K3<>""'], **VERMELHO))
    cav.freeze_panes = 'C3'

    # Folguistas
    fol = wb.create_sheet('Folguistas')
    fol.append(['Folguista', 'Turno', 'Bloco', 'Caminhão 1', 'Dias', 'Caminhão 2', 'Dias', 'Caminhão 3', 'Dias', 'Total no mês'])
    larguras(fol, [30, 9, 8, 12, 7, 12, 7, 12, 7, 13])
    cabecalho(fol, range(1, 5))
    cabecalho(fol, [6, 8])
    cabecalho(fol, [5, 7, 9, 10], 'auto')
    r = 2
    for (b, t), nome in FOLGUISTAS.items():
        p = BLOCOS[b]
        fol.append([nome, t, b, p[0], None, p[1], None, p[2], None, None])
        for col, pc in ((5, 'D'), (7, 'F'), (9, 'H')):
            fol.cell(r, col).value = f"=COUNTIFS('Prod. Individual'!$C:$C,$A{r},'Prod. Individual'!$B:$B,{pc}{r})"
        fol.cell(r, 10).value = f"=COUNTIF('Prod. Individual'!$C:$C,$A{r})"
        r += 1
    corpo(fol, 2, r - 1, 1, 10, centro=True)
    for rr in range(2, r):
        for c in (5, 7, 9, 10):
            fol.cell(rr, c).fill = fill(TEMA['auto_claro'])

    # Resumo diário
    rs = wb.create_sheet('Resumo diário')
    rs.append(['Data', 'Cargas', 'Meta', '% cargas', 'Diferença', 'Notas', 'Horto', 'Peso líq. (t)', 'Média peso', 'Volume (m³)', 'Base vol.',
               '% volume', 'Impactos', 'Giro', 'Disponível', 'Manutenção'])
    larguras(rs, [11, 8, 7, 9, 10, 8, 20, 11, 10, 11, 9, 9, 10, 7, 10, 11])
    cabecalho(rs, [1, 2, 3, 6, 7, 8, 9, 10, 11, 13, 15, 16])
    cabecalho(rs, [4, 5, 12, 14], 'auto')
    viagens_dia = {}
    for l in controle:
        if l[3] != 'PÁTIO' and l[8]:
            viagens_dia[l[0]] = viagens_dia.get(l[0], 0) + 1
    import calendar
    dias = calendar.monthrange(*MES)[1]
    for dd in range(1, dias + 1):
        rr = dd + 1
        k = f'{MES[0]}-{MES[1]:02d}-{dd:02d}'
        c = viagens_dia.get(k)
        rs.append([dt.datetime(MES[0], MES[1], dd), c, 70, f'=IF(B{rr}="","",B{rr}/C{rr})', f'=IF(B{rr}="","",C{rr}-B{rr})', None,
                   'HORTO BOA VISTA' if c else None, round(c * 38.4, 2) if c else None, f'=IF(OR(B{rr}="",H{rr}=""),"",H{rr}/B{rr})',
                   round(c * 45.6, 2) if c else None, 2500, f'=IF(J{rr}="","",J{rr}/K{rr})', None,
                   f'=IF(OR(B{rr}="",O{rr}=""),"",B{rr}/O{rr})', 6 if c else None, 1 if k == '2027-01-05' else None])
    corpo(rs, 2, dias + 1, 1, 16, centro=True)
    for rr in range(2, dias + 2):
        rs.cell(rr, 1).number_format = 'dd/mm/yyyy'
        for c, f in ((4, '0%'), (12, '0%'), (9, '0.00'), (14, '0.00'), (8, '0.00'), (10, '0.00')):
            rs.cell(rr, c).number_format = f
        for c in (4, 5, 12, 14):
            rs.cell(rr, c).fill = fill(TEMA['auto_claro'])
    rs.freeze_panes = 'B2'

    # Escala (exemplo do formato lido pela Conferência do turno)
    esc = wb.create_sheet('Escala')
    dias = [dt.datetime(MES[0], MES[1], x) for x in range(1, 32)]
    esc.append(['PREFIXO', 'CIDADE', 'PLACA', 'HORÁRIO', 'TURNO', 'MOTORISTA'] + dias)
    def folga(p, t, x):
        i = CAVALOS.index(p)
        return (x.day + i) % 5 == 0 if t == 'DIA' else (x.day + i) % 7 == 0

    def hora(t, j):
        return f'{(7 if t == "DIA" else 19) + j // 2:02d}:{30 * (j % 2):02d}'

    for b, placas in BLOCOS.items():
        for j, p in enumerate(placas):
            for t in ('DIA', 'NOITE'):
                esc.append([100 + CAVALOS.index(p) if t == 'DIA' else None, 'CIDADE EXEMPLO', p if t == 'DIA' else None, hora(t, j), t,
                            FIXOS[p][0 if t == 'DIA' else 1]] + ['FOLGA' if folga(p, t, x) else 'X' for x in dias])
        for t in ('DIA', 'NOITE'):
            esc.append([None, 'CIDADE EXEMPLO', None, ' / '.join(hora(t, j) for j in range(len(placas))), 'FOLG.', FOLGUISTAS[(b, t)]]
                       + ['X' if any(folga(p, t, x) for p in placas) else 'FOLGA' for x in dias])
        esc.append([])
    cabecalho(esc, range(1, 6 + len(dias)))
    for c in range(7, 7 + len(dias)):
        esc.cell(1, c).number_format = 'dd/mm'
    larguras(esc, [9, 16, 11, 22, 8, 30] + [7] * len(dias))
    esc.freeze_panes = 'G2'

    # Listas
    ls = wb.create_sheet('Listas')
    cols = [('Motoristas (ativos)', TODOS), ('Placas (cavalos)', ['PÁTIO'] + CAVALOS + [RESERVA]), ('Origem (horto) / opções', ORIGENS),
            ('Ex-motoristas (só histórico)', EX)]
    for c, (t, vals) in enumerate(cols, 1):
        ls.cell(1, c).value = t
        for i, v in enumerate(vals, 2):
            ls.cell(i, c).value = v
    cabecalho(ls, range(1, 5))
    corpo(ls, 2, 300, 1, 4)
    larguras(ls, [32, 18, 28, 30])
    ls.freeze_panes = 'A2'

    # Log e Importação SGF
    lg = wb.create_sheet('Log')
    lg.append(['Data/hora', 'Aba', 'Célula', 'Valor anterior', 'Valor novo', 'Observação'])
    cabecalho(lg, range(1, 7), 'auto')
    larguras(lg, [18, 18, 10, 20, 20, 60])
    lg.freeze_panes = 'A2'
    wb.create_sheet('Importação SGF')

    cores = {'Instruções': TEMA['gerencia'], 'Controle de Tráfego': TEMA['digitar'], 'Prod. Individual': TEMA['gerencia']}
    for n in wb.sheetnames:
        wb[n].sheet_properties.tabColor = cores.get(n, TEMA['auto'])
    wb.active = 1
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    wb.save(SAIDA)
    print('gerado:', SAIDA, f'({len(controle)} lançamentos, {len(calc["individual"])} dias de motorista)')


if __name__ == '__main__':
    gerar()
