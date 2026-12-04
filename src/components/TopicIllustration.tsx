import React from 'react';
import { GateDefinition } from '../types/game';

export const StudentRunnerLogo: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <svg
    viewBox="0 0 600 170"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="STUDENT RUNNER: Petualangan Belajar Interaktif"
  >
    <defs>
      <linearGradient id="brGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="48%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
      <linearGradient id="brRibbon" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#1d4ed8" />
        <stop offset="50%" stopColor="#2563eb" />
        <stop offset="100%" stopColor="#1e40af" />
      </linearGradient>
      <linearGradient id="brBook" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#1d4ed8" />
      </linearGradient>
      <filter id="brShadow" x="-10%" y="-10%" width="125%" height="135%">
        <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.45" />
      </filter>
    </defs>

    {/* Golden Orbit Swoosh */}
    <path
      d="M30 112 C 130 144, 480 124, 520 68 C 538 42, 460 18, 355 24"
      stroke="url(#brGold)"
      strokeWidth="9"
      strokeLinecap="round"
      fill="none"
      filter="url(#brShadow)"
    />

    {/* Academic Open Book & Graduation Cap Badge on Left */}
    <g filter="url(#brShadow)">
      {/* Open Book Base */}
      <path
        d="M22 66 Q48 56 74 68 L74 108 Q48 96 22 106 Z"
        fill="#f8fafc"
        stroke="#1e3a8a"
        strokeWidth="3.5"
      />
      <path
        d="M126 66 Q100 56 74 68 L74 108 Q100 96 126 106 Z"
        fill="#e2e8f0"
        stroke="#1e3a8a"
        strokeWidth="3.5"
      />
      <rect x="20" y="102" width="108" height="10" rx="4" fill="url(#brBook)" stroke="#0f172a" strokeWidth="2.5" />
      {/* Book Lines */}
      <line x1="33" y1="76" x2="62" y2="79" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
      <line x1="33" y1="87" x2="62" y2="90" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      <line x1="86" y1="79" x2="115" y2="76" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
      <line x1="86" y1="90" x2="115" y2="87" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />

      {/* Graduation Cap */}
      <polygon points="74,14 14,40 74,64 134,40" fill="#1e293b" stroke="#facc15" strokeWidth="3.5" />
      <path d="M46 52 L46 68 Q74 80 102 68 L102 52" fill="#334155" stroke="#facc15" strokeWidth="2.5" />
      <line x1="124" y1="43" x2="124" y2="72" stroke="#facc15" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="124" cy="74" r="5" fill="#fbbf24" />
    </g>

    {/* Sparkle Stars */}
    <g filter="url(#brShadow)">
      <polygon points="104,22 108,30 116,31 110,36 112,44 104,40 96,44 98,36 92,31 100,30" fill="#fde047" />
      <polygon points="44,18 47,23 52,24 48,27 49,33 44,30 39,33 40,27 36,24 41,23" fill="#38bdf8" />
    </g>

    {/* STUDENT Title (Chunky White with Deep Blue Outline) */}
    <g filter="url(#brShadow)">
      <text
        x="150"
        y="62"
        fontFamily="'Fredoka', 'Plus Jakarta Sans', sans-serif"
        fontSize="50"
        fontWeight="700"
        letterSpacing="1.5"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="9"
        paintOrder="stroke"
      >
        STUDENT
      </text>

      {/* RUNNER Title (Golden Gradient with Deep Outline) */}
      <text
        x="152"
        y="112"
        fontFamily="'Fredoka', 'Plus Jakarta Sans', sans-serif"
        fontSize="56"
        fontWeight="700"
        letterSpacing="1.5"
        fill="url(#brGold)"
        stroke="#1e293b"
        strokeWidth="9"
        paintOrder="stroke"
      >
        RUNNER
      </text>
    </g>

    {/* Glossy Blue Subtitle Ribbon */}
    <g transform="rotate(-1.5 340 138)" filter="url(#brShadow)">
      <rect
        x="96"
        y="120"
        width="454"
        height="36"
        rx="18"
        fill="url(#brRibbon)"
        stroke="#93c5fd"
        strokeWidth="2.5"
      />
      <text
        x="323"
        y="144"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="'Fredoka', 'Plus Jakarta Sans', sans-serif"
        fontSize="16"
        fontWeight="700"
        letterSpacing="1"
      >
        PETUALANGAN BELAJAR INTERAKTIF
      </text>
    </g>
  </svg>
);

export const BankRunnerLogo = StudentRunnerLogo;

