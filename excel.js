/* Pembuat file .xlsx sederhana tanpa pustaka luar, supaya tetap jalan saat offline.
   SipealExcel([{ nama, lebar: [..], baris: [[..]] }]) -> Blob. Sel: angka, teks, atau { tgl: 'YYYY-MM-DD' }. */
window.SipealExcel = function (sheets) {
  'use strict';
  var enc = new TextEncoder();
  function x(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function kolom(i) { return String.fromCharCode(65 + i); }
  /* Sel: angka, teks, { tgl }, atau { f: rumus, v: hasil }.
     Baris: array biasa, atau { sel: [..], gaya: 'kepala' | 'grup' | 'total', lipat: true }. */
  var GAYA_TEKS = { kepala: 1, grup: 4, total: 5, pilih: 7 };
  function sel(v, r, c, gaya) {
    var ref = ' r="' + kolom(c) + (r + 1) + '"', angka = gaya === 'total' ? 6 : 3;
    if (v && v.tgl) return '<c' + ref + ' s="2"><v>' + (Date.parse(v.tgl + 'T00:00:00Z') / 86400000 + 25569) + '</v></c>';
    if (v && v.f) {
      var teks = typeof v.v === 'string';
      return '<c' + ref + ' s="' + (v.tanggal ? 2 : angka) + '"' + (teks ? ' t="str"' : '') + '><f>' + x(v.f) + '</f><v>' + (teks ? x(v.v) : v.v) + '</v></c>';
    }
    if (v && v.gaya) { gaya = v.gaya; v = v.v; }
    if (typeof v === 'number') return '<c' + ref + ' s="' + angka + '"><v>' + v + '</v></c>';
    var s = GAYA_TEKS[gaya] ? ' s="' + GAYA_TEKS[gaya] + '"' : '';
    if (v === '' || v == null) return s ? '<c' + ref + s + '/>' : '';
    return '<c' + ref + ' t="inlineStr"' + s + '><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
  }
  function lembar(s) {
    return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + (s.beku || 1) + '" topLeftCell="A' + ((s.beku || 1) + 1) + '" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15" outlineLevelRow="1"/>' +
      '<cols>' + s.lebar.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (w || 8) + '" customWidth="1"' + (w ? '' : ' hidden="1"') + '/>'; }).join('') + '</cols>' +
      '<sheetData>' + s.baris.map(function (b, r) {
        var daftar = Array.isArray(b) ? b : b.sel, gaya = r === 0 ? 'kepala' : b.gaya;
        return '<row r="' + (r + 1) + '"' + (b.lipat ? ' outlineLevel="1"' : '') + '>' + daftar.map(function (v, c) { return sel(v, r, c, gaya); }).join('') + '</row>';
      }).join('') + '</sheetData>' +
      (s.filter ? '<autoFilter ref="A1:' + kolom(s.lebar.length - 1) + s.baris.length + '"/>' : '') +
      (s.pilihan ? '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + s.pilihan.sel + '"><formula1>' + s.pilihan.dari + '</formula1></dataValidation></dataValidations>' : '') +
      '</worksheet>';
  }
  var OD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  var berkas = [
    ['[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>'; }).join('') + '</Types>'],
    ['_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + OD + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + OD + '"><sheets>' + sheets.map(function (s, i) { return '<sheet name="' + x(s.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + OD + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId99" Type="' + OD + '/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B5F46"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EFE6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf/><xf fontId="2" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="3" applyNumberFormat="1"/><xf fontId="1" fillId="3" applyFont="1" applyFill="1"/><xf fontId="1" fillId="4" applyFont="1" applyFill="1"/><xf numFmtId="3" fontId="1" fillId="4" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf fontId="1" fillId="5" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']
  ].concat(sheets.map(function (s, i) { return ['xl/worksheets/sheet' + (i + 1) + '.xml', lembar(s)]; }));

  /* ZIP tanpa kompresi */
  var tabel = [], n, k, c;
  for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tabel[n] = c >>> 0; }
  function crc(d) { var v = 0xFFFFFFFF, i; for (i = 0; i < d.length; i++) v = tabel[(v ^ d[i]) & 255] ^ (v >>> 8); return (v ^ 0xFFFFFFFF) >>> 0; }
  function kepala(ukuran, isian) { var a = new Uint8Array(ukuran), dv = new DataView(a.buffer); isian.forEach(function (f) { dv[f[1] === 4 ? 'setUint32' : 'setUint16'](f[0], f[2], true); }); return a; }
  var bagian = [], pusat = [], posisi = 0, ukuranPusat = 0;
  berkas.forEach(function (f) {
    var nama = enc.encode(f[0]), data = enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + f[1]), s = crc(data);
    var lokal = kepala(30, [[0, 4, 0x04034b50], [4, 2, 20], [12, 2, 33], [14, 4, s], [18, 4, data.length], [22, 4, data.length], [26, 2, nama.length]]);
    var cd = kepala(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [14, 2, 33], [16, 4, s], [20, 4, data.length], [24, 4, data.length], [28, 2, nama.length], [42, 4, posisi]]);
    bagian.push(lokal, nama, data); pusat.push(cd, nama);
    posisi += 30 + nama.length + data.length; ukuranPusat += 46 + nama.length;
  });
  var akhir = kepala(22, [[0, 4, 0x06054b50], [8, 2, berkas.length], [10, 2, berkas.length], [12, 4, ukuranPusat], [16, 4, posisi]]);
  return new Blob(bagian.concat(pusat, [akhir]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};
