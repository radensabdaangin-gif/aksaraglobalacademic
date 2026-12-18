import Storage from "./services/storage.js";

if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const app = document.querySelector("#app");
const toastNode = document.querySelector("#toast");
const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const dateLabel = (value) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const icon = (name, size = 18) => `<i data-lucide="${name}" width="${size}" height="${size}"></i>`;
const getUser = () => {
  const sessionId = localStorage.getItem("aga:session");
  return Storage.get("users", []).find((user) => user.id === sessionId) || null;
};
const isAdmin = () => getUser()?.role === "admin";
let toastTimer;
let scanner;
let cameraStream;
let signaturePad;
let currentPdf;
let pdfPage = 1;
let pdfScale = 1.15;
let examTimer;

function toast(message, type = "success") {
  toastNode.textContent = message;
  toastNode.className = `toast show ${type === "error" ? "toast-error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastNode.className = "toast"; }, 3600);
}

function navigate(route) {
  location.hash = route.startsWith("#/") ? route : `#/${route}`;
}

function readRoute() {
  const hash = location.hash || "#/";
  const [path, query = ""] = hash.slice(1).split("?");
  return { path: path || "/", params: new URLSearchParams(query) };
}

function link(route, label, iconName, active) {
  return `<a class="nav-link ${active ? "active" : ""}" href="#/${route}">${icon(iconName)}<span>${label}</span></a>`;
}

function renderShell(path, body) {
  const user = getUser();
  const publicLinks = [
    ["", "Beranda", "house"], ["acara", "Acara Pendidikan", "calendar-days"], ["legal", "Cek Legalitas Surat", "badge-check"],
    ["arsip-sk", "Arsip Surat Keputusan", "files"], ["panduan", "Petunjuk Persuratan", "book-open-check"],
    ["peserta", "Cek Data Peserta", "users-round"], ["kelulusan", "Cek Kelulusan", "graduation-cap"], ["beasiswa", "Program Beasiswa", "award"],
  ];
  const studentLinks = [["jadwal", "Jadwal Belajar", "calendar-range"], ["materi", "Materi & Buku", "library"], ["ujian", "Ujian Online", "clipboard-check"], ["absensi", "Absensi Kamera", "camera"], ["pembayaran", "Pembayaran SPP", "wallet-cards"]];
  const adminLinks = [["admin", "Panel Admin", "layout-dashboard"], ["legal", "Persuratan & QR", "badge-check"], ["beasiswa", "Beasiswa", "award"], ["absensi", "Pantau Absensi", "camera"], ["pembayaran", "Konfirmasi SPP", "wallet-cards"]];
  const nav = publicLinks.map(([route, label, ico]) => link(route, label, ico, path === `/${route}` || (path === "/" && route === ""))).join("");
  const roleNav = user?.role === "student"
    ? `<div class="nav-divider">RUANG BELAJAR</div>${studentLinks.map(([route, label, ico]) => link(route, label, ico, path === `/${route}`)).join("")}`
    : user?.role === "admin"
      ? `<div class="nav-divider">PENGELOLAAN</div>${adminLinks.map(([route, label, ico]) => link(route, label, ico, path === `/${route}`)).join("")}`
      : "";
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <a class="brand" href="#/" aria-label="Aksara Global Academic beranda"><span class="brand-seal">A</span><span><b>Aksara Global</b><small>ACADEMIC</small></span></a>
        <nav class="side-nav">${nav}${roleNav}</nav>
        <div class="sidebar-note"><span class="note-icon">${icon("sparkles", 16)}</span><b>Belajar untuk dunia</b><p>Ruang tumbuh, berprestasi, dan siap melangkah lebih jauh.</p></div>
        <div class="sidebar-foot">© 2026 Aksara Global Academic</div>
      </aside>
      <div class="main-column">
        <header class="topbar"><button class="mobile-menu" data-action="toggle-menu" aria-label="Buka navigasi">${icon("menu")}</button><div class="crumb"><span>AKSARA GLOBAL ACADEMIC</span><b>${esc(titleFor(path))}</b></div>
          <div class="top-actions">${user
            ? `<span class="user-chip"><span class="avatar">${esc(user.name.split(" ").map((part) => part[0]).slice(0, 2).join(""))}</span><span class="user-name"><b>${esc(user.name)}</b><small>${user.role === "admin" ? "Administrator" : "Peserta"}</small></span><button class="icon-button" title="Keluar" data-action="logout">${icon("log-out")}</button></span>`
            : `<a class="button button-outline button-small" href="#/login">${icon("log-in", 16)} Masuk</a>`}</div>
        </header>
        <main class="content">${body}</main>
        <footer class="footer"><span>© 2026 Aksara Global Academic</span><span>Portal Pendidikan & Pembelajaran</span></footer>
      </div>
    </div>
    <div class="mobile-backdrop" data-action="close-menu"></div>`;
  window.lucide?.createIcons?.();
}

function titleFor(path) {
  const map = { "/": "Beranda", "/acara": "Acara Pendidikan", "/legal": "Legalitas Surat", "/verifikasi": "Verifikasi Dokumen", "/arsip-sk": "Arsip Surat Keputusan", "/panduan": "Petunjuk Persuratan", "/peserta": "Cek Data Peserta", "/kelulusan": "Cek Kelulusan", "/beasiswa": "Program Beasiswa", "/login": "Masuk", "/admin": "Panel Admin", "/jadwal": "Jadwal Belajar", "/materi": "Materi & Buku", "/ujian": "Ujian Online", "/absensi": "Absensi Kehadiran", "/pembayaran": "Pembayaran SPP" };
  return map[path] || "Aksara Global Academic";
}

function pageHeading(eyebrow, title, description, extra = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${extra}</div>`;
}

function renderHome() {
  const events = Storage.get("events").slice(0, 3);
  const user = getUser();
  return `
    <section class="hero"><div class="hero-content"><span class="hero-tag">${icon("landmark", 15)} PORTAL PENDIDIKAN TERPADU</span><h1>Membuka cakrawala,<br><em>menumbuhkan potensi.</em></h1><p>Aksara Global Academic menghadirkan ruang belajar yang inklusif, layanan akademik yang tepercaya, dan langkah nyata menuju masa depan global.</p><div class="hero-actions"><a class="button button-gold" href="${user ? (user.role === "admin" ? "#/admin" : "#/jadwal") : "#/login"}">${user ? "Masuk ke ruang belajar" : "Mulai perjalanan belajar"} ${icon("arrow-up-right", 17)}</a><a class="button button-glass" href="#/acara">Jelajahi program</a></div><div class="hero-proof"><span>${icon("shield-check", 17)} Layanan akademik terpadu</span><span>${icon("globe-2", 17)} Pembelajaran berorientasi global</span></div></div><div class="hero-art"><div class="hero-orbit"></div><div class="hero-medallion"><span>AGA</span><b>AKSARA<br>GLOBAL<br>ACADEMIC</b><small>LEARN · GROW · LEAD</small></div><div class="floating-card card-top">${icon("book-open", 18)} <span><b>Ilmu & karakter</b><small>Bertumbuh bersama</small></span></div><div class="floating-card card-bottom">${icon("award", 18)} <span><b>Langkah lebih jauh</b><small>Potensi tanpa batas</small></span></div></div></section>
    <section class="stats-row"><div><b>Belajar</b><span>terarah & fleksibel</span></div><div><b>Akademik</b><span>terpercaya & terbuka</span></div><div><b>Komunitas</b><span>inklusif & suportif</span></div><div><b>Masa depan</b><span>siap bersaing global</span></div></section>
    <section class="section-block"><div class="section-title"><div><div class="eyebrow">KALENDER AKADEMIK</div><h2>Acara yang akan datang</h2></div><a class="text-link" href="#/acara">Semua acara ${icon("arrow-right", 16)}</a></div><div class="event-grid">${events.map(eventCard).join("")}</div></section>
    <section class="portal-band"><div><div class="eyebrow">AKSES LAYANAN</div><h2>Satu portal untuk perjalanan akademik Anda.</h2><p>Temukan materi, cek dokumen resmi, dan kelola kebutuhan belajar dalam satu tempat.</p></div><div class="portal-actions"><a href="#/legal" class="portal-action">${icon("badge-check")}<span><b>Verifikasi surat</b><small>Pastikan keaslian dokumen</small></span>${icon("arrow-up-right", 17)}</a><a href="#/beasiswa" class="portal-action">${icon("award")}<span><b>Kesempatan beasiswa</b><small>Jelajahi dukungan belajar</small></span>${icon("arrow-up-right", 17)}</a></div></section>
    <section class="disclaimer"><b>Catatan demo:</b> Website ini menggunakan penyimpanan lokal pada browser. Data yang Anda masukkan hanya tersimpan di perangkat ini dan tidak tersinkron ke server.</section>`;
}

