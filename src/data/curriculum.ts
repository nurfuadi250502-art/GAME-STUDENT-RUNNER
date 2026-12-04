import {
  KunciMateriItem,
  QuizQuestion,
  TeacherMaterialConfig,
  TeacherStudySection,
} from '../types/game';
import { formatCorrectAnswerDisplay } from '../services/quizEval';

export function buildTeacherStudySections(
  content?: TeacherMaterialConfig | null
): TeacherStudySection[] {
  if (!content) return [];

  const title = (content.topicTitle || '').trim();
  const rawMaterial = (content.materialText || '').trim();
  const rawSummary = (content.summary || '').trim();
  const keyFacts = Array.isArray(content.keyFacts)
    ? content.keyFacts.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const example = (content.example || '').trim();
  const questions = Array.isArray(content.questions) ? content.questions : [];

  const hasAny =
    Boolean(title) ||
    Boolean(rawMaterial) ||
    Boolean(rawSummary) ||
    keyFacts.length > 0 ||
    Boolean(example) ||
    questions.length > 0;

  if (!hasAny) return [];

  const displayTitle = title || 'Materi Pembelajaran Guru';
  const sections: TeacherStudySection[] = [];
  let nextId = 1;

  // 1. Primary Material / Summary paragraphs
  const primaryText = rawMaterial || rawSummary;
  const paragraphs = primaryText
    ? primaryText
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  if (paragraphs.length > 1) {
    paragraphs.forEach((para, idx) => {
      sections.push({
        id: nextId++,
        badge: `Bagian ${idx + 1} · Materi Utama`,
        title:
          idx === 0
            ? `${displayTitle} (Pengantar)`
            : `${displayTitle} — Bagian ${idx + 1}`,
        summary: para,
        points: idx === 0 && rawSummary && rawSummary !== rawMaterial ? [rawSummary] : [],
        accentColor: '#0284c7',
        kind: 'materi',
      });
    });
  } else if (primaryText) {
    // Also split long single-block material by sentences if needed for bullet points
    const autoPoints =
      keyFacts.length === 0
        ? primaryText
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 12)
            .slice(0, 4)
        : [];

    sections.push({
      id: nextId++,
      badge: 'Materi Utama Guru',
      title: displayTitle,
      summary: primaryText,
      points: autoPoints,
      accentColor: '#0284c7',
      kind: 'materi',
    });
  } else {
    sections.push({
      id: nextId++,
      badge: 'Topik Pembelajaran',
      title: displayTitle,
      summary: `Pelajari topik "${displayTitle}" dan poin-poin penting di bawah sebelum menjawab ${questions.length || 5} soal di lintasan.`,
      points: [],
      accentColor: '#0284c7',
      kind: 'materi',
    });
  }

  // 2. Separate AI summary if distinct from full materialText
  if (rawSummary && rawMaterial && rawSummary !== rawMaterial) {
    sections.push({
      id: nextId++,
      badge: 'Ringkasan Cepat',
      title: `Intisari ${displayTitle}`,
      summary: rawSummary,
      points: [],
      accentColor: '#6366f1',
      kind: 'materi',
    });
  }

  // 3. Key Facts section
  if (keyFacts.length > 0) {
    sections.push({
      id: nextId++,
      badge: 'Poin Kunci',
      title: `Poin Penting: ${displayTitle}`,
      summary: `Berikut adalah poin-poin penting yang perlu dipahami dari materi ${displayTitle}:`,
      points: keyFacts,
      accentColor: '#10b981',
      kind: 'poin',
    });
  }

  // 4. Example Application section
  if (example) {
    sections.push({
      id: nextId++,
      badge: 'Penerapan Nyata',
      title: `Contoh Penerapan ${displayTitle}`,
      summary: example,
      points: [],
      accentColor: '#f59e0b',
      kind: 'contoh',
    });
  }

  // 5. Quiz concept takeaways derived directly from teacher's questions
  if (questions.length > 0) {
    const chunkSize = 3;
    for (let i = 0; i < questions.length; i += chunkSize) {
      const slice = questions.slice(i, i + chunkSize);
      const conceptPoints = slice.map((q, offset) => {
        const answerText = formatCorrectAnswerDisplay(q);
        const expl = (q.explanation || '').trim();
        if (expl && !expl.toLowerCase().startsWith('sesuai materi pembelajaran')) {
          return `Konsep #${i + offset + 1}: ${expl}`;
        }
        return `Konsep #${i + offset + 1}: ${q.question.replace(/\.{2,}$/, '')} → ${answerText}`;
      });

      sections.push({
        id: nextId++,
        badge: `Bekal Soal ${i + 1}–${i + slice.length}`,
        title: `Panduan Konsep Kuis (${i + 1}–${i + slice.length})`,
        summary: `Pelajari pemahaman inti yang diujikan pada soal nomor ${i + 1} sampai ${i + slice.length} dari materi guru:`,
        points: conceptPoints,
        accentColor: '#8b5cf6',
        kind: 'intisari',
      });
    }
  }

  return sections;
}

