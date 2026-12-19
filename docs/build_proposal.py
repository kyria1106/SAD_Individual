# -*- coding: utf-8 -*-
"""產生《系統專案計畫提案書》DOCX、HTML 與 PDF。
用法：SAD_NAME=王小明 SAD_SID=112306000 SAD_DEPT=資管二 python3 docs/build_proposal.py
"""
import os
from PIL import Image
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, 'docs')
IMG = os.path.join(DOCS, 'img')
DIA = os.path.join(ROOT, 'diagrams', 'png')
SHOT = os.path.join(ROOT, 'screenshots')
OUT = os.path.join(DOCS, '系統專案計畫提案書_接力心RelayHeart.docx')

URL = 'https://kyria1106.github.io/SAD_Individual/'
QR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img', 'qr_prototype.png')
BODY_FONT, HEAD_FONT, LATIN = '新細明體', '微軟正黑體', 'Times New Roman'
RED = RGBColor(0xC8, 0x1E, 0x32)
INK = RGBColor(0x16, 0x21, 0x3E)


# ---------------------------------------------------------------- 組合截圖
def composites():
    os.makedirs(IMG, exist_ok=True)
    import segno
    segno.make(URL, error='m').save(QR, scale=12, border=2, dark='#16213e')
    phones = ['04_app_alert', '05_app_mission', '06_app_cpr', '07_app_report']
    H, gap = 1720, 70
    ims = []
    for n in phones:
        im = Image.open(os.path.join(SHOT, n + '.png')).convert('RGB')
        if im.height > H:
            im = im.crop((0, 0, im.width, H))
        canvas = Image.new('RGB', (im.width, H), (244, 245, 249))
        canvas.paste(im, (0, 0))
        ims.append(canvas)
    W = sum(i.width for i in ims) + gap * (len(ims) - 1)
    out = Image.new('RGB', (W, H), (255, 255, 255))
    x = 0
    for i in ims:
        out.paste(i, (x, 0)); x += i.width + gap
    out.save(os.path.join(IMG, 'phones.png'))
    im = Image.open(os.path.join(SHOT, '08_admin_dashboard.png')).convert('RGB')
    im.crop((0, 0, im.width, 1500)).save(os.path.join(IMG, 'dashboard.png'))
    im = Image.open(os.path.join(SHOT, '03_dispatch_live.png')).convert('RGB')
    im.save(os.path.join(IMG, 'dispatch.png'))


# ---------------------------------------------------------------- 經濟可行性
RATE = 0.05
ONE_TIME = [('系統開發人力（PM、SA、工程師 2、UI/UX、QA；6 人 × 6.5 月 × 8 萬）', 312),
            ('119 派遣系統介接（委外）', 80),
            ('資安檢測、隱私衝擊評估', 40),
            ('雲端環境建置與壓力測試', 20),
            ('首年志工招募與訓練（300 人）、派遣員訓練', 70)]
RECUR = [('雲端主機、推播與簡訊', 60),
         ('維運人力 1.5 人（含夜間待命）', 144),
         ('志工團體保險與複訓補助（500 人）', 50),
         ('新增 24 小時戶外 AED 2 台之攤提與維護', 20),
         ('宣導與招募', 20)]
SAVED = [1, 2, 3, 3, 3]      # ★ 每年因系統多救回人數
VALUE = 800                  # ★ 每位救回者社會價值（萬元）＝交通部推估 1,600 萬 × 50%


def npv_table(saved=SAVED, value=VALUE, rate=RATE):
    c0 = sum(v for _, v in ONE_TIME)
    cr = sum(v for _, v in RECUR)
    rows, cum, pvb, pvc = [], 0.0, 0.0, 0.0
    for y in range(0, 6):
        b = 0 if y == 0 else saved[y - 1] * value
        c = c0 if y == 0 else cr
        f = 1 / (1 + rate) ** y
        pvb += b * f; pvc += c * f
        cum += (b - c) * f
        rows.append((y, b, c, b - c, f, (b - c) * f, cum))
    return rows, pvb, pvc, cum


def breakeven(rows):
    for i in range(1, len(rows)):
        if rows[i][6] >= 0 > rows[i - 1][6]:
            return rows[i - 1][0] + (-rows[i - 1][6]) / rows[i][5]
    return None


# ---------------------------------------------------------------- docx 工具
def set_run_font(run, size=None, bold=None, color=None, font=None):
    f = font or BODY_FONT
    run.font.name = LATIN
    rpr = run._element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts'); rpr.insert(0, rf)
    rf.set(qn('w:eastAsia'), f)
    rf.set(qn('w:ascii'), LATIN); rf.set(qn('w:hAnsi'), LATIN)
    if size: run.font.size = Pt(size)
    if bold is not None: run.font.bold = bold
    if color is not None: run.font.color.rgb = color


def style_fonts(style, size, font=BODY_FONT, bold=None, color=None):
    style.font.name = LATIN
    style.font.size = Pt(size)
    if bold is not None: style.font.bold = bold
    if color is not None: style.font.color.rgb = color
    rpr = style.element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts'); rpr.insert(0, rf)
    for k in ('w:ascii', 'w:hAnsi'):
        rf.set(qn(k), LATIN)
    rf.set(qn('w:eastAsia'), font)
    for a in ('w:asciiTheme', 'w:hAnsiTheme', 'w:eastAsiaTheme'):
        if rf.get(qn(a)) is not None:
            del rf.attrib[qn(a)]


def shade(cell, hex_fill):
    tcPr = cell._element.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear'); shd.set(qn('w:color'), 'auto'); shd.set(qn('w:fill'), hex_fill)
    tcPr.append(shd)


def add_inline(par, text, size=None, color=None, font=None):
    """支援 **粗體** 標記。"""
    parts = text.split('**')
    for i, t in enumerate(parts):
        if not t: continue
        r = par.add_run(t)
        set_run_font(r, size=size, bold=(i % 2 == 1) or None, color=color, font=font)
    return par


