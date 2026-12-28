/* Susunan lembar Excel: dikelompokkan per jenis dan metode (dompet).
   Subtotal memakai rumus, rinciannya bisa dilipat lewat tombol +/- di Excel. */
window.SipealRekap = function (state) {
  'use strict';
  var dompet = {}; state.dompet.forEach(function (d) { dompet[d.id] = d.nama; });
  function urutWaktu(a, b) { return a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : a.t - b.t; }
  var tx = state.tx.filter(function (t) { return !t.contoh; }).sort(urutWaktu);
  function w(t) { return dompet[t.w] ? t.w : state.dompet[0].id; }
  function huruf(i) { return String.fromCharCode(65 + i); }
  function jumlahkan(daftar, f) { return daftar.reduce(function (a, x) { return a + f(x); }, 0); }
  function kelompok(daftar, kunci) {
    var peta = {}, urut = [];
    daftar.forEach(function (x) { var k = kunci(x); if (!peta[k]) { peta[k] = []; urut.push(k); } peta[k].push(x); });
    return urut.map(function (k) { return { nama: k, isi: peta[k] }; });
  }
  /* Menambah satu kelompok: judul, rincian (bisa dilipat), lalu subtotal. kolomTotal = indeks kolom yang dijumlah. */
  function blok(baris, judul, rincian, kolomTotal, labelTotal, lebar) {
    baris.push({ gaya: 'grup', sel: [judul].concat(new Array(lebar - 1).fill('')) });
    var dari = baris.length + 1;
    rincian.forEach(function (r) { baris.push({ lipat: true, sel: r }); });
    var sampai = baris.length, total = new Array(lebar).fill('');
    total[0] = labelTotal;
    kolomTotal.forEach(function (k) {
      total[k] = { f: 'SUBTOTAL(9,' + huruf(k) + dari + ':' + huruf(k) + sampai + ')', v: jumlahkan(rincian, function (r) { return typeof r[k] === 'number' ? r[k] : 0; }) };
    });
    baris.push({ gaya: 'total', sel: total }, []);
    return { baris: sampai + 1, total: total };
  }

  /* 1. Per jenis, lalu per kategori */
  var jenis = [['tanggal', 'nama', 'kategori', 'metode', 'jumlah']];
  ['Pemasukan', 'Pengeluaran', 'Tagihan', 'Tabungan', 'Transfer'].forEach(function (tipe) {
    kelompok(tx.filter(function (t) { return t.tipe === tipe; }), function (t) { return t.sub; }).forEach(function (g) {
      blok(jenis, tipe + ' · ' + g.nama, g.isi.map(function (t) {
        return [{ tgl: t.tgl }, t.nama, t.sub, tipe === 'Transfer' ? dompet[w(t)] + ' → ' + (dompet[t.ke] || '?') : dompet[w(t)], t.jumlah];
      }), [4], 'Total ' + g.nama, 5);
    });
  });

  /* 2. Per metode: uang masuk dan keluar tiap dompet */
  var metode = [['tanggal', 'nama', 'jenis', 'kategori', 'masuk', 'keluar']], saldo = [];
  state.dompet.forEach(function (d) {
    var isi = [];
    tx.forEach(function (t) {
      var masuk = (t.tipe === 'Pemasukan' && w(t) === d.id) || (t.tipe === 'Transfer' && t.ke === d.id);
      var keluar = !masuk && w(t) === d.id && t.tipe !== 'Pemasukan';
      if (masuk || keluar) isi.push([{ tgl: t.tgl }, t.nama, t.tipe, t.sub, masuk ? t.jumlah : '', keluar ? t.jumlah : '']);
    });
    var m = jumlahkan(isi, function (r) { return r[4] || 0; }), k = jumlahkan(isi, function (r) { return r[5] || 0; });
    saldo.push([d.nama, d.saldoAwal, m, k]);
    if (isi.length) blok(metode, d.nama, isi, [4, 5], 'Total ' + d.nama, 6);
  });

  /* 0. Ringkasan */
  var ringkas = [['ringkasan', 'awal', 'masuk', 'keluar', 'saldo']];
  ringkas.push({ gaya: 'grup', sel: ['Per metode (dompet)', '', '', '', ''] });
  var r1 = ringkas.length + 1;
  saldo.forEach(function (s) { var r = ringkas.length + 1; ringkas.push([s[0], s[1], s[2], s[3], { f: 'B' + r + '+C' + r + '-D' + r, v: s[1] + s[2] - s[3] }]); });
  var r2 = ringkas.length;
  ringkas.push({ gaya: 'total', sel: ['Total'].concat([1, 2, 3, 4].map(function (k) {
    return { f: 'SUM(' + huruf(k) + r1 + ':' + huruf(k) + r2 + ')', v: jumlahkan(saldo, function (s) { return k === 4 ? s[1] + s[2] - s[3] : s[k]; }) };
  })) }, []);
  ringkas.push({ gaya: 'grup', sel: ['Per jenis transaksi', 'jumlah', '', '', ''] });
  kelompok(tx.filter(function (t) { return t.tipe !== 'Transfer'; }), function (t) { return t.tipe + ' · ' + t.sub; })
    .sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); })
    .forEach(function (g) { ringkas.push([g.nama, jumlahkan(g.isi, function (t) { return t.jumlah; })]); });
  var semua = [['tanggal', 'nama', 'jenis', 'kategori', 'jumlah', 'metode', 'ke dompet']].concat(tx.map(function (t) {
    return [{ tgl: t.tgl }, t.nama, t.tipe, t.sub, t.jumlah, dompet[w(t)], dompet[t.ke] || ''];
  }));

  /* Lembar dengan menu pilihan jenis. Pakai rumus INDEX/MATCH supaya jalan di Excel lama, HP, dan Google Sheets. */
  function lembarPilih() {
    var n = tx.length, awal = 8, akhir = awal + n - 1;
    var opsi = ['Semua'];
    kelompok(tx, function (t) { return t.tipe; }).forEach(function (g) {
      opsi.push(g.nama);
      kelompok(g.isi, function (t) { return t.sub; }).forEach(function (s) { opsi.push(g.nama + ' · ' + s.nama); });
    });
    function dari(k) { return "'Semua Transaksi'!$" + k + '$2:$' + k + '$' + (n + 1); }
    function kol(k) { return k + awal + ':' + k + akhir; }
    function total(tipe) { return tipe.map(function (t) { return 'SUMIF(' + kol('C') + ',"' + t + '",' + kol('F') + ')'; }).join('+'); }
    function nilai(tipe) { return jumlahkan(tx, function (t) { return tipe.indexOf(t.tipe) >= 0 ? t.jumlah : 0; }); }
    var keluar = ['Pengeluaran', 'Tagihan', 'Tabungan'];
    var baris = [
      ['Pilih jenis ▸', { v: 'Semua', gaya: 'pilih' }, 'klik kotak kuning, lalu pilih'],
      ['Jumlah transaksi', { f: 'H' + akhir, v: n }],
      ['Total masuk', { f: total(['Pemasukan']), v: nilai(['Pemasukan']) }],
      ['Total keluar', { f: total(keluar), v: nilai(keluar) }],
      ['Total pindah dompet', { f: total(['Transfer']), v: nilai(['Transfer']) }],
      [],
      { gaya: 'kepala', sel: ['tanggal', 'nama', 'jenis', 'kategori', 'metode', 'jumlah'] }
    ];
    tx.forEach(function (t, i) {
      var r = awal + i, s = i + 2, k = i + 1;
      var cari = 'MATCH(' + k + ',$H$' + awal + ':$H$' + akhir + ',0)';
      function ambil(k2, v) { return { f: 'IFERROR(INDEX(' + dari(k2) + ',' + cari + '),"")', v: v }; }
      var tanggal = ambil('A', Date.parse(t.tgl + 'T00:00:00Z') / 86400000 + 25569); tanggal.tanggal = true;
      var metodenya = 'INDEX(' + dari('F') + ',' + cari + ')&IF(INDEX(' + dari('G') + ',' + cari + ')&""="",""," → "&INDEX(' + dari('G') + ',' + cari + '))';
      /* kolom H (tersembunyi): nomor urut baris yang cocok dengan pilihan */
      var sumber = "'Semua Transaksi'!";
      var cocok = 'OR($B$1="Semua",$B$1=' + sumber + 'C' + s + ',$B$1=' + sumber + 'C' + s + '&" · "&' + sumber + 'D' + s + ')';
      baris.push([tanggal, ambil('B', t.nama), ambil('C', t.tipe), ambil('D', t.sub),
        { f: 'IFERROR(' + metodenya + ',"")', v: dompet[w(t)] + (dompet[t.ke] ? ' → ' + dompet[t.ke] : '') },
        ambil('E', t.jumlah), '', { f: 'N(H' + (r - 1) + ')+IF(' + cocok + ',1,0)', v: k }]);
    });
    /* daftar pilihan disimpan di kolom J (tersembunyi) */
    opsi.forEach(function (o, i) {
      while (baris.length <= i) baris.push([]);
      var sel = Array.isArray(baris[i]) ? baris[i] : baris[i].sel;
      while (sel.length < 9) sel.push('');
      sel[9] = o;
    });
    return { nama: 'Pilih Jenis', lebar: [22, 30, 28, 18, 22, 14, 3, 0, 3, 0], baris: baris, beku: 1, pilihan: { sel: 'B1', dari: '$J$1:$J$' + opsi.length } };
  }

  return [
    { nama: 'Ringkasan', lebar: [34, 14, 14, 14, 14], baris: ringkas },
  ].concat(tx.length ? [lembarPilih()] : [], [
    { nama: 'Per Jenis', lebar: [14, 30, 18, 22, 14], baris: jenis },
    { nama: 'Per Metode', lebar: [14, 30, 14, 18, 14, 14], baris: metode },
    { nama: 'Semua Transaksi', lebar: [12, 30, 13, 17, 13, 14, 14], baris: semua, filter: true }
  ]);
};
