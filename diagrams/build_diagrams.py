# -*- coding: utf-8 -*-
"""產生計畫書所有分析設計圖（draw.io 原始檔），再以 draw.io 桌面版匯出 PNG。
用法：python3 diagrams/build_diagrams.py
"""
import html, os, subprocess, math

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, PNG = os.path.join(ROOT, 'src'), os.path.join(ROOT, 'png')
DRAWIO = '/Applications/draw.io.app/Contents/MacOS/draw.io'
FONT = 'fontFamily=PingFang TC;'

RED, RED_L = '#d7263d', '#fde8eb'
BLUE, BLUE_L = '#2d6cdf', '#e6eefc'
AMB, AMB_L = '#d98a00', '#fff4dc'
GRN, GRN_L = '#14915a', '#e3f5ec'
INK, GRAY_L = '#16213e', '#f2f3f7'


class D:
    def __init__(self, name):
        self.name, self.cells, self.n = name, [], 2

    def _id(self):
        self.n += 1
        return 'c%d' % self.n

    def node(self, label, x, y, w, h, style, nid=None):
        nid = nid or self._id()
        self.cells.append('<mxCell id="%s" value="%s" style="%s" vertex="1" parent="1"><mxGeometry x="%s" y="%s" width="%s" height="%s" as="geometry"/></mxCell>'
                          % (nid, html.escape(label, quote=True), FONT + style, x, y, w, h))
        return nid

    def edge(self, s, t, label='', style='', pts=None, ex=None, en=None, lp=None):
        st = 'html=1;fontSize=11;labelBackgroundColor=#ffffff;' + FONT + style
        if ex: st += 'exitX=%s;exitY=%s;exitDx=0;exitDy=0;' % ex
        if en: st += 'entryX=%s;entryY=%s;entryDx=0;entryDy=0;' % en
        geo = '<mxGeometry %srelative="1" as="geometry">' % ('x="%s" ' % lp if lp is not None else '')
        if pts:
            geo += '<Array as="points">' + ''.join('<mxPoint x="%s" y="%s"/>' % p for p in pts) + '</Array>'
        geo += '</mxGeometry>'
        eid = self._id()
        self.cells.append('<mxCell id="%s" value="%s" style="%s" edge="1" parent="1" source="%s" target="%s">%s</mxCell>'
                          % (eid, html.escape(label, quote=True), st, s, t, geo))
        return eid

    def text(self, label, x, y, w, h, style=''):
        return self.node(label, x, y, w, h, 'text;html=1;align=left;verticalAlign=top;whiteSpace=wrap;' + style)

    def save(self):
        xml = ('<mxfile host="build_diagrams.py"><diagram name="%s"><mxGraphModel grid="0" page="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>%s</root></mxGraphModel></diagram></mxfile>'
               % (self.name, ''.join(self.cells)))
        p = os.path.join(SRC, self.name + '.drawio')
        open(p, 'w', encoding='utf-8').write(xml)
        return p


# ---------------- 共用樣式 ----------------
def S_proc(): return 'rounded=1;arcSize=14;whiteSpace=wrap;html=1;fillColor=%s;strokeColor=%s;strokeWidth=1.5;fontSize=13;' % (RED_L, RED)
def S_ext(): return 'rounded=0;whiteSpace=wrap;html=1;fillColor=%s;strokeColor=%s;strokeWidth=1.5;fontSize=13;fontStyle=1;' % (BLUE_L, BLUE)
def S_store(): return 'shape=partialRectangle;right=0;whiteSpace=wrap;html=1;fillColor=%s;strokeColor=%s;strokeWidth=1.5;align=left;spacingLeft=8;fontSize=13;' % (AMB_L, AMB)
FLOW = 'endArrow=classic;endSize=7;strokeColor=#555b70;rounded=1;'
ORTHO = 'edgeStyle=orthogonalEdgeStyle;'


def proc(d, no, name, x, y, w=170, h=84):
    return d.node('<b>%s</b><hr style="margin:3px 0">%s' % (no, name), x, y, w, h, S_proc())


# =====================================================================
# 1. 系統架構圖
# =====================================================================
def architecture():
    d = D('01_系統架構圖')
    zone = 'rounded=1;arcSize=4;whiteSpace=wrap;html=1;dashed=1;verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fontStyle=1;fontSize=13;'
    box = 'rounded=1;arcSize=10;whiteSpace=wrap;html=1;fontSize=12;strokeWidth=1.3;'
    d.node('展示層（Client）', 20, 20, 210, 470, zone + 'fillColor=#f7f8fb;strokeColor=#9aa1b5;')
    c1 = d.node('<b>志工 App</b><br>iOS／Android<br><span style="font-size:11px">上線分享位置、接收召喚、導引、回報</span>', 40, 70, 170, 90, box + 'fillColor=%s;strokeColor=%s;' % (RED_L, RED))
    c2 = d.node('<b>119 派遣台</b><br>Web（勤務指揮中心）<br><span style="font-size:11px">啟動召喚、監看動態</span>', 40, 200, 170, 90, box + 'fillColor=%s;strokeColor=%s;' % (RED_L, RED))
    c3 = d.node('<b>計畫管理後台</b><br>Web（救護科）<br><span style="font-size:11px">資格、AED、報表、關懷</span>', 40, 330, 170, 90, box + 'fillColor=%s;strokeColor=%s;' % (RED_L, RED))

    d.node('雲端平台（PaaS，雙可用區部署）', 270, 20, 690, 470, zone + 'fillColor=#f4f9ff;strokeColor=%s;' % BLUE)
    gw = d.node('<b>API Gateway／負載平衡</b><br><span style="font-size:11px">HTTPS（TLS 1.3）・身分驗證・流量限制</span>', 290, 60, 520, 50, box + 'fillColor=#ffffff;strokeColor=%s;' % BLUE)
    d.node('應用服務層（Application Server）', 290, 125, 520, 175, zone + 'fillColor=#ffffff;strokeColor=%s;dashed=0;' % BLUE)
    svc = ['召喚與角色<br>分派服務', 'AED 可用性<br>服務', '志工資格<br>服務', '任務回報與<br>關懷服務', '成效分析<br>服務']
    sids = []
    for i, s in enumerate(svc):
        sids.append(d.node(s, 302 + i * 101, 160, 94, 56, box + 'fillColor=%s;strokeColor=%s;' % (BLUE_L, BLUE)))
    d.node('<b>即時事件匯流</b>（WebSocket 推送案件動態到派遣台）', 302, 232, 496, 50, box + 'fillColor=#ffffff;strokeColor=%s;' % BLUE)
    d.node('資料層（Database Server）', 290, 315, 520, 160, zone + 'fillColor=#ffffff;strokeColor=%s;dashed=0;' % AMB)
    db1 = d.node('<b>關聯式資料庫</b><br>PostgreSQL＋PostGIS<br><span style="font-size:11px">主從複寫・每日備份<br>個資欄位 AES-256 加密</span>', 302, 350, 160, 110, box + 'fillColor=%s;strokeColor=%s;' % (AMB_L, AMB))
    db2 = d.node('<b>即時位置快取</b><br>Redis<br><span style="font-size:11px">只存上線志工位置<br>TTL 24 小時自動刪除</span>', 472, 350, 160, 110, box + 'fillColor=%s;strokeColor=%s;' % (AMB_L, AMB))
    db3 = d.node('<b>物件儲存</b><br><span style="font-size:11px">志工證書檔<br>伺服器端加密<br>＋不可刪除稽核日誌</span>', 642, 350, 156, 110, box + 'fillColor=%s;strokeColor=%s;' % (AMB_L, AMB))

    ad = d.node('<b>外部整合<br>介接層</b><br><span style="font-size:11px">Adapter<br>重試・逾時<br>降級處理</span>', 830, 60, 110, 415, box + 'fillColor=%s;strokeColor=%s;' % (BLUE_L, BLUE))
    d.node('外部系統', 1000, 20, 220, 470, zone + 'fillColor=#f7f8fb;strokeColor=#9aa1b5;')
    x1 = d.node('<b>119 勤務派遣系統（CAD）</b><br><span style="font-size:11px">政府專線／VPN API<br>案件、救護車 ETA</span>', 1020, 60, 180, 76, box + 'fillColor=#fff;strokeColor=%s;' % INK)
    x2 = d.node('<b>衛福部公共場所 AED 資料庫</b><br><span style="font-size:11px">每日同步：位置、開放時間</span>', 1020, 160, 180, 70, box + 'fillColor=#fff;strokeColor=%s;' % INK)
    x3 = d.node('<b>推播服務</b> FCM／APNs<br><b>簡訊</b>（登入驗證碼）', 1020, 255, 180, 60, box + 'fillColor=#fff;strokeColor=%s;' % INK)
    x4 = d.node('<b>地圖與路徑服務</b><br><span style="font-size:11px">步行路徑、預估時間</span>', 1020, 340, 180, 60, box + 'fillColor=#fff;strokeColor=%s;' % INK)
    x5 = d.node('<b>CPR 訓練認證單位</b><br><span style="font-size:11px">證書查驗</span>', 1020, 420, 180, 52, box + 'fillColor=#fff;strokeColor=%s;' % INK)
    e = 'endArrow=classic;startArrow=classic;strokeColor=#555b70;' + ORTHO
    for c in (c1, c2, c3):
        d.edge(c, gw, '', e, en=(0, 0.5))
    for i, s in enumerate(sids):
        d.edge(gw, s, '', 'endArrow=classic;strokeColor=#9aa1b5;')
    for x in (x1, x2, x3, x4, x5):
        d.edge(x, ad, '', 'endArrow=classic;startArrow=classic;strokeColor=#555b70;dashed=1;', ex=(0, 0.5))
    d.edge(ad, gw, '', 'endArrow=classic;startArrow=classic;strokeColor=#555b70;', ex=(0, 0.06), en=(1, 0.5))
    d.text('<b>資安設計</b>：角色權限控管（派遣員／管理員／志工）・個資最小化（接受召喚前不顯示地址）・欄位加密・所有操作寫入稽核日誌・雙可用區備援（目標可用率 99.9%）',
           20, 500, 1200, 40, 'fontSize=12;')
    return d