class Doc:
    def __init__(self):
        self.d = Document()
        self.fig = 0
        self.tab = 0
        sec = self.d.sections[0]
        sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
        sec.top_margin = sec.bottom_margin = Cm(2.3)
        sec.left_margin = sec.right_margin = Cm(2.3)
        st = self.d.styles
        style_fonts(st['Normal'], 12)
        pf = st['Normal'].paragraph_format
        pf.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
        pf.space_after = Pt(0); pf.space_before = Pt(0)
        for lvl, size, before in ((1, 16, 12), (2, 13.5, 8), (3, 12, 4)):
            h = st['Heading %d' % lvl]
            style_fonts(h, size, HEAD_FONT, True, INK if lvl > 1 else RED)
            h.paragraph_format.space_before = Pt(before)
            h.paragraph_format.space_after = Pt(3)
            h.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
            h.paragraph_format.keep_with_next = True
        cap = st['Caption']
        style_fonts(cap, 12, BODY_FONT, False, RGBColor(0x44, 0x4B, 0x63))
        cap.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
        cap.paragraph_format.space_after = Pt(6)
        cap.paragraph_format.space_before = Pt(2)

    # ---- 文字
    def h(self, text, lvl=1):
        p = self.d.add_heading('', level=lvl)
        add_inline(p, text, font=HEAD_FONT)
        return p

    def p(self, text, indent=True, align=None, size=None, after=0, keep=False):
        par = self.d.add_paragraph()
        if indent: par.paragraph_format.first_line_indent = Pt(24)
        if align: par.alignment = align
        par.paragraph_format.space_after = Pt(after)
        if keep: par.paragraph_format.keep_with_next = True
        add_inline(par, text, size=size)
        return par

    def bullets(self, items, size=None):
        for it in items:
            par = self.d.add_paragraph()
            par.paragraph_format.left_indent = Pt(24)
            par.paragraph_format.first_line_indent = Pt(-12)
            add_inline(par, '• ' + it, size=size)

    def note(self, text):
        par = self.d.add_paragraph()
        par.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
        par.paragraph_format.space_after = Pt(4)
        add_inline(par, text, size=12, color=RGBColor(0x5A, 0x62, 0x7A))

    # ---- 圖表
    def _keep_lead(self, n=4):
        # 讓緊接在圖／表前的標題與說明段落與它同頁
        body = self.d.element.body
        el = body[-1] if len(body) else None
        for _ in range(n):
            if el is None or el.tag != qn('w:p'):
                break
            pPr = el.get_or_add_pPr()
            if pPr.find(qn('w:keepNext')) is None:
                pPr.append(OxmlElement('w:keepNext'))
            el = el.getprevious()
            if el is not None and el.tag == qn('w:sectPr'):
                break

    def figure(self, path, caption, width_cm=16.0, height_cm=None):
        self._keep_lead()
        par = self.d.add_paragraph()
        par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        par.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
        par.paragraph_format.keep_with_next = True
        par.paragraph_format.space_before = Pt(4)
        run = par.add_run()
        if height_cm:
            run.add_picture(path, height=Cm(height_cm))
        else:
            run.add_picture(path, width=Cm(width_cm))
        self.fig += 1
        c = self.d.add_paragraph(style='Caption')
        c.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_inline(c, '圖 %d　%s' % (self.fig, caption))
        return self.fig

    def table(self, header, rows, widths=None, caption=None, size=12, center_cols=()):
        self._keep_lead()
        size = 12   # 格式規定：全文 12 pt、1.5 倍行高
        if caption:
            self.tab += 1
            c = self.d.add_paragraph(style='Caption')
            c.alignment = WD_ALIGN_PARAGRAPH.CENTER
            c.paragraph_format.keep_with_next = True
            add_inline(c, '表 %d　%s' % (self.tab, caption))
        t = self.d.add_table(rows=1, cols=len(header))
        t.style = 'Table Grid'
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for i, hd in enumerate(header):
            cell = t.rows[0].cells[i]
            shade(cell, '16213E')
            cell.text = ''
            add_inline(cell.paragraphs[0], hd, size=size, color=RGBColor(255, 255, 255))
            cell.paragraphs[0].runs[0].font.bold = True
        for ri, r in enumerate(rows):
            cells = t.add_row().cells
            for i, v in enumerate(r):
                cells[i].text = ''
                add_inline(cells[i].paragraphs[0], str(v), size=size)
                if i in center_cols:
                    cells[i].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
                if ri % 2 == 1:
                    shade(cells[i], 'F4F5F9')
        for row in t.rows:
            # 表頭列重複
            for cell in row.cells:
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                for par in cell.paragraphs:
                    par.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
                    par.paragraph_format.first_line_indent = Pt(0)
                    par.paragraph_format.space_before = Pt(1)
                    par.paragraph_format.space_after = Pt(1)
        trPr = t.rows[0]._tr.get_or_add_trPr()
        th = OxmlElement('w:tblHeader'); th.set(qn('w:val'), 'true'); trPr.append(th)
        if widths:
            for row in t.rows:
                for i, w in enumerate(widths):
                    row.cells[i].width = Cm(w)
        sp = self.d.add_paragraph()
        sp.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
        sp.paragraph_format.space_after = Pt(2)
        return t

    def page_break(self):
        self.d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    def qr(self, size_cm, label=None):
        par = self.d.add_paragraph(); par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        par.paragraph_format.line_spacing_rule = WD_LINE_SPACING.SINGLE
        par.add_run().add_picture(QR, width=Cm(size_cm))
        if label:
            c = self.d.add_paragraph(style='Caption'); c.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_inline(c, label)

    def title(self, text, size, color):
        t = self.d.add_paragraph(); t.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(t.add_run(text), size, True, color, HEAD_FONT)

    def plain_head(self, text):
        set_run_font(self.d.add_paragraph().add_run(text), 16, True, RED, HEAD_FONT)

    def new_section(self):
        self.footer_page_numbers(self.d.add_section(WD_SECTION.NEW_PAGE))

    def ref(self, text):
        par = self.d.add_paragraph()
        par.paragraph_format.left_indent = Pt(24)
        par.paragraph_format.first_line_indent = Pt(-24)
        par.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
        par.paragraph_format.space_after = Pt(0)
        add_inline(par, text, size=12)

    def save(self, path):
        self.d.save(path)

    def toc(self):
        par = self.d.add_paragraph()
        run = par.add_run()
        f1 = OxmlElement('w:fldChar'); f1.set(qn('w:fldCharType'), 'begin')
        it = OxmlElement('w:instrText'); it.set(qn('xml:space'), 'preserve'); it.text = 'TOC \\o "1-2" \\h \\z \\u'
        f2 = OxmlElement('w:fldChar'); f2.set(qn('w:fldCharType'), 'separate')
        t = OxmlElement('w:t'); t.text = '（以 Word 開啟後按右鍵「更新功能變數」產生目錄）'
        f3 = OxmlElement('w:fldChar'); f3.set(qn('w:fldCharType'), 'end')
        for e in (f1, it, f2, t, f3):
            run._r.append(e)

    def footer_page_numbers(self, section):
        section.footer.is_linked_to_previous = False
        par = section.footer.paragraphs[0]
        par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = par.add_run()
        set_run_font(run, size=10)
        for typ, txt in (('begin', None), (None, 'PAGE'), ('end', None)):
            if typ:
                e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), typ)
            else:
                e = OxmlElement('w:instrText'); e.set(qn('xml:space'), 'preserve'); e.text = txt
            run._r.append(e)