function eventCard(event) {
  return `<article class="event-card"><div class="event-date"><b>${new Date(`${event.date}T00:00:00`).getDate()}</b><span>${new Date(`${event.date}T00:00:00`).toLocaleDateString("id-ID", { month: "short" }).toUpperCase()}</span></div><div class="event-info"><div class="event-meta">${icon("clock-3", 14)} ${esc(event.time)} <span>·</span> ${icon("map-pin", 14)} ${esc(event.place)}</div><h3>${esc(event.title)}</h3><p>${esc(event.description)}</p><button class="text-link" data-action="event-register" data-title="${esc(event.title)}">Daftar acara ${icon("arrow-right", 15)}</button></div></article>`;
}

function renderEvents() {
  return `${pageHeading("KALENDER AKADEMIK", "Acara pendidikan", "Belajar, berdiskusi, dan bertemu komunitas AGA melalui acara terbuka kami.")}<div class="event-list">${Storage.get("events").map(eventCard).join("")}</div>`;
}

function renderLegal(params) {
  const isAdminUser = isAdmin();
  const number = params.get("nomor") || "";
  return `${pageHeading(isAdminUser ? "PENGELOLAAN DOKUMEN" : "LAYANAN PUBLIK", isAdminUser ? "Persuratan & legalitas" : "Cek legalitas surat", isAdminUser ? "Terbitkan nomor verifikasi, unggah surat final ber-QR, dan kelola arsip resmi." : "Pindai QR pada surat atau cari menggunakan nomor surat untuk memeriksa arsip dokumen.") }
    <div class="two-col legal-layout"><section class="panel"><div class="panel-title"><span class="panel-icon">${icon("scan-line")}</span><div><h2>Verifikasi dokumen</h2><p>Masukkan nomor persis seperti yang tertera di surat.</p></div></div><form id="verify-form" class="inline-search"><input name="number" value="${esc(number)}" placeholder="Contoh: AGA/SK/VI/2026/014" required /><button class="button button-ruby" type="submit">Cari surat ${icon("search", 16)}</button></form><div class="scan-divider"><span>atau pindai QR dengan kamera</span></div><div id="qr-reader" class="qr-reader"></div><button class="button button-outline" data-action="scan-start">${icon("camera", 17)} Mulai pemindai QR</button><p class="helper-text">Pemindai memerlukan izin kamera dan koneksi HTTPS atau localhost.</p></section>
    ${isAdminUser ? `<section class="panel"><div class="panel-title"><span class="panel-icon gold-icon">${icon("file-plus-2")}</span><div><h2>Terbitkan surat</h2><p>Buat identitas verifikasi sebelum menempelkan QR ke PDF final.</p></div></div><form id="letter-form" class="form-grid"><label>Nomor surat<input name="number" placeholder="AGA/SK/VII/2026/001" required /></label><label>Perihal<input name="subject" required /></label><label>Tanggal terbit<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></label><label>Penerima<input name="recipient" required /></label><button class="button button-ruby form-submit" type="submit">Buat QR verifikasi ${icon("qr-code", 17)}</button></form><div id="qr-output" class="qr-output"></div></section>` : `<section class="panel info-panel"><div class="panel-title"><span class="panel-icon">${icon("shield-check")}</span><div><h2>Verifikasi transparan</h2><p>Arsip surat yang telah diterbitkan dapat dicari secara publik.</p></div></div><div class="mini-list"><div>${icon("check")} Cocokkan nomor dan perihal surat</div><div>${icon("check")} Periksa penerima dan tanggal terbit</div><div>${icon("check")} Buka salinan PDF yang tersimpan</div></div><div class="demo-hint">Coba nomor demo: <button data-action="demo-number" class="text-link">AGA/SK/VI/2026/014</button></div></section>`}
    </div><section id="verification-result" class="verification-result"></section>
    ${isAdminUser ? `<section class="panel upload-panel"><div class="panel-title"><span class="panel-icon">${icon("upload")}</span><div><h2>Unggah surat final</h2><p>Unggah PDF yang sudah memuat QR code, lalu kaitkan dengan nomor surat terbit.</p></div></div><form id="letter-upload" class="upload-row"><label class="file-control">Pilih PDF final<input name="pdf" type="file" accept="application/pdf,.pdf" required /></label><input name="number" placeholder="Nomor surat yang sudah diterbitkan" required /><button class="button button-ruby" type="submit">Simpan & terbitkan</button></form><div class="table-wrap"><table><thead><tr><th>Nomor surat</th><th>Perihal</th><th>Penerima</th><th>Status PDF</th></tr></thead><tbody>${Storage.get("letters").map((letter) => `<tr><td><b>${esc(letter.number)}</b></td><td>${esc(letter.subject)}</td><td>${esc(letter.recipient)}</td><td><span class="status status-green">${letter.fileId ? "PDF tersimpan" : "Menunggu PDF"}</span></td></tr>`).join("")}</tbody></table></div></section>` : ""}`;
}

function renderDecrees() {
  const items = Storage.get("decrees");
  const createPanel = isAdmin() ? `<section class="panel"><div class="panel-title"><span class="panel-icon gold-icon">${icon("file-plus-2")}</span><div><h2>Terbitkan Surat Keputusan</h2><p>Tambahkan ringkasan SK baru pada arsip publik.</p></div></div><form id="decree-form" class="form-grid"><label>Nomor SK<input name="number" placeholder="AGA/SK/VII/2026/001" required /></label><label>Tanggal terbit<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></label><label class="full-field">Judul SK<input name="title" required /></label><label class="full-field">Ringkasan isi<textarea name="description" rows="3" required></textarea></label><button class="button button-ruby form-submit" type="submit">Terbitkan SK ${icon("send", 16)}</button></form></section>` : "";
  return `${pageHeading("ARSIP AKADEMIK", "Surat keputusan", "Temukan ketetapan dan pedoman akademik yang diterbitkan Aksara Global Academic.")}${createPanel}<div class="decree-grid">${items.map((item, index) => `<article class="decree-card"><div class="doc-mark">${icon("file-text", 23)}</div><span class="status status-green">DOKUMEN RESMI</span><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><div class="decree-meta"><span>${esc(item.number)}</span><span>${dateLabel(item.date)}</span></div><button class="button button-outline" data-action="read-decree" data-index="${index}">${icon("book-open", 16)} Baca SK di halaman</button><div class="decree-reader hidden" id="decree-${index}"><b>Ringkasan isi</b><p>${esc(item.description)} Ketentuan ini berlaku bagi seluruh peserta dan pengelola program AGA. Untuk salinan lengkap, hubungi sekretariat akademik.</p></div></article>`).join("")}</div>`;
}

function renderGuide() {
  return `${pageHeading("PUSAT INFORMASI", "Petunjuk persuratan", "Panduan penomoran, alur legalisasi, dan langkah memeriksa keaslian dokumen.")}<div class="guide-grid"><article class="guide-card"><span class="step-number">01</span><h3>Format penomoran</h3><p>Gunakan format <b>AGA/JENIS/BULAN/TAHUN/NOMOR</b>. Contoh: AGA/SK/VI/2026/014. Nomor diterbitkan oleh administrator dan tidak digunakan ulang.</p><div class="format-sample">AGA <span>/</span> SK <span>/</span> VI <span>/</span> 2026 <span>/</span> 014</div><small>Unit · jenis · bulan romawi · tahun · nomor urut</small></article><article class="guide-card"><span class="step-number">02</span><h3>SOP legalisasi</h3><ol><li>Ajukan dokumen melalui sekretariat akademik.</li><li>Periksa isi, penerima, dan nomor surat sebelum penerbitan.</li><li>Admin menerbitkan QR unik dan menempelkannya pada PDF final.</li><li>Arsip final diunggah untuk pemeriksaan publik.</li></ol></article><article class="guide-card"><span class="step-number">03</span><h3>Verifikasi keaslian</h3><ol><li>Pindai QR atau ketik nomor surat pada menu Legalitas.</li><li>Pastikan status menampilkan “Resmi & Terverifikasi”.</li><li>Cocokkan nomor, perihal, penerima, tanggal, dan PDF.</li><li>Jika informasi berbeda, hubungi sekretariat AGA.</li></ol><a class="text-link" href="#/legal">Buka layanan verifikasi ${icon("arrow-right", 15)}</a></article></div><div class="disclaimer warning">${icon("info", 18)} Verifikasi pada versi GitHub Pages ini menggunakan data lokal pada browser. Untuk validasi lintas perangkat dan kepastian hukum, hubungkan ke backend resmi serta gunakan mekanisme pengesahan yang memenuhi kebijakan lembaga.</div>`;
}

function renderParticipants() {
  const people = Storage.get("users").filter((user) => user.role === "student");
  return `${pageHeading("LAYANAN PUBLIK", "Cek data peserta", "Cari menggunakan ID peserta atau nama untuk melihat biodata akademik singkat.")}<section class="panel narrow-panel"><form id="participant-search" class="inline-search"><input name="query" placeholder="ID Peserta atau nama lengkap" required /><button class="button button-ruby" type="submit">${icon("search", 17)} Cari peserta</button></form><div id="participant-result"></div></section><div class="demo-hint center-hint">Contoh ID demo: <button data-action="participant-demo" class="text-link">${esc(people[0]?.id || "AGA-2026-001")}</button></div>`;
}