# =====================================================================
# 2. 使用案例圖
# =====================================================================
def usecase():
    d = D('02_使用案例圖')
    actor = 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fontSize=13;fontStyle=1;strokeWidth=1.5;'
    uc = 'ellipse;whiteSpace=wrap;html=1;fontSize=12;strokeWidth=1.3;'
    d.node('接力心 RelayHeart 系統', 200, 20, 660, 760, 'rounded=0;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fontSize=14;fillColor=#fbfbfd;strokeColor=%s;' % INK)
    a_disp = d.node('派遣員', 70, 120, 34, 64, actor + 'strokeColor=%s;' % RED)
    a_vol = d.node('志工', 70, 460, 34, 64, actor + 'strokeColor=%s;' % RED)
    a_adm = d.node('計畫管理員', 960, 470, 34, 64, actor + 'strokeColor=%s;' % BLUE)
    a_cad = d.node('119 派遣系統', 960, 80, 34, 64, actor + 'strokeColor=#888;')
    a_aed = d.node('AED 公開資料庫', 960, 280, 34, 64, actor + 'strokeColor=#888;')

    U = lambda t, x, y, c=RED_L, s=RED, w=170, h=54: d.node(t, x, y, w, h, uc + 'fillColor=%s;strokeColor=%s;' % (c, s))
    u1 = U('受理疑似 OHCA 案件', 240, 60)
    u2 = U('啟動志工召喚', 240, 140)
    u3 = U('篩選合格志工', 470, 110, GRAY_L, '#777')
    u4 = U('擴大召喚範圍', 470, 185, GRAY_L, '#777')
    u5 = U('監看案件動態', 240, 225)
    u6 = U('取消案件', 240, 300)
    u7 = U('申請成為志工', 240, 390)
    u8 = U('切換上線狀態', 240, 460)
    u9 = U('回應召喚', 240, 535)
    u10 = U('角色分派', 470, 520, GRAY_L, '#777')
    u11 = U('依任務導引前往', 240, 610)
    u12 = U('回報 AED 無法取用', 470, 600, GRAY_L, '#777')
    u13 = U('提交任務回報', 240, 690)
    u14 = U('申請關懷聯繫', 470, 690, GRAY_L, '#777')
    b = BLUE_L
    u15 = U('審核志工資格', 680, 330, b, BLUE)
    u16 = U('維護 AED 狀態', 680, 400, b, BLUE)
    u17 = U('分析 AED 覆蓋缺口', 680, 470, b, BLUE)
    u18 = U('查看成效報表', 680, 540, b, BLUE)
    u19 = U('處理志工關懷', 680, 610, b, BLUE)
    u20 = U('設定派遣參數', 680, 680, b, BLUE)
    u21 = U('同步 AED 資料', 680, 250, b, BLUE)
    A = 'endArrow=none;strokeColor=#555b70;'
    for u in (u1, u2, u5, u6):
        d.edge(a_disp, u, '', A)
    for u in (u7, u8, u9, u11, u13):
        d.edge(a_vol, u, '', A)
    for u in (u15, u16, u17, u18, u19, u20):
        d.edge(a_adm, u, '', A)
    d.edge(a_cad, u1, '', A)
    d.edge(a_aed, u21, '', A)
    INC = 'endArrow=open;dashed=1;strokeColor=#555b70;'
    d.edge(u2, u3, '«include»', INC)
    d.edge(u4, u2, '«extend»', INC)
    d.edge(u9, u10, '«include»', INC)
    d.edge(u12, u11, '«extend»', INC)
    d.edge(u14, u13, '«extend»', INC)
    return d


