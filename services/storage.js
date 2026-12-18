const DB_NAME = "aksara-global-academic";
const DB_VERSION = 1;
const PREFIX = "aga:";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Penyimpanan browser tidak dapat dibuka."));
  });
}

function makeDemoPdf(lines, title) {
  const escapePdf = (text) => text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const commands = ["BT", "/F1 18 Tf", "72 750 Td", `(${escapePdf(title)}) Tj`, "/F1 11 Tf"];
  lines.forEach((line, index) => commands.push(`0 -26 Td (${escapePdf(line)}) Tj`));
  commands.push("ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

const initialData = {
  users: [
    { id: "admin", name: "Administrator Akademik", email: "admin@aksara.id", password: "admin2026", role: "admin" },
    { id: "AGA-2026-001", name: "Nadia Putri", email: "siswa@aksara.id", password: "siswa2026", role: "student", program: "Akademi Bahasa Global", className: "Kelas B-2", dob: "2008-05-14", pin: "140508", active: true, graduation: "Dalam Evaluasi", score: 86 },
    { id: "AGA-2026-002", name: "Rafi Pratama", email: "rafi@example.test", password: "demo2026", role: "student", program: "Akademi Bahasa Global", className: "Kelas A-1", dob: "2007-09-02", pin: "020907", active: true, graduation: "Lulus", score: 91 },
  ],
  events: [
    { title: "Seminar Bahasa & Masa Depan", date: "2027-01-16", time: "09.00–12.00 WIB", place: "Aula AGA / Online", description: "Diskusi interaktif tentang keterampilan bahasa untuk karier global." },
    { title: "Pekan Literasi Akademik", date: "2027-01-29", time: "08.30–15.00 WIB", place: "Perpustakaan AGA", description: "Lokakarya membaca kritis, penulisan, dan presentasi ilmiah." },
    { title: "Kelas Terbuka: English Conversation", date: "2027-02-13", time: "13.00–14.30 WIB", place: "Google Meet", description: "Latihan percakapan terbuka bersama tutor AGA." },
  ],
  letters: [
    { number: "AGA/SK/VI/2026/014", subject: "Penetapan Peserta Program Beasiswa", date: "2026-06-10", recipient: "Nadia Putri", fileId: "demo-letter", issuedBy: "Administrator Akademik", status: "resmi" },
  ],
  decrees: [
    { number: "AGA/SK/IV/2026/008", title: "Pedoman Akademik Tahun Ajaran 2026/2027", date: "2026-04-15", description: "Ketentuan akademik, evaluasi, dan layanan peserta." },
    { number: "AGA/SK/II/2026/003", title: "Penetapan Kalender Akademik Semester Ganjil", date: "2026-02-02", description: "Kalender kegiatan akademik semester ganjil 2026/2027." },
  ],
  schedule: [
    { day: "Senin", subject: "English Conversation", time: "09.00–10.30", tutor: "Maya Anindita, M.Ed.", room: "Ruang 2 / Online" },
    { day: "Selasa", subject: "Academic Writing", time: "13.00–14.30", tutor: "Dimas Prakoso, M.Hum.", room: "Ruang 1" },
    { day: "Rabu", subject: "Reading Comprehension", time: "10.00–11.30", tutor: "Maya Anindita, M.Ed.", room: "Perpustakaan" },
    { day: "Kamis", subject: "Global Studies", time: "09.00–10.30", tutor: "Arif Wibowo, M.A.", room: "Ruang 3 / Online" },
    { day: "Jumat", subject: "Project & Mentoring", time: "13.30–15.00", tutor: "Tim Tutor AGA", room: "Studio Belajar" },
  ],
  materials: [
    { id: "modul-literasi", title: "Modul Literasi Akademik", category: "Modul inti", description: "Pengantar membaca kritis dan strategi belajar mandiri.", fileId: "demo-material" },
    { id: "panduan-belajar", title: "Panduan Belajar AGA 2026", category: "Panduan", description: "Panduan memulai pembelajaran dan menggunakan layanan akademik.", fileId: "demo-guide" },
  ],
  exam: {
    title: "Evaluasi Dasar Literasi Akademik",
    duration: 15,
    questions: [
      { text: "Apa tujuan utama membaca kritis?", options: ["Menghafal seluruh kalimat", "Menilai gagasan dan bukti secara cermat", "Membaca secepat mungkin", "Mencari kata yang sulit"], answer: 1 },
      { text: "Bagian tulisan yang menyatakan gagasan utama biasanya disebut…", options: ["Tesis", "Lampiran", "Daftar pustaka", "Catatan kaki"], answer: 0 },
      { text: "Sumber akademik yang baik seharusnya…", options: ["Tidak mencantumkan penulis", "Dapat ditelusuri dan relevan", "Hanya berasal dari media sosial", "Tidak memiliki tanggal"], answer: 1 },
      { text: "Saat merangkum, peserta sebaiknya…", options: ["Menyalin utuh sumber", "Menyampaikan gagasan inti dengan kata sendiri", "Menghapus semua bukti", "Mengubah makna sumber"], answer: 1 },
      { text: "Apa fungsi sitasi dalam karya akademik?", options: ["Menghiasi halaman", "Mengakui sumber dan membantu pembaca menelusuri bukti", "Menggantikan kesimpulan", "Membuat tulisan lebih panjang"], answer: 1 },
    ],
  },
  scholarships: [
    { id: "unggul-2027", name: "Beasiswa Prestasi AGA 2027", deadline: "2027-02-15", amount: "Potongan biaya belajar hingga 50%", requirements: ["Peserta aktif atau calon peserta AGA", "Melampirkan rapor/hasil belajar terakhir", "Menulis alasan pengajuan beasiswa"], description: "Dukungan biaya pendidikan bagi pembelajar yang menunjukkan komitmen dan prestasi." },
    { id: "akses-2027", name: "Beasiswa Akses Pendidikan", deadline: "2027-03-01", amount: "Bantuan biaya berdasarkan kebutuhan", requirements: ["Mengisi data diri dan kondisi ekonomi", "Melampirkan dokumen pendukung", "Bersedia mengikuti proses wawancara"], description: "Kesempatan belajar bagi peserta yang membutuhkan dukungan akses pendidikan." },
  ],
  applications: [],
  attendance: [],
  payments: [
    { month: "Desember 2026", amount: 350000, status: "Lunas" },
    { month: "Januari 2027", amount: 350000, status: "Belum Bayar" },
    { month: "Februari 2027", amount: 350000, status: "Belum Bayar" },
  ],
  paymentProofs: [],
  examHistory: [],
  signature: null,
};

const Storage = {
  db: null,
  async init() {
    this.db = await openDatabase();
    for (const [key, value] of Object.entries(initialData)) {
      const stored = localStorage.getItem(PREFIX + key);
      if (stored === null) localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    const seedFiles = [
      ["demo-letter", makeDemoPdf(["Nomor: AGA/SK/VI/2026/014", "Perihal: Penetapan Peserta Program Beasiswa", "Penerima: Nadia Putri", "Dokumen ini merupakan contoh arsip verifikasi lokal AGA."], "SURAT KEPUTUSAN")],
      ["demo-material", makeDemoPdf(["Modul Literasi Akademik", "Membaca kritis dimulai dengan memahami tujuan dan konteks.", "Periksa kejelasan argumen, bukti, dan sumber yang digunakan.", "Catat gagasan utama dengan bahasa Anda sendiri."], "AKSARA GLOBAL ACADEMIC")],
      ["demo-guide", makeDemoPdf(["Panduan Belajar AGA 2026", "1. Periksa jadwal dan materi pembelajaran.", "2. Ikuti sesi sesuai waktu yang ditentukan.", "3. Hubungi tutor melalui layanan akademik untuk bantuan."], "PANDUAN PESERTA")],
    ];
    for (const [id, blob] of seedFiles) {
      if (!(await this.getFile(id))) await this.putFile(id, blob, `${id}.pdf`);
    }
  },
  get(key, fallback = []) {
    try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(PREFIX + key, JSON.stringify(value)); },
  async putFile(id, blob, name = "berkas") {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction("files", "readwrite");
      tx.objectStore("files").put({ id, blob, name, type: blob.type || "application/octet-stream", updatedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve(id);
      tx.onerror = () => reject(new Error("Berkas tidak dapat disimpan di penyimpanan browser."));
    });
  },
  async saveFile(blob, name) {
    const id = `file-${crypto.randomUUID()}`;
    await this.putFile(id, blob, name);
    return id;
  },
  async getFile(id) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction("files", "readonly");
      const request = tx.objectStore("files").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(new Error("Berkas tidak dapat dibaca dari penyimpanan browser."));
    });
  },
  async removeFile(id) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction("files", "readwrite");
      tx.objectStore("files").delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(new Error("Berkas tidak dapat dihapus."));
    });
  },
};

export default Storage;