function renderGraduation() {
  return `${pageHeading("LAYANAN PESERTA", "Cek kelulusan", "Masukkan ID peserta dan tanggal lahir atau PIN verifikasi untuk melihat hasil evaluasi.")}<section class="panel narrow-panel"><form id="graduation-search" class="form-grid"><label>ID peserta<input name="id" placeholder="AGA-2026-001" required /></label><label>Tanggal lahir / PIN<input name="proof" type="password" placeholder="DDMMYY atau PIN" required /></label><button class="button button-ruby form-submit" type="submit">${icon("search", 17)} Periksa hasil</button></form><div id="graduation-result"></div></section><div class="demo-hint center-hint">Data demo: <button data-action="graduation-demo" class="text-link">AGA-2026-001 · PIN 140508</button></div>`;
}

function renderScholarships() {
  const user = getUser();
  const programs = Storage.get("scholarships");
  const applications = Storage.get("applications");
  return `${pageHeading("DUKUNGAN PENDIDIKAN", "Program beasiswa", "Dukungan belajar untuk pembelajar yang berprestasi dan mereka yang membutuhkan akses pendidikan.")}<div class="scholarship-grid">${programs.map((program) => `<article class="scholarship-card"><div class="scholarship-top">${icon("award", 23)}<span class="status status-gold">PENDAFTARAN DIBUKA</span></div><h2>${esc(program.name)}</h2><p>${esc(program.description)}</p><div class="scholarship-amount">${esc(program.amount)}</div><h4>Persyaratan</h4><ul>${program.requirements.map((requirement) => `<li>${icon("check", 15)} ${esc(requirement)}</li>`).join("")}</ul><div class="scholarship-bottom"><span>Batas pengajuan<br><b>${dateLabel(program.deadline)}</b></span><button class="button button-ruby" data-action="apply-scholarship" data-id="${esc(program.id)}">Ajukan ${icon("arrow-right", 16)}</button></div></article>`).join("")}</div>
    ${user && user.role === "student" ? `<section class="panel application-form-panel"><div class="panel-title"><span class="panel-icon">${icon("file-user")}</span><div><h2>Formulir pengajuan</h2><p>Lengkapi data dan lampiran setelah memilih program beasiswa.</p></div></div><form id="scholarship-form" class="form-grid"><label>Program beasiswa<select name="program" required>${programs.map((program) => `<option value="${esc(program.id)}">${esc(program.name)}</option>`).join("")}</select></label><label>Nama lengkap<input name="name" value="${esc(user.name)}" required /></label><label>ID peserta<input name="studentId" value="${esc(user.id)}" required /></label><label>Email aktif<input name="email" type="email" value="${esc(user.email)}" required /></label><label class="full-field">Alasan pengajuan<textarea name="reason" rows="4" required placeholder="Ceritakan motivasi dan kebutuhan Anda"></textarea></label><label>Lampiran pendukung (PDF/JPG/PNG)<input name="attachment" type="file" accept=".pdf,image/png,image/jpeg" required /></label><button class="button button-ruby form-submit" type="submit">Kirim pengajuan ${icon("send", 16)}</button></form></section>` : `<div class="disclaimer">${icon("info", 18)} ${user ? "Formulir pengajuan tersedia bagi akun peserta." : `Masuk sebagai peserta demo untuk mengajukan beasiswa. <a href="#/login">Masuk di sini</a>.`}</div>`}
    ${isAdmin() ? `<section class="panel"><div class="panel-title"><span class="panel-icon gold-icon">${icon("clipboard-list")}</span><div><h2>Tinjau pengajuan peserta</h2><p>Perbarui status pengajuan sesuai proses seleksi.</p></div></div>${applications.length ? `<div class="table-wrap"><table><thead><tr><th>Peserta</th><th>Program</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${applications.map((item) => `<tr><td><b>${esc(item.name)}</b><small>${esc(item.studentId)} · ${esc(item.email)}</small></td><td>${esc(programs.find((p) => p.id === item.program)?.name || item.program)}</td><td>${esc(item.reason)}</td><td><span class="status status-${item.status === "Diterima" ? "green" : item.status === "Ditolak" ? "red" : "gold"}">${esc(item.status)}</span></td><td><select data-action="application-status" data-id="${esc(item.id)}"><option ${item.status === "Diajukan" ? "selected" : ""}>Diajukan</option><option ${item.status === "Ditinjau" ? "selected" : ""}>Ditinjau</option><option ${item.status === "Diterima" ? "selected" : ""}>Diterima</option><option ${item.status === "Ditolak" ? "selected" : ""}>Ditolak</option></select></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state">Belum ada pengajuan beasiswa.</div>`}</section>` : ""}`;
}

function renderLogin() {
  const user = getUser();
  if (user) return `<section class="login-wrap"><div class="login-card"><div class="seal">A</div><div class="eyebrow">AKUN AKTIF</div><h1>Selamat datang, ${esc(user.name)}</h1><p>Anda telah masuk sebagai ${user.role === "admin" ? "administrator" : "peserta"}.</p><a class="button button-ruby" href="${user.role === "admin" ? "#/admin" : "#/jadwal"}">Lanjutkan ${icon("arrow-right", 17)}</a><button class="text-link" data-action="logout">Keluar dari akun ini</button></div></section>`;
  return `<section class="login-wrap"><div class="login-card"><a class="brand login-brand" href="#/"><span class="brand-seal">A</span><span><b>Aksara Global</b><small>ACADEMIC</small></span></a><div class="eyebrow">PORTAL AKADEMIK</div><h1>Selamat datang kembali.</h1><p>Masuk untuk mengakses ruang belajar AGA.</p><form id="login-form" class="login-form"><label>Email<input name="email" type="email" placeholder="nama@email.com" autocomplete="username" required /></label><label>Kata sandi<input name="password" type="password" placeholder="Masukkan kata sandi" autocomplete="current-password" required /></label><button class="button button-ruby" type="submit">Masuk ke portal ${icon("arrow-right", 17)}</button><div id="login-error" class="form-error"></div></form><div class="demo-accounts"><b>Akun demo</b><div><span>Admin</span><code>admin@aksara.id</code><code>admin2026</code></div><div><span>Peserta</span><code>siswa@aksara.id</code><code>siswa2026</code></div></div><div class="local-note">${icon("lock-keyhole", 15)} Akun demo disimpan di browser ini, bukan sistem autentikasi aman untuk produksi.</div></div><div class="login-aside"><span class="hero-tag">BELAJAR · BERTUMBUH · BERKARYA</span><h2>Setiap langkah belajar membawa Anda lebih dekat ke dunia yang lebih luas.</h2><p>Ruang akademik yang mendukung rasa ingin tahu, keberanian, dan potensi setiap pembelajar.</p></div></section>`;
}

function renderSchedule() {
  const schedule = Storage.get("schedule");
  const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
  return `${pageHeading("RUANG BELAJAR", "Jadwal pembelajaran", "Rencana sesi mingguan Anda. Pastikan hadir beberapa menit sebelum kelas dimulai.")}<div class="schedule-summary"><div>${icon("calendar-days")}<span><b>Minggu berjalan</b><small>Jadwal reguler AGA</small></span></div><span class="status status-green">SEMESTER GANJIL 2026</span></div><div class="schedule-grid">${days.map((day) => { const sessions = schedule.filter((session) => session.day === day); return `<section class="day-column"><h3>${day}</h3>${sessions.length ? sessions.map((session) => `<article class="session-card"><span class="session-time">${icon("clock-3", 14)} ${esc(session.time)}</span><h4>${esc(session.subject)}</h4><p>${icon("user-round", 14)} ${esc(session.tutor)}</p><p>${icon("map-pin", 14)} ${esc(session.room)}</p><button class="text-link" data-action="open-class" data-class="${esc(session.subject)}">Detail kelas ${icon("arrow-up-right", 14)}</button></article>`).join("") : `<div class="no-session">Tidak ada sesi</div>`}</section>`; }).join("")}</div>`;
}

function renderMaterials() {
  return `${pageHeading("PERPUSTAKAAN DIGITAL", "Materi & buku", "Baca modul langsung di halaman ini. Dokumen demo dan PDF yang Anda unggah tersimpan lokal di browser.")}<div class="material-grid">${Storage.get("materials").map((material) => `<article class="material-card"><div class="material-cover">${icon("book-open-check", 34)}<span>AKSARA<br>GLOBAL</span></div><div class="material-copy"><span class="eyebrow">${esc(material.category)}</span><h3>${esc(material.title)}</h3><p>${esc(material.description)}</p><button class="button button-ruby" data-action="open-material" data-id="${esc(material.id)}">Baca sekarang ${icon("arrow-right", 16)}</button></div></article>`).join("")}</div><section id="pdf-reader" class="panel pdf-reader hidden"><div class="reader-toolbar"><div><b id="pdf-title">Pembaca PDF</b><small>Berkas diproses di perangkat Anda</small></div><div class="reader-controls"><button class="icon-button" data-action="pdf-prev" aria-label="Halaman sebelumnya">${icon("chevron-left")}</button><span id="pdf-page-label">1 / 1</span><button class="icon-button" data-action="pdf-next" aria-label="Halaman selanjutnya">${icon("chevron-right")}</button><button class="icon-button" data-action="pdf-zoom-out" aria-label="Perkecil">${icon("minus")}</button><button class="icon-button" data-action="pdf-zoom-in" aria-label="Perbesar">${icon("plus")}</button><button class="icon-button" data-action="pdf-close" aria-label="Tutup pembaca">${icon("x")}</button></div></div><div class="pdf-canvas-wrap"><canvas id="pdf-canvas"></canvas></div></section>`;
}

function renderExam() {
  const history = Storage.get("examHistory").filter((result) => result.studentId === getUser()?.id).slice().reverse();
  return `${pageHeading("EVALUASI PEMBELAJARAN", "Ujian online", "Kerjakan evaluasi dengan teliti. Jawaban dinilai otomatis setelah Anda mengumpulkan ujian.")}<section class="exam-intro panel"><div class="exam-stamp">${icon("clipboard-check", 30)}</div><div><div class="eyebrow">UJIAN PILIHAN GANDA</div><h2>${esc(Storage.get("exam").title)}</h2><p>${Storage.get("exam").questions.length} soal · ${Storage.get("exam").duration} menit · Nilai langsung ditampilkan</p></div><button class="button button-ruby" data-action="exam-start">${icon("play", 16)} Mulai ujian</button></section><section id="exam-area" class="exam-area"></section><section class="panel"><div class="panel-title"><span class="panel-icon">${icon("history")}</span><div><h2>Riwayat hasil ujian</h2><p>Hasil tersimpan pada perangkat ini.</p></div></div>${history.length ? `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Ujian</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${history.map((item) => `<tr><td>${new Date(item.date).toLocaleString("id-ID")}</td><td>${esc(item.title)}</td><td><b>${item.score}</b></td><td><span class="status ${item.score >= 70 ? "status-green" : "status-red"}">${item.score >= 70 ? "TUNTAS" : "PERLU PENGUATAN"}</span></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state">Belum ada hasil ujian. Mulai evaluasi untuk melihat riwayat.</div>`}</section>`;
}

function renderAttendance() {
  if (!getUser() || getUser().role !== "student") return renderAdminAttendance();
  const records = Storage.get("attendance").filter((record) => record.studentId === getUser().id).slice().reverse();
  const nextSession = Storage.get("schedule")[0];
  return `${pageHeading("PRESENSI SESI", "Absensi kehadiran", "Presensi menggunakan kamera perangkat secara langsung. Pastikan wajah terlihat jelas dan izin kamera telah diberikan.")}<div class="attendance-layout"><section class="panel camera-panel"><div class="panel-title"><span class="panel-icon">${icon("camera")}</span><div><h2>Presensi dengan kamera</h2><p>Foto hanya tersimpan pada browser perangkat ini.</p></div></div><div class="camera-frame"><video id="attendance-video" autoplay playsinline muted></video><canvas id="attendance-canvas" class="hidden"></canvas><div class="camera-placeholder" id="camera-placeholder">${icon("camera", 32)}<b>Kamera belum diaktifkan</b><span>Tekan tombol untuk meminta akses kamera.</span></div></div><div class="camera-actions"><button class="button button-outline" data-action="camera-start">${icon("video", 16)} Aktifkan kamera</button><button class="button button-ruby" data-action="attendance-capture" disabled>${icon("camera", 16)} Ambil foto & presensi</button></div><div class="camera-error" id="camera-error"></div><label class="session-picker">Sesi kehadiran<select id="attendance-session">${Storage.get("schedule").map((session) => `<option value="${esc(session.subject)}">${esc(session.day)} · ${esc(session.subject)} · ${esc(session.time)}</option>`).join("")}</select></label><p class="helper-text">Browser memerlukan HTTPS atau localhost. Unggah foto galeri tidak tersedia untuk presensi.</p></section><section class="panel attendance-side"><div class="eyebrow">PESERTA</div><h2>${esc(getUser().name)}</h2><p>ID ${esc(getUser().id)} · ${esc(getUser().className)}</p><div class="attendance-rule">${icon("shield-check")}<span>Catatan presensi menyimpan waktu, sesi, dan foto kamera sebagai bukti lokal.</span></div><div class="attendance-rule">${icon("database")}<span>Admin pada browser yang sama dapat memantau riwayat presensi.</span></div></section></div><section class="panel"><div class="panel-title"><span class="panel-icon">${icon("list-checks")}</span><div><h2>Riwayat kehadiran</h2><p>${records.length} catatan tersimpan</p></div></div>${records.length ? `<div class="table-wrap"><table><thead><tr><th>Tanggal & waktu</th><th>Sesi</th><th>Status</th><th>Bukti foto</th></tr></thead><tbody>${records.map((record) => `<tr><td>${new Date(record.timestamp).toLocaleString("id-ID")}</td><td>${esc(record.session)}</td><td><span class="status status-green">HADIR</span></td><td><button class="text-link" data-action="view-attendance" data-id="${esc(record.id)}">Lihat foto ${icon("image", 15)}</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state">Belum ada catatan presensi.</div>`}</section>`;
}

function renderAdminAttendance() {
  const records = Storage.get("attendance").slice().reverse();
  const people = Storage.get("users");
  return `${pageHeading("PENGELOLAAN PESERTA", "Pantau absensi", "Riwayat presensi kamera peserta yang tercatat pada perangkat browser ini.")}<section class="panel"><div class="panel-title"><span class="panel-icon">${icon("camera")}</span><div><h2>Catatan kehadiran</h2><p>${records.length} catatan tersedia</p></div></div>${records.length ? `<div class="table-wrap"><table><thead><tr><th>Peserta</th><th>Tanggal & waktu</th><th>Sesi</th><th>Status</th><th>Bukti</th></tr></thead><tbody>${records.map((record) => `<tr><td><b>${esc(people.find((user) => user.id === record.studentId)?.name || record.studentName)}</b><small>${esc(record.studentId)}</small></td><td>${new Date(record.timestamp).toLocaleString("id-ID")}</td><td>${esc(record.session)}</td><td><span class="status status-green">HADIR</span></td><td><button class="text-link" data-action="view-attendance" data-id="${esc(record.id)}">${icon("image", 15)} Lihat</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state">Belum ada presensi. Presensi peserta pada perangkat yang sama akan muncul di sini.</div>`}</section>`;
}

function renderPayments() {
  if (isAdmin()) {
    const proofs = Storage.get("paymentProofs");
    const users = Storage.get("users");
    return `${pageHeading("ADMINISTRASI KEUANGAN", "Konfirmasi pembayaran", "Tinjau bukti pembayaran yang dikirim peserta melalui browser ini.")}<section class="panel"><div class="panel-title"><span class="panel-icon gold-icon">${icon("wallet-cards")}</span><div><h2>Bukti menunggu verifikasi</h2><p>${proofs.filter((proof) => proof.status === "Menunggu Verifikasi").length} pembayaran perlu ditinjau</p></div></div>${proofs.length ? `<div class="table-wrap"><table><thead><tr><th>Peserta</th><th>Bulan tagihan</th><th>Nominal</th><th>Tanggal kirim</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${proofs.map((proof) => `<tr><td><b>${esc(users.find((u) => u.id === proof.studentId)?.name || proof.studentName)}</b></td><td>${esc(proof.month)}</td><td>${money.format(proof.amount)}</td><td>${new Date(proof.timestamp).toLocaleString("id-ID")}</td><td><span class="status status-gold">${esc(proof.status)}</span></td><td><button class="text-link" data-action="payment-proof-view" data-id="${esc(proof.id)}">Lihat bukti</button> <button class="text-link" data-action="payment-approve" data-id="${esc(proof.id)}">Tandai lunas</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state">Belum ada bukti pembayaran dari peserta.</div>`}</section>`;
  }
  const user = getUser();
  const payments = Storage.get("payments");
  return `${pageHeading("TAGIHAN PESERTA", "Pembayaran SPP", "Lihat status tagihan dan kirim bukti pembayaran untuk proses verifikasi admin.")}<div class="payment-summary"><span class="payment-icon">${icon("wallet", 25)}</span><div><small>BIAYA BULANAN</small><b>${money.format(payments[0]?.amount || 350000)}</b><span>Transfer bank atau e-wallet</span></div><span class="status status-gold">TAHUN AJARAN 2026/2027</span></div><section class="panel"><div class="panel-title"><span class="panel-icon">${icon("receipt-text")}</span><div><h2>Tagihan bulanan</h2><p>Unggah bukti transfer agar admin dapat melakukan verifikasi.</p></div></div><div class="invoice-list">${payments.map((payment, index) => { const pending = Storage.get("paymentProofs").find((proof) => proof.studentId === user.id && proof.month === payment.month && proof.status === "Menunggu Verifikasi"); const status = pending ? "Menunggu Verifikasi" : payment.status; return `<div class="invoice-row"><div class="invoice-month">${icon("calendar-days")}<span><b>${esc(payment.month)}</b><small>SPP · ${esc(user.className || "Program AGA")}</small></span></div><b class="invoice-amount">${money.format(payment.amount)}</b><span class="status ${status === "Lunas" ? "status-green" : status === "Menunggu Verifikasi" ? "status-gold" : "status-red"}">${esc(status)}</span>${status === "Belum Bayar" ? `<button class="button button-outline button-small" data-action="pay-now" data-index="${index}">Bayar sekarang ${icon("arrow-up-right", 15)}</button>` : status === "Menunggu Verifikasi" ? `<span class="muted">Bukti terkirim</span>` : `<span class="paid-mark">${icon("check", 15)} Terbayar</span>`}</div>`; }).join("")}</div><div class="payment-help"><b>Instruksi pembayaran</b><p>Transfer sesuai nominal ke rekening demo AGA 123-456-7890 (Bank BCA) atau konfirmasi melalui WhatsApp admin. Data ini contoh untuk simulasi dan bukan rekening pembayaran aktif.</p><a class="text-link" href="https://wa.me/?text=${encodeURIComponent(`Halo Admin Aksara Global Academic, saya ${user.name} ingin konfirmasi pembayaran SPP.`)}" target="_blank" rel="noopener">${icon("message-circle", 16)} Konfirmasi via WhatsApp</a></div></section><section id="payment-confirm" class="panel hidden"><div class="panel-title"><span class="panel-icon">${icon("cloud-upload")}</span><div><h2>Konfirmasi pembayaran</h2><p>Isi metode pembayaran dan lampirkan foto atau PDF bukti transfer.</p></div></div><form id="payment-form" class="form-grid"><input type="hidden" name="paymentIndex" /><label>Bulan tagihan<select name="month" required>${payments.map((payment, index) => `<option value="${index}">${esc(payment.month)} — ${money.format(payment.amount)}</option>`).join("")}</select></label><label>Metode pembayaran<select name="method"><option>Transfer Bank</option><option>E-wallet</option><option>Transfer ATM</option></select></label><label class="full-field">Bukti pembayaran (PDF/JPG/PNG)<input name="proof" type="file" accept=".pdf,image/png,image/jpeg" required /></label><button class="button button-ruby form-submit" type="submit">Kirim untuk verifikasi ${icon("send", 16)}</button></form></section>`;
}

function renderAdmin() {
  const users = Storage.get("users").filter((user) => user.role === "student");
  const letters = Storage.get("letters");
  const applications = Storage.get("applications");
  const signature = Storage.get("signature");
  return `${pageHeading("RUANG PENGELOLA", "Panel administrator", "Kelola layanan akademik dan dokumen dari satu tempat. Seluruh data demo tersimpan lokal di browser.")}<div class="admin-stats"><div><span>${icon("users-round")}</span><b>${users.length}</b><small>Peserta demo</small></div><div><span>${icon("file-check-2")}</span><b>${letters.length}</b><small>Arsip surat</small></div><div><span>${icon("graduation-cap")}</span><b>${applications.length}</b><small>Pengajuan beasiswa</small></div><div><span>${icon("fingerprint")}</span><b>${signature ? "Aktif" : "Belum"}</b><small>Tanda tangan digital</small></div></div>
    <div class="admin-grid"><section class="panel"><div class="panel-title"><span class="panel-icon gold-icon">${icon("pen-tool")}</span><div><h2>Tanda tangan digital admin</h2><p>Gambar tanda tangan atau unggah PNG transparan.</p></div></div><div class="signature-wrap"><canvas id="signature-canvas" class="signature-canvas"></canvas><div class="signature-actions"><button class="button button-outline button-small" data-action="signature-clear">Hapus gambar</button><label class="file-control compact">Unggah PNG<input type="file" id="signature-upload" accept="image/png" /></label><button class="button button-ruby button-small" data-action="signature-save">Sahkan tanda tangan ${icon("badge-check", 15)}</button></div></div>${signature ? `<div class="signature-current"><img src="" id="signature-preview" alt="Tanda tangan resmi" /><span><b>Pengesahan ${esc(signature.id)}</b><small>${new Date(signature.certifiedAt).toLocaleString("id-ID")} · berlaku pada demo lokal</small></span></div>` : `<p class="helper-text">Belum ada tanda tangan tersimpan. Pengesahan ini hanya simulasi lokal, bukan tanda tangan digital kriptografis.</p>`}</section><section class="panel admin-shortcuts"><div class="panel-title"><span class="panel-icon">${icon("zap")}</span><div><h2>Akses cepat</h2><p>Kelola layanan yang sering digunakan.</p></div></div><a href="#/legal">${icon("qr-code")}<span><b>Persuratan & QR</b><small>Buat QR dan unggah PDF</small></span>${icon("arrow-up-right", 16)}</a><a href="#/beasiswa">${icon("award")}<span><b>Tinjau beasiswa</b><small>${applications.length} pengajuan peserta</small></span>${icon("arrow-up-right", 16)}</a><a href="#/absensi">${icon("camera")}<span><b>Pantau absensi</b><small>${Storage.get("attendance").length} presensi tercatat</small></span>${icon("arrow-up-right", 16)}</a><a href="#/pembayaran">${icon("wallet")}<span><b>Konfirmasi SPP</b><small>Tinjau bukti transfer peserta</small></span>${icon("arrow-up-right", 16)}</a></section></div>
    <section class="panel"><div class="panel-title"><span class="panel-icon">${icon("users")}</span><div><h2>Data peserta demo</h2><p>Data identitas dan status akademik awal.</p></div></div><div class="table-wrap"><table><thead><tr><th>ID Peserta</th><th>Nama</th><th>Program / Kelas</th><th>Status</th><th>Nilai akhir</th></tr></thead><tbody>${users.map((person) => `<tr><td><b>${esc(person.id)}</b></td><td>${esc(person.name)}</td><td>${esc(person.program)}<small>${esc(person.className)}</small></td><td><span class="status ${person.active ? "status-green" : "status-red"}">${person.active ? "AKTIF" : "NONAKTIF"}</span></td><td>${person.score}</td></tr>`).join("")}</tbody></table></div></section>`;
}

async function render() {
  stopMedia();
  const { path, params } = readRoute();
  const publicRoutes = ["/", "/acara", "/legal", "/verifikasi", "/arsip-sk", "/panduan", "/peserta", "/kelulusan", "/beasiswa", "/login"];
  const user = getUser();
  if (!publicRoutes.includes(path) && !user) {
    navigate("login");
    return;
  }
  if (path === "/admin" && !isAdmin()) {
    toast("Halaman ini hanya dapat diakses oleh Admin.", "error");
    navigate(user?.role === "student" ? "jadwal" : "login");
    return;
  }
  if (["/jadwal", "/materi", "/ujian", "/absensi", "/pembayaran"].includes(path) && user?.role !== "student" && !isAdmin()) {
    navigate("login");
    return;
  }
  const views = {
    "/": renderHome, "/acara": renderEvents, "/legal": () => renderLegal(params), "/verifikasi": () => renderLegal(params),
    "/arsip-sk": renderDecrees, "/panduan": renderGuide, "/peserta": renderParticipants, "/kelulusan": renderGraduation,
    "/beasiswa": renderScholarships, "/login": renderLogin, "/admin": renderAdmin, "/jadwal": renderSchedule,
    "/materi": renderMaterials, "/ujian": renderExam, "/absensi": renderAttendance, "/pembayaran": renderPayments,
  };
  renderShell(path, (views[path] || renderHome)());
  if (path === "/verifikasi" && params.get("nomor")) await verifyLetter(params.get("nomor"));
  if (path === "/login" && user) renderShell(path, renderLogin());
  if (path === "/admin" && Storage.get("signature")) await showSignaturePreview();
  if (path === "/admin") await initSignaturePad();
  window.lucide?.createIcons?.();
}

function stopMedia() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  if (scanner) {
    scanner.stop().catch(() => {}).finally(() => { scanner.clear().catch(() => {}); });
    scanner = null;
  }
  clearInterval(examTimer);
  if (signaturePad) signaturePad.off();
  signaturePad = null;
}

function findLetter(number) {
  return Storage.get("letters").find((letter) => letter.number.toLocaleLowerCase() === number.trim().toLocaleLowerCase());
}

async function verifyLetter(number) {
  const target = document.querySelector("#verification-result");
  if (!target) return;
  const letter = findLetter(number);
  if (!letter) {
    target.innerHTML = `<div class="verification-card verification-not-found"><div class="verification-icon">${icon("file-x-2")}</div><div><b>Surat tidak ditemukan</b><p>Nomor “${esc(number)}” tidak ditemukan pada arsip di browser ini. Periksa kembali nomor surat atau hubungi sekretariat.</p></div></div>`;
    window.lucide?.createIcons?.();
    return;
  }
  target.innerHTML = `<div class="verification-card"><div class="verification-header"><div class="verified-seal">${icon("badge-check", 28)}</div><div><span class="status status-green">RESMI & TERVERIFIKASI</span><h2>${esc(letter.subject)}</h2><p>Dokumen tercatat dalam arsip Aksara Global Academic.</p></div></div><div class="letter-details"><div><small>NOMOR SURAT</small><b>${esc(letter.number)}</b></div><div><small>TANGGAL TERBIT</small><b>${dateLabel(letter.date)}</b></div><div><small>PENERIMA</small><b>${esc(letter.recipient)}</b></div><div><small>DITERBITKAN OLEH</small><b>${esc(letter.issuedBy || "Administrator Akademik")}</b></div></div>${letter.fileId ? `<div class="verified-pdf" id="letter-pdf"><div class="pdf-loading">${icon("loader-circle")} Memuat preview PDF…</div></div>` : `<div class="pdf-missing">${icon("file-warning")} PDF final belum diunggah oleh administrator.</div>`}${Storage.get("signature") ? `<div class="signature-cert"><img id="verified-signature" alt="Tanda tangan digital AGA" /><span><b>Disahkan secara lokal · ${esc(Storage.get("signature").id)}</b><small>${new Date(Storage.get("signature").certifiedAt).toLocaleDateString("id-ID")}</small></span></div>` : ""}<p class="verification-footnote">${icon("info", 14)} Informasi berasal dari penyimpanan lokal browser ini dan belum menjadi validasi server terpusat.</p></div>`;
  window.lucide?.createIcons?.();
  if (letter.fileId) await showPdfPreview(letter.fileId, "letter-pdf");
  if (Storage.get("signature")) await showCertifiedSignature();
}

async function showPdfPreview(fileId, targetId) {
  const file = await Storage.getFile(fileId);
  const target = document.getElementById(targetId);
  if (!file || !target) return;
  const url = URL.createObjectURL(file.blob);
  target.innerHTML = `<iframe class="letter-iframe" src="${url}#toolbar=0&navpanes=0" title="Preview PDF surat"></iframe>`;
}

async function showSignaturePreview() {
  const signature = Storage.get("signature");
  if (!signature?.fileId) return;
  const file = await Storage.getFile(signature.fileId);
  const image = document.querySelector("#signature-preview");
  if (file && image) image.src = URL.createObjectURL(file.blob);
}

async function showCertifiedSignature() {
  const signature = Storage.get("signature");
  const file = signature?.fileId && await Storage.getFile(signature.fileId);
  const image = document.querySelector("#verified-signature");
  if (file && image) image.src = URL.createObjectURL(file.blob);
}

async function submitForm(form) {
  const data = new FormData(form);
  if (form.id === "login-form") {
    const user = Storage.get("users").find((item) => item.email.toLowerCase() === String(data.get("email")).toLowerCase() && item.password === data.get("password"));
    if (!user) {
      document.querySelector("#login-error").textContent = "Email atau kata sandi tidak sesuai. Gunakan salah satu akun demo.";
      return;
    }
    localStorage.setItem("aga:session", user.id);
    toast(`Selamat datang, ${user.name}.`);
    navigate(user.role === "admin" ? "admin" : "jadwal");
  } else if (form.id === "verify-form") {
    const number = String(data.get("number"));
    await verifyLetter(number);
  } else if (form.id === "letter-form") {
    const number = String(data.get("number")).trim();
    const letters = Storage.get("letters");
    if (letters.some((letter) => letter.number.toLowerCase() === number.toLowerCase())) {
      toast("Nomor surat sudah digunakan. Gunakan nomor unik.", "error");
      return;
    }
    const letter = { number, subject: String(data.get("subject")).trim(), date: String(data.get("date")), recipient: String(data.get("recipient")).trim(), issuedBy: getUser().name, status: "resmi", fileId: null };
    letters.push(letter);
    Storage.set("letters", letters);
    const url = `${location.origin}${location.pathname}#/verifikasi?nomor=${encodeURIComponent(number)}`;
    document.querySelector("#qr-output").innerHTML = `<div class="qr-result"><div id="qr-canvas"></div><div><span class="status status-gold">NOMOR DITERBITKAN</span><h3>${esc(number)}</h3><p>${esc(letter.subject)} · ${esc(letter.recipient)}</p><code>${esc(url)}</code><div class="qr-actions"><button class="button button-outline button-small" data-action="qr-download">${icon("download", 15)} Unduh QR PNG</button><button class="button button-ruby button-small" data-action="copy-link" data-link="${esc(url)}">${icon("copy", 15)} Salin tautan</button></div></div></div>`;
    if (window.QRCode) new QRCode(document.querySelector("#qr-canvas"), { text: url, width: 176, height: 176, colorDark: "#111111", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H });
    form.reset();
    toast("Nomor surat dan QR verifikasi berhasil dibuat.");
  } else if (form.id === "decree-form") {
    const number = String(data.get("number")).trim();
    const decrees = Storage.get("decrees");
    if (decrees.some((decree) => decree.number.toLowerCase() === number.toLowerCase())) {
      toast("Nomor SK sudah digunakan. Gunakan nomor yang unik.", "error");
      return;
    }
    decrees.unshift({ number, title: String(data.get("title")).trim(), date: String(data.get("date")), description: String(data.get("description")).trim() });
    Storage.set("decrees", decrees);
    toast("Surat keputusan diterbitkan ke arsip lokal.");
    await render();
  } else if (form.id === "letter-upload") {
    const number = String(data.get("number")).trim();
    const file = data.get("pdf");
    const letters = Storage.get("letters");
    const letter = letters.find((item) => item.number.toLowerCase() === number.toLowerCase());
    if (!letter) { toast("Nomor surat belum diterbitkan. Buat nomor dan QR terlebih dahulu.", "error"); return; }
    if (!(file instanceof File) || file.type !== "application/pdf") { toast("Unggah file PDF yang valid.", "error"); return; }
    const fileId = await Storage.saveFile(file, file.name);
    letter.fileId = fileId;
    Storage.set("letters", letters);
    toast("PDF final tersimpan dan surat telah diterbitkan.");
    await render();
  } else if (form.id === "participant-search") {
    const query = String(data.get("query")).trim().toLowerCase();
    const person = Storage.get("users").find((item) => item.role === "student" && (item.id.toLowerCase() === query || item.name.toLowerCase().includes(query)));
    document.querySelector("#participant-result").innerHTML = person
      ? `<article class="participant-card"><div class="avatar avatar-large">${esc(person.name.split(" ").map((part) => part[0]).slice(0, 2).join(""))}</div><div><span class="status ${person.active ? "status-green" : "status-red"}">${person.active ? "PESERTA AKTIF" : "NONAKTIF"}</span><h3>${esc(person.name)}</h3><p>${esc(person.id)} · ${esc(person.program)}</p><div class="participant-facts"><span><small>KELAS</small><b>${esc(person.className)}</b></span><span><small>STATUS</small><b>${person.active ? "Aktif belajar" : "Tidak aktif"}</b></span></div></div></article>`
      : `<div class="empty-state">Data peserta tidak ditemukan. Periksa ID atau nama yang dimasukkan.</div>`;
  } else if (form.id === "graduation-search") {
    const id = String(data.get("id")).trim().toLowerCase();
    const proof = String(data.get("proof")).trim();
    const person = Storage.get("users").find((item) => item.role === "student" && item.id.toLowerCase() === id && (item.pin === proof || item.dob === proof || item.dob?.split("-").reverse().join("") === proof));
    const result = document.querySelector("#graduation-result");
    result.innerHTML = person
      ? `<div class="graduation-result"><div class="grade-circle">${person.score}<small>/ 100</small></div><div><span class="status ${person.graduation === "Lulus" ? "status-green" : "status-gold"}">${esc(person.graduation.toUpperCase())}</span><h3>${esc(person.name)}</h3><p>${esc(person.id)} · ${esc(person.program)}</p><p>Nilai akhir <b>${person.score}</b></p><button class="button button-outline button-small" data-action="print-result">${icon("printer", 15)} Cetak keterangan</button></div></div>`
      : `<div class="empty-state">Data tidak cocok. Pastikan ID peserta serta tanggal lahir atau PIN sudah benar.</div>`;
  } else if (form.id === "scholarship-form") {
    const file = data.get("attachment");
    const fileId = await Storage.saveFile(file, file.name);
    const applications = Storage.get("applications");
    applications.push({ id: crypto.randomUUID(), program: String(data.get("program")), name: String(data.get("name")).trim(), studentId: String(data.get("studentId")).trim(), email: String(data.get("email")).trim(), reason: String(data.get("reason")).trim(), fileId, status: "Diajukan", submittedAt: new Date().toISOString() });
    Storage.set("applications", applications);
    toast("Pengajuan beasiswa berhasil dikirim.");
    await render();
  } else if (form.id === "payment-form") {
    const index = Number(data.get("paymentIndex") || data.get("month"));
    const payment = Storage.get("payments")[index];
    const file = data.get("proof");
    if (!payment || !(file instanceof File) || file.size === 0) { toast("Pilih tagihan dan lampirkan bukti pembayaran.", "error"); return; }
    const fileId = await Storage.saveFile(file, file.name);
    const proofs = Storage.get("paymentProofs");
    proofs.push({ id: crypto.randomUUID(), studentId: getUser().id, studentName: getUser().name, month: payment.month, amount: payment.amount, method: String(data.get("method")), fileId, status: "Menunggu Verifikasi", timestamp: new Date().toISOString() });
    Storage.set("paymentProofs", proofs);
    toast("Bukti pembayaran dikirim untuk verifikasi admin.");
    await render();
  } else if (form.id === "event-registration") {
    const registrations = Storage.get("eventRegistrations", []);
    registrations.push({ event: String(data.get("event")), name: String(data.get("name")), email: String(data.get("email")), timestamp: new Date().toISOString() });
    Storage.set("eventRegistrations", registrations);
    document.querySelector("#modal-overlay")?.remove();
    toast("Pendaftaran acara berhasil dicatat.");
    await render();
  }
}

async function startScanner() {
  if (!window.Html5Qrcode) { toast("Library pemindai QR belum dapat dimuat. Periksa koneksi internet.", "error"); return; }
  const node = document.querySelector("#qr-reader");
  try {
    scanner = new Html5Qrcode("qr-reader");
    await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 230, height: 230 } }, async (text) => {
      await scanner.stop();
      scanner.clear();
      scanner = null;
      try {
        const url = new URL(text, location.href);
        const number = url.searchParams.get("nomor");
        if (number) navigate(`verifikasi?nomor=${encodeURIComponent(number)}`);
        else toast("QR tidak berisi tautan verifikasi surat AGA.", "error");
      } catch {
        toast("QR tidak dapat dibaca sebagai tautan verifikasi.", "error");
      }
    });
  } catch (error) {
    node.innerHTML = `<div class="camera-error">${icon("circle-alert")} Kamera tidak dapat diakses. Izinkan kamera pada browser dan gunakan HTTPS. ${esc(error.message || "")}</div>`;
  }
}

