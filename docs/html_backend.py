# -*- coding: utf-8 -*-
"""與 build_proposal.Doc 相同介面的 HTML 後端，以 Chrome 列印成 PDF（A4、12pt、1.5 倍行高）。"""
import html, os, re, subprocess, urllib.parse
import fitz

CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
DFONTS = '/Applications/Microsoft Word.app/Contents/Resources/DFonts/'


def furl(path):
    return 'file://' + urllib.parse.quote(path)


def inline(text):
    t = html.escape(text)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = t.replace('\n', '<br>')
    t = re.sub(r'(https?://[^\s）)，、]+)', r'<span class="url">\1</span>', t)
    return t


CSS = """
@font-face { font-family: 'PMingLiUX'; src: url('%(ming)s'); }
@font-face { font-family: 'JhengHeiX'; src: url('%(jh)s'); }
@font-face { font-family: 'JhengHeiX'; font-weight: 700; src: url('%(jhb)s'); }
@page { size: A4; margin: 2.3cm 2.3cm 2.3cm 2.3cm;
  @bottom-center { content: counter(page); font-family: 'Times New Roman'; font-size: 10pt; } }
@page :first { @bottom-center { content: none; } }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Times New Roman', 'PMingLiUX', 'PMingLiU', 'Songti TC', serif; font-size: 12pt; line-height: 1.5; color: #111; margin: 0; }
p { margin: 0; text-align: justify; }
p.ind { text-indent: 2em; }
p.center { text-align: center; }
h1, h2, h3, .ph { font-family: 'Times New Roman', 'JhengHeiX', 'PingFang TC', sans-serif; font-weight: 700; line-height: 1.5; break-after: avoid; page-break-after: avoid; }
h1 { font-size: 16pt; color: #c81e32; margin: 12pt 0 3pt; }
h2 { font-size: 13.5pt; color: #16213e; margin: 8pt 0 3pt; }
.ph { font-size: 16pt; color: #c81e32; }
.title { font-family: 'Times New Roman', 'JhengHeiX', sans-serif; font-weight: 700; text-align: center; line-height: 1.4; }
ul.b { margin: 0; padding-left: 2em; }
ul.b li { margin: 0; text-align: justify; }
.note { font-size: 12pt; line-height: 1.5; color: #5a627a; margin: 2pt 0 4pt; }
figure { margin: 4pt 0 6pt; text-align: center; break-inside: avoid; page-break-inside: avoid; }
figure img { display: block; margin: 0 auto; }
.cap { font-size: 12pt; line-height: 1.5; color: #444b63; text-align: center; margin: 3pt 0 0; }
table { border-collapse: collapse; margin: 2pt auto 6pt; line-height: 1.5; }
table caption { caption-side: top; font-size: 12pt; color: #444b63; padding-bottom: 3pt; }
th, td { border: 0.75pt solid #9aa1b5; padding: 1.5pt 4pt; vertical-align: middle; text-align: left; }
th { background: #16213e; color: #fff; font-weight: 700; }
tr:nth-child(even) td { background: #f4f5f9; }
td.c, th.c { text-align: center; }
tr { break-inside: avoid; page-break-inside: avoid; }
.pb { break-after: page; page-break-after: always; }
.keep { break-inside: avoid; page-break-inside: avoid; }
.keep:has(+ table.cont) table { margin-bottom: 0; }
table.cont { margin-top: 0; }
table.cont tr:first-child td { border-top: 0; }
.kn { break-after: avoid; page-break-after: avoid; break-inside: avoid; page-break-inside: avoid; }
.toc { margin: 4pt 0; line-height: 1.5; }
.toc div { display: flex; align-items: baseline; }
.toc div.l2 { padding-left: 2em; }
.toc .dots { flex: 1; border-bottom: 1pt dotted #888; margin: 0 4pt; transform: translateY(-3pt); }
.ref { font-size: 12pt; line-height: 1.5; padding-left: 2em; text-indent: -2em; margin: 0 0 3pt; }
.url { word-break: break-all; }
.spacer { height: 1.5em; }
"""