# =====================================================================
# 3～5. 資料流程圖
# =====================================================================
def dfd_context():
    d = D('03_DFD_環境圖')
    c = d.node('<b>0</b><hr style="margin:3px 0">接力心 OHCA 志工<br>協同派遣系統', 430, 250, 220, 120, S_proc() + 'fontSize=15;')
    e1 = d.node('E1 派遣員', 60, 70, 150, 60, S_ext())
    e4 = d.node('E4 119 勤務派遣系統', 60, 470, 170, 60, S_ext())
    e2 = d.node('E2 志工', 880, 70, 150, 60, S_ext())
    e3 = d.node('E3 計畫管理員', 880, 470, 150, 60, S_ext())
    e5 = d.node('E5 AED 公開資料庫', 455, 20, 170, 56, S_ext())
    e6 = d.node('E6 CPR 訓練認證單位', 455, 560, 170, 56, S_ext())
    F = FLOW + ORTHO
    d.edge(e1, c, '啟動條件確認、召喚／取消指令', F, ex=(0.75, 1), en=(0, 0.2), pts=[(172, 272)])
    d.edge(c, e1, '案件受理確認、志工與 AED 動態', F, ex=(0, 0.45), en=(0.25, 1), pts=[(98, 304)])
    d.edge(e4, c, '疑似 OHCA 案件資料、救護車預估抵達', F, ex=(0.5, 0), en=(0, 0.75), pts=[(145, 340)])
    d.edge(c, e4, '召喚結果', F, ex=(0.2, 1), en=(1, 0.5), pts=[(474, 500)])
    d.edge(e2, c, '申請資料與證書、上線狀態與位置、\n召喚回應、AED 異常回報、任務回報', F, ex=(0.25, 1), en=(1, 0.25), pts=[(917, 280)])
    d.edge(c, e2, '召喚通知、任務分派與導引、關懷聯繫', F, ex=(1, 0.5), en=(0.75, 1), pts=[(992, 310)])
    d.edge(e3, c, '資格審核結果、AED 檢修結果、派遣參數', F, ex=(0.25, 0), en=(1, 0.75), pts=[(917, 340)])
    d.edge(c, e3, '成效報表、覆蓋缺口分析、關懷任務', F, ex=(0.8, 1), en=(0, 0.5), pts=[(606, 500)])
    d.edge(e5, c, 'AED 位置、開放時間', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(c, e6, '證書查驗請求', F, ex=(0.4, 1), en=(0.4, 0))
    d.edge(e6, c, '查驗結果', F, ex=(0.6, 0), en=(0.6, 1))
    return d


def dfd_level0():
    d = D('04_DFD_Level0')
    F = FLOW
    E = lambda t, x, y, w=130, h=56: d.node(t, x, y, w, h, S_ext())
    ST = lambda t, x, y, w=180: d.node(t, x, y, w, 36, S_store())
    cB, cC, cD, cE, cF, cG = 280, 570, 860, 1150, 1440, 1730
    r1, r2 = 170, 540
    e6 = E('E6 CPR 訓練<br>認證單位', 20, 0)
    e3a = E('E3 計畫管理員', cB + 20, 0)
    e2b = E('E2 志工 *', cC + 30, 0)
    e1 = E('E1 派遣員', cD + 20, 0)
    e4 = E('E4 119 勤務<br>派遣系統', cE + 40, 0)
    e5 = E('E5 AED<br>公開資料庫', cF + 20, 0)
    p1 = proc(d, '1.0', '志工註冊與資格管理', cB, r1)
    p2 = proc(d, '2.0', '案件受理與志工召喚', cD, r1)
    p4 = proc(d, '4.0', 'AED 資料與<br>可用性管理', cF, r1)
    p5 = proc(d, '5.0', '任務回報與志工關懷', cB, r2)
    p3 = proc(d, '3.0', '角色分派與任務導引', cD, r2)
    p6 = proc(d, '6.0', '成效分析與報表', cF, r2)
    d1 = ST('D1　志工資料', cC, r1 + 24)
    d4 = ST('D4　志工即時位置', cC, 360)
    d3 = ST('D3　案件與召喚紀錄', cE, r1 + 24)
    d2 = ST('D2　AED 資料', cF - 5, 360)
    d3b = ST('D3　案件與召喚紀錄 *', cC - 10, r2 + 24, 200)
    d3c = ST('D3　案件與召喚紀錄 *', cE, 740, 200)
    d5 = ST('D5　回報與關懷紀錄', cB, 740)
    e2a = E('E2 志工', 20, r1 + 14)
    e2d = E('E2 志工 *', 20, r2 + 14)
    e3c = E('E3 計畫管理員 *', 20, 730)
    e2c = E('E2 志工 *', cD - 110, 740)
    e1b = E('E1 派遣員 *', cD + 150, 740)
    e3b = E('E3 計畫管理員 *', cG, r1 + 14)
    e3d = E('E3 計畫管理員 *', cG, r2 + 14)
    d.edge(e2a, p1, '申請、證書、\n上線與位置', F, ex=(1, 0.5), en=(0, 0.55))
    d.edge(p1, e6, '查驗請求', F, ex=(0, 0.1), en=(0.5, 1), lp=0.4)
    d.edge(e6, p1, '查驗結果', F, ex=(1, 0.8), en=(0.15, 0), lp=0.3)
    d.edge(e3a, p1, '資格審核結果', F, ex=(0.6, 1), en=(0.6, 0))
    d.edge(p1, d1, '志工資格', F, ex=(1, 0.5), en=(0, 0.5))
    d.edge(p1, d4, '位置（僅上線時）', F, ex=(0.85, 1), en=(0.2, 0))
    d.edge(e1, p2, '啟動條件確認、\n召喚／取消指令', F, ex=(0.25, 1), en=(0.25, 0), lp=-0.3)
    d.edge(p2, e1, '受理確認', F, ex=(0.8, 0), en=(0.8, 1), lp=-0.5)
    d.edge(e4, p2, '案件、ETA', F, ex=(0.15, 1), en=(1, 0.05), lp=-0.5)
    d.edge(p2, e4, '召喚結果', F, ex=(1, 0.3), en=(0.6, 1), lp=-0.4)
    d.edge(p2, e2b, '召喚通知', F, ex=(0, 0.05), en=(0.6, 1))
    d.edge(d1, p2, '合格志工清單', F, ex=(1, 0.5), en=(0, 0.5))
    d.edge(d4, p2, '志工位置', F, ex=(0.9, 0), en=(0.1, 1))
    d.edge(p2, d3, '案件與召喚紀錄', F, ex=(1, 0.5), en=(0, 0.5))
    d.edge(d3, p3, '召喚紀錄、ETA', F, ex=(0.05, 1), en=(0.7, 0), lp=0.5)
    d.edge(p3, d3, '角色、路徑、抵達', F, ex=(1, 0.05), en=(0.55, 1), lp=0.5)
    d.edge(d4, p3, '志工位置', F, ex=(0.8, 1), en=(0.1, 0))
    d.edge(d2, p3, '此刻可用 AED', F, ex=(0, 0.6), en=(1, 0.4))
    d.edge(p3, d2, 'AED 異常標記', F, ex=(1, 0.8), en=(0.2, 1))
    d.edge(e2c, p3, '回應、AED 異常', F, ex=(0.5, 0), en=(0.1, 1), lp=-0.55)
    d.edge(p3, e2c, '任務導引', F, ex=(0.35, 1), en=(1, 0.3), lp=-0.45)
    d.edge(p3, e1b, '志工與 AED 動態', F, ex=(0.75, 1), en=(0.4, 0))
    d.edge(e5, p4, 'AED 位置、開放時間', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(e3b, p4, '檢修結果', F, ex=(0, 0.5), en=(1, 0.5))
    d.edge(p4, d2, 'AED 資料、狀態、效期', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(e2d, p5, '任務回報', F, ex=(1, 0.3), en=(0, 0.3))
    d.edge(p5, e2d, '關懷聯繫', F, ex=(0, 0.75), en=(1, 0.75))
    d.edge(d3b, p5, '已結束任務', F, ex=(0, 0.5), en=(1, 0.5))
    d.edge(p5, d5, '回報與關懷紀錄', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(p5, e3c, '關懷任務', F, ex=(0.1, 1), en=(1, 0.4))
    d.edge(d2, p6, 'AED 可用性', F, ex=(0.55, 1), en=(0.5, 0))
    d.edge(d3c, p6, '案件結果', F, ex=(1, 0.3), en=(0.2, 1))
    d.edge(d5, p6, '回報統計', F + ORTHO, ex=(0.5, 1), en=(0.65, 1), pts=[(cB + 90, 830), (cF + 110, 830)])
    d.edge(p6, e3d, '報表、缺口分析', F, ex=(1, 0.5), en=(0, 0.5))
    d.text('* 為重複出現的外部實體或資料儲存（為減少交叉線，屬 DFD 慣例）。', 20, 850, 700, 24, 'fontSize=11;fontColor=#6b7491;')
    return d


def dfd_level1():
    d = D('05_DFD_Level1_角色分派')
    F = FLOW
    E = lambda t, x, y, w=130, h=56: d.node(t, x, y, w, h, S_ext())
    ST = lambda t, x, y, w=190: d.node(t, x, y, w, 36, S_store())
    d3 = ST('D3　案件與召喚紀錄', 200, 0, 250)
    d2 = ST('D2　AED 資料', 690, 0)
    e2 = E('E2 志工', 20, 154)
    p31 = proc(d, '3.1', '接收志工回應<br>並檢查時限', 240, 130)
    p32 = proc(d, '3.2', '篩選此刻<br>可用 AED', 700, 130)
    p35 = proc(d, '3.5', '處理 AED 異常<br>並重新篩選', 1160, 130)
    e2r = E('E2 志工 *', 1400, 154)
    e2b = E('E2 志工 *', 20, 364)
    p34 = proc(d, '3.4', '產生路徑<br>與任務導引', 240, 340)
    p33 = proc(d, '3.3', '計算抵達時間<br>並決定角色', 700, 340)
    p36 = proc(d, '3.6', '彙整並推送<br>案件動態', 1160, 340)
    e1 = E('E1 派遣員', 1400, 364)
    d3b = ST('D3　案件與召喚紀錄 *', 450, 500)
    d4 = ST('D4　志工即時位置', 930, 500, 170)
    d.edge(e2, p31, '召喚回應', F, ex=(1, 0.5), en=(0, 0.5))
    d.edge(d3, p31, '召喚時間、\\n案件狀態', F, ex=(0.1, 1), en=(0.1, 0))
    d.edge(p31, d3, '回應結果（接受／\\n婉拒／逾時）', F, ex=(0.9, 0), en=(0.9, 1))
    d.edge(p31, p33, '有效接受', F + ORTHO, ex=(1, 0.7), en=(0, 0.3), pts=[(600, 189), (600, 365)])
    d.edge(d2, p32, '開放時間、耗材效期、狀態', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(p32, p33, '可用 AED 清單', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(d4, p33, '志工位置', F, ex=(0.1, 0), en=(0.9, 1))
    d.edge(d3b, p33, '已分派角色、\n救護車 ETA', F, ex=(0.85, 0), en=(0.15, 1))
    d.edge(p33, p34, '角色、目標 AED', F, ex=(0, 0.6), en=(1, 0.6))
    d.edge(p34, d3b, '角色、路徑、預估抵達', F, ex=(0.85, 1), en=(0.1, 0))
    d.edge(p34, e2b, '任務分派與導引', F, ex=(0, 0.5), en=(1, 0.5))
    d.edge(e2r, p35, 'AED 無法取用回報', F, ex=(0, 0.5), en=(1, 0.5))
    d.edge(p35, d2, 'AED 異常標記', F, ex=(0.3, 0), en=(1, 0.5))
    d.edge(p35, p32, '重新篩選（排除異常 AED）', F, ex=(0, 0.5), en=(1, 0.5))
    d.edge(p33, p36, '角色、預估抵達', F, ex=(1, 0.5), en=(0, 0.5))
    d.edge(p35, p36, 'AED 異常事件', F, ex=(0.5, 1), en=(0.5, 0))
    d.edge(p36, e1, '志工與 AED 動態', F, ex=(1, 0.5), en=(0, 0.5))
    d.text('平衡檢查：3.0 在 Level-0 的輸入（E2 召喚回應與 AED 異常回報、D2、D3、D4）與輸出（E2 任務導引、E1 動態、D2 異常標記、D3 紀錄）在 Level-1 全部出現。* 為重複出現。',
           20, 560, 1100, 24, 'fontSize=11;fontColor=#6b7491;')
    return d


# =====================================================================
# 6～8. 活動圖（泳道）
# =====================================================================
S_act = 'rounded=1;arcSize=40;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=%s;strokeWidth=1.4;fontSize=12;' % INK
S_dec = 'rhombus;whiteSpace=wrap;html=1;fillColor=#fff4dc;strokeColor=%s;fontSize=11;strokeWidth=1.4;' % AMB
S_start = 'ellipse;html=1;fillColor=#16213e;strokeColor=#16213e;'
S_end = 'ellipse;html=1;shape=endState;fillColor=#16213e;strokeColor=#16213e;'
S_bar = 'rounded=0;html=1;fillColor=#16213e;strokeColor=#16213e;'
AF = 'endArrow=classic;endSize=6;strokeColor=#3c4664;' + ORTHO + 'rounded=1;'


def lanes(d, names, top, height, w=300, x0=20):
    for i, n in enumerate(names):
        d.node(n, x0 + i * w, top, w, height, 'swimlane;startSize=32;html=1;fontStyle=1;fontSize=14;fillColor=%s;strokeColor=#9aa1b5;swimlaneFillColor=%s;'
               % ('#eef0f5', '#ffffff' if i % 2 == 0 else '#fafbfd'))
    return lambda i: x0 + i * w


def act(d, text, lane_x, y, w=220, h=48):
    return d.node(text, lane_x + (300 - w) / 2, y, w, h, S_act)


def dec(d, text, lane_x, y, w=150, h=76):
    return d.node(text, lane_x + (300 - w) / 2, y, w, h, S_dec)


def ad1():
    d = D('06_AD-01_受理與志工召喚')
    L = lanes(d, ['派遣員', '系統', '志工'], 10, 1130)
    s = d.node('', L(0) + 138, 55, 24, 24, S_start)
    a1 = act(d, '受理 119 報案', L(0), 100)
    q1 = dec(d, '無意識、無正常呼吸<br>且現場安全？', L(0), 175, 170, 84)
    a2 = act(d, '派遣救護車<br>並電話指導 CPR', L(0), 290)
    e0 = d.node('', L(0) + 136, 380, 28, 28, S_end)
    a3 = act(d, '啟動志工召喚', L(1), 195)
    a4 = act(d, '計算救護車預估抵達時間', L(1), 270)
    a5 = act(d, '篩選 500 m 內合格志工<br>（證照有效、上線、未休息、無任務）', L(1), 345, 250, 56)
    a6 = act(d, '推播召喚（只顯示距離與場所類型）', L(1), 430, 250)
    b1 = d.node('', L(1) + 20, 505, 560, 6, S_bar)
    v1 = act(d, '收到召喚', L(2), 535)
    q2 = dec(d, '90 秒內接受？', L(2), 610)
    v2 = act(d, '婉拒／逾時，<br>記錄回應', L(2), 715, 160)
    v3 = act(d, '進入「角色分派與<br>任務執行」（AD-02）', L(2), 815)
    w1 = act(d, '等待 60 秒', L(1), 535)
    q3 = dec(d, '接受 ≥ 3 人<br>或已擴大？', L(1), 610)
    a7 = act(d, '擴大範圍到 1 公里<br>（只擴大一次）', L(1), 715)
    a8 = act(d, '持續監看志工與救護車動態', L(1), 815, 240)
    c1 = act(d, '監看案件動態', L(0), 815)
    q4 = dec(d, '病患恢復意識<br>或誤報？', L(0), 905)
    c2 = act(d, '取消案件，通知<br>志工停止前往', L(0), 1015)
    q5 = dec(d, '救護車到場<br>滿 5 分鐘？', L(1), 905)
    a9 = act(d, '志工交接、案件結案、<br>計算成效指標', L(1), 1015, 230)
    e1 = d.node('', L(1) + 136, 1090, 28, 28, S_end)
    d.edge(s, a1, '', AF); d.edge(a1, q1, '', AF)
    d.edge(q1, a2, '［否］', AF)
    d.edge(a2, e0, '', AF)
    d.edge(q1, a3, '［是］', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(a3, a4, '', AF); d.edge(a4, a5, '', AF); d.edge(a5, a6, '', AF); d.edge(a6, b1, '', AF, en=(0.232, 0))
    d.edge(b1, v1, '', AF, ex=(0.768, 1), en=(0.5, 0)); d.edge(b1, w1, '', AF, ex=(0.232, 1), en=(0.5, 0))
    d.edge(v1, q2, '', AF)
    d.edge(q2, v2, '［否］', AF, ex=(0.5, 1), en=(0.5, 0))
    d.edge(q2, v3, '［是］', AF, ex=(1, 0.5), en=(1, 0.5), pts=[(L(2) + 280, 648), (L(2) + 280, 839)])
    d.edge(w1, q3, '', AF)
    d.edge(q3, a7, '［否］', AF)
    d.edge(a7, a5, '以 1 公里重新篩選', AF, ex=(0, 0.5), en=(0, 0.5), pts=[(L(1) + 12, 739), (L(1) + 12, 373)])
    d.edge(q3, a8, '［是］', AF, ex=(1, 0.5), en=(1, 0.25), pts=[(L(1) + 272, 648), (L(1) + 272, 827)])
    d.edge(a8, c1, '動態', AF + 'dashed=1;', ex=(0, 0.5), en=(1, 0.5))
    d.edge(c1, q4, '', AF)
    d.edge(q4, c2, '［是］', AF)
    d.edge(q4, q5, '［否］', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(a8, q5, '', AF)
    d.edge(q5, a9, '［是］', AF)
    d.edge(q5, a8, '［否］', AF, ex=(1, 0.5), en=(1, 0.75), pts=[(L(1) + 288, 943), (L(1) + 288, 851)])
    d.edge(a9, e1, '', AF)
    e9 = d.node('', L(0) + 136, 1090, 28, 28, S_end)
    d.edge(c2, e9, '', AF)
    return d


def ad2():
    d = D('07_AD-02_角色分派與任務執行')
    lanes(d, ['志工', '系統'], 10, 1390, w=440)
    J = AF + 'jumpStyle=arc;jumpSize=10;'
    def A(t, cx, y, w=220, h=48): return d.node(t, cx - w / 2, y, w, h, S_act)
    def Q(t, cx, y, w=170, h=84): return d.node(t, cx - w / 2, y, w, h, S_dec)
    VA, VC, VM, SC = 130, 350, 240, 680   # 志工：AED 欄、CPR／引導欄、中線；系統欄
    s = d.node('', VM - 12, 55, 24, 24, S_start)
    v1 = A('按下「我可以前往」', VM, 95)
    q1 = Q('仍在回應時限內<br>且救護車未到？', SC, 85)
    r0 = A('致謝並釋放<br>（無須前往）', SC, 195, 180)
    e0 = d.node('', SC - 14, 265, 28, 28, S_end)
    a1 = A('篩選此刻可用 AED<br>（開放時間、貼片與電池效期、狀態）', SC, 310, 250, 56)
    a2 = A('計算「直接前往」與<br>「繞路取 AED」的抵達時間', SC, 390, 240, 56)
    q2 = Q('AED 名額空，且能比<br>救護車早 30 秒送達？', SC, 470, 180, 90)
    q3 = Q('第一位接受者且<br>繞路 > 90 秒？', SC, 590)
    q4 = Q('CPR 名額<br>（2 人）未滿？', SC, 700, 150, 80)
    q5 = Q('引導名額<br>未滿？', SC, 810, 130, 72)
    rR = A('致謝並釋放', SC, 905, 160)
    e2 = d.node('', SC - 14, 975, 28, 28, S_end)
    rA = A('分派：AED 取送', VA, 490, 170)
    v2 = A('前往 AED 設置點', VA, 575, 170)
    qa = Q('AED 可取用？', VA, 650, 130, 64)
    rC = A('分派：CPR 施救', VC, 710, 170)
    rG = A('分派：入口引導', VC, 820, 170)
    m1 = d.node('', VM - 9, 905, 18, 18, 'rhombus;html=1;fillColor=#ffffff;strokeColor=%s;' % INK)
    a3 = A('標記 AED 異常、通報管理員，<br>重新篩選（改派下一台或改為 CPR）', SC, 1010, 260, 56)
    v3 = A('抵達現場執行任務<br>（壓胸／貼 AED／引導）', VM, 960)
    v4 = A('救護人員到場，交接', VM, 1045)
    v5 = A('提交任務回報（身心狀況 1～5）', VM, 1125, 250)
    q6 = Q('身心 ≤ 2 或<br>申請關懷？', SC, 1110, 150, 80)
    a4 = A('建立關懷任務<br>（24 小時內聯繫）', SC, 1220, 200)
    e3 = d.node('', SC - 14, 1300, 28, 28, S_end)
    d.edge(s, v1, '', AF)
    d.edge(v1, q1, '', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(q1, r0, '［否］', AF); d.edge(r0, e0, '', AF)
    d.edge(q1, a1, '［是］', AF, ex=(1, 0.5), en=(1, 0.25), pts=[(850, 127), (850, 324)])
    d.edge(a1, a2, '', AF); d.edge(a2, q2, '', AF)
    d.edge(q2, q3, '［是］', AF)
    d.edge(q2, q4, '［否］', AF, ex=(1, 0.5), en=(1, 0.5), pts=[(830, 515), (830, 740)])
    d.edge(q3, rA, '［否］', AF, ex=(0, 0.5), en=(1, 0.5), pts=[(250, 632), (250, 514)])
    d.edge(q3, q4, '［是］→ 先 CPR', AF)
    d.edge(q4, rC, '［是］', AF, ex=(0, 0.5), en=(1, 0.5))
    d.edge(q4, q5, '［否］', AF)
    d.edge(q5, rG, '［是］', AF, ex=(0, 0.5), en=(1, 0.5))
    d.edge(q5, rR, '［否］', AF); d.edge(rR, e2, '', AF)
    d.edge(rA, v2, '', AF); d.edge(v2, qa, '', AF)
    d.edge(qa, a3, '［否］', J, ex=(1, 0.5), en=(0, 0.5), pts=[(480, 682), (480, 1038)])
    d.edge(a3, a1, '重新篩選', AF + 'dashed=1;', ex=(1, 0.5), en=(1, 0.75), pts=[(880, 1038), (880, 352)])
    d.edge(qa, m1, '［是］取下 AED', AF, ex=(0.5, 1), en=(0, 0.5), pts=[(VA, 914)])
    d.edge(rC, m1, '', AF, ex=(0, 0.5), en=(0.5, 0), pts=[(VM, 734)])
    d.edge(rG, m1, '', AF, ex=(0.5, 1), en=(1, 0.5), pts=[(VC, 914)])
    d.edge(m1, v3, '', AF); d.edge(v3, v4, '', AF); d.edge(v4, v5, '', AF)
    d.edge(v5, q6, '', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(q6, a4, '［是］', AF); d.edge(a4, e3, '', AF)
    d.edge(q6, e3, '［否］', AF, ex=(1, 0.5), en=(1, 0.5), pts=[(850, 1150), (850, 1314)])
    return d


def ad3():
    d = D('08_AD-03_志工資格與證照效期')
    lanes(d, ['志工', '系統', '計畫管理員'], 10, 860)
    J = AF + 'jumpStyle=arc;jumpSize=10;'
    def A(t, cx, y, w=220, h=48): return d.node(t, cx - w / 2, y, w, h, S_act)
    def Q(t, cx, y, w=150, h=76): return d.node(t, cx - w / 2, y, w, h, S_dec)
    V, S, M = 170, 470, 770
    s = d.node('', V - 12, 50, 24, 24, S_start)
    v1 = A('填寫申請、上傳<br>CPR＋AED 證書', V, 100)
    a1 = A('檢查年齡 ≥ 18、必填欄位，<br>向訓練單位查驗證書', S, 96, 250, 56)
    m1 = A('審核證書與資料', M, 100)
    q1 = Q('資料正確<br>且證書有效？', M, 180)
    m2 = A('退件並說明原因', M, 300, 180)
    a2 = A('啟用帳號，<br>可切換上線接受召喚', S, 194, 200)
    a3 = A('每日檢查證照效期', S, 300)
    q2 = Q('效期狀態？', S, 380, 130, 70)
    a4 = A('寄送複訓提醒', S, 490, 160)
    a5 = A('暫停召喚（保留帳號）', S, 600, 200)
    v2 = A('參加複訓並<br>上傳新證書', V, 600)
    m3 = A('審核複訓證書', M, 600)
    a6 = A('更新效期，恢復召喚', S, 720, 200)
    e1 = d.node('', S - 14, 800, 28, 28, S_end)
    d.edge(s, v1, '', AF)
    d.edge(v1, a1, '', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(a1, m1, '', AF, ex=(1, 0.5), en=(0, 0.5))
    d.edge(m1, q1, '', AF)
    d.edge(q1, a2, '［是］', AF, ex=(0, 0.5), en=(1, 0.5))
    d.edge(q1, m2, '［否］', AF)
    d.edge(m2, v1, '補件', AF, ex=(1, 0.5), en=(0.85, 0), pts=[(905, 324), (905, 80), (V + 110 * 0.7, 80)])
    d.edge(a2, a3, '', AF); d.edge(a3, q2, '', AF)
    d.edge(q2, a3, '［仍有效］', AF, ex=(1, 0.5), en=(1, 0.3), pts=[(595, 415), (595, 314)])
    d.edge(q2, a4, '［30 天內到期］', AF)
    d.edge(a4, a3, '', AF + 'dashed=1;', ex=(1, 0.5), en=(1, 0.75), pts=[(612, 514), (612, 336)])
    d.edge(q2, a5, '［已過期］', AF, ex=(0, 0.5), en=(0, 0.5), pts=[(342, 415), (342, 624)])
    d.edge(a4, v2, '提醒', J + 'dashed=1;', ex=(0, 0.5), en=(0.5, 0), pts=[(V, 514)])
    d.edge(a5, v2, '', AF, ex=(0, 0.5), en=(1, 0.5))
    d.edge(v2, m3, '', AF, ex=(0.5, 1), en=(0, 0.5), pts=[(V, 680), (640, 680), (640, 624)])
    d.edge(m3, a6, '［通過］', AF, ex=(0.5, 1), en=(1, 0.5), pts=[(M, 744)])
    d.edge(a6, e1, '', AF)
    return d


# =====================================================================
# 9. ERD（鴉爪符號）
# =====================================================================
def erd():
    d = D('09_ERD')
    ent = 'shape=rect;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacingLeft=8;spacingTop=2;fontSize=11;strokeWidth=1.4;'

    def E(name, zh, attrs, x, y, w=210, color=BLUE, fill=BLUE_L):
        rows = '<br>'.join(attrs)
        h = 34 + 15.5 * len(attrs)
        lab = '<div style="background:%s;margin:-2px -8px 4px -8px;padding:4px 8px;font-size:12px"><b>%s</b>　%s</div>%s' % (fill, name, zh, rows)
        return d.node(lab, x, y, w, h, ent + 'strokeColor=%s;fillColor=#ffffff;' % color)

    pk = lambda a: '<u><b>%s</b></u> (PK)' % a
    fk = lambda a: '<i>%s</i> (FK)' % a
    vol = E('VOLUNTEER', '志工', [pk('volunteer_id'), 'name', 'phone（加密）', 'volunteer_type', 'status', 'on_duty', 'rest_until', 'joined_at'], 40, 40, color=RED, fill=RED_L)
    cert = E('CERTIFICATE', '證照', [pk('cert_id'), fk('volunteer_id'), fk('reviewed_by'), 'cert_type', 'issuer', 'expiry_date', 'file_ref', 'review_status'], 40, 260, color=RED, fill=RED_L)
    ping = E('LOCATION_PING', '即時位置', [pk('ping_id'), fk('volunteer_id'), 'lat', 'lng', 'recorded_at（24h 刪除）'], 40, 480, color=RED, fill=RED_L)
    inv = E('INVITATION', '召喚（關聯實體）', [pk('incident_id') + '・' + fk(''), pk('volunteer_id') + '・' + fk(''), fk('aed_id'), 'invited_at', 'distance_m', 'response', 'responded_at', 'role', 'arrive_at'], 340, 40, 240, color=INK, fill=GRAY_L)
    rep = E('MISSION_REPORT', '任務回報', [pk('report_id'), fk('incident_id, volunteer_id'), 'did_cpr', 'used_aed', 'shocks', 'wellbeing', 'note'], 340, 320, 240, color=RED, fill=RED_L)
    care = E('CARE_TASK', '關懷任務', [pk('care_id'), fk('report_id'), fk('staff_id'), 'status', 'created_at', 'contacted_at'], 340, 540, 240, color=RED, fill=RED_L)
    inc = E('INCIDENT', 'OHCA 案件', [pk('incident_id'), fk('station_id'), fk('dispatcher_id'), 'created_at', 'lat', 'lng', 'address（加密）', 'place_type', 'checklist_ok', 'status', 'radius_m', 'ems_eta', 'closed_at'], 660, 40, 220, color=INK, fill=GRAY_L)
    sta = E('EMS_STATION', '消防分隊', [pk('station_id'), 'name', 'lat', 'lng'], 660, 370, 220, color=INK, fill=GRAY_L)
    staff = E('STAFF', '派遣員／管理員', [pk('staff_id'), 'name', 'role', 'unit'], 660, 500, 220, color=INK, fill=GRAY_L)
    aed = E('AED', 'AED 設備', [pk('aed_id'), fk('site_id'), 'placement', 'status', 'pad_expiry', 'battery_expiry', 'last_check'], 960, 40, 210, color=GRN, fill=GRN_L)
    site = E('AED_SITE', '設置場所', [pk('site_id'), 'name', 'site_type', 'address', 'lat', 'lng', 'manager_contact'], 960, 260, 210, color=GRN, fill=GRN_L)
    hours = E('OPENING_HOURS', '開放時間', [pk('site_id') + '・' + fk(''), pk('weekday'), 'open_time', 'close_time'], 960, 470, 210, color=GRN, fill=GRN_L)
    issue = E('AED_ISSUE', 'AED 異常回報', [pk('issue_id'), fk('aed_id'), fk('incident_id'), fk('reported_by'), 'reason', 'reported_at', 'resolved_at'], 960, 610, 210, color=GRN, fill=GRN_L)

    R = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=#3c4664;strokeWidth=1.3;fontSize=11;'
    one_many = R + 'startArrow=ERmandOne;endArrow=ERzeroToMany;startFill=0;endFill=0;'
    one_opt = R + 'startArrow=ERmandOne;endArrow=ERzeroToOne;startFill=0;endFill=0;'
    opt_many = R + 'startArrow=ERzeroToOne;endArrow=ERzeroToMany;startFill=0;endFill=0;'
    d.edge(vol, cert, '持有', R + 'startArrow=ERmandOne;endArrow=ERoneToMany;startFill=0;endFill=0;')
    d.edge(vol, ping, '回報', one_many, ex=(0, 0.6), en=(0, 0.3), pts=[(20, 172), (20, 509)])
    d.edge(vol, inv, '接收', one_many, ex=(1, 0.3), en=(0, 0.3))
    d.edge(inc, inv, '發出', R + 'startArrow=ERmandOne;endArrow=ERoneToMany;startFill=0;endFill=0;', ex=(0, 0.2), en=(1, 0.2))
    d.edge(aed, inv, '被指派取用', opt_many, ex=(0.2, 0), en=(0.8, 0), pts=[(1002, 14), (532, 14)])
    d.edge(inv, rep, '產生', one_opt)
    d.edge(rep, care, '觸發', one_opt)
    d.edge(sta, inc, '出勤', one_many, ex=(0.5, 0), en=(0.5, 1))
    d.edge(staff, inc, '受理', one_many, ex=(1, 0.3), en=(1, 0.8), pts=[(905, 520), (905, 290)])
    d.edge(staff, care, '負責', one_many, ex=(0, 0.6), en=(1, 0.5))
    d.edge(staff, cert, '審核', opt_many, ex=(0.3, 1), en=(1, 0.85), pts=[(726, 700), (300, 700), (300, 399)])
    d.edge(site, aed, '設置', R + 'startArrow=ERmandOne;endArrow=ERoneToMany;startFill=0;endFill=0;')
    d.edge(site, hours, '開放', one_many)
    d.edge(aed, issue, '發生', one_many, ex=(1, 0.5), en=(1, 0.3), pts=[(1200, 130), (1200, 640)])
    d.text('符號：┼ 恰好一、○┼ 零或一、○< 零到多、┼< 一到多。INVITATION 為 INCIDENT 與 VOLUNTEER 多對多關係的關聯實體；AED_ISSUE 另以 FK 連到 INCIDENT 與 VOLUNTEER（圖中省略連線）。',
           40, 760, 1160, 30, 'fontSize=11;fontColor=#6b7491;')
    return d


# =====================================================================
# 10～11. 甘特圖與 CPA 網路圖
# =====================================================================
TASKS = [  # 代號, 名稱, 前置, O, R, P（週）；本專案範圍到計畫書與可操作 Prototype，不含正式上線
    ('A', '問題研究與標竿分析', '', 0.5, 1, 1.5),
    ('B', '範疇界定與需求分析', 'A', 0.5, 1, 2),
    ('C', '替代方案與可行性分析', 'B', 1, 1.5, 2),
    ('D', '使用案例與 DFD 分析', 'B', 1, 1.5, 2.5),
    ('E', '活動圖、ERD 與正規化', 'D', 1, 1.5, 2),
    ('F', '介面與系統架構設計', 'D', 0.5, 1, 1.5),
    ('G', '可操作 Prototype 開發與部署', 'E,F', 2, 3, 4),
    ('H', '自動化測試與修正', 'G', 0.5, 1, 1.5),
    ('I', '時程規劃與風險分析', 'C', 0.5, 0.5, 1),
    ('J', '測試、導入與維護計畫', 'F', 0.5, 1, 1.5),
    ('K', '系統專案計畫書撰寫與整合', 'H,I,J', 1, 1.5, 2),
]

START = (2026, 10, 1)      # 開始日
DEADLINE = (2026, 12, 18)  # 最晚完成日


def cpa():
    et = {t[0]: (t[3] + 4 * t[4] + t[5]) / 6 for t in TASKS}
    pre = {t[0]: [p for p in t[2].split(',') if p] for t in TASKS}
    es, ef = {}, {}
    for t in TASKS:
        k = t[0]
        es[k] = max([ef[p] for p in pre[k]] or [0])
        ef[k] = es[k] + et[k]
    total = max(ef.values())
    lf, ls = {}, {}
    for t in reversed(TASKS):
        k = t[0]
        succ = [s[0] for s in TASKS if k in pre[s[0]]]
        lf[k] = min([ls[s] for s in succ] or [total])
        ls[k] = lf[k] - et[k]
    slack = {k: abs(round(lf[k] - ef[k], 2)) for k in et}
    ls = {k: abs(round(v, 4)) for k, v in ls.items()}
    return et, es, ef, ls, lf, slack, total


def gantt():
    d = D('10_甘特圖')
    et, es, ef, ls, lf, slack, total = cpa()
    import datetime
    start, dead = datetime.date(*START), datetime.date(*DEADLINE)
    dead_w = (dead - start).days / 7 + 1 / 7          # 截止日當天結束
    weeks = math.ceil(dead_w)
    x0, y0, cw, rh = 270, 60, 62, 34
    d.node('工作項目', 20, y0 - 40, 250, 40, 'rounded=0;html=1;fillColor=#16213e;fontColor=#ffffff;fontStyle=1;strokeColor=#16213e;align=left;spacingLeft=10;fontSize=12;')
    segs, w = [], 0
    while start + datetime.timedelta(weeks=w) <= dead:
        a = start + datetime.timedelta(weeks=w)
        segs.append([a, min(a + datetime.timedelta(days=6), dead)])
        w += 1
    if len(segs) > 1 and (segs[-1][1] - segs[-1][0]).days < 3:   # 最後不足 3 天併入前一週
        last = segs.pop(); segs[-1][1] = last[1]
    for w, (a, b) in enumerate(segs):
        wd = cw * ((b - a).days + 1) / 7
        d.node('W%d<br><span style="font-size:9px">%d/%d–%d/%d</span>' % (w + 1, a.month, a.day, b.month, b.day),
               x0 + w * cw, y0 - 40, wd, 40, 'rounded=0;html=1;fillColor=#16213e;fontColor=#ffffff;strokeColor=#2a355a;fontSize=10;')
    for i, t in enumerate(TASKS):
        y = y0 + i * rh
        k = t[0]
        crit = slack[k] < 0.01
        bg = '#ffffff' if i % 2 == 0 else '#fafbfd'
        d.node('<b>%s</b>　%s' % (k, t[1]), 20, y, 250, rh, 'rounded=0;html=1;fillColor=%s;strokeColor=#e2e5ee;align=left;spacingLeft=10;fontSize=12;' % bg)
        d.node('', x0, y, dead_w * cw, rh, 'rounded=0;html=1;fillColor=%s;strokeColor=#e2e5ee;' % bg)
        d.node('%.1f 週' % et[k], x0 + es[k] * cw, y + 7, et[k] * cw, rh - 14, 'rounded=1;arcSize=30;html=1;fillColor=%s;strokeColor=none;fontColor=#ffffff;fontSize=10;fontStyle=1;' % (RED if crit else BLUE))
        if not crit:
            d.node('', x0 + ef[k] * cw, y + 14, slack[k] * cw, rh - 28, 'rounded=0;html=1;fillColor=none;strokeColor=%s;dashed=1;' % BLUE)
    ybot = y0 + len(TASKS) * rh
    xd = x0 + dead_w * cw
    d.node('', xd, y0 - 40, 1, ybot - y0 + 52, 'rounded=0;html=1;fillColor=none;strokeColor=%s;dashed=1;strokeWidth=2;' % RED)
    d.text('<b>12/18 繳交</b>', xd - 70, ybot + 2, 68, 18, 'fontSize=10;fontColor=%s;align=right;' % RED)
    yb = ybot + 26
    d.node('', 20, yb, 18, 12, 'rounded=1;fillColor=%s;strokeColor=none;' % RED)
    d.text('關鍵路徑（Slack = 0）', 42, yb - 5, 160, 20, 'fontSize=11;')
    d.node('', 200, yb, 18, 12, 'rounded=1;fillColor=%s;strokeColor=none;' % BLUE)
    d.text('非關鍵工作（虛線框＝寬裕時間）', 222, yb - 5, 220, 20, 'fontSize=11;')
    end = start + datetime.timedelta(days=round(total * 7) - 1)
    d.text('2026/10/1 開始，總工期 %.1f 週，預計 %d/%d 完成，保留 %d 天緩衝至 12/18。每格＝1 週。'
           % (total, end.month, end.day, (dead - end).days), 450, yb - 5, 520, 20, 'fontSize=11;')
    return d


def cpa_network():
    d = D('11_CPA網路圖')
    et, es, ef, ls, lf, slack, total = cpa()
    pos = {'A': (20, 200), 'B': (200, 200), 'C': (380, 20), 'D': (380, 200), 'I': (560, 20), 'E': (560, 200),
           'F': (560, 380), 'J': (740, 380), 'G': (740, 200), 'H': (920, 200), 'K': (1100, 200)}
    ids = {}
    names = {t[0]: t[1] for t in TASKS}
    for k, (x, y) in pos.items():
        crit = slack[k] < 0.01
        lab = ('<b>%s</b> %s<hr style="margin:2px 0">ET %.2f<br>ES %.2f｜EF %.2f<br>LS %.2f｜LF %.2f<br><b>Slack %.2f</b>'
               % (k, names[k], et[k], es[k], ef[k], ls[k], lf[k], slack[k]))
        ids[k] = d.node(lab, x, y, 150, 112, 'rounded=1;arcSize=8;whiteSpace=wrap;html=1;fontSize=10;strokeWidth=%s;fillColor=%s;strokeColor=%s;'
                        % (2.4 if crit else 1.2, RED_L if crit else '#ffffff', RED if crit else BLUE))
    for t in TASKS:
        for p in [x for x in t[2].split(',') if x]:
            crit = slack[p] < 0.01 and slack[t[0]] < 0.01 and abs(ef[p] - es[t[0]]) < 0.01
            en = {('I', 'K'): (0.5, 0), ('J', 'K'): (0.5, 1), ('F', 'G'): (0.5, 1)}.get((p, t[0]), (0, 0.5))
            d.edge(ids[p], ids[t[0]], '', 'endArrow=classic;strokeWidth=%s;strokeColor=%s;' % (2.4 if crit else 1.2, RED if crit else '#8a90a6'), ex=(1, 0.5), en=en)
    path = [t[0] for t in TASKS if slack[t[0]] < 0.01]
    d.text('<b>關鍵路徑</b>：%s，總工期 %.2f 週。ET＝(O＋4R＋P)／6；Slack＝LF－EF。' % (' → '.join(path), total), 20, 575, 900, 24, 'fontSize=12;')
    return d


def main():
    os.makedirs(SRC, exist_ok=True)
    os.makedirs(PNG, exist_ok=True)
    ds = [architecture(), usecase(), dfd_context(), dfd_level0(), dfd_level1(), ad1(), ad2(), ad3(), erd(), gantt(), cpa_network()]
    for d in ds:
        src = d.save()
        out = os.path.join(PNG, d.name + '.png')
        subprocess.run([DRAWIO, '-x', '-f', 'png', '-s', '2', '-b', '16', '-o', out, src], check=True, capture_output=True)
        print('OK', d.name)
    et, es, ef, ls, lf, slack, total = cpa()
    for t in TASKS:
        k = t[0]
        print(k, t[1], t[2], t[3], t[4], t[5], round(et[k], 2), round(es[k], 2), round(ef[k], 2), round(ls[k], 2), round(lf[k], 2), slack[k])
    print('total', round(total, 2))


if __name__ == '__main__':
    main()
