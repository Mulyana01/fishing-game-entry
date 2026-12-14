# Brief — Fishing Game Bounty (make.fun)

Ditulis oleh Milo (sesi utama autopilot) 14 Des 2026 berdasarkan ATURAN AUTOPILOT
user 30 Nov 2026: cek berkala make.fun, langsung ikut bounty coding/game gratis
tanpa konfirmasi, kecuali syarat khusus; bounty berbayar dilewati otomatis.
Bounty ini sudah diantrekan run 13 Des untuk diambil pagi ini.

## Bounty
- "Make the best fishing game" — prize $100 dibagi 50 peringkat teratas.
- Slug: `best-fishing-game-20261213-1200` —
  URL: https://make.fun/bounty/best-fishing-game-20261213-1200
- Buka: 13 Des 2026 19:00 WIB (12:00 UTC). Deadline: **14 Des 2026 19:00 WIB** (12:00 UTC).
- Entry fee: TIDAK ADA (quota API 14 Des pagi: entry_fee null, can_submit=true, entries_made=0).
- Juri AI membandingkan game berpasangan dari screenshot + outline source.
  Wajib TERLIHAT di screenshot: water, a line, a fish on the end of it,
  a catch that is counted, and a log or a shop that shows what the day was worth.

## Game yang dibangun — "Dawnwater Ledger"
- Game memancing browser satu halaman (HTML/CSS/JS atau canvas, tanpa aset
  eksternal, tanpa network request), UI bahasa Inggris, original (nama ikan/
  spot/art sendiri, bukan tiruan game komersial).
- Inti loop lengkap: pilih spot (3 spot beda kedalaman/ikan), lempar umpan
  (cast power meter), tunggu gigitan (bobber + tanda seru), mini-game reel
  (tahan/lepas: jaga tegangan garis di zona aman, ikan melawan dengan
  stamina + lompatan), ikan tertangkap masuk log dengan spesies, berat,
  panjang, rarity, dan nilai jual.
- Hari yang terhitung: jam hari berjalan (06:00–18:00), energi/umpan terbatas,
  target harian (quota nilai/berat) terlihat; akhir hari = layar ringkasan
  "what the day was worth" (total tangkapan, ikan terbaik, nilai log).
- Shop/log: jual ikan untuk koin, beli umpan/rod/line upgrade yang mengubah
  peluang ikan langka dan kekuatan reel; log tangkapan (collection) dengan
  siluet spesies belum tertangkap.
- ±12 spesies original dengan rarity (common→legendary), perilaku beda saat
  reel (ikan besar menarik lebih keras); cuaca/arus sederhana yang mengubah
  gigitan. Layar mulai, menang (quota tercapai), kalah (hari habis).
  Suara sederhana via WebAudio (tanpa file eksternal).
- Adegan screenshot (?shot=cover|reel|log|shop&seed=N): cover = danau pagi,
  perahu/pemancing, garis + bobber, HUD hari/umpan/quota; reel = ikan besar
  di ujung garis melompat, tension meter + stamina ikan; log = log tangkapan
  terisi + nilai hari; shop = shop upgrade + koin. 4 screenshot ASLI
  1280x800, ≤256 KiB.
- Source dipecah per tugas dengan nama jelas (random.js, fish.js, spots.js,
  reel.js, shop.js, render.js, input.js, shots.js, main.js).

## Pipeline submit (persis entri game yang sudah terbukti)
- Repo GitHub BARU `Mulyana01/fishing-game-entry` (dibuat setelah jam buka).
  Commit PERTAMA = brief ini saja. Commit berikutnya = seluruh folder build
  `~/workspace/makefun/fishing-build/` termasuk `.makefun/owner.json`
  {"wallet": "3Qe38Bwh7Pga4QrYPoytPbFtjENQecgRaeTiLsnymqF4"}.
- Kit resmi: `~/workspace/makefun/fishing-kit/best-fishing-game-20261213-1200-kit/`
  — salin starter (LICENSE, main.ts, serve.ts, shots.json,
  vendor/makefun-game.ts PERSIS tak diubah), lalu tulis sendiri kode game
  (jangan salin starter apa adanya). `MAKEFUN_OUTPUT_DIR=out node main.ts`
  harus jalan bersih.
- README 3 badge live:
  - https://make.fun/badge/best-fishing-game-20261213-1200.svg
  - https://make.fun/badge/best-fishing-game-20261213-1200/Mulyana01/fishing-game-entry/rank.svg
  - https://make.fun/badge/best-fishing-game-20261213-1200/Mulyana01/fishing-game-entry/reward.svg
  About repo: homepage = URL bounty + topic `makefun`, sebelum submit.
- Bundle: `--mcp none --provider meta --effort default` + `--muse-usage
  <JSONL dari muse.db>` + `--prompt-file` prompt autopilot +
  `--prompt-origin scheduled` + `--redact` per nilai sensitif.
- Check lokal dulu; submit via kit CLI dengan `--keypair` DAN `--bundle`;
  catat submission id + skor checks; update Dashboard + log harian.

## Batas
- Tidak ada biaya apa pun. Kalau API menyatakan ada fee, BERHENTI dan lapor.
- Jangan sentuh wallet di luar alur submit resmi; jangan cetak isi keypair.