export const SIMPLE_QUIZ_POOL: QuizQuestion[] = [
  {
    id: 'sq_1',
    topicTitle: 'Pengertian Bank',
    difficulty: 'mudah',
    question:
      'Kegiatan utama bank adalah menghimpun dana masyarakat dan menyalurkannya kembali dalam bentuk...',
    options: [
      'Kredit / Pinjaman',
      'Hadiah Undian',
      'Pajak Negara',
      'Subsidi Gratis',
    ],
    correctIndex: 0,
    explanation:
      'Bank menghimpun dana berupa simpanan dan menyalurkannya kembali sebagai kredit/pinjaman.',
  },
  {
    id: 'sq_2',
    topicTitle: 'Fungsi Bank',
    difficulty: 'mudah',
    question:
      'Bank beroperasi atas dasar kepercayaan masyarakat. Fungsi ini disebut...',
    options: [
      'Agent of Trust',
      'Agent of Trade',
      'Agent of Tax',
      'Agent of Price',
    ],
    correctIndex: 0,
    explanation:
      'Agent of Trust berarti bank bekerja berlandaskan kepercayaan masyarakat.',
  },
  {
    id: 'sq_3',
    topicTitle: 'Fungsi Bank',
    difficulty: 'mudah',
    question:
      'Layanan transfer uang, QRIS, dan pembayaran tagihan listrik merupakan fungsi bank sebagai...',
    options: [
      'Agent of Services',
      'Agent of Trust',
      'Agent of Control',
      'Agent of Production',
    ],
    correctIndex: 0,
    explanation:
      'Memberikan jasa transaksi pembayaran adalah fungsi Agent of Services.',
  },
  {
    id: 'sq_4',
    topicTitle: 'Bank Sentral',
    difficulty: 'mudah',
    question: 'Lembaga yang menjadi Bank Sentral di Indonesia adalah...',
    options: [
      'Bank Indonesia (BI)',
      'Bank Mandiri',
      'Bank Rakyat Indonesia',
      'Otoritas Jasa Keuangan',
    ],
    correctIndex: 0,
    explanation:
      'Bank Indonesia (BI) adalah satu-satunya Bank Sentral Republik Indonesia.',
  },
  {
    id: 'sq_5',
    topicTitle: 'Bank Sentral',
    difficulty: 'mudah',
    question: 'Tujuan utama Bank Indonesia adalah menjaga kestabilan...',
    options: [
      'Nilai Rupiah',
      'Harga Sepatu',
      'Jadwal Sekolah',
      'Keuntungan Toko',
    ],
    correctIndex: 0,
    explanation:
      'Tujuan tunggal Bank Indonesia adalah mencapai dan memelihara kestabilan nilai Rupiah.',
  },
  {
    id: 'sq_6',
    topicTitle: 'Jenis-Jenis Bank',
    difficulty: 'mudah',
    question:
      'Bank yang menjalankan usaha dengan prinsip bagi hasil tanpa sistem bunga adalah...',
    options: [
      'Bank Syariah',
      'Bank Konvensional',
      'Bank Sentral',
      'Pegadaian',
    ],
    correctIndex: 0,
    explanation:
      'Bank Syariah menggunakan akad syariah dan sistem bagi hasil, bukan bunga.',
  },
  {
    id: 'sq_7',
    topicTitle: 'Bank Umum',
    difficulty: 'mudah',
    question:
      'Program tabungan khusus pelajar dengan setoran ringan di Bank Umum disebut...',
    options: [
      'Tabungan SimPel',
      'Simpanan Giro',
      'Kredit Ekspor',
      'Deposito Valas',
    ],
    correctIndex: 0,
    explanation:
      'SimPel (Simpanan Pelajar) adalah tabungan khusus siswa di Bank Umum.',
  },
  {
    id: 'sq_8',
    topicTitle: 'BPR',
    difficulty: 'mudah',
    question: 'Kepanjangan dari BPR adalah...',
    options: [
      'Bank Perkreditan Rakyat',
      'Badan Pengawas Rupiah',
      'Bank Pembangunan Raya',
      'Biro Pinjaman Resmi',
    ],
    correctIndex: 0,
    explanation:
      'BPR adalah Bank Perkreditan Rakyat yang dekat melayani UMKM dan masyarakat daerah.',
  },
  {
    id: 'sq_9',
    topicTitle: 'BPR',
    difficulty: 'sedang',
    question: 'Produk simpanan yang DILARANG dilayani oleh BPR adalah...',
    options: ['Giro & Valas', 'Tabungan', 'Deposito', 'Kredit UMKM'],
    correctIndex: 0,
    explanation:
      'BPR hanya melayani Tabungan, Deposito, dan Kredit; tidak boleh melayani Giro maupun Valas.',
  },
  {
    id: 'sq_10',
    topicTitle: 'Produk Bank',
    difficulty: 'mudah',
    question:
      'Simpanan di bank yang dapat ditarik kapan saja melalui ATM atau mobile banking adalah...',
    options: ['Tabungan', 'Deposito Berjangka', 'Obligasi', 'Kredit Rumah'],
    correctIndex: 0,
    explanation:
      'Tabungan bersifat fleksibel sehingga dapat ditarik sewaktu-waktu.',
  },
  {
    id: 'sq_11',
    topicTitle: 'Produk Bank',
    difficulty: 'sedang',
    question:
      'Simpanan berjangka waktu tertentu (misal 6 atau 12 bulan) dengan bunga lebih tinggi disebut...',
    options: ['Deposito', 'Tabungan Harian', 'Cek Tunai', 'Kartu Debit'],
    correctIndex: 0,
    explanation:
      'Deposito Berjangka memiliki jatuh tempo tertentu dengan imbal hasil bunga lebih tinggi.',
  },
  {
    id: 'sq_12',
    topicTitle: 'Produk Bank',
    difficulty: 'sedang',
    question:
      'Penarikan uang dari rekening Giro dilakukan menggunakan alat berupa...',
    options: [
      'Cek & Bilyet Giro',
      'Kartu Pelajar',
      'Kuitansi Biasa',
      'Buku Rapor',
    ],
    correctIndex: 0,
    explanation:
      'Rekening Giro menggunakan Cek (tunai) dan Bilyet Giro (pemindahbukuan).',
  },
  {
    id: 'sq_13',
    topicTitle: 'OJK',
    difficulty: 'mudah',
    question:
      'Lembaga yang bertugas mengawasi kesehatan bank, asuransi, dan pinjol resmi adalah...',
    options: ['OJK', 'Kementerian Sosial', 'Kantor Pos', 'Badan Statistik'],
    correctIndex: 0,
    explanation:
      'Otoritas Jasa Keuangan (OJK) mengatur dan mengawasi seluruh sektor jasa keuangan.',
  },
  {
    id: 'sq_14',
    topicTitle: 'LPS',
    difficulty: 'sedang',
    question:
      'Batas maksimal simpanan nasabah yang dijamin oleh LPS per nasabah per bank adalah...',
    options: ['Rp2 Miliar', 'Rp50 Juta', 'Rp100 Juta', 'Rp10 Miliar'],
    correctIndex: 0,
    explanation:
      'LPS menjamin simpanan nasabah hingga Rp2 miliar selama memenuhi syarat 3T.',
  },
  {
    id: 'sq_15',
    topicTitle: 'Keamanan Perbankan',
    difficulty: 'analisis',
    question:
      'Jika ada penelepon mengaku pegawai bank meminta kode OTP SMS kamu, sikap yang benar adalah...',
    options: [
      'Menolak & menutup telepon',
      'Langsung menyebutkan OTP',
      'Mengirim foto kartu ATM',
      'Mentransfer uang verifikasi',
    ],
    correctIndex: 0,
    explanation:
      'Kode OTP bersifat sangat rahasia dan tidak boleh dibagikan kepada siapa pun.',
  },
];