# =====================================================================
def build(D, out):

    # ------------------------------------------------------------ 封面
    for _ in range(2):
        D.p('', indent=False)
    c = D.p('系統分析與設計　個人專案', indent=False, align=WD_ALIGN_PARAGRAPH.CENTER, size=17)
    D.p('系統專案計畫提案書', indent=False, align=WD_ALIGN_PARAGRAPH.CENTER, size=28)
    D.p('', indent=False)
    D.title('接力心 RelayHeart', 38, RED)
    D.title('到院前心跳停止（OHCA）志工協同派遣與 AED 即時可用性平台', 15, INK)
    for _ in range(2):
        D.p('', indent=False)
    D.qr(4.6)
    D.p(URL, indent=False, align=WD_ALIGN_PARAGRAPH.CENTER, size=15)
    for _ in range(2):
        D.p('', indent=False)
    blank = '＿＿＿＿＿＿＿＿＿＿'
    for line in ('系級：' + (os.environ.get('SAD_DEPT') or blank), '姓名：' + (os.environ.get('SAD_NAME') or blank),
                 '學號：' + (os.environ.get('SAD_SID') or blank)):
        D.p(line, indent=False, align=WD_ALIGN_PARAGRAPH.CENTER, size=20)

    # ------------------------------------------------------------ 摘要＋目錄
    D.new_section()
    D.plain_head('摘要')
    D.p('台灣每年約有 1.8 萬人發生到院前心跳停止（OHCA），整體存活率不到一成，到院前有人施行 CPR 的比例不到四成 [1]。'
        '每延遲一分鐘電擊，存活率約下降 7～10% [3]；但救護車平均需數分鐘才能抵達。全國雖已設置 1 萬餘台 AED [2]，'
        '許多設在學校、機關、診所內，**夜間與假日鎖在門後拿不到**。消防署已推出「急救先鋒」App 召喚附近民眾 [6]，'
        '但只解決了「找人」，沒有解決「找誰去拿哪一台 AED」。')
    D.p('本計畫提出「接力心 RelayHeart」：119 派遣救護車的同時，系統召喚 500 公尺內持證志工，並依「誰最快抵達」分派'
        '**CPR 施救、AED 取送、入口引導**三種角色；AED 只指派「此刻真的拿得到」的那一台（考慮開放時間、耗材效期、'
        '志工回報狀態），志工回報 AED 無法取用時自動改派。任務結束後提供心理關懷，並以覆蓋缺口分析建議新增 24 小時 AED 的位置。')
    D.p('本提案依課堂 Baseline Project Plan 架構 [13]完成需求分析（使用案例、DFD、活動圖）、資料庫設計（ERD、正規化）、'
        '介面與架構設計、六類可行性分析（含 NPV／ROI／損益平衡）、PERT/CPA 時程與測試導入計畫，並實作可操作的 Web Prototype '
        '（派遣台、志工 App、管理後台三端連動），通過 25 項自動化測試。', after=4)
    D.page_break()
    D.plain_head('目錄')
    D.toc()
    D.page_break()

    # ============================================================ 一、專案簡介
    D.h('一、專案簡介')
    D.h('1.1　問題陳述：黃金 4 分鐘裡缺的不是人，而是協調', 2)
    D.p('OHCA 的存活關鍵是「早期 CPR＋早期電擊」。依現有資料：')
    D.table(['指標', '數據', '來源'], [
        ['每年 OHCA 人數', '約 1.8 萬人（另有報導估 2.1～2.2 萬件）', '[1][4]'],
        ['發生率（2000–2012 全國研究）', '每十萬人 51.1 件', '[5]'],
        ['整體存活率', '不到 10%（報導亦有約 7% 之說）', '[1]'],
        ['到院前有實施 CPR 比例', '不到 40%', '[1]'],
        ['延遲電擊的影響', '每延遲 1 分鐘，存活率下降 7～10%', '[3]'],
        ['全國 AED 數量', '1 萬餘台，每十萬人 44.5 台；公共場所登錄 6,672 台', '[2]'],
    ], widths=[4.4, 9.0, 2.0], caption='台灣 OHCA 與 AED 現況', center_cols=(2,))
    D.p('AED 的「數量」並不少，問題在於**「可用性」與「協調」**：')
    D.bullets([
        '**拿不到**：AED 多設在學校、機關、診所、百貨等場所內，開放資料記錄了每週七天的開放時間 [8]，代表夜間與假日相當比例的 AED 實際上無法取用；電極貼片或電池過期也會讓 AED 失效。',
        '**沒人去拿**：現行召喚機制若讓所有志工都直奔現場，可能 5 個人都在壓胸，卻沒人去拿 AED；若人人都去拿 AED，又沒人先壓胸。',
        '**沒有回饋**：志工到了 AED 地點才發現鎖門，沒有機制即時改派；任務後的心理壓力也缺乏追蹤。',
    ])
    D.h('1.2　現行作法與標竿比較', 2)
    D.p('國內外已有「手機召喚志工」的系統，研究也支持其效果：丹麥 HeartRunner 研究召喚 1.8 公里內志工，'
        '志工先於救護車抵達時，旁觀者 CPR 的勝算比為 1.76、旁觀者電擊的勝算比為 3.73 [9]。表 2 比較本計畫與既有系統的差異。')
    D.table(['項目', '急救先鋒\n（台灣）', 'myResponder（新加坡）', 'PulsePoint（美國）', '本計畫 接力心'], [
        ['召喚範圍', '附近民眾', '400 公尺', '附近 CPR 志工', '500 m，不足 3 人時擴大到 1 km'],
        ['角色分工', '無', '無（App 標示 AED）', '無', '**CPR／AED 取送／入口引導**'],
        ['AED 可用性', '—', '標示位置', '標示位置', '**依開放時間＋耗材效期＋回報狀態篩選**'],
        ['AED 異常改派', '—', '—', '—', '**有，自動改派或改 CPR**'],
        ['任務後關懷', '—', '—', '—', '**身心評分觸發 24h 關懷**'],
        ['AED 設置建議', '—', '—', '—', '**覆蓋缺口分析＋建議點**'],
    ], widths=[2.4, 2.9, 3.0, 2.8, 4.5], caption='既有志工召喚系統比較', size=10)
    D.note('資料來源：急救先鋒 App 頁面 [6]（評分 2.6／5，96 則）、myResponder App 頁面 [7]、PulsePoint 官網 [10]。「—」表示公開資料未見此功能。')
    D.h('1.3　專案目標與範圍', 2)
    D.p('**系統設計目標**（以 Prototype 模擬驗證，見 5.3 節）：')
    D.bullets([
        '志工先於救護車抵達的案件比例 ≥ 60%；AED 先於救護車送達比例 ≥ 25%。',
        '召喚啟動至推播送達 ≤ 5 秒；志工接受召喚只需 1 次點擊。',
        '回報 AED 無法取用後 10 秒內完成改派；關懷任務 24 小時內聯繫完成率 ≥ 95%。',
    ])
    D.p('**範圍內**：志工資格管理、召喚與角色分派、AED 可用性判斷、任務導引與回報、關懷、成效與覆蓋分析的系統分析與設計，'
        '以及可操作的網頁 Prototype 與本計畫書。')
    D.p('**範圍外**：正式上線的系統與 App、與 119 派遣系統的實際串接、真實志工與案件資料、實際營運；'
        '119 受理與救護車派遣本身、醫療處置紀錄、AED 採購亦不在本系統範圍。')

    # ============================================================ 二、替代方案
    D.h('二、替代方案分析')
    D.p('依課堂「產生並選擇替代方案」的方法，提出低、中、高三個方案，以加權評分選擇：')
    D.table(['準則（權重）', 'A 加強宣導＋AED 地圖', 'B 只召喚最近志工', 'C 本計畫：角色協同＋AED 可用性'], [
        ['縮短首次電擊時間（30%）', '1', '3', '5'],
        ['縮短首次 CPR 時間（20%）', '2', '4', '5'],
        ['建置成本（15%，越低越高分）', '5', '4', '3'],
        ['技術風險（15%，越低越高分）', '5', '4', '3'],
        ['志工負擔與安全（10%）', '3', '2', '5'],
        ['可擴充性（10%）', '2', '3', '4'],
        ['**加權總分**', '**2.70**', '**3.40**', '**4.30**'],
    ], widths=[5.2, 3.4, 3.2, 4.0], caption='替代方案加權評分（1～5 分）', center_cols=(1, 2, 3))
    D.p('方案 A 成本最低，但無法改變「沒人去拿 AED」的根本問題；方案 B 等同現行召喚模式，志工容易集中在現場、AED 無人取送；'
        '方案 C 多了角色與 AED 可用性的運算，成本與風險略高，但直接打中問題核心，故選擇**方案 C**。')

    # ============================================================ 三、需求分析
    D.h('三、系統需求分析')
    D.h('3.1　利害關係人與需求蒐集', 2)
    D.table(['利害關係人', '主要需求', '蒐集方法（規劃）'], [
        ['119 派遣員', '不增加受理負擔；一眼看到誰在路上、AED 何時到', '觀察勤務流程、訪談'],
        ['志工', '清楚知道自己該做什麼；安全、隱私；任務後有人關心', '問卷（目標 200 份）、焦點團體'],
        ['消防局救護科（管理員）', '資格審核、成效報表、AED 設置決策依據', 'JAD 工作坊'],
        ['AED 設置場所', '設備狀態回報、被使用後補充耗材', '訪談、文件分析（管理辦法 [12]）'],
    ], widths=[3.4, 8.0, 4.4], caption='利害關係人分析')
    D.h('3.2　功能需求與非功能需求', 2)
    D.table(['編號', '功能需求', '使用者'], [
        ['FR-01', '志工申請、上傳 CPR＋AED 證書，管理員審核', '志工、管理員'],
        ['FR-02', '志工切換上線；只在上線時分享位置', '志工'],
        ['FR-03', '計算街道步行路徑與預估抵達時間', '系統'],
        ['FR-04', '派遣員確認三項啟動條件後啟動召喚', '派遣員'],
        ['FR-05', '篩選範圍內合格志工並推播（不含詳細地址）', '系統'],
        ['FR-06', '接受人數不足時自動擴大召喚範圍', '系統'],
        ['FR-07', '志工接受／婉拒；接受後才顯示地址與任務', '志工'],
        ['FR-08', '派遣員即時監看志工、AED、救護車動態；可取消案件', '派遣員'],
        ['FR-09', '救護車到場後結案並計算成效指標', '系統'],
        ['FR-10', '依抵達時間分派 CPR／AED 取送／入口引導', '系統'],
        ['FR-11', '回報 AED 無法取用，自動改派', '志工、系統'],
        ['FR-12', 'AED 覆蓋缺口分析（依星期、時段、半徑）與建議設置點', '管理員'],
        ['FR-13', '任務回報；依身心狀況建立關懷任務並安排休息', '志工、管理員'],
        ['FR-14', 'AED 狀態維護、證照到期提醒、操作稽核紀錄', '管理員'],
    ], widths=[1.6, 10.6, 3.4], caption='功能需求', center_cols=(0,))
    D.table(['類別', '非功能需求（可驗證）'], [
        ['效能', '啟動召喚至推播送達 ≤ 5 秒；角色計算 ≤ 1 秒；同時 1,000 名上線志工'],
        ['可用性', '雙可用區部署，月可用率 ≥ 99.9%；故障時派遣員仍可用電話指導 CPR（系統是「加值」不是「取代」）'],
        ['隱私', '召喚通知只顯示距離與場所類型，接受後才顯示地址；位置紀錄 24 小時刪除；個資欄位加密'],
        ['安全', '全程 TLS；角色權限控管；所有操作寫入不可刪除的稽核日誌'],
        ['易用性', '接受召喚 1 次點擊；主要按鈕 ≥ 48 px；高對比配色，戴手套或慌亂時也能操作'],
    ], widths=[2.2, 13.4], caption='非功能需求')
    D.h('3.3　商業規則', 2)
    D.p('商業規則是本系統的核心。所有規則都寫在 Prototype 的 core.js 並由自動化測試驗證（見第八章）。', after=2)
    D.table(['編號', '規則'], [
        ['BR-01', '派遣員確認「無意識、無正常呼吸、現場安全」三項才可召喚志工'],
        ['BR-02', '先召喚 500 m 內志工；60 秒內接受不足 3 人時擴大到 1 km（只擴大一次）'],
        ['BR-03', '每案最多召喚 20 人，依距離由近到遠'],
        ['BR-04', '召喚 90 秒未回應視為逾時'],
        ['BR-05', '角色名額：CPR 2 人、AED 取送 1 人、入口引導 1 人，其餘致謝釋放'],
        ['BR-06', 'AED 必須能比救護車早 30 秒以上送達才指派；第一位接受者若繞路取 AED 會多花 90 秒以上，改為先 CPR'],
        ['BR-07', 'AED 可用＝在開放時間內、貼片與電池未過期、狀態正常'],
        ['BR-08', '證照過期不可召喚；30 天內到期發提醒'],
        ['BR-09', '志工回報 AED 無法取用 → 標記異常、通知管理員、改派下一台；沒有可及時送達者改為 CPR'],
        ['BR-10', 'AED 使用後列入補充耗材待辦'],
        ['BR-11', '身心狀況 ≤ 2 分或主動申請 → 建立關懷任務；志工可選擇任務後休息（預設 24 小時）期間不召喚'],
        ['BR-12', '成效指標：志工／AED 先於救護車抵達比例、平均提前時間、接受率'],
    ], widths=[1.6, 14.0], caption='商業規則', center_cols=(0,))
    D.h('3.4　使用案例', 2)
    D.figure(os.path.join(DIA, '02_使用案例圖.png'), '使用案例圖（灰色為 include／extend 子案例）', 13.5)
    D.table(['項目', '內容'], [
        ['使用案例', 'UC-09 回應召喚（含 UC-10 角色分派）'],
        ['主要參與者', '志工'],
        ['前置條件', '志工已通過資格審核、已上線、不在休息或任務中，且收到召喚通知'],
        ['觸發事件', '志工按下「我可以前往」'],
        ['主要流程', '1. 系統檢查是否仍在 90 秒回應時限內且救護車未到。2. 篩選此刻可用 AED（BR-07）。'
                    '3. 計算「直接前往」與「繞路取 AED」的抵達時間。4. 依 BR-05、BR-06 決定角色。'
                    '5. 顯示地址、角色、路徑與預估抵達時間。6. 派遣台同步更新。'],
        ['替代流程', '1a. 已逾時或救護車已到 → 致謝並釋放。4a. 名額已滿 → 致謝並釋放。'
                    '5a. 志工到 AED 地點發現無法取用 → 執行 UC-12（改派）。'],
        ['後置條件', '召喚紀錄更新角色與預估抵達；派遣員看到最新動態'],
        ['相關規則', 'BR-04～BR-07、BR-09'],
    ], widths=[2.6, 13.0], caption='使用案例描述：回應召喚', size=10.5)
    D.h('3.5　資料流程圖（DFD）', 2)
    D.p('環境圖界定系統與六個外部實體的邊界；Level-0 分解為六個處理程序、五個資料儲存；Level-1 再將核心的「3.0 角色分派與任務導引」展開，並做平衡檢查。')
    D.figure(os.path.join(DIA, '03_DFD_環境圖.png'), 'DFD 環境圖（Context Diagram）', 14.0)
    D.figure(os.path.join(DIA, '04_DFD_Level0.png'), 'DFD Level-0', 16.4)
    D.figure(os.path.join(DIA, '05_DFD_Level1_角色分派.png'), 'DFD Level-1：3.0 角色分派與任務導引', 16.4)
    D.h('3.6　活動圖', 2)
    D.p('以泳道活動圖描述三個關鍵流程：受理與召喚（含擴大範圍）、角色分派與任務執行（含 AED 異常改派與關懷）、志工資格與證照效期管理。')
    D.figure(os.path.join(DIA, '06_AD-01_受理與志工召喚.png'), 'AD-01 受理與志工召喚', height_cm=15.5)
    D.figure(os.path.join(DIA, '07_AD-02_角色分派與任務執行.png'), 'AD-02 角色分派與任務執行', height_cm=17.0)
    D.figure(os.path.join(DIA, '08_AD-03_志工資格與證照效期.png'), 'AD-03 志工資格與證照效期', height_cm=12.0)

    # ============================================================ 四、系統設計
    D.h('四、系統設計')
    D.h('4.1　資料庫設計：ERD 與正規化', 2)
    D.p('概念資料模型共 13 個實體。INVITATION 是 INCIDENT 與 VOLUNTEER 多對多關係的關聯實體，記錄每位志工在每個案件的回應、角色與抵達時間；'
        'AED 與設置場所（AED_SITE）、開放時間（OPENING_HOURS，以星期為鍵）分開，使「此刻是否可取用」可直接以查詢判斷。')
    D.figure(os.path.join(DIA, '09_ERD.png'), '實體關係圖（ERD，鴉爪符號）', 16.4)
    D.p('以派遣員紙本「召喚紀錄表」為例說明正規化：一張表記錄一個案件，下方列出多位志工及其取用的 AED。', after=2)
    D.table(['階段', '關聯綱要（底線＝主鍵）', '處理的問題'], [
        ['0NF', '召喚紀錄（案件編號, 時間, 地址, 派遣員編號, 派遣員姓名, {志工編號, 志工姓名, 電話, 距離, 回應, 角色, AED 編號, AED 地點}）', '重複群組'],
        ['1NF', '案件志工（**案件編號, 志工編號**, 時間, 地址, 派遣員編號, 派遣員姓名, 志工姓名, 電話, 距離, 回應, 角色, AED 編號, AED 地點）', '拆除重複群組，複合主鍵'],
        ['2NF', 'INCIDENT（**案件編號**, 時間, 地址, 派遣員編號, 派遣員姓名）；VOLUNTEER（**志工編號**, 姓名, 電話）；'
                'INVITATION（**案件編號, 志工編號**, 距離, 回應, 角色, AED 編號, AED 地點）', '消除部分相依'],
        ['3NF', 'STAFF（**派遣員編號**, 姓名）；AED（**AED 編號**, 場所編號…）；INCIDENT 與 INVITATION 只保留外鍵', '消除遞移相依'],
    ], widths=[1.4, 10.6, 3.6], caption='正規化過程', size=10)
    D.p('資料字典節錄（INVITATION，召喚紀錄）：', indent=False, after=2)
    D.table(['欄位', '型態', '說明', '限制'], [
        ['incident_id', 'CHAR(12)', '案件編號（PK、FK）', '參照 INCIDENT'],
        ['volunteer_id', 'CHAR(8)', '志工編號（PK、FK）', '參照 VOLUNTEER'],
        ['invited_at', 'TIMESTAMP', '推播召喚時間', '必填'],
        ['distance_m', 'INTEGER', '召喚時與現場的街道距離（公尺）', '0～1000（BR-02）'],
        ['response', 'ENUM', '回應：pending／accepted／declined／timeout', '90 秒未回應轉 timeout（BR-04）'],
        ['role', 'ENUM', '角色：CPR／AED／GUIDE／RELEASED', '名額依 BR-05'],
        ['aed_id', 'CHAR(4)', '指派取用的 AED（FK）', '僅 role＝AED 時必填'],
        ['arrive_at', 'TIMESTAMP', '預估／實際抵達現場時間', '用於成效指標（BR-12）'],
    ], widths=[2.8, 3.1, 5.7, 4.0], caption='資料字典節錄', size=10)
    D.h('4.2　介面與表單設計', 2)
    D.p('三個介面依使用情境設計：派遣台是「高壓、多工」，志工 App 是「慌亂、單手」，管理後台是「分析、決策」。設計時對照課堂的表單與對話設計原則：')
    D.table(['課堂原則', '本系統的設計'], [
        ['有意義的標題與資訊順序', '召喚卡片先顯示「距離＋場所類型＋你可能的角色」，地址等接受後才出現'],
        ['適度使用強調（highlighting）', '只用紅色標示需要立即行動的元素（接受按鈕、AED 異常），避免全頁皆紅'],
        ['一致性', '三端使用同一套角色色彩：CPR 紅、AED 綠、引導藍；同一地圖圖示'],
        ['回饋與結束（feedback / closure）', '每個操作都有 Toast 回饋；任務結束有回報完成與 1925 安心專線提示'],
        ['錯誤預防與復原', '啟動召喚前須勾選三項條件（BR-01）；取消案件需二次確認並通知志工'],
        ['減少記憶負擔', 'CPR 畫面內建每分鐘 110 下節拍器與 2 分鐘換手提醒'],
    ], widths=[4.6, 11.0], caption='介面設計原則對照')
    D.h('4.3　系統架構與資訊安全', 2)
    D.p('採三層式主從架構（client/server）部署於雲端 PaaS：展示層為志工 App 與兩個 Web 端；應用層拆成五個服務並由即時事件匯流推送動態；'
        '資料層以 PostgreSQL＋PostGIS 處理距離查詢、Redis 存放上線志工位置。外部系統一律經「整合介接層」存取，'
        '當 119 CAD 或推播服務異常時可重試與降級，避免影響核心派遣。')
    D.figure(os.path.join(DIA, '01_系統架構圖.png'), '系統架構圖', 16.4)
    D.p('資安與隱私設計對應課堂的網路安全觀念：傳輸以 TLS 1.3 加密、個資欄位 AES-256 加密、依角色控管權限、所有操作寫入稽核日誌；'
        '並採「個資最小化」：召喚階段不揭露地址，位置資料只在上線時蒐集且 24 小時自動刪除，符合個資法目的限制原則。'
        '各角色對資料的存取權限如下（C 新增、R 讀取、U 修改、D 刪除）：')
    D.table(['資料', '派遣員', '志工', '管理員', '系統'], [
        ['INCIDENT 案件', 'C R U（取消）', 'R（接受後）', 'R', 'U（結案）'],
        ['INVITATION 召喚', 'R', 'R U（本人回應）', 'R', 'C U'],
        ['VOLUNTEER／CERTIFICATE', 'R（姓名、角色）', 'C R U（本人）', 'R U（審核）', 'R'],
        ['LOCATION_PING 位置', '—', 'C（上線時）', '—', 'R D（24h）'],
        ['AED／AED_ISSUE', 'R', 'R、C（異常回報）', 'C R U D', 'R U'],
        ['MISSION_REPORT／CARE_TASK', '—', 'C R（本人）', 'R U', 'C'],
        ['AUDIT_LOG 稽核', '—', '—', 'R', 'C（不可修改刪除）'],
    ], widths=[4.4, 2.8, 3.0, 2.6, 2.8], caption='角色權限（CRUD）矩陣', size=10, center_cols=(1, 2, 3, 4))

    # ============================================================ 五、Prototype
    D.h('五、系統原型實作')
    D.h('5.1　Prototype 網址與技術', 2)
    D.p('**線上展示：' + URL + '**（可掃描下方 QR code 以手機開啟）', indent=False)
    D.qr(3.0, '系統 Prototype QR code')
    D.p('Prototype 以 HTML、CSS、JavaScript 撰寫，部署於 GitHub Pages，免安裝即可操作。三個介面以瀏覽器 localStorage 共用資料，'
        '在兩個分頁分別開啟派遣台與志工 App 即可看到即時連動。核心規則與派遣模擬引擎集中在 core.js，不依賴畫面，方便測試。')
    D.table(['介面', '主要功能'], [
        ['119 派遣台（dispatch.html）', '新案件表單（BR-01 檢核）、地圖即時顯示志工路徑與救護車、志工角色與預估抵達、事件時間軸、取消案件'],
        ['志工 App（app.html）', '召喚卡片、接受／婉拒、角色任務導引地圖、回報 AED 無法取用、CPR 節拍器、任務回報與關懷、通知、紀錄、證照'],
        ['計畫管理後台（admin.html）', '成效儀表板、案件紀錄、志工審核、AED 管理、覆蓋缺口分析、關懷、派遣參數、稽核紀錄'],
        ['自動化測試（tests/）', '25 個單元與整合測試，對應商業規則'],
    ], widths=[4.6, 11.0], caption='Prototype 功能', size=10.5)
    D.figure(os.path.join(IMG, 'dispatch.png'), '119 派遣台：志工以紅（CPR）、綠（AED）、藍（引導）路徑前往，右側為角色與預估抵達', 15.5)
    D.figure(os.path.join(IMG, 'phones.png'), '志工 App：召喚通知 → AED 取送任務導引 → CPR 節拍器 → 任務回報', 16.0)
    D.figure(os.path.join(IMG, 'dashboard.png'), '管理後台：成效儀表板（資料為模擬）', 15.0)
    D.figure(os.path.join(SHOT, '09_admin_coverage.png'), 'AED 覆蓋缺口分析：週三凌晨 3:30 覆蓋率僅 32%，系統建議新增 24 小時 AED 的位置', 15.0)
    D.p('各介面右下角的「展示控制台」可加速或暫停模擬時間、切換白天／晚間／深夜、一鍵載入情境，方便評分者重現。'
        '地圖為虛構「示範區」，志工、AED、案件皆為模擬資料；救護車抵達時間以出勤準備 90 秒＋時速約 14 公里＋住宅加 60 秒估算。', after=2)
    D.note('聲明：本 Prototype 為課堂作品，非官方系統，未連接真實 119 派遣系統。')
    D.h('5.2　需求追溯矩陣', 2)
    D.p('為確認 Prototype 確實實作了分析階段的需求，建立需求→介面→測試的追溯矩陣：', after=2)
    D.table(['需求', '實作位置（介面／畫面）', '驗證'], [
        ['FR-01、FR-14', '管理後台「志工管理」「AED 管理」「稽核紀錄」；App「我的證照」', 'TC-05、TC-06、TC-04'],
        ['FR-02、FR-05、FR-07', 'App 首頁上線開關、召喚卡片（不含地址）', 'TC-06、TC-09、TC-23'],
        ['FR-03', '派遣台與 App 地圖路徑、預估抵達', 'TC-07、TC-08'],
        ['FR-04、FR-06', '派遣台新案件表單（三項勾選）、自動擴大', 'TC-01、TC-11、TC-12'],
        ['FR-08、FR-09', '派遣台動態面板、時間軸、取消案件；自動結案', 'TC-21、TC-22'],
        ['FR-10、FR-11', 'App 任務頁（角色導引、AED 無法取用按鈕）', 'TC-14～TC-20'],
        ['FR-12', '管理後台「AED 覆蓋缺口」（星期、時段、半徑、建議點）', 'TC-25'],
        ['FR-13', 'App 任務回報表單；管理後台「志工關懷」', 'TC-24'],
    ], widths=[3.6, 8.4, 3.6], caption='需求追溯矩陣', size=10)
    D.h('5.3　模擬成效', 2)
    D.p('Prototype 內建 30 件以固定亂數種子產生的歷史模擬案件，可重現下列指標（**皆為模擬資料，僅用來展示成效指標的計算方式，非實證結果**）：', after=2)
    D.table(['指標（BR-12）', '模擬結果', '1.3 節目標'], [
        ['志工接受召喚比例', '54.0%', '—'],
        ['志工先於救護車抵達的案件比例', '83.3%', '≥ 60%'],
        ['AED 先於救護車送達的案件比例', '26.7%', '≥ 25%'],
        ['志工平均比救護車提早', '250 秒', '—'],
        ['第一位志工平均抵達時間／救護車平均抵達時間', '222 秒／402 秒', '—'],
        ['角色分布（人次）', 'CPR 58、AED 8、引導 24、釋放 38', '—'],
    ], widths=[7.0, 5.0, 3.6], caption='模擬成效指標（30 件模擬案件）', size=10, center_cols=(1, 2))
    D.p('AED 取送人次偏少，原因正是 BR-06：多數情況下志工去拿 AED 無法比救護車早 30 秒送達，系統便不指派、改讓志工先 CPR。'
        '這說明「AED 放在哪裡」才是限制因素，也是 FR-12 覆蓋缺口分析存在的理由。')

    # ============================================================ 六、可行性分析
    D.h('六、可行性分析')
    D.h('6.1　經濟可行性', 2)
    D.p('以「一個人口約 50 萬的試辦區」估算（依發生率每十萬人 51.1 件 [5]，每年約 255 件 OHCA）。效益以「多救回的人數 × 每人社會價值」計算；'
        '每人社會價值採交通部推估之交通事故每一死亡社會成本約 1,600 萬元 [11]，再**保守打五折為 800 萬元**。標示 ★ 者為假設。')
    c0 = sum(v for _, v in ONE_TIME); cr = sum(v for _, v in RECUR)
    rows = [[n, '%d' % v] for n, v in ONE_TIME] + [['**一次性成本合計**', '**%d**' % c0]]
    rows += [[n, '%d' % v] for n, v in RECUR] + [['**每年經常性成本合計**', '**%d**' % cr]]
    D.table(['成本項目', '萬元'], rows, widths=[12.6, 3.0], caption='成本估算（★ 依市場行情假設）', size=10, center_cols=(1,))
    rows_npv, pvb, pvc, npv = npv_table()
    be = breakeven(rows_npv)
    D.table(['年度', '效益', '成本', '淨現金流', '折現係數 (5%)', '現值', '累計現值'],
            [[str(r[0]), '%d' % r[1], '%d' % r[2], '%d' % r[3], '%.3f' % r[4], '%.0f' % r[5], '%.0f' % r[6]] for r in rows_npv],
            widths=[1.4, 2.0, 2.0, 2.4, 2.8, 2.4, 2.6], caption='五年 NPV 分析（萬元；★ 第 1～5 年每年多救回 1、2、3、3、3 人）', size=10,
            center_cols=(0, 1, 2, 3, 4, 5, 6))
    roi = (pvb - pvc) / pvc
    D.p('五年 **NPV ≈ %s 萬元、ROI ≈ %.0f%%**，約在第 **%.1f 年**達到損益平衡。效益高度依賴假設，因此做敏感度分析：'
        % ('{:,.0f}'.format(npv), roi * 100, be))
    sens = []
    for s in (0.5, 1, 3):
        row = ['每年多救回 %g 人' % s]
        for v in (400, 800, 1600):
            _, _, _, n = npv_table([s] * 5, v)
            row.append('{:,.0f}'.format(n))
        sens.append(row)
    D.table(['情境（五年皆同）', '每人價值 400 萬', '800 萬', '1,600 萬'], sens, widths=[4.8, 3.6, 3.6, 3.6],
            caption='敏感度分析：五年 NPV（萬元）', size=10, center_cols=(1, 2, 3))
    D.p('每年只要多救回約 %.2f 人（以每人 800 萬計）即可負擔經常性成本；每年多救回 1 人、每人以 800 萬計時，五年 NPV 為正。'
        '只有在效益很保守時（每年 0.5 人且每人 ≤ 800 萬，或每年 1 人且每人 400 萬）NPV 才略為負。此外還有無法量化的效益：降低倖存者腦損傷與長照負擔、提升 AED 管理品質、累積志工社群。'
        % (cr / VALUE))
    D.h('6.2　其他可行性', 2)
    D.table(['類型', '評估', '結論'], [
        ['技術', 'GIS 距離查詢、推播、雲端皆為成熟技術；Prototype 已驗證角色分派與改派演算法。最大風險為 119 CAD 介接，以介接層與降級設計因應', '可行'],
        ['營運', '派遣員只多一個勾選與按鈕；志工以既有 CPR 證照者招募；管理工作併入救護科 AED 業務', '可行'],
        ['時程', 'CPA 估算 10.7 週：2026/10/1 開始、12/14 完成，距 12/18 繳交仍有 4 天緩衝；非關鍵工作有 0.5～5 週寬裕', '可行'],
        ['法律與合約', '緊急醫療救護法第 14 條之 2「救人不受罰」[12] 保障善意施救；需完成個資隱私衝擊評估、志工同意書與保險', '需配套'],
        ['政治', '與消防署「急救先鋒」定位重疊，提案以「功能加值、可介接」而非取代，降低組織阻力', '需溝通'],
    ], widths=[1.6, 12.0, 2.0], caption='技術、營運、時程、法律與合約、政治可行性', center_cols=(0, 2))

    # ============================================================ 七、專案管理
    D.h('七、專案管理')
    D.h('7.1　工作分解與 PERT／CPA', 2)
    D.p('本專案的工作範圍為完成系統分析、設計、可操作 Prototype 與本計畫書（不含正式上線），期間為 2026/10/1 至 12/18。'
        '各工作以三點估計（樂觀 O、最可能 R、悲觀 P）計算預期工期，再以 CPA 找出關鍵路徑：', after=2)
    import importlib.util
    spec = importlib.util.spec_from_file_location('bd', os.path.join(ROOT, 'diagrams', 'build_diagrams.py'))
    bd = importlib.util.module_from_spec(spec); spec.loader.exec_module(bd)
    et, es, ef, ls, lf, slack, total = bd.cpa()
    D.table(['代號', '工作', '前置', 'O', 'R', 'P', 'ET', 'Slack'],
            [[t[0], t[1], t[2] or '—', t[3], t[4], t[5], '%.2f' % et[t[0]], '%.2f' % slack[t[0]]] for t in bd.TASKS],
            widths=[1.2, 6.8, 1.4, 1.0, 1.0, 1.0, 1.6, 1.6], caption='工作項目與三點估計（週）', size=10,
            center_cols=(0, 2, 3, 4, 5, 6, 7))
    D.figure(os.path.join(DIA, '11_CPA網路圖.png'), 'CPA 網路圖（紅色為關鍵路徑 A→B→D→E→G→H→K）', 16.4)
    D.figure(os.path.join(DIA, '10_甘特圖.png'), '甘特圖（2026/10/1～12/18）', 16.4)
    D.h('7.2　組織、溝通與風險管理', 2)
    D.p('本專案為個人專題，由本人同時擔任專案經理與系統分析師，每週依甘特圖檢查進度，並在四個里程碑自我檢核：'
        '需求確認（10/15）、分析與設計完成（11/6）、Prototype 與測試完成（12/4）、計畫書定稿（12/14）。主要風險如下：')
    D.table(['風險', '機率', '影響', '因應'], [
        ['範疇蔓延（功能越做越多）', '中', '高', '依 1.3 節明訂範圍內／外，新想法列入未來擴充，不納入本期'],
        ['Prototype 開發延誤', '中', '高', 'G 位於關鍵路徑：先完成召喚、分派、改派核心流程，次要畫面後補；保留 4 天緩衝'],
        ['資料來源不足或不可信', '中', '中', '優先採用政府公開資料與同儕審查文獻；推估值以 ★ 標示並做敏感度分析'],
        ['與其他課程時程衝突', '高', '中', '利用非關鍵工作（C、I、J）的寬裕時間彈性調整'],
        ['圖表、規則與程式不一致', '中', '中', '商業規則集中於 core.js 並以自動化測試驗證；以追溯矩陣逐項核對'],
    ], widths=[4.0, 1.2, 1.2, 9.2], caption='風險管理', size=10.5, center_cols=(1, 2))

    # ============================================================ 八、測試計畫
    D.h('八、測試計畫')
    D.h('8.1　已完成：自動化單元與整合測試', 2)
    D.p('Prototype 附 25 個自動化測試（' + URL + 'tests/），每個測試對應一條商業規則或需求，目前 **25／25 全數通過**：')
    D.table(['編號', '層級', '對應', '測試重點'], [
        ['TC-01', '單元', 'BR-01', '三項啟動條件皆確認才可召喚'],
        ['TC-02～04', '單元', 'BR-07', 'AED 開放時間（含跨夜）、耗材效期與狀態'],
        ['TC-05～06', '單元', 'BR-08', '證照效期提醒；可否被召喚（資格、上線、休息、任務中）'],
        ['TC-07～08', '單元', 'FR-03', '街道路徑、移動時間、救護車預估抵達'],
        ['TC-09～13', '整合', 'BR-02～04', '只召喚範圍內合格者、20 人上限、擴大到 1 km、90 秒逾時'],
        ['TC-14～18', '整合', 'BR-05～07', '順路取 AED、繞路太遠先 CPR、角色名額、深夜只派 24h AED、無法提早 30 秒不指派'],
        ['TC-19～20', '整合', 'BR-09', 'AED 無法取用 → 改派下一台；無替代 → 改為 CPR'],
        ['TC-21～22', '整合', 'FR-08～09', '救護車到場 5 分鐘後結案並計算成效；取消案件通知志工'],
        ['TC-23', '整合', '隱私', '召喚通知不含詳細地址'],
        ['TC-24', '整合', 'BR-11', '任務回報觸發關懷與休息'],
        ['TC-25', '整合', 'FR-12', '深夜 AED 覆蓋率（32%）低於白天（62%）；模擬可重現'],
    ], widths=[2.0, 1.4, 2.2, 10.0], caption='自動化測試摘要', size=10, center_cols=(0, 1, 2))
    D.h('8.2　尚待執行的測試', 2)
    D.table(['測試', '方式', '通過標準'], [
        ['走查（walkthrough）', '與派遣員、救護科逐條走查 BR 與活動圖', '規則無遺漏，簽核規格'],
        ['Alpha 測試（使用者驗收）', '派遣員與志工代表以 200 件模擬案件操作 Prototype', '角色分派結果與人工判斷一致率 ≥ 95%'],
        ['Beta 測試（使用者驗收）', '試辦區 50 名志工以真實環境參與無預警演練', '平均接受時間 ≤ 30 秒；誤派為 0'],
        ['可用性測試', '10 名志工完成接受、導引、回報任務', 'SUS ≥ 70；接受召喚 ≤ 10 秒'],
        ['負載與資安測試', '模擬 1,000 名上線志工；第三方滲透測試', '推播 ≤ 5 秒；無高風險弱點'],
        ['驗收測試', '救護科依需求逐項驗收', '所有 FR／NFR 通過'],
    ], widths=[3.6, 7.0, 5.0], caption='後續測試計畫（未來導入時執行）', size=10.5)

    # ============================================================ 九、導入與維護
    D.h('九、系統導入與維護')
    D.p('本專案不含正式上線；本章為未來若與消防單位合作導入時的建議規劃。')
    D.h('9.1　安裝策略、訓練與文件', 2)
    D.p('採**單點安裝（single-location）試辦，再以分階段安裝（phased）擴大**：先在一個消防大隊轄區上線 6 個月，因系統是在既有 119 流程上「加值」，'
        '派遣員仍照常電話指導 CPR，等同與現行作業**平行運作**，風險低；成效達標後依行政區分階段擴大到全市，最後提供 API 與「急救先鋒」介接。')
    D.table(['對象', '訓練內容', '文件'], [
        ['派遣員', '2 小時操作訓練＋情境演練（啟動、監看、取消）', '使用者文件：一頁式操作卡'],
        ['志工', '30 分鐘線上課程（角色說明、隱私、安全）；每年一次演練', '使用者文件：快速上手指南、常見問題、教學影片'],
        ['管理員', '半天：審核、AED 管理、報表與覆蓋分析', '使用者文件：管理手冊'],
        ['維運人員', '架構、部署、監控與事故處理', '系統文件：ERD、資料字典、API 規格、維運手冊'],
    ], widths=[2.4, 8.2, 5.0], caption='訓練與文件規劃', size=10.5)
    D.p('使用者支援：上班時間由救護科處理志工問題；系統異常設 24 小時待命工程師，並在派遣台顯示系統狀態。')
    D.h('9.2　維護計畫', 2)
    D.table(['維護類型', '本系統的例子'], [
        ['更正性維護（corrective）', '修正推播失敗、路徑計算錯誤等缺陷'],
        ['適應性維護（adaptive）', '配合 119 CAD 改版、手機作業系統更新、法規修訂調整'],
        ['完善性維護（perfective）', '依成效數據調整召喚半徑與名額；加入室內 AED 樓層導引'],
        ['預防性維護（preventive）', '定期更新 AED 開放時間資料、壓力測試、資安修補'],
    ], widths=[4.0, 11.6], caption='維護類型', size=10.5)
    D.p('以**平均故障間隔（MTBF）≥ 720 小時**、平均修復時間 ≤ 30 分鐘作為品質指標；並每季檢視 BR-12 成效指標，'
        '作為調整派遣參數（管理後台可直接修改，並留下稽核紀錄）的依據。')

    # ============================================================ 十、結論
    D.h('十、結論')
    D.p('台灣不缺 AED，也不缺願意救人的人；缺的是在黃金 4 分鐘內，把「對的人」派去做「對的事」，並且只派他去拿「真的拿得到」的 AED。'
        '接力心以角色協同、AED 即時可用性與任務後關懷三個設計，補足現行召喚機制的空白，並以覆蓋缺口分析讓 AED 設置更有依據。'
        '本提案完成了需求、設計、可行性與專案規劃，並以可操作的 Prototype 與 25 項自動化測試驗證核心規則；'
        '下一步建議與消防局合作，在單一轄區以 Beta 演練驗證成效。')

    # ============================================================ 參考文獻
    D.h('參考文獻')
    refs = [
        '[1] TVBS 健康 2.0（引述台灣急診醫學會）：〈全台每年 1 萬 8 千「OHCA」僅 10% 被救回〉。https://health.tvbs.com.tw/nutrition/347671',
        '[2] 衛生福利部：〈CPR、AED 即刻救援，生命得以存續！〉。https://mohw.gov.tw/cp-16-19312-1.html',
        '[3] 衛生福利部：〈「今天我啟動‧明天你心動」感恩慶生記者會〉。https://mohw.gov.tw/cp-16-22312-1.html',
        '[4] 中央社（2025/2/9）：〈天氣爆冷極熱「心」挑戰 醫盼 CPR 成全民新運動〉。https://www.cna.com.tw/news/ahel/202502090068.aspx',
        '[5] The Secular Trends in the Incidence Rate and Outcomes of Out-of-Hospital Cardiac Arrest in Taiwan—A Nationwide Population-Based Study. PLOS ONE (2015). https://pmc.ncbi.nlm.nih.gov/articles/PMC4398054/',
        '[6] 內政部消防署「急救先鋒」App（App Store）。https://apps.apple.com/tw/app/id6446128142',
        '[7] Singapore Civil Defence Force「myResponder」App（App Store）。https://apps.apple.com/tw/app/myresponder/id6478100813',
        '[8] 政府資料開放平臺：臺南市 AED 公共場所位置資訊（https://data.gov.tw/dataset/143323）、新北市公共場所 AED 設置資訊（https://data.gov.tw/dataset/125699）',
        '[9] Andelius, L. et al. (2020). Smartphone Activation of Citizen Responders to Facilitate Defibrillation in Out-of-Hospital Cardiac Arrest. Journal of the American College of Cardiology, 76(1), 43–53. https://vbn.aau.dk/da/publications/smartphone-activation-of-citizen-responders-to-facilitate-defibri',
        '[10] PulsePoint Foundation. https://www.pulsepoint.org/',
        '[11] 新頭殼（2018/1/25）：交通部推估每增加 1 位交通事故死亡，社會成本約增加 1,600 萬元。https://newtalk.tw/news/view/2018-01-25/111980',
        '[12] 全國法規資料庫：緊急醫療救護法（https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020045）、公共場所必要緊急救護設備管理辦法（https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0020182）',
        '[13] Valacich, J. S., & George, J. F. Modern Systems Analysis and Design（課程教科書）。',
    ]
    for r in refs:
        D.ref(r)

    D.save(out)
    print('saved', out, 'figs', D.fig, 'tables', D.tab, 'NPV', round(npv), 'BE', round(be, 2), 'ROI', round(roi, 3))


if __name__ == '__main__':
    from html_backend import HtmlDoc, render_pdf
    composites()
    if os.environ.get('SAD_NAME'):   # 含個資的繳交版：輸出到 docs/final/（不進 git）
        os.makedirs(os.path.join(DOCS, 'final'), exist_ok=True)
        OUT = os.path.join(DOCS, 'final', os.path.basename(OUT).replace('.docx', '_繳交版.docx'))
    build(Doc(), OUT)
    toc_pages = None
    for _ in range(2):   # 第二輪依實際頁碼填入目錄
        h = HtmlDoc(toc_pages)
        build(h, OUT.replace('.docx', '.html'))
        toc_pages, n = render_pdf(OUT.replace('.docx', '.html'), OUT.replace('.docx', '.pdf'), h.toc_entries)
    print('PDF pages', n)
