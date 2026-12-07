// =====================================================================
//  ตัวสร้างไฟล์ .xlsx แบบมี "กราฟของ Excel จริง" (แก้ไขต่อใน Excel ได้ ไม่ใช่รูปภาพ)
//  SheetJS รุ่นฟรีสร้างกราฟ/สีพื้นไม่ได้ → เขียนส่วนประกอบ OOXML เองแล้วบีบเป็นไฟล์ด้วย JSZip (ต้องโหลด JSZip ก่อนเรียก build)
//
//  BPXlsx.build({ sheets: [{ name, rows, cols, freeze, filter, charts }] }) → Promise<Blob>
//    rows   : [[ค่า | {v, s:'สไตล์'} | null, ...], ...]   (แถวแรก = แถว 1)
//    cols   : [ความกว้างตัวอักษร, ...]
//    freeze : { row: จำนวนแถวที่ตรึง, col: จำนวนคอลัมน์ที่ตรึง }
//    filter : 'A1:H20'
//    charts : [{ kind:'bar'|'barh'|'line', stacked, title, xTitle, yTitle, yMin, yMax, legend,
//               anchor:{ col, row, cx, cy },                    (col/row นับจาก 0, cx/cy หน่วย EMU)
//               series:[{ name, sheet, catCol, valCol, r1, r2, color, dash, marker, labels, dpts:[{idx,color}] }] }]
//    สไตล์: h หัวตาราง · txt ข้อความมีกรอบ · int จำนวนเต็ม · dec ทศนิยม 1 ตำแหน่ง · pct เปอร์เซ็นต์ · ok/bad/none ข้อความพื้นเขียว/แดง/เทา
//           title หัวเรื่อง · note ตัวเอียงสีเทา · b ตัวหนา · tb/ti/tp แถวรวม (ข้อความ/จำนวน/เปอร์เซ็นต์)
// =====================================================================
(() => {
'use strict';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const esc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colL = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const safeName = (n, used) => { let b = String(n).replace(/[\[\]:*?\/\\]/g, ' ').trim().slice(0, 31) || 'Sheet', x = b, i = 2; while (used.has(x.toLowerCase())) x = b.slice(0, 28) + ' ' + i++; used.add(x.toLowerCase()); return x; };
const q = name => `'${name.replace(/'/g, "''")}'`;

// ---------- สไตล์ ----------
const STYLE_NAMES = ['default', 'h', 'txt', 'int', 'pct', 'ok', 'bad', 'none', 'title', 'note', 'b', 'ti', 'tp', 'tb', 'dec'];
const SID = Object.fromEntries(STYLE_NAMES.map((n, i) => [n, i]));
function stylesXml() {
  const f = (sz, extra) => `<font><sz val="${sz}"/>${extra || ''}<name val="Tahoma"/><family val="2"/></font>`;
  const fonts = [f(11), f(11, '<b/>'), f(14, '<b/>'), f(10, '<i/><color rgb="FF666666"/>')];
  const fill = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', fill('D9E4F5'), fill('DDF3E0'), fill('FADBD8'), fill('F0EFEC'), fill('EFEFEF')];
  const bd = '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>';
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', bd];
  // numFmt 164 = 0.0% · 165 = 0.0
  const xf = (font, fillId, border, numFmt, align) => `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fillId}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"${align ? ' applyAlignment="1"' : ''}>${align || ''}</xf>`;
  const center = '<alignment horizontal="center" vertical="center" wrapText="1"/>', top = '<alignment vertical="top" wrapText="1"/>';
  const xfs = [
    xf(0, 0, 0, 0), xf(1, 2, 1, 0, center), xf(0, 0, 1, 0, top), xf(0, 0, 1, 3), xf(0, 0, 1, 164), xf(0, 3, 1, 0), xf(0, 4, 1, 0), xf(0, 5, 1, 0),
    xf(2, 0, 0, 0), xf(3, 0, 0, 0), xf(1, 0, 0, 0), xf(1, 6, 1, 3), xf(1, 6, 1, 164), xf(1, 6, 1, 0), xf(0, 0, 1, 165)];
  return XML + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>` +
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

// ---------- แผ่นงาน ----------
function sheetXml(sh, hasDrawing) {
  let maxC = 0;
  const rowsX = sh.rows.map((row, ri) => {
    const cells = (row || []).map((cell, ci) => {
      if (cell == null || cell === '') return '';
      maxC = Math.max(maxC, ci + 1);
      const v = (typeof cell === 'object') ? cell.v : cell, sn = typeof cell === 'object' && cell.s ? cell.s : (typeof v === 'number' ? 'int' : 'txt'), s = SID[sn] != null ? SID[sn] : 0, r = colL(ci) + (ri + 1);
      if (v == null || v === '') return `<c r="${r}" s="${s}"/>`;
      return typeof v === 'number' && isFinite(v) ? `<c r="${r}" s="${s}"><v>${v}</v></c>` : `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return cells ? `<row r="${ri + 1}">${cells}</row>` : '';
  }).join('');
  const fr = sh.freeze, pane = fr && (fr.row || fr.col) ? `<pane${fr.col ? ` xSplit="${fr.col}"` : ''}${fr.row ? ` ySplit="${fr.row}"` : ''} topLeftCell="${colL(fr.col || 0)}${(fr.row || 0) + 1}" activePane="${fr.row && fr.col ? 'bottomRight' : fr.row ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : '';
  const cols = sh.cols && sh.cols.length ? `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const dim = sh.rows.length ? `<dimension ref="A1:${colL(Math.max(0, maxC - 1))}${sh.rows.length}"/>` : '<dimension ref="A1"/>';
  return XML + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${dim}` +
    `<sheetViews><sheetView workbookViewId="0"${sh.first ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowsX}</sheetData>` +
    (sh.filter ? `<autoFilter ref="${sh.filter}"/>` : '') +
    `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>` +
    (hasDrawing ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
}

// ---------- กราฟ ----------
const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const rich = (t, sz, bold) => `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${bold ? 1 : 0}"/></a:pPr><a:r><a:rPr lang="th-TH" sz="${sz}" b="${bold ? 1 : 0}"/><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/>`;
const solid = c => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
function serXml(ch, s, i, byName) {
  const rows = (byName[s.sheet] || { rows: [] }).rows, idx = []; for (let r = s.r1; r <= s.r2; r++) idx.push(r);
  const cell = (r, c) => { const x = (rows[r - 1] || [])[c]; return x != null && typeof x === 'object' ? x.v : x; };
  const cats = idx.map(r => cell(r, s.catCol)), vals = idx.map(r => cell(r, s.valCol));
  const range = c => `${q(s.sheet)}!$${colL(c)}$${s.r1}:$${colL(c)}$${s.r2}`;
  const isLine = ch.kind === 'line';
  let x = `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx>`;
  x += isLine ? `<c:spPr><a:ln w="${s.dash ? 12700 : 22225}" cap="rnd">${solid(s.color)}${s.dash ? '<a:prstDash val="dash"/>' : ''}<a:round/></a:ln></c:spPr>` : `<c:spPr>${solid(s.color)}</c:spPr><c:invertIfNegative val="0"/>`;
  if (isLine) {
    x += s.marker ? `<c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr>${solid(s.color)}<a:ln><a:noFill/></a:ln></c:spPr></c:marker>` : '<c:marker><c:symbol val="none"/></c:marker>';
    (s.dpts || []).forEach(d => { x += `<c:dPt><c:idx val="${d.idx}"/><c:marker><c:symbol val="circle"/><c:size val="8"/><c:spPr>${solid(d.color)}<a:ln><a:noFill/></a:ln></c:spPr></c:marker><c:bubble3D val="0"/><c:spPr>${solid(d.color)}<a:ln w="22225" cap="rnd">${solid(s.color)}<a:round/></a:ln></c:spPr></c:dPt>`; });
  }
  if (s.labels) x += `<c:dLbls><c:numFmt formatCode="#,##0;;" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="1">${solid('FFFFFF')}</a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr><c:dLblPos val="ctr"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
  x += `<c:cat><c:strRef><c:f>${esc(range(s.catCol))}</c:f><c:strCache><c:ptCount val="${cats.length}"/>${cats.map((v, k) => `<c:pt idx="${k}"><c:v>${esc(v == null ? '' : v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat>`;
  x += `<c:val><c:numRef><c:f>${esc(range(s.valCol))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, k) => typeof v === 'number' ? `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>` : '').join('')}</c:numCache></c:numRef></c:val>`;
  return x + (isLine ? '<c:smooth val="0"/>' : '') + '</c:ser>';
}
function chartXml(ch, byName) {
  const sers = ch.series.map((s, i) => serXml(ch, s, i, byName)).join(''), horiz = ch.kind === 'barh';
  const plot = ch.kind === 'line' ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:axId val="10"/><c:axId val="100"/></c:lineChart>`
    : `<c:barChart><c:barDir val="${horiz ? 'bar' : 'col'}"/><c:grouping val="${ch.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${sers}<c:gapWidth val="60"/>${ch.stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="10"/><c:axId val="100"/></c:barChart>`;
  const axT = t => t ? `<c:title>${rich(t, 900, false)}</c:title>` : '';
  const grid = '<c:majorGridlines><c:spPr><a:ln w="6350">' + solid('D9D9D9') + '</a:ln></c:spPr></c:majorGridlines>';
  const catAx = `<c:catAx><c:axId val="10"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/>${axT(ch.xTitle)}<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="100"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
  const valAx = `<c:valAx><c:axId val="100"/><c:scaling><c:orientation val="minMax"/>${ch.yMax != null ? `<c:max val="${ch.yMax}"/>` : ''}${ch.yMin != null ? `<c:min val="${ch.yMin}"/>` : ''}</c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'b' : 'l'}"/>${grid}${axT(ch.yTitle)}<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="10"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  return XML + `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ${A} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>` +
    (ch.title ? `<c:title>${rich(ch.title, 1100, true)}</c:title><c:autoTitleDeleted val="0"/>` : '<c:autoTitleDeleted val="1"/>') +
    `<c:plotArea><c:layout/>${plot}${catAx}${valAx}</c:plotArea>${ch.legend === false ? '' : '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>'}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}
function drawingXml(charts) {
  return XML + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' + A + '>' + charts.map((ch, i) => {
    const a = ch.anchor || { col: 0, row: 0, cx: 5400000, cy: 2700000 };
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>${a.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${a.cx}" cy="${a.cy}"/>` +
      `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;
  }).join('') + '</xdr:wsDr>';
}
const rels = list => XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join('') + '</Relationships>';

async function build(spec) {
  if (!window.JSZip) throw new Error('JSZip not loaded');
  const used = new Set(), sheets = spec.sheets.map((s, i) => Object.assign({}, s, { name: safeName(s.name, used), first: i === 0 })), byName = Object.fromEntries(sheets.map(s => [s.name, s]));
  // ชื่อแผ่นที่กราฟอ้างถึง ต้องใช้ชื่อหลังตัดอักขระต้องห้ามแล้ว
  sheets.forEach((s, i) => (s.charts || []).forEach(ch => ch.series.forEach(se => { const src = spec.sheets.findIndex(x => x.name === se.sheet); if (src >= 0) se.sheet = sheets[src].name; })));
  const zip = new JSZip(), ct = [], wbRels = [], nCharts = { n: 0 }, drawings = [];
  const put = (name, data) => zip.file(name, data, { createFolders: false });   // ไม่สร้างรายการโฟลเดอร์ใน zip (บางโปรแกรมไม่ชอบ)
  sheets.forEach((s, i) => {
    const charts = s.charts || [], n = i + 1;
    put(`xl/worksheets/sheet${n}.xml`, sheetXml(s, charts.length > 0));
    ct.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    wbRels.push([`rId${n}`, 'worksheet', `worksheets/sheet${n}.xml`]);
    if (charts.length) {
      const d = drawings.length + 1; drawings.push(d);
      put(`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['rId1', 'drawing', `../drawings/drawing${d}.xml`]]));
      put(`xl/drawings/drawing${d}.xml`, drawingXml(charts));
      ct.push(`<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      const dr = charts.map((ch, k) => { const cn = ++nCharts.n; put(`xl/charts/chart${cn}.xml`, chartXml(ch, byName)); ct.push(`<Override PartName="/xl/charts/chart${cn}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`); return [`rId${k + 1}`, 'chart', `../charts/chart${cn}.xml`]; });
      put(`xl/drawings/_rels/drawing${d}.xml.rels`, rels(dr));
    }
  });
  const sn = sheets.length;
  wbRels.push([`rId${sn + 1}`, 'styles', 'styles.xml']);
  put('xl/styles.xml', stylesXml());
  put('xl/workbook.xml', XML + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  put('xl/_rels/workbook.xml.rels', rels(wbRels));
  put('_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']]));
  put('[Content_Types].xml', XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ct.join('')}</Types>`);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
window.BPXlsx = { build, colL };
})();
