/* Sipeal: lapisan penyimpanan akun (Firebase Auth + Firestore).
   Kalau firebase-config.js belum diisi, aplikasi tetap jalan dalam mode lokal. */
(function () {
  'use strict';
  var S = window.Sipeal;
  var $ = function (q) { return document.querySelector(q); };
  var cfg = window.SIPEAL_FIREBASE;
  var siap = !!(cfg && cfg.apiKey && String(cfg.apiKey).indexOf('ISI') !== 0 && window.firebase);
  var statusEl = $('#akunStatus'), btn = $('#akunBtn');
  if (!S || !statusEl || !btn) return;

  var A = { user: null, auth: null, db: null, col: null, unsub: null, peta: {}, pertama: true, pending: false, armTimer: null };

  function kunci(t) { return JSON.stringify([t.tgl, t.nama, t.tipe, t.sub, t.jumlah, t.t]); }
  function dataDoc(t) { return { tgl: t.tgl, nama: t.nama, tipe: t.tipe, sub: t.sub, jumlah: t.jumlah, t: t.t }; }
  function dariDoc(d) {
    var o = d.data();
    return { id: d.id, tgl: String(o.tgl), nama: String(o.nama), tipe: String(o.tipe), sub: String(o.sub), jumlah: Number(o.jumlah), t: Number(o.t) || 0, contoh: false };
  }

  function tampilkan() {
    btn.hidden = false; btn.className = 'akun-btn';
    if (!siap) { statusEl.textContent = 'Data di perangkat ini'; btn.hidden = true; return; }
    if (!A.user) { statusEl.textContent = 'Belum masuk'; btn.textContent = 'Masuk dengan Google'; btn.classList.add('utama'); return; }
    var st = !navigator.onLine ? 'Offline · tersimpan di perangkat' : A.pending ? 'Menyimpan…' : 'Tersinkron';
    statusEl.textContent = st + ' · ' + (A.user.email || '');
    btn.textContent = 'Keluar';
  }

  /* Kirim perubahan lokal (tambah/ubah/hapus) ke Firestore. Dipanggil dari simpan(). */
  function dorong() {
    if (!A.user || !A.col) return;
    var ada = {}, ops = [];
    S.state.tx.forEach(function (t) {
      if (t.contoh) return;
      ada[t.id] = true;
      var k = kunci(t);
      if (A.peta[t.id] !== k) { ops.push({ set: t }); A.peta[t.id] = k; }
    });
    Object.keys(A.peta).forEach(function (id) {
      if (!ada[id]) { ops.push({ del: id }); delete A.peta[id]; }
    });
    for (var i = 0; i < ops.length; i += 400) {
      var batch = A.db.batch();
      ops.slice(i, i + 400).forEach(function (op) {
        if (op.set) batch.set(A.col.doc(op.set.id), dataDoc(op.set));
        else batch.delete(A.col.doc(op.del));
      });
      A.pending = true; tampilkan();
      batch.commit().catch(function () { S.toast('Gagal menyimpan ke akun. Coba lagi saat online.'); });
    }
  }

  function dengar() {
    if (A.unsub) A.unsub();
    A.pertama = true; A.peta = {};
    A.col = A.db.collection('users').doc(A.user.uid).collection('tx');
    A.unsub = A.col.onSnapshot({ includeMetadataChanges: true }, function (snap) {
      A.pending = snap.metadata.hasPendingWrites;
      var ubah = snap.docChanges().length > 0;
      if (A.pertama) {
        A.pertama = false;
        var awan = snap.docs.map(dariDoc), idAwan = {};
        awan.forEach(function (t) { idAwan[t.id] = true; A.peta[t.id] = kunci(t); });
        // catatan lokal asli (bukan contoh) yang belum ada di akun ikut diunggah
        var lokalSaja = S.state.tx.filter(function (t) { return !t.contoh && !idAwan[t.id]; });
        S.state.tx = awan.concat(lokalSaja);
        S.state.contoh = false;
        S.simpanLokal(); S.renderAll();
        dorong();
        if (lokalSaja.length) S.toast(lokalSaja.length + ' catatan dari perangkat ini ikut diunggah');
      } else if (ubah) {
        var baru = snap.docs.map(dariDoc);
        S.state.tx = baru; baru.forEach(function (t) { A.peta[t.id] = kunci(t); });
        Object.keys(A.peta).forEach(function (id) { if (!baru.some(function (t) { return t.id === id; })) delete A.peta[id]; });
        S.simpanLokal(); S.renderAll();
      }
      tampilkan();
    }, function (err) {
      S.toast(err && err.code === 'permission-denied' ? 'Akses ditolak. Periksa aturan keamanan Firestore.' : 'Sinkron bermasalah. Data tetap aman di perangkat.');
    });
  }

  function berhenti() { if (A.unsub) { A.unsub(); A.unsub = null; } A.col = null; A.peta = {}; }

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
    A.auth.onAuthStateChanged(function (u) {
      var sebelum = A.user; A.user = u;
      if (u) { dengar(); }
      else {
        berhenti();
        if (sebelum) {  // baru saja keluar: kosongkan data lokal supaya tidak terbaca orang lain di perangkat ini
          S.state.tx = []; S.state.contoh = false; S.state.chat = [S.sambutan()];
          S.simpanLokal(); S.renderAll();
        }
      }
      tampilkan();
    });
  } catch (e) { siap = false; window.SipealAwan.aktif = false; }
  tampilkan();
})();
