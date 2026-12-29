/* Sipeal: lapisan penyimpanan akun (Firebase Auth + Firestore).
   Tiga koleksi per pengguna: users/{uid}/tx (transaksi), users/{uid}/dompet (dompet), users/{uid}/hutang (hutang dan cicilan).
   Kalau firebase-config.js belum diisi, aplikasi tetap jalan dalam mode lokal. */
(function () {
  'use strict';
  var S = window.Sipeal;
  var $ = function (q) { return document.querySelector(q); };
  var cfg = window.SIPEAL_FIREBASE;
  var siap = !!(cfg && cfg.apiKey && String(cfg.apiKey).indexOf('ISI') !== 0 && window.firebase);
  var statusEl = $('#akunStatus'), btn = $('#akunBtn');
  if (!S || !statusEl || !btn) return;

  var A = { user: null, auth: null, db: null, armTimer: null, tx: null, dompet: null, hutang: null };
  var DEFAULT_ID = { 'w-cash': 1, 'w-ewallet': 1, 'w-tabungan': 1 };

  /* ---------- bentuk data ---------- */
  function kunciTx(t) { return JSON.stringify([t.tgl, t.nama, t.tipe, t.sub, t.jumlah, t.t, t.w, t.ke || '', t.h || '']); }
  function dataTx(t) { return { tgl: t.tgl, nama: t.nama, tipe: t.tipe, sub: t.sub, jumlah: t.jumlah, t: t.t, w: t.w || 'w-cash', ke: t.ke || '', h: t.h || '' }; }
  function dariTx(d) {
    var o = d.data();   // catatan lama (sebelum ada dompet) tidak punya w: dianggap milik Cash
    return { id: d.id, tgl: String(o.tgl), nama: String(o.nama), tipe: String(o.tipe), sub: String(o.sub), jumlah: Number(o.jumlah), t: Number(o.t) || 0, contoh: false, w: o.w ? String(o.w) : 'w-cash', ke: o.ke ? String(o.ke) : '', h: o.h ? String(o.h) : '' };
  }
  function kunciDm(d, urut) { return JSON.stringify([d.nama, d.jenis, d.warna, d.saldoAwal, urut]); }
  function dataDm(d, urut) { return { nama: d.nama, jenis: d.jenis, warna: d.warna, saldoAwal: d.saldoAwal, urut: urut }; }
  function dariDm(doc) {
    var o = doc.data();
    return { id: doc.id, nama: String(o.nama), jenis: String(o.jenis), warna: String(o.warna), saldoAwal: Math.max(0, Number(o.saldoAwal) || 0), _urut: Number(o.urut) || 0 };
  }

  function kunciHu(x) { return JSON.stringify([x.arah, x.nama, x.total, x.tenor, x.tempo, x.mulai, x.t]); }
  function dataHu(x) { return { arah: x.arah, nama: x.nama, total: x.total, tenor: x.tenor || 1, tempo: x.tempo || 0, mulai: x.mulai, t: x.t || 0 }; }
  function dariHu(d) {
    var o = d.data();
    return { id: d.id, arah: o.arah === 'piutang' ? 'piutang' : 'hutang', nama: String(o.nama), total: Math.max(1, Number(o.total) || 1), tenor: Math.max(1, Number(o.tenor) || 1), tempo: Math.max(0, Number(o.tempo) || 0), mulai: String(o.mulai || ''), t: Number(o.t) || 0 };
  }

  /* ---------- sinkron satu koleksi ---------- */
  // o: { nama, ambil(): daftar lokal, kunci(item, indeks), data(item, indeks), terima(snap, pertama): mengganti data lokal }
  function buatSinkron(o) {
    var s = { peta: {}, unsub: null, pertama: true, pending: false, col: null };
    s.dorong = function () {
      if (!A.user || !s.col) return;
      var ada = {}, ops = [];
      o.ambil().forEach(function (item, i) {
        if (item.contoh) return;
        ada[item.id] = true;
        var k = o.kunci(item, i);
        if (s.peta[item.id] !== k) { ops.push({ set: item, i: i }); s.peta[item.id] = k; }
      });
      Object.keys(s.peta).forEach(function (id) { if (!ada[id]) { ops.push({ del: id }); delete s.peta[id]; } });
      for (var n = 0; n < ops.length; n += 400) {
        var batch = A.db.batch();
        ops.slice(n, n + 400).forEach(function (op) {
          if (op.set) batch.set(s.col.doc(op.set.id), o.data(op.set, op.i));
          else batch['delete'](s.col.doc(op.del));
        });
        s.pending = true; tampilkan();
        batch.commit().catch(function () { S.toast('Gagal menyimpan ke akun. Coba lagi saat online.'); });
      }
    };
    s.dengar = function () {
      s.berhenti();
      s.pertama = true; s.peta = {};
      s.col = A.db.collection('users').doc(A.user.uid).collection(o.nama);
      s.unsub = s.col.onSnapshot({ includeMetadataChanges: true }, function (snap) {
        s.pending = snap.metadata.hasPendingWrites;
        var ubah = snap.docChanges().length > 0;
        if (s.pertama) { s.pertama = false; o.terima(snap, true, s); }
        else if (ubah) o.terima(snap, false, s);
        tampilkan();
      }, function (err) {
        S.toast(err && err.code === 'permission-denied' ? 'Akses ditolak. Periksa aturan keamanan Firestore.' : 'Sinkron bermasalah. Data tetap aman di perangkat.');
      });
    };
    s.berhenti = function () { if (s.unsub) { s.unsub(); s.unsub = null; } s.col = null; s.peta = {}; s.pertama = true; };
    return s;
  }

  function bangun() {
    A.hutang = buatSinkron({
      nama: 'hutang',
      ambil: function () { return S.state.hutang; },
      kunci: kunciHu, data: dataHu,
      terima: function (snap, pertama, s) {
        var awan = snap.docs.map(dariHu), idAwan = {};
        awan.forEach(function (x) { idAwan[x.id] = true; s.peta[x.id] = kunciHu(x); });
        if (pertama) {
          var lokalSaja = S.state.hutang.filter(function (x) { return !idAwan[x.id]; });
          S.state.hutang = awan.concat(lokalSaja);
          S.simpanLokal(); S.renderAll();
          s.dorong();
        } else {
          S.state.hutang = awan;
          Object.keys(s.peta).forEach(function (id) { if (!idAwan[id]) delete s.peta[id]; });
          S.simpanLokal(); S.renderAll();
        }
      }
    });
    A.tx = buatSinkron({
      nama: 'tx',
      ambil: function () { return S.state.tx; },
      kunci: kunciTx, data: dataTx,
      terima: function (snap, pertama, s) {
        var awan = snap.docs.map(dariTx), idAwan = {};
        awan.forEach(function (t) { idAwan[t.id] = true; s.peta[t.id] = kunciTx(t); });
        if (pertama) {
          // catatan lokal asli (bukan contoh) yang belum ada di akun ikut diunggah
          var lokalSaja = S.state.tx.filter(function (t) { return !t.contoh && !idAwan[t.id]; });
          S.state.tx = awan.concat(lokalSaja); S.state.contoh = false;
          S.simpanLokal(); S.renderAll();
          s.dorong();
          if (lokalSaja.length) S.toast(lokalSaja.length + ' catatan dari perangkat ini ikut diunggah');
        } else {
          S.state.tx = awan;
          Object.keys(s.peta).forEach(function (id) { if (!idAwan[id]) delete s.peta[id]; });
          S.simpanLokal(); S.renderAll();
        }
      }
    });
    A.dompet = buatSinkron({
      nama: 'dompet',
      ambil: function () { return S.state.dompet; },
      kunci: kunciDm, data: dataDm,
      terima: function (snap, pertama, s) {
        var awan = snap.docs.map(dariDm).sort(function (a, b) { return a._urut - b._urut; }), idAwan = {};
        awan.forEach(function (d, i) { idAwan[d.id] = true; s.peta[d.id] = kunciDm(d, d._urut); });
        if (pertama) {
          if (awan.length) {
            // akun sudah punya dompet: itulah yang berlaku. Dompet buatan sendiri di perangkat ini (bukan bawaan) ikut diunggah.
            var lokalBaru = S.state.dompet.filter(function (d) { return !idAwan[d.id] && !DEFAULT_ID[d.id]; });
            S.state.dompet = awan.map(function (d) { return { id: d.id, nama: d.nama, jenis: d.jenis, warna: d.warna, saldoAwal: d.saldoAwal }; }).concat(lokalBaru);
          }   // akun belum punya dompet: dompet lokal (Cash, E-Wallet, Tabungan) diunggah apa adanya
          S.simpanLokal(); S.renderAll();
          s.dorong();
        } else if (awan.length) {
          S.state.dompet = awan.map(function (d) { return { id: d.id, nama: d.nama, jenis: d.jenis, warna: d.warna, saldoAwal: d.saldoAwal }; });
          Object.keys(s.peta).forEach(function (id) { if (!idAwan[id]) delete s.peta[id]; });
          S.simpanLokal(); S.renderAll();
        }
      }
    });
  }

  /* ---------- tampilan status ---------- */
  function tampilkan() {
    btn.hidden = false; btn.className = 'akun-btn';
    if (!siap) { statusEl.textContent = 'Data di perangkat ini'; btn.hidden = true; return; }
    if (!A.user) { statusEl.textContent = 'Belum masuk'; btn.textContent = 'Masuk dengan Google'; btn.classList.add('utama'); return; }
    var pending = (A.tx && A.tx.pending) || (A.dompet && A.dompet.pending) || (A.hutang && A.hutang.pending);
    var st = !navigator.onLine ? 'Offline · tersimpan di perangkat' : pending ? 'Menyimpan…' : 'Tersinkron';
    statusEl.textContent = st + ' · ' + (A.user.email || '');
    btn.textContent = 'Keluar';
  }
  function dorong() {
    // dompet dikirim lebih dulu supaya catatan tidak pernah menunjuk dompet yang belum ada di akun
    if (A.dompet) A.dompet.dorong();
    if (A.hutang) A.hutang.dorong();
    if (A.tx) A.tx.dorong();
  }

  function masuk() {
    var prov = new firebase.auth.GoogleAuthProvider();
    A.auth.signInWithPopup(prov).catch(function (e) {
      var c = e && e.code;
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') { A.auth.signInWithRedirect(prov); return; }
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
      if (c === 'auth/unauthorized-domain') { S.toast('Domain ini belum didaftarkan di Firebase (Authorized domains).'); return; }
      S.toast('Gagal masuk: ' + (c || 'coba lagi'));
    });
  }
  function keluar() { A.auth.signOut(); }

  btn.addEventListener('click', function () {
    if (!A.user) { masuk(); return; }
    if (!btn.classList.contains('armed')) {
      btn.classList.add('armed'); btn.textContent = 'Yakin keluar?';
      clearTimeout(A.armTimer); A.armTimer = setTimeout(tampilkan, 3500); return;
    }
    clearTimeout(A.armTimer); keluar();
  });
  window.addEventListener('online', tampilkan);
  window.addEventListener('offline', tampilkan);

  window.SipealAwan = { dorong: dorong, aktif: siap, _A: A };
  if (!siap) { tampilkan(); return; }

  try {
    firebase.initializeApp(cfg);
    A.auth = firebase.auth(); A.db = firebase.firestore();
    try { A.db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
    A.auth.getRedirectResult().catch(function () {});
    bangun();
    A.auth.onAuthStateChanged(function (u) {
      var sebelum = A.user; A.user = u;
      if (u) { A.dompet.dengar(); A.hutang.dengar(); A.tx.dengar(); }
      else {
        A.tx.berhenti(); A.dompet.berhenti(); A.hutang.berhenti();
        if (sebelum) S.resetLokal();   // baru saja keluar: kosongkan data lokal supaya tidak terbaca orang lain di perangkat ini
      }
      tampilkan();
    });
  } catch (e) { siap = false; window.SipealAwan.aktif = false; }
  tampilkan();
})();
