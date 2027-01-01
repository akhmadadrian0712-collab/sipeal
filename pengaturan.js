/* Halaman Pengaturan: akun, tampilan, data, bantuan. */
(function () {
  'use strict';
  var S = window.Sipeal;
  var $ = function (q) { return document.querySelector(q); };
  var KEY_TEMA = 'sipeal.keuangan.tema';
  var page = $('#setPage');

  /* Tombol kembali di HP menutup halaman ini, bukan keluar dari aplikasi */
  function buka() { page.hidden = false; history.pushState({ set: 1 }, ''); $('#setKembali').focus(); }
  function tutup() { if (history.state && history.state.set) history.back(); page.hidden = true; }
  $('#setBuka').addEventListener('click', buka);
  $('#setKembali').addEventListener('click', tutup);
  window.addEventListener('popstate', function () { page.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !page.hidden) tutup(); });

  /* Status singkat di kepala aplikasi mengikuti status akun */
  var status = $('#akunStatus'), singkat = $('#statusSingkat');
  function salinStatus() { singkat.textContent = status.textContent.split(' · ')[0]; }
  new MutationObserver(salinStatus).observe(status, { childList: true, characterData: true, subtree: true });
  salinStatus();

  /* Tema */
  function pakaiTema(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    Array.prototype.forEach.call(document.querySelectorAll('[data-tema]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tema') === t ? 'true' : 'false'); });
  }
  var tema = 'ikut';
  try { tema = localStorage.getItem(KEY_TEMA) || 'ikut'; } catch (e) {}
  pakaiTema(tema);
  Array.prototype.forEach.call(document.querySelectorAll('[data-tema]'), function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-tema');
      try { localStorage.setItem(KEY_TEMA, t); } catch (e) {}
      pakaiTema(t);
    });
  });

  /* Warna */
  var KEY_WARNA = 'sipeal.keuangan.warna';
  var META = {"samudra": ["#EAF1F8", "#0A1422"], "senja": ["#FBF3EA", "#17100B"], "lavender": ["#F1EFFB", "#110E22"], "grafit": ["#F2F2EE", "#0E0F0C"]};
  function pakaiWarna(n, render) {
    var root = document.documentElement, ada = n && META[n];
    if (ada) root.setAttribute('data-warna', n); else { n = ''; root.removeAttribute('data-warna'); }
    Array.prototype.forEach.call(document.querySelectorAll('button[data-warna]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-warna') === n ? 'true' : 'false'); });
    var mt = document.querySelectorAll('meta[name="theme-color"]'), dasar = ['#EDF0F4', '#0C1220'];
    Array.prototype.forEach.call(mt, function (m) { var gelap = (m.getAttribute('media') || '').indexOf('dark') >= 0; m.setAttribute('content', (ada ? META[n] : dasar)[gelap ? 1 : 0]); });
    if (render && S && S.renderAll) S.renderAll();   // warna dompet ikut berganti
  }
  var warna = '';
  try { warna = localStorage.getItem(KEY_WARNA) || ''; } catch (e) {}
  pakaiWarna(warna, false);
  Array.prototype.forEach.call(document.querySelectorAll('button[data-warna]'), function (b) {
    b.addEventListener('click', function () {
      var n = b.getAttribute('data-warna');
      try { if (n) localStorage.setItem(KEY_WARNA, n); else localStorage.removeItem(KEY_WARNA); } catch (e) {}
      pakaiWarna(n, true);
    });
  });

  /* Data */
  $('#setImpor').addEventListener('click', function () { tutup(); $('#fileImpor').click(); });
  function sel(v) {
    v = String(v);
    if (/^[=+\-@]/.test(v)) v = "'" + v;   // supaya tidak dijalankan sebagai rumus di Excel
    return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function unduh(blob, ext) {
    var a = document.createElement('a'), d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    a.href = URL.createObjectURL(blob); a.download = 'sipeal-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function catatan() {
    var nama = {}; S.state.dompet.forEach(function (d) { nama[d.id] = d.nama; });
    var tx = S.state.tx.filter(function (t) { return !t.contoh; }).sort(function (a, b) { return a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : a.t - b.t; });
    return tx.map(function (t) { return [t.tgl, t.nama, t.tipe, t.sub, t.jumlah, nama[t.w] || '', nama[t.ke] || '']; });
  }
  var KEPALA = ['tanggal', 'nama', 'jenis', 'kategori', 'jumlah', 'dompet', 'ke dompet'];

  $('#setExcel').addEventListener('click', function () {
    if (!catatan().length) { S.toast('Belum ada catatan untuk diekspor'); return; }
    unduh(window.SipealExcel(window.SipealRekap(S.state)), 'xlsx');
    S.toast('File Excel diunduh');
  });

  $('#setEkspor').addEventListener('click', function () {
    var tx = catatan();
    if (!tx.length) { S.toast('Belum ada catatan untuk diekspor'); return; }
    unduh(new Blob(['\ufeff' + [KEPALA].concat(tx).map(function (r) { return r.map(sel).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'csv');
    S.toast(tx.length + ' catatan diekspor');
  });
})();