async function startCamera() {
  const video = document.querySelector("#attendance-video");
  const errorNode = document.querySelector("#camera-error");
  if (!navigator.mediaDevices?.getUserMedia) {
    errorNode.textContent = "Browser ini tidak menyediakan akses kamera. Buka situs melalui HTTPS pada browser terbaru.";
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    video.srcObject = cameraStream;
    document.querySelector("#camera-placeholder").classList.add("hidden");
    document.querySelector('[data-action="attendance-capture"]').disabled = false;
    errorNode.textContent = "";
  } catch (error) {
    errorNode.textContent = error.name === "NotAllowedError"
      ? "Izin kamera ditolak. Izinkan akses kamera melalui pengaturan situs, lalu coba lagi."
      : error.name === "NotFoundError"
        ? "Perangkat kamera tidak ditemukan. Absensi membutuhkan kamera langsung dan tidak menerima unggahan galeri."
        : `Kamera tidak dapat diaktifkan: ${error.message || "periksa izin dan koneksi HTTPS."}`;
  }
}

async function captureAttendance() {
  const video = document.querySelector("#attendance-video");
  if (!cameraStream || !video.videoWidth) { toast("Kamera belum siap. Aktifkan kamera terlebih dahulu.", "error"); return; }
  const canvas = document.querySelector("#attendance-canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) { toast("Foto presensi tidak dapat dibuat.", "error"); return; }
  const fileId = await Storage.saveFile(blob, `presensi-${Date.now()}.jpg`);
  const records = Storage.get("attendance");
  records.push({ id: crypto.randomUUID(), studentId: getUser().id, studentName: getUser().name, session: document.querySelector("#attendance-session").value, timestamp: new Date().toISOString(), fileId });
  Storage.set("attendance", records);
  stopMedia();
  toast("Foto dan catatan kehadiran tersimpan.");
  await render();
}

function startExam() {
  const exam = Storage.get("exam");
  let answers = Array(exam.questions.length).fill(null);
  let seconds = exam.duration * 60;
  const area = document.querySelector("#exam-area");
  area.innerHTML = `<div class="exam-live"><div class="exam-live-head"><div><span class="eyebrow">UJIAN SEDANG BERLANGSUNG</span><h2>${esc(exam.title)}</h2></div><div class="timer-chip">${icon("timer")} <b id="exam-timer">${exam.duration}:00</b></div></div><div class="exam-progress"><span id="exam-progress"></span></div><div class="exam-questions">${exam.questions.map((question, index) => `<fieldset class="question-card"><legend><span>SOAL ${String(index + 1).padStart(2, "0")}</span>${esc(question.text)}</legend><div class="answer-options">${question.options.map((option, optionIndex) => `<label><input type="radio" name="answer-${index}" value="${optionIndex}" /><span class="answer-letter">${String.fromCharCode(65 + optionIndex)}</span><span>${esc(option)}</span></label>`).join("")}</div></fieldset>`).join("")}</div><button class="button button-ruby" data-action="exam-submit">Kumpulkan ujian ${icon("send", 16)}</button></div>`;
  area.querySelectorAll('input[type="radio"]').forEach((input) => input.addEventListener("change", (event) => {
    const [_, index] = event.target.name.split("-");
    answers[Number(index)] = Number(event.target.value);
    const count = answers.filter((answer) => answer !== null).length;
    area.querySelector("#exam-progress").style.width = `${count / answers.length * 100}%`;
  }));
  const updateTimer = () => {
    seconds -= 1;
    const timer = document.querySelector("#exam-timer");
    if (!timer) { clearInterval(examTimer); return; }
    timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (seconds <= 0) finishExam(answers);
  };
  examTimer = setInterval(updateTimer, 1000);
  area.dataset.active = "true";
  area._answers = answers;
  area.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function finishExam(answers) {
  const area = document.querySelector("#exam-area");
  if (!area || area.dataset.active !== "true") return;
  area.dataset.active = "false";
  clearInterval(examTimer);
  const exam = Storage.get("exam");
  const correct = exam.questions.reduce((total, question, index) => total + (answers[index] === question.answer ? 1 : 0), 0);
  const score = Math.round(correct / exam.questions.length * 100);
  const result = { id: crypto.randomUUID(), studentId: getUser().id, title: exam.title, score, correct, total: exam.questions.length, date: new Date().toISOString() };
  const history = Storage.get("examHistory");
  history.push(result);
  Storage.set("examHistory", history);
  area.innerHTML = `<div class="result-card"><div class="result-score ${score >= 70 ? "pass" : "review"}">${score}<small> / 100</small></div><div><span class="status ${score >= 70 ? "status-green" : "status-gold"}">${score >= 70 ? "EVALUASI TUNTAS" : "PERLU PENGUATAN"}</span><h2>${score >= 70 ? "Kerja bagus!" : "Terus berlatih!"}</h2><p>Jawaban benar ${correct} dari ${exam.questions.length} soal.</p><p>Hasil ini tercatat pada riwayat ujian lokal Anda.</p><button class="button button-outline button-small" data-action="exam-close">Tutup hasil</button></div></div>`;
  await render();
  document.querySelector("#exam-area").innerHTML = area.innerHTML;
}

async function openPdf(fileId, title) {
  const file = await Storage.getFile(fileId);
  if (!file) { toast("Berkas tidak ditemukan di penyimpanan browser.", "error"); return; }
  if (!window.pdfjsLib) { toast("PDF.js belum dapat dimuat. Periksa koneksi internet.", "error"); return; }
  const reader = document.querySelector("#pdf-reader");
  reader.classList.remove("hidden");
  document.querySelector("#pdf-title").textContent = title;
  currentPdf = await pdfjsLib.getDocument({ data: await file.blob.arrayBuffer() }).promise;
  pdfPage = 1;
  pdfScale = 1.15;
  await renderPdfPage();
  reader.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function renderPdfPage() {
  if (!currentPdf) return;
  const page = await currentPdf.getPage(pdfPage);
  const viewport = page.getViewport({ scale: pdfScale });
  const canvas = document.querySelector("#pdf-canvas");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: context, viewport }).promise;
  document.querySelector("#pdf-page-label").textContent = `${pdfPage} / ${currentPdf.numPages}`;
}

async function initSignaturePad() {
  const canvas = document.querySelector("#signature-canvas");
  if (!canvas) return;
  if (signaturePad) signaturePad.off();
  const scale = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * scale;
  canvas.height = rect.height * scale;
  canvas.getContext("2d").scale(scale, scale);
  if (window.SignaturePad) {
    signaturePad = new window.SignaturePad(canvas, { penColor: "#111111", minWidth: 0.8, maxWidth: 2.4 });
    return;
  }
  const context = canvas.getContext("2d");
  let drawing = false;
  let dirty = false;
  const point = (event) => {
    const bounds = canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };
  const begin = (event) => {
    event.preventDefault();
    drawing = true;
    dirty = true;
    const { x, y } = point(event);
    context.beginPath();
    context.moveTo(x, y);
    canvas.setPointerCapture(event.pointerId);
  };
  const draw = (event) => {
    if (!drawing) return;
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.strokeStyle = "#111111";
    context.lineWidth = 2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();
  };
  const end = () => { drawing = false; };
  canvas.addEventListener("pointerdown", begin);
  canvas.addEventListener("pointermove", draw);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  signaturePad = {
    isEmpty: () => !dirty,
    clear: () => { context.clearRect(0, 0, canvas.width, canvas.height); dirty = false; },
    off: () => {
      canvas.removeEventListener("pointerdown", begin);
      canvas.removeEventListener("pointermove", draw);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
    },
  };
}

async function saveSignature() {
  if (!signaturePad) return;
  if (signaturePad.isEmpty()) { toast("Gambar tanda tangan terlebih dahulu atau unggah PNG.", "error"); return; }
  const blob = await new Promise((resolve) => document.querySelector("#signature-canvas").toBlob(resolve, "image/png"));
  await saveSignatureBlob(blob);
}

async function saveSignatureBlob(blob) {
  if (!(blob instanceof Blob)) { toast("Berkas tanda tangan tidak valid.", "error"); return; }
  const previous = Storage.get("signature");
  const fileId = await Storage.saveFile(blob, "tanda-tangan-resmi.png");
  const signature = { fileId, id: `AGA-SIG-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, certifiedAt: new Date().toISOString(), certifiedBy: getUser().id };
  Storage.set("signature", signature);
  if (previous?.fileId) await Storage.removeFile(previous.fileId);
  toast("Tanda tangan tersimpan sebagai pengesahan demo lokal.");
  await render();
}

document.addEventListener("submit", (event) => {
  const form = event.target.closest("form");
  if (!form) return;
  if (form.id === "event-registration") event.preventDefault();
  else event.preventDefault();
  submitForm(form).catch((error) => toast(error.message || "Data tidak dapat disimpan.", "error"));
});

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  if (action === "logout") { localStorage.removeItem("aga:session"); toast("Anda telah keluar."); navigate(""); }
  if (action === "toggle-menu") document.body.classList.toggle("menu-open");
  if (action === "close-menu") document.body.classList.remove("menu-open");
  if (action === "scan-start") startScanner();
  if (action === "demo-number") { const input = document.querySelector('#verify-form input[name="number"]'); input.value = target.textContent.trim(); await verifyLetter(input.value); }
  if (action === "participant-demo") { const input = document.querySelector('#participant-search input[name="query"]'); input.value = target.textContent.trim(); input.form.requestSubmit(); }
  if (action === "graduation-demo") { const form = document.querySelector("#graduation-search"); form.elements.id.value = "AGA-2026-001"; form.elements.proof.value = "140508"; form.requestSubmit(); }
  if (action === "read-decree") document.querySelector(`#decree-${target.dataset.index}`).classList.toggle("hidden");
  if (action === "apply-scholarship") {
    if (!getUser()) { toast("Masuk sebagai peserta untuk mengajukan beasiswa.", "error"); navigate("login"); return; }
    if (getUser().role !== "student") { toast("Pengajuan beasiswa hanya tersedia untuk peserta.", "error"); return; }
    const select = document.querySelector('#scholarship-form select[name="program"]');
    if (select) { select.value = target.dataset.id; document.querySelector(".application-form-panel").scrollIntoView({ behavior: "smooth" }); }
    else toast("Formulir pengajuan tidak tersedia.", "error");
  }
  if (action === "open-class") toast(`Sesi ${target.dataset.class}: informasi tautan kelas akan diberikan oleh tutor.`);
  if (action === "open-material") {
    const material = Storage.get("materials").find((item) => item.id === target.dataset.id);
    if (material) await openPdf(material.fileId, material.title);
  }
  if (action === "exam-start") startExam();
  if (action === "exam-submit") {
    if (confirm("Kumpulkan ujian sekarang? Jawaban tidak dapat diubah setelah dikumpulkan.")) await finishExam(document.querySelector("#exam-area")._answers || []);
  }
  if (action === "exam-close") document.querySelector("#exam-area").innerHTML = "";
  if (action === "camera-start") await startCamera();
  if (action === "attendance-capture") await captureAttendance();
  if (action === "view-attendance") {
    const record = Storage.get("attendance").find((item) => item.id === target.dataset.id);
    const file = record && await Storage.getFile(record.fileId);
    if (file) showImageModal(file.blob, `Foto presensi ${record.studentName}`);
  }
  if (action === "payment-proof-view") {
    const proof = Storage.get("paymentProofs").find((item) => item.id === target.dataset.id);
    const file = proof && await Storage.getFile(proof.fileId);
    if (file) showFileModal(file, `Bukti pembayaran ${proof.month}`);
  }
  if (action === "payment-approve") {
    const proofs = Storage.get("paymentProofs");
    const proof = proofs.find((item) => item.id === target.dataset.id);
    if (!proof) return;
    proof.status = "Lunas";
    Storage.set("paymentProofs", proofs);
    const payments = Storage.get("payments");
    const payment = payments.find((item) => item.month === proof.month);
    if (payment) payment.status = "Lunas";
    Storage.set("payments", payments);
    toast("Pembayaran ditandai lunas.");
    await render();
  }
  if (action === "pay-now") {
    const section = document.querySelector("#payment-confirm");
    section.classList.remove("hidden");
    section.querySelector('[name="paymentIndex"]').value = target.dataset.index;
    section.scrollIntoView({ behavior: "smooth" });
  }
  if (action === "signature-clear") signaturePad?.clear();
  if (action === "signature-save") await saveSignature();
  if (action === "pdf-prev" && currentPdf && pdfPage > 1) { pdfPage -= 1; await renderPdfPage(); }
  if (action === "pdf-next" && currentPdf && pdfPage < currentPdf.numPages) { pdfPage += 1; await renderPdfPage(); }
  if (action === "pdf-zoom-in") { pdfScale = Math.min(2.4, pdfScale + 0.15); await renderPdfPage(); }
  if (action === "pdf-zoom-out") { pdfScale = Math.max(0.65, pdfScale - 0.15); await renderPdfPage(); }
  if (action === "pdf-close") { currentPdf?.destroy(); currentPdf = null; document.querySelector("#pdf-reader").classList.add("hidden"); }
  if (action === "qr-download") {
    const canvas = document.querySelector("#qr-canvas canvas");
    const image = document.querySelector("#qr-canvas img");
    const url = canvas?.toDataURL("image/png") || image?.src;
    if (!url) { toast("QR belum tersedia untuk diunduh.", "error"); return; }
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "qr-verifikasi-aksara.png";
    anchor.click();
  }
  if (action === "copy-link") {
    try { await navigator.clipboard.writeText(target.dataset.link); toast("Tautan verifikasi disalin."); }
    catch { toast("Browser tidak mengizinkan akses clipboard.", "error"); }
  }
  if (action === "print-result") window.print();
  if (action === "event-register") {
    if (!getUser()) { toast("Masuk sebagai peserta untuk mendaftar acara.", "error"); navigate("login"); return; }
    const user = getUser();
    showFormModal(`<form id="event-registration"><input type="hidden" name="event" value="${esc(target.dataset.title)}" /><div class="eyebrow">PENDAFTARAN ACARA</div><h2>${esc(target.dataset.title)}</h2><label>Nama peserta<input name="name" value="${esc(user.name)}" required /></label><label>Email aktif<input name="email" type="email" value="${esc(user.email)}" required /></label><button class="button button-ruby" type="submit">Konfirmasi pendaftaran ${icon("send", 16)}</button></form>`);
  }
});

document.addEventListener("change", async (event) => {
  const target = event.target;
  if (target.matches('[data-action="application-status"]')) {
    const applications = Storage.get("applications");
    const application = applications.find((item) => item.id === target.dataset.id);
    if (application) { application.status = target.value; Storage.set("applications", applications); toast("Status pengajuan diperbarui."); }
  }
  if (target.id === "signature-upload" && target.files[0]) {
    const file = target.files[0];
    if (file.type !== "image/png") { toast("Pilih gambar PNG transparan.", "error"); return; }
    await saveSignatureBlob(file);
  }
});

function showFormModal(content) {
  document.querySelector("#modal-overlay")?.remove();
  const modal = document.createElement("div");
  modal.id = "modal-overlay";
  modal.className = "modal-overlay";
  modal.innerHTML = `<div class="modal-card"><button class="modal-close" data-action="modal-close" aria-label="Tutup">${icon("x")}</button>${content}</div>`;
  document.body.append(modal);
  window.lucide?.createIcons?.();
}

function showImageModal(blob, title) {
  showFormModal(`<div class="eyebrow">ARSIP PRESENSI</div><h2>${esc(title)}</h2><img class="modal-image" src="${URL.createObjectURL(blob)}" alt="${esc(title)}" />`);
}

function showFileModal(file, title) {
  if (file.type.startsWith("image/")) { showImageModal(file.blob, title); return; }
  showFormModal(`<div class="eyebrow">BUKTI PEMBAYARAN</div><h2>${esc(title)}</h2><iframe class="modal-pdf" src="${URL.createObjectURL(file.blob)}" title="${esc(title)}"></iframe>`);
}

document.addEventListener("click", (event) => {
  if (event.target.closest('[data-action="modal-close"]') || event.target.id === "modal-overlay") document.querySelector("#modal-overlay")?.remove();
});

window.addEventListener("hashchange", () => { document.body.classList.remove("menu-open"); render(); });
window.addEventListener("resize", () => {
  if (document.querySelector("#signature-canvas") && signaturePad && !signaturePad.isEmpty()) return;
  if (document.querySelector("#signature-canvas")) initSignaturePad();
});

try {
  await Storage.init();
  await render();
} catch (error) {
  app.innerHTML = `<main class="fatal-error"><h1>Penyimpanan tidak tersedia</h1><p>${esc(error.message || "Aktifkan IndexedDB dan LocalStorage pada browser ini lalu muat ulang halaman.")}</p></main>`;
}