export function pickRunQuestions(
  customQuestions?: QuizQuestion[] | null,
  targetCount = 5
): QuizQuestion[] {
  const source =
    customQuestions && customQuestions.length > 0
      ? customQuestions
      : SIMPLE_QUIZ_POOL;

  const safeTarget = Math.min(30, Math.max(1, Math.round(targetCount || 5)));

  const pool = [...source];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  if (pool.length >= safeTarget) {
    return pool.slice(0, safeTarget);
  }

  // If teacher created fewer questions than targetCount, cycle through teacher's questions
  const result: QuizQuestion[] = [];
  for (let i = 0; i < safeTarget; i++) {
    result.push(pool[i % pool.length]);
  }
  return result;
}

export function pickFiveSimpleQuestions(): QuizQuestion[] {
  return pickRunQuestions(null, 5);
}

export const KUNCI_MATERI_LIST: KunciMateriItem[] = [
  {
    id: 1,
    gateNumber: 1,
    title: 'Pengertian Bank',
    iconName: 'Landmark',
    color: '#2563eb',
    summary:
      'Bank adalah badan usaha yang menghimpun dana dari masyarakat dalam bentuk simpanan dan menyalurkannya kembali kepada masyarakat dalam bentuk kredit dan/atau bentuk lainnya untuk meningkatkan taraf hidup rakyat banyak (UU No. 10 Tahun 1998).',
    keyFacts: [
      'Menghimpun dana masyarakat (Simpanan).',
      'Menyalurkan dana kembali (Kredit/Pembiayaan).',
      'Berperan sebagai perantara keuangan (Financial Intermediary).',
    ],
    example:
      'Masyarakat menabung di bank, lalu dana itu disalurkan sebagai modal usaha UMKM.',
    illustrationId: 'pengertian',
  },
  {
    id: 2,
    gateNumber: 2,
    title: 'Fungsi Bank',
    iconName: 'ShieldCheck',
    color: '#0ea5e9',
    summary:
      'Bank memiliki tiga fungsi utama: Agent of Trust (berbasis kepercayaan), Agent of Development (mendorong pembangunan ekonomi), dan Agent of Services (menyediakan jasa transaksi keuangan).',
    keyFacts: [
      'Agent of Trust: menjaga keamanan dana nasabah.',
      'Agent of Development: mendukung produksi, distribusi, dan konsumsi.',
      'Agent of Services: transfer uang, pembayaran tagihan, penukaran valas.',
    ],
    example: 'Membayar tagihan listrik atau SPP sekolah lewat mobile banking.',
    illustrationId: 'fungsi',
  },
  {
    id: 3,
    gateNumber: 3,
    title: 'Jenis-Jenis Bank',
    iconName: 'Layers',
    color: '#10b981',
    summary:
      'Bank diklasifikasikan berdasarkan fungsi (Bank Sentral, Bank Umum, BPR), prinsip operasional (Konvensional berbasis bunga & Syariah berbasis bagi hasil), serta kepemilikan (Pemerintah/BUMN, Swasta, Asing, Campuran).',
    keyFacts: [
      'Berdasarkan fungsi: Bank Sentral, Bank Umum, BPR.',
      'Berdasarkan prinsip: Konvensional (bunga) & Syariah (bagi hasil).',
      'Berdasarkan pemilik: BUMN (BRI, BNI, Mandiri), Swasta, Asing, Campuran.',
    ],
    example:
      'Bank Syariah Indonesia memakai akad bagi hasil, sedangkan BCA/BRI memakai sistem konvensional.',
    illustrationId: 'jenis',
  },
  {
    id: 4,
    gateNumber: 4,
    title: 'Bank Sentral (Bank Indonesia)',
    iconName: 'Building2',
    color: '#1d4ed8',
    summary:
      'Bank Indonesia (BI) adalah Bank Sentral Republik Indonesia dengan tujuan tunggal mencapai dan memelihara kestabilan nilai Rupiah. BI tidak melayani tabungan perorangan.',
    keyFacts: [
      'Menetapkan & melaksanakan kebijakan moneter (suku bunga acuan, kendali inflasi).',
      'Mengatur & menjaga sistem pembayaran (mencetak/mengedarkan Rupiah, QRIS, BI-FAST).',
      'Menjaga stabilitas sistem keuangan makro.',
    ],
    example:
      'Peluncuran uang kertas Rupiah emisi terbaru dan standar QRIS di kantin.',
    illustrationId: 'bank_sentral',
  },
  {
    id: 5,
    gateNumber: 5,
    title: 'Bank Umum',
    iconName: 'Building',
    color: '#0284c7',
    summary:
      'Bank Umum adalah bank yang menjalankan usaha secara konvensional atau syariah dan memberikan jasa penuh dalam lalu lintas pembayaran nasional maupun internasional.',
    keyFacts: [
      'Menghimpun dana lewat Tabungan, Deposito, dan Giro.',
      'Menyalurkan kredit konsumtif maupun produktif.',
      'Menyediakan transfer, kliring, kartu ATM/Debit, Mobile Banking, dan Valas.',
    ],
    example:
      'Siswa membuka Tabungan Simpanan Pelajar (SimPel) di Bank Umum terdekat.',
    illustrationId: 'bank_umum',
  },
  {
    id: 6,
    gateNumber: 6,
    title: 'Bank Perkreditan Rakyat (BPR)',
    iconName: 'Store',
    color: '#f59e0b',
    summary:
      'BPR fokus melayani masyarakat daerah dan pelaku UMKM dengan produk Tabungan, Deposito, dan Kredit. BPR dilarang melayani Giro, lalu lintas pembayaran, valas, dan asuransi.',
    keyFacts: [
      'Dekat dengan pedagang pasar, petani, dan pelaku UMKM desa.',
      'Boleh menerima Tabungan & Deposito serta memberi Kredit.',
      'Tidak boleh menerima Giro, ikut kliring, atau transaksi Valas.',
    ],
    example: 'Pedagang pasar meminjam modal kerja cepat dari BPR setempat.',
    illustrationId: 'bpr',
  },
  {
    id: 7,
    gateNumber: 7,
    title: 'Produk Bank',
    iconName: 'Wallet',
    color: '#059669',
    summary:
      'Produk utama bank meliputi produk simpanan (Tabungan, Deposito Berjangka, Giro), produk pinjaman (KUR, KPR, Kredit Modal Kerja), dan produk jasa digital (ATM, QRIS, Mobile Banking).',
    keyFacts: [
      'Tabungan: fleksibel ditarik kapan saja.',
      'Deposito Berjangka: jatuh tempo tertentu (1–12 bulan), bunga lebih tinggi.',
      'Giro: penarikan memakai Cek atau Bilyet Giro untuk transaksi bisnis.',
    ],
    example:
      'Menaruh dana darurat di Tabungan dan dana jangka panjang di Deposito.',
    illustrationId: 'produk',
  },
  {
    id: 8,
    gateNumber: 8,
    title: 'Kegiatan Bank',
    iconName: 'RefreshCw',
    color: '#0d9488',
    summary:
      'Tiga kegiatan inti operasional bank adalah Menghimpun Dana (Funding), Menyalurkan Dana (Lending) dengan analisis 5C, dan Memberikan Jasa Perbankan (Services).',
    keyFacts: [
      'Funding: Tabungan, Deposito, Giro.',
      'Lending: penyaluran kredit dengan prinsip 5C (Character, Capacity, Capital, Collateral, Condition).',
      'Services: Transfer, Kliring, Inkaso, Safe Deposit Box, Bank Garansi.',
    ],
    example:
      'Bank menilai Capacity & Character calon peminjam sebelum menyetujui kredit.',
    illustrationId: 'kegiatan',
  },
  {
    id: 9,
    gateNumber: 9,
    title: 'Otoritas Jasa Keuangan (OJK)',
    iconName: 'Eye',
    color: '#7c3aed',
    summary:
      'OJK adalah lembaga independen yang mengatur dan mengawasi seluruh sektor jasa keuangan (Bank, Pasar Modal, Asuransi, Dana Pensiun, Fintech) serta melindungi konsumen dari layanan ilegal.',
    keyFacts: [
      'Mengawasi kesehatan dan kepatuhan bank serta lembaga keuangan non-bank.',
      'Melindungi konsumen keuangan (Kontak OJK 157).',
      'Memberantas pinjaman online ilegal & investasi bodong dengan prinsip 2L (Legal & Logis).',
    ],
    example:
      'Mengecek izin OJK sebelum memakai aplikasi keuangan atau menabung.',
    illustrationId: 'ojk',
  },
  {
    id: 10,
    gateNumber: 10,
    title: 'Lembaga Penjamin Simpanan (LPS)',
    iconName: 'Umbrella',
    color: '#db2777',
    summary:
      'LPS menjamin simpanan nasabah di bank peserta penjaminan hingga maksimal Rp2 miliar per nasabah per bank apabila bank dicabut izin usahanya, dengan syarat 3T.',
    keyFacts: [
      'Batas maksimal penjaminan: Rp2 miliar per nasabah per bank.',
      'Syarat 3T: Tercatat di pembukuan bank, Tingkat bunga tidak melebihi batas LPS, Tidak merugikan bank.',
      'Menjaga kepercayaan masyarakat terhadap perbankan nasional.',
    ],
    example:
      'Nasabah tetap aman karena tabungannya dijamin LPS selama memenuhi syarat 3T.',
    illustrationId: 'lps',
  },
];