class HtmlDoc:
    def __init__(self, toc_pages=None):
        self.out, self.fig, self.tab = [], 0, 0
        self.toc_entries = []
        self.toc_pages = toc_pages or {}

    def h(self, text, lvl=1):
        plain = text.replace('**', '')
        self.toc_entries.append((lvl, plain))
        self.out.append('<h%d>%s</h%d>' % (lvl, inline(text), lvl))

    def p(self, text, indent=True, align=None, size=None, after=0, keep=False):
        if not text:
            self.out.append('<div class="spacer"></div>'); return
        cls = 'ind' if indent else ''
        if align is not None and int(align) == 1:
            cls = 'center'
        st = []
        if size: st.append('font-size:%spt' % size)
        if after: st.append('margin-bottom:%spt' % after)
        self.out.append('<p class="%s" style="%s">%s</p>' % (cls, ';'.join(st), inline(text)))

    def bullets(self, items, size=None):
        self.out.append('<ul class="b">' + ''.join('<li>%s</li>' % inline(i) for i in items) + '</ul>')

    def note(self, text):
        self.out.append('<p class="note">%s</p>' % inline(text))

    def _keep_lead(self, n=3):
        # 讓緊接在圖／表前的標題與說明段落不與它分頁
        for i in range(len(self.out) - 1, max(-1, len(self.out) - 1 - n), -1):
            s = self.out[i]
            if s.startswith('<p class="'):
                self.out[i] = s.replace('<p class="', '<p class="kn ', 1)
            elif not s.startswith('<h'):
                break

    def _pop_lead(self, n=4):
        lead = []
        while self.out and len(lead) < n and (self.out[-1].startswith('<h') or self.out[-1].startswith('<p class="')):
            lead.insert(0, self.out.pop())
        return ''.join(lead)

    def figure(self, path, caption, width_cm=16.0, height_cm=None):
        lead = self._pop_lead()
        self.fig += 1
        size = 'height:%scm' % height_cm if height_cm else 'width:%scm' % width_cm
        fig = ('<figure><img src="%s" style="%s"><div class="cap">圖 %d　%s</div></figure>'
               % (furl(path), size, self.fig, inline(caption)))
        self.out.append('<div class="keep">%s%s</div>' % (lead, fig) if lead else fig)
        return self.fig

    def table(self, header, rows, widths=None, caption=None, size=10.5, center_cols=()):
        # 標題、說明與表格前幾列放在同一個不拆頁區塊，其餘列照常接續
        lead = self._pop_lead()
        cap = ''
        if caption:
            self.tab += 1
            cap = '<caption>表 %d　%s</caption>' % (self.tab, inline(caption))
        cols = ('<colgroup>' + ''.join('<col style="width:%scm">' % w for w in widths) + '</colgroup>') if widths else ''
        head = '<thead><tr>' + ''.join('<th class="%s">%s</th>' % ('c' if i in center_cols else '', inline(h)) for i, h in enumerate(header)) + '</tr></thead>'
        def tr(r):
            return '<tr>' + ''.join('<td class="%s">%s</td>' % ('c' if i in center_cols else '', inline(str(v))) for i, v in enumerate(r)) + '</tr>'
        k = len(rows) if len(rows) <= 4 else 2
        # 兩段表格用相同總寬與固定欄寬，接續時欄線才會對齊
        tst = 'font-size:12pt' + (';table-layout:fixed;width:%.2fcm' % sum(widths) if widths else '')
        first = '<table style="%s">%s%s%s<tbody>%s</tbody></table>' % (tst, cap, cols, head, ''.join(tr(r) for r in rows[:k]))
        out = '<div class="keep">%s%s</div>' % (lead, first)
        if rows[k:]:
            out += '<table class="cont" style="%s">%s<tbody>%s</tbody></table>' % (tst, cols, ''.join(tr(r) for r in rows[k:]))
        self.out.append(out)

    def page_break(self):
        self.out.append('<div class="pb"></div>')

    def qr(self, size_cm, label=None):
        self._keep_lead()
        from build_proposal import QR
        cap = '<div class="cap">%s</div>' % inline(label) if label else ''
        self.out.append('<figure><img src="%s" style="width:%scm">%s</figure>' % (furl(QR), size_cm, cap))

    def title(self, text, size, color):
        self.out.append('<div class="title" style="font-size:%spt;color:#%s">%s</div>' % (size, str(color), inline(text)))

    def plain_head(self, text):
        self.out.append('<div class="ph">%s</div>' % inline(text))

    def new_section(self):
        self.page_break()

    def toc(self):
        self.out.append('%%TOC%%')

    def ref(self, text):
        self.out.append('<p class="ref">%s</p>' % inline(text))

    def save(self, path):
        toc = ['<div class="toc">']
        for lvl, t in self.toc_entries:
            if lvl > 2: continue
            toc.append('<div class="l%d"><span>%s</span><span class="dots"></span><span>%s</span></div>'
                       % (lvl, html.escape(t), self.toc_pages.get(t, '')))
        toc.append('</div>')
        body = '\n'.join(self.out).replace('%%TOC%%', ''.join(toc))
        css = CSS % {'ming': furl(DFONTS + 'mingliu.ttc'), 'jh': furl(DFONTS + 'MSJH.ttf'), 'jhb': furl(DFONTS + 'MSJHBD.ttf')}
        doc = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>系統專案計畫提案書</title><style>%s</style></head><body>%s</body></html>' % (css, body)
        open(path, 'w', encoding='utf-8').write(doc)


def render_pdf(html_path, pdf_path, toc_entries):
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--no-pdf-header-footer',
                    '--virtual-time-budget=8000', '--print-to-pdf=' + pdf_path, furl(html_path)],
                   check=True, capture_output=True)
    doc = fitz.open(pdf_path)
    texts = [re.sub(r'\s+', '', p.get_text()) for p in doc]
    pages = {}
    start = max([i for i in range(min(5, len(texts))) if '參考文獻' in texts[i]] or [1]) + 1   # 目錄之後
    for lvl, t in toc_entries:
        key = re.sub(r'\s+', '', t)
        for i in range(start, len(texts)):
            if key in texts[i]:
                pages[t] = i + 1
                start = i
                break
    return pages, len(doc)