export const TopicIllustration: React.FC<{
  id: GateDefinition['illustrationId'];
  color?: string;
}> = ({ id, color = '#2563eb' }) => {
  return (
    <svg
      viewBox="0 0 320 170"
      className="w-full h-40 rounded-xl bg-slate-900/90 border border-white/10"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`bg_${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="320" height="170" rx="12" fill={`url(#bg_${id})`} />
      <circle cx="280" cy="30" r="40" fill={color} fillOpacity="0.16" />
      <circle cx="35" cy="145" r="32" fill="#facc15" fillOpacity="0.12" />

      {id === 'pengertian' && (
        <g>
          {/* Saver -> Bank -> Borrower */}
          <circle cx="54" cy="74" r="20" fill="#38bdf8" />
          <text x="54" y="79" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="bold">Penabung</text>
          <path d="M80 74 H116" stroke="#facc15" strokeWidth="4" strokeDasharray="5 3" />
          <polygon points="116,68 126,74 116,80" fill="#facc15" />

          <polygon points="160,34 128,54 192,54" fill="#facc15" />
          <rect x="132" y="56" width="56" height="44" rx="4" fill="#1e40af" stroke="#60a5fa" strokeWidth="2" />
          <text x="160" y="83" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="bold">BANK</text>

          <path d="M194 74 H230" stroke="#34d399" strokeWidth="4" strokeDasharray="5 3" />
          <polygon points="230,68 240,74 230,80" fill="#34d399" />
          <circle cx="266" cy="74" r="22" fill="#10b981" />
          <text x="266" y="78" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="bold">UMKM</text>

          <text x="160" y="138" textAnchor="middle" fill="#cbd5e1" fontSize="12" fontWeight="600">
            Menghimpun Simpanan &amp; Menyalurkan Kredit
          </text>
        </g>
      )}

      {id === 'fungsi' && (
        <g>
          <rect x="24" y="34" width="84" height="78" rx="10" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
          <text x="66" y="64" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="bold">TRUST</text>
          <text x="66" y="84" textAnchor="middle" fill="#e2e8f0" fontSize="10">Kepercayaan</text>

          <rect x="118" y="34" width="84" height="78" rx="10" fill="#1e293b" stroke="#34d399" strokeWidth="2" />
          <text x="160" y="64" textAnchor="middle" fill="#34d399" fontSize="12" fontWeight="bold">DEVELOP</text>
          <text x="160" y="84" textAnchor="middle" fill="#e2e8f0" fontSize="10">Pembangunan</text>

          <rect x="212" y="34" width="84" height="78" rx="10" fill="#1e293b" stroke="#facc15" strokeWidth="2" />
          <text x="254" y="64" textAnchor="middle" fill="#facc15" fontSize="12" fontWeight="bold">SERVICES</text>
          <text x="254" y="84" textAnchor="middle" fill="#e2e8f0" fontSize="10">Jasa Transaksi</text>

          <text x="160" y="142" textAnchor="middle" fill="#cbd5e1" fontSize="12" fontWeight="600">
            3 Pilar Fungsi Utama Lembaga Perbankan
          </text>
        </g>
      )}

      {id === 'jenis' && (
        <g>
          <rect x="28" y="28" width="122" height="50" rx="8" fill="#065f46" stroke="#34d399" strokeWidth="2" />
          <text x="89" y="50" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">KONVENSIONAL</text>
          <text x="89" y="66" textAnchor="middle" fill="#a7f3d0" fontSize="10">Sistem Bunga</text>

          <rect x="170" y="28" width="122" height="50" rx="8" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2" />
          <text x="231" y="50" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">SYARIAH</text>
          <text x="231" y="66" textAnchor="middle" fill="#bfdbfe" fontSize="10">Bagi Hasil / Akad</text>

          <rect x="52" y="92" width="216" height="44" rx="8" fill="#1e293b" stroke="#facc15" strokeWidth="2" />
          <text x="160" y="112" textAnchor="middle" fill="#facc15" fontSize="11.5" fontWeight="bold">
            Fungsi: Bank Sentral · Bank Umum · BPR
          </text>
          <text x="160" y="128" textAnchor="middle" fill="#cbd5e1" fontSize="10">
            Kepemilikan: BUMN · Swasta · Asing · Campuran
          </text>
        </g>
      )}

      {id === 'bank_sentral' && (
        <g>
          <polygon points="160,22 92,50 228,50" fill="#60a5fa" />
          <rect x="102" y="52" width="116" height="56" fill="#1e3a8a" stroke="#93c5fd" strokeWidth="2" />
          <rect x="114" y="58" width="12" height="44" fill="#e2e8f0" />
          <rect x="154" y="58" width="12" height="44" fill="#e2e8f0" />
          <rect x="194" y="58" width="12" height="44" fill="#e2e8f0" />
          <rect x="92" y="108" width="136" height="10" fill="#facc15" />
          <text x="160" y="138" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="bold">
            BANK INDONESIA (BI)
          </text>
          <text x="160" y="155" textAnchor="middle" fill="#93c5fd" fontSize="11">
            Stabilitas Rupiah · Moneter · QRIS &amp; Pembayaran
          </text>
        </g>
      )}

      {id === 'bank_umum' && (
        <g>
          <rect x="44" y="34" width="90" height="86" rx="8" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" />
          <text x="89" y="58" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="bold">BANK UMUM</text>
          <rect x="58" y="68" width="24" height="18" rx="2" fill="#e0f2fe" />
          <rect x="94" y="68" width="24" height="18" rx="2" fill="#e0f2fe" />
          <rect x="74" y="94" width="28" height="26" fill="#0f172a" />

          <rect x="152" y="36" width="132" height="24" rx="6" fill="#1e293b" stroke="#38bdf8" />
          <text x="218" y="52" textAnchor="middle" fill="#e0f2fe" fontSize="11" fontWeight="bold">Simpanan Giro &amp; Cek</text>
          <rect x="152" y="66" width="132" height="24" rx="6" fill="#1e293b" stroke="#34d399" />
          <text x="218" y="82" textAnchor="middle" fill="#d1fae5" fontSize="11" fontWeight="bold">Transfer &amp; Valas</text>
          <rect x="152" y="96" width="132" height="24" rx="6" fill="#1e293b" stroke="#facc15" />
          <text x="218" y="112" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="bold">Tabungan SimPel</text>
          <text x="160" y="148" textAnchor="middle" fill="#cbd5e1" fontSize="11">
            Melayani Jasa Lalu Lintas Pembayaran Penuh
          </text>
        </g>
      )}

      {id === 'bpr' && (
        <g>
          <rect x="44" y="42" width="102" height="72" rx="8" fill="#b45309" stroke="#fbbf24" strokeWidth="2" />
          <text x="95" y="70" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="bold">BPR</text>
          <text x="95" y="89" textAnchor="middle" fill="#fef3c7" fontSize="10">Dekat UMKM &amp; Desa</text>

          <rect x="166" y="38" width="118" height="36" rx="6" fill="#065f46" stroke="#34d399" />
          <text x="225" y="55" textAnchor="middle" fill="#fff" fontSize="10.5" fontWeight="bold">BOLEH: Tabungan,</text>
          <text x="225" y="68" textAnchor="middle" fill="#a7f3d0" fontSize="10">Deposito &amp; Kredit</text>

          <rect x="166" y="82" width="118" height="36" rx="6" fill="#7f1d1d" stroke="#f87171" />
          <text x="225" y="99" textAnchor="middle" fill="#fff" fontSize="10.5" fontWeight="bold">DILARANG: Giro,</text>
          <text x="225" y="112" textAnchor="middle" fill="#fecaca" fontSize="10">Kliring &amp; Valas</text>

          <text x="160" y="146" textAnchor="middle" fill="#fde68a" fontSize="11.5" fontWeight="600">
            Sahabat Pedagang Pasar, Petani &amp; Usaha Mikro
          </text>
        </g>
      )}

      {id === 'produk' && (
        <g>
          <rect x="22" y="36" width="86" height="84" rx="10" fill="#065f46" stroke="#34d399" strokeWidth="2" />
          <text x="65" y="64" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">TABUNGAN</text>
          <text x="65" y="86" textAnchor="middle" fill="#a7f3d0" fontSize="10">Tarik Kapan</text>
          <text x="65" y="100" textAnchor="middle" fill="#a7f3d0" fontSize="10">Saja (ATM)</text>

          <rect x="117" y="36" width="86" height="84" rx="10" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2" />
          <text x="160" y="64" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">DEPOSITO</text>
          <text x="160" y="86" textAnchor="middle" fill="#bfdbfe" fontSize="10">Jatuh Tempo</text>
          <text x="160" y="100" textAnchor="middle" fill="#bfdbfe" fontSize="10">Bunga Tinggi</text>

          <rect x="212" y="36" width="86" height="84" rx="10" fill="#4c1d95" stroke="#c4b5fd" strokeWidth="2" />
          <text x="255" y="64" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">GIRO</text>
          <text x="255" y="86" textAnchor="middle" fill="#ddd6fe" fontSize="10">Pakai Cek /</text>
          <text x="255" y="100" textAnchor="middle" fill="#ddd6fe" fontSize="10">Bilyet Giro</text>

          <text x="160" y="146" textAnchor="middle" fill="#cbd5e1" fontSize="11.5">
            Pilih Produk Simpanan Sesuai Kebutuhanmu!
          </text>
        </g>
      )}

      {id === 'kegiatan' && (
        <g>
          <circle cx="70" cy="70" r="32" fill="#0f766e" stroke="#2dd4bf" strokeWidth="2.5" />
          <text x="70" y="67" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">FUNDING</text>
          <text x="70" y="82" textAnchor="middle" fill="#99f6e4" fontSize="9.5">Himpun Dana</text>

          <circle cx="160" cy="70" r="32" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="2.5" />
          <text x="160" y="67" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">LENDING</text>
          <text x="160" y="82" textAnchor="middle" fill="#bfdbfe" fontSize="9.5">Kredit (5C)</text>

          <circle cx="250" cy="70" r="32" fill="#7c2d12" stroke="#fb923c" strokeWidth="2.5" />
          <text x="250" y="67" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">SERVICES</text>
          <text x="250" y="82" textAnchor="middle" fill="#fed7aa" fontSize="9.5">SDB &amp; Transfer</text>

          <text x="160" y="138" textAnchor="middle" fill="#cbd5e1" fontSize="11">
            Analisis Kredit 5C: Character · Capacity · Capital · Collateral · Condition
          </text>
        </g>
      )}

      {id === 'ojk' && (
        <g>
          <circle cx="96" cy="72" r="34" fill="#4c1d95" stroke="#a78bfa" strokeWidth="3" />
          <circle cx="96" cy="72" r="14" fill="#c4b5fd" />
          <circle cx="96" cy="72" r="6" fill="#1e1b4b" />
          <text x="96" y="124" textAnchor="middle" fill="#ddd6fe" fontSize="13" fontWeight="bold">OJK 157</text>

          <rect x="150" y="34" width="144" height="28" rx="6" fill="#1e293b" stroke="#a78bfa" />
          <text x="222" y="52" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">Awasi Bank &amp; Fintech</text>
          <rect x="150" y="68" width="144" height="28" rx="6" fill="#1e293b" stroke="#34d399" />
          <text x="222" y="86" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="bold">Lindungi Konsumen</text>
          <rect x="150" y="102" width="144" height="28" rx="6" fill="#1e293b" stroke="#facc15" />
          <text x="222" y="120" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="bold">Cek 2L: Legal &amp; Logis</text>
        </g>
      )}

      {id === 'lps' && (
        <g>
          <path d="M160 24 L214 46 V82 C214 110 190 128 160 138 C130 128 106 110 106 82 V46 Z" fill="#9d174d" stroke="#f472b6" strokeWidth="3" />
          <text x="160" y="72" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="bold">LPS</text>
          <text x="160" y="92" textAnchor="middle" fill="#fbcfe8" fontSize="11" fontWeight="bold">s.d Rp2 Miliar</text>
          <text x="160" y="154" textAnchor="middle" fill="#f9a8d4" fontSize="11" fontWeight="bold">
            Syarat 3T: Tercatat · Tingkat Bunga Wajar · Tidak Merugikan
          </text>
        </g>
      )}

      {id === 'studi_kasus' && (
        <g>
          <rect x="34" y="34" width="112" height="84" rx="10" fill="#1e293b" stroke="#fb923c" strokeWidth="2" />
          <text x="90" y="64" textAnchor="middle" fill="#fb923c" fontSize="13" fontWeight="bold">KASUS NYATA</text>
          <text x="90" y="84" textAnchor="middle" fill="#e2e8f0" fontSize="10.5">Tabungan vs</text>
          <text x="90" y="98" textAnchor="middle" fill="#e2e8f0" fontSize="10.5">Deposito &amp; QRIS</text>

          <rect x="174" y="34" width="112" height="84" rx="10" fill="#1e293b" stroke="#f87171" strokeWidth="2" />
          <text x="230" y="64" textAnchor="middle" fill="#f87171" fontSize="13" fontWeight="bold">JAGA OTP!</text>
          <text x="230" y="84" textAnchor="middle" fill="#e2e8f0" fontSize="10.5">Tolak Phishing</text>
          <text x="230" y="98" textAnchor="middle" fill="#e2e8f0" fontSize="10.5">&amp; Pinjol Ilegal</text>

          <text x="160" y="146" textAnchor="middle" fill="#fed7aa" fontSize="11.5" fontWeight="600">
            Terapkan Literasi Keuangan di Kehidupan Sehari-hari
          </text>
        </g>
      )}

      {id === 'kuis_akhir' && (
        <g>
          <polygon points="160,24 174,56 208,60 182,84 189,118 160,101 131,118 138,84 112,60 146,56" fill="#facc15" stroke="#fde047" strokeWidth="2" />
          <text x="160" y="142" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="bold">
            UJIAN AKHIR MASTER PERBANKAN
          </text>
          <text x="160" y="158" textAnchor="middle" fill="#c7d2fe" fontSize="10.5">
            BI · Bank Umum · BPR · Produk · OJK · LPS
          </text>
        </g>
      )}
    </svg>
  );
};
