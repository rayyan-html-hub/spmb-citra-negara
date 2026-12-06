import { hashPassword } from "better-auth/crypto";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { academicYear, site, year } from "../src/config/site";
import { config } from "dotenv";

config({ path: ".env.local" });
config();
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be set before seeding base data.");
}
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (Boolean(adminEmail) !== Boolean(adminPassword)) {
  throw new Error(
    "Set both ADMIN_EMAIL and ADMIN_PASSWORD to create an admin.",
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString }),
});

const asWibDate = (month: number, day: number, time: string) =>
  new Date(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${time}+07:00`,
  );

const majors = [
  {
    code: "RPL",
    name: "Rekayasa Perangkat Lunak",
    shortDescription:
      "Pengembangan aplikasi, perangkat lunak, dan solusi digital.",
    description:
      "Program ini membekali siswa dengan kemampuan merancang, membangun, dan menguji perangkat lunak. Pembelajaran mencakup pemrograman, basis data, antarmuka, dan kerja proyek.",
    careerProspects: [
      "Programmer",
      "Web Developer",
      "Software Tester",
      "Database Administrator",
    ],
    learnings: [
      "Merancang, membangun, dan menguji aplikasi melalui proyek dari ide hingga produk",
      "Menyusun algoritma dan menerapkan pemrograman berorientasi objek",
      "Mengelola basis data dan menghubungkannya dengan aplikasi",
      "Membangun antarmuka web yang responsif dan mudah digunakan",
    ],
    coreSubjects: [
      "Pemrograman dasar",
      "Basis data",
      "Pemrograman web",
      "Pengujian perangkat lunak",
    ],
    skills:
      "Logika pemrograman, desain antarmuka, kolaborasi Git, dan pemecahan masalah.",
    facilities:
      "Lab komputer, lingkungan pemrograman, dan perangkat kolaborasi proyek.",
    icon: "file-code",
  },
  {
    code: "TKJ",
    name: "Teknik Komputer & Jaringan",
    shortDescription: "Instalasi, pengelolaan, dan keamanan jaringan komputer.",
    description:
      "Siswa mempelajari perangkat komputer, jaringan kabel dan nirkabel, serta layanan server. Praktik dilakukan untuk membangun, mengelola, dan memecahkan masalah jaringan.",
    careerProspects: [
      "Teknisi Jaringan",
      "Administrator Sistem",
      "Teknisi Komputer",
      "Network Support",
    ],
    learnings: [
      "Merakit dan merawat komputer serta perangkat jaringan",
      "Merancang jaringan kabel dan nirkabel sesuai kebutuhan",
      "Mengonfigurasi server, layanan jaringan, dan keamanan dasar",
      "Mendiagnosis gangguan konektivitas melalui praktik langsung",
    ],
    coreSubjects: [
      "Teknik komputer",
      "Jaringan komputer",
      "Administrasi server",
      "Keamanan jaringan",
    ],
    skills:
      "Instalasi perangkat, konfigurasi jaringan, administrasi server, dan pemecahan masalah teknis.",
    facilities:
      "Lab komputer, perangkat router dan switch, kabel jaringan, dan server praktik.",
    icon: "globe",
  },
  {
    code: "DKV",
    name: "Desain Komunikasi Visual",
    shortDescription:
      "Komunikasi visual melalui desain, ilustrasi, dan media digital.",
    description:
      "Program ini mengembangkan kemampuan menyampaikan pesan melalui karya visual. Siswa berlatih membuat identitas, ilustrasi, tata letak, dan konten digital sesuai kebutuhan pengguna.",
    careerProspects: [
      "Desainer Grafis",
      "Ilustrator",
      "Content Creator",
      "UI Designer",
    ],
    learnings: [
      "Mengembangkan gagasan visual untuk menyampaikan pesan",
      "Menerapkan prinsip komposisi, warna, tipografi, dan ilustrasi",
      "Membuat karya desain untuk media cetak dan digital",
      "Menyusun portofolio melalui proses kreatif dan umpan balik",
    ],
    coreSubjects: [
      "Dasar desain grafis",
      "Tipografi",
      "Ilustrasi",
      "Produksi media digital",
    ],
    skills:
      "Komunikasi visual, ilustrasi digital, tata letak, fotografi, dan presentasi karya.",
    facilities:
      "Studio desain, komputer grafis, perangkat gambar, dan area presentasi portofolio.",
    icon: "eye",
  },
  {
    code: "MPLB",
    name: "Manajemen Perkantoran & Layanan Bisnis",
    shortDescription: "Administrasi perkantoran dan pelayanan bisnis modern.",
    description:
      "Siswa mempelajari pengelolaan dokumen, komunikasi bisnis, layanan pelanggan, dan operasional kantor. Keterampilan digital dan ketelitian diterapkan dalam simulasi kerja.",
    careerProspects: [
      "Staf Administrasi",
      "Sekretaris",
      "Customer Service",
      "Office Coordinator",
    ],
    learnings: [
      "Mengelola dokumen, arsip, dan agenda kerja kantor",
      "Menyusun surat dan berkomunikasi secara profesional",
      "Mengoperasikan aplikasi perkantoran untuk kegiatan bisnis",
      "Memberikan layanan pelanggan dan mendukung operasional",
    ],
    coreSubjects: [
      "Administrasi umum",
      "Korespondensi bisnis",
      "Teknologi perkantoran",
      "Layanan pelanggan",
    ],
    skills:
      "Pengelolaan arsip, komunikasi bisnis, aplikasi perkantoran, dan layanan pelanggan.",
    facilities:
      "Laboratorium perkantoran, perangkat komputer, aplikasi administrasi, dan ruang simulasi layanan.",
    icon: "folder",
  },
  {
    code: "PH",
    name: "Perhotelan",
    shortDescription: "Layanan tamu, tata graha, dan operasional perhotelan.",
    description:
      "Program ini menyiapkan siswa memberikan layanan profesional di bidang akomodasi dan pariwisata. Pembelajaran mencakup pelayanan tamu, tata graha, komunikasi, dan standar keselamatan.",
    careerProspects: [
      "Resepsionis",
      "Room Attendant",
      "Staf Reservasi",
      "Event Service Staff",
    ],
    learnings: [
      "Menyambut dan melayani tamu sesuai standar perhotelan",
      "Menata kamar dan menjaga kebersihan area layanan",
      "Mengelola reservasi serta menyampaikan informasi kepada tamu",
      "Menerapkan etika, keselamatan, dan kerja sama dalam operasional",
    ],
    coreSubjects: [
      "Layanan kantor depan",
      "Tata graha",
      "Operasional hotel",
      "Komunikasi layanan",
    ],
    skills:
      "Pelayanan tamu, komunikasi, penataan kamar, pengelolaan reservasi, dan kerja tim.",
    facilities:
      "Ruang simulasi resepsionis, area praktik tata graha, perlengkapan layanan, dan ruang demonstrasi.",
    icon: "concierge-bell",
  },
  {
    code: "BDR",
    name: "Bisnis Digital & Ritel",
    shortDescription:
      "Pengelolaan usaha, pemasaran digital, dan layanan ritel.",
    description:
      "Siswa mempelajari dasar pengelolaan bisnis, pemasaran digital, transaksi, dan pelayanan pelanggan. Proyek praktik mengasah kemampuan merancang promosi serta mengelola kegiatan penjualan.",
    careerProspects: [
      "Digital Marketer",
      "Staf E-commerce",
      "Retail Associate",
      "Wirausahawan",
    ],
    learnings: [
      "Menyusun rencana usaha dan memahami perilaku pelanggan",
      "Membuat konten serta kampanye pemasaran digital",
      "Mengelola katalog, transaksi, dan layanan toko daring",
      "Menjalankan praktik penjualan dan operasional ritel",
    ],
    coreSubjects: [
      "Dasar-dasar bisnis",
      "Pemasaran digital",
      "Pengelolaan toko ritel",
      "Layanan pelanggan",
    ],
    skills:
      "Pembuatan konten, pengelolaan toko daring, komunikasi penjualan, dan analisis kebutuhan pelanggan.",
    facilities:
      "Perangkat komputer, simulasi toko ritel, perangkat pemasaran digital, dan area praktik penjualan.",
    icon: "store",
  },
] as const;

const settings = [
  ["academic_year", academicYear, "STRING", "Tahun ajaran aktif"],
  ["fee_registration", "250000", "NUMBER", "Biaya pendaftaran dalam rupiah"],
  ["fee_test", "100000", "NUMBER", "Biaya tes TKA dalam rupiah"],
  ["fee_service", "0", "NUMBER", "Biaya layanan dalam rupiah"],
  [
    "payment_active_methods",
    JSON.stringify(["VIRTUAL_ACCOUNT", "QRIS", "E_WALLET", "BANK_TRANSFER"]),
    "JSON",
    "Metode pembayaran aktif",
  ],
  ["school_name", site.name, "STRING", "Nama sekolah"],
  ["school_accreditation", "A", "STRING", "Akreditasi sekolah"],
  [
    "school_vision",
    "Menjadi sekolah vokasi yang unggul, berkarakter, dan siap berkarya.",
    "STRING",
    "Visi sekolah",
  ],
  [
    "school_description",
    "Pendidikan vokasi yang mengembangkan kompetensi, karakter, dan kesiapan berkarya.",
    "STRING",
    "Deskripsi sekolah",
  ],
  [
    "school_mission",
    "Menyelenggarakan pendidikan vokasi bermutu, membangun karakter, dan mengembangkan kompetensi sesuai kebutuhan dunia kerja.",
    "STRING",
    "Misi sekolah",
  ],
  [
    "school_missions",
    JSON.stringify([
      "Menyelenggarakan pendidikan vokasi bermutu dan relevan dengan kebutuhan dunia kerja.",
      "Mengembangkan kompetensi peserta didik melalui pembelajaran dan praktik yang terarah.",
      "Membentuk pribadi yang berkarakter, disiplin, dan bertanggung jawab.",
      "Membangun kolaborasi dengan keluarga, masyarakat, dan dunia usaha.",
    ]),
    "JSON",
    "Butir misi sekolah",
  ],
  [
    "school_values",
    JSON.stringify(["Integritas", "Disiplin", "Kolaborasi", "Kreativitas"]),
    "JSON",
    "Nilai-nilai sekolah",
  ],
  ["school_founded_year", "", "STRING", "Tahun berdiri sekolah"],
  ["school_active_students", "", "STRING", "Jumlah siswa aktif"],
  ["school_teacher_count", "", "STRING", "Jumlah guru"],
  ["school_alumni_count", "", "STRING", "Jumlah alumni"],
  ["school_address", site.contact.address, "STRING", "Alamat sekolah"],
  ["school_telephone", site.contact.telephone, "STRING", "Telepon sekolah"],
  ["school_whatsapp", site.contact.whatsapp, "STRING", "WhatsApp sekolah"],
  ["school_email", site.contact.email, "STRING", "Email sekolah"],
  ["school_service_hours", site.contact.hours, "STRING", "Jam layanan sekolah"],
  [
    "schedule_results",
    `${year}-01-24T10:00:00+07:00`,
    "STRING",
    "Jadwal pengumuman hasil seleksi",
  ],
  [
    "schedule_reenrollment",
    `${year}-01-31T23:59:59+07:00`,
    "STRING",
    "Batas waktu daftar ulang",
  ],
  ["minimum_tka_score", "70", "NUMBER", "Nilai minimal TKA"],
] as const;

async function seedBase() {
  const timestamp = asWibDate(1, 6, "00:00:00");
  const admin =
    adminEmail && adminPassword
      ? await prisma.user.upsert({
          where: { email: adminEmail },
          update: { role: "ADMIN" },
          create: {
            id: "base-admin",
            name: "Administrator",
            email: adminEmail,
            role: "ADMIN",
          },
        })
      : await prisma.user.findFirst({
          where: { role: "ADMIN" },
          orderBy: { createdAt: "asc" },
        });
  if (!admin) {
    throw new Error(
      "Set ADMIN_EMAIL and ADMIN_PASSWORD to create the initial admin account.",
    );
  }
  if (adminEmail && adminPassword) {
    const password = await hashPassword(adminPassword);
    await prisma.account.upsert({
      where: { id: `seed-credential-${admin.id}` },
      update: {},
      create: {
        id: `seed-credential-${admin.id}`,
        accountId: admin.id,
        providerId: "credential",
        userId: admin.id,
        password,
      },
    });
  }

  for (const [index, major] of majors.entries()) {
    await prisma.major.upsert({
      where: { code: major.code },
      update: {
        ...major,
        learnings: [...major.learnings],
        coreSubjects: [...major.coreSubjects],
        careerProspects: [...major.careerProspects],
        sortOrder: index + 1,
      },
      create: {
        ...major,
        careerProspects: [...major.careerProspects],
        learnings: [...major.learnings],
        coreSubjects: [...major.coreSubjects],
        id: `base-major-${major.code.toLowerCase()}`,
        quota: 40,
        isActive: true,
        sortOrder: index + 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });
  }

  await prisma.wave.upsert({
    where: { sequence: 1 },
    update: {
      name: "Gelombang 1",
      startsAt: asWibDate(1, 6, "00:00:00"),
      endsAt: asWibDate(4, 30, "23:59:59"),
    },
    create: {
      id: `base-wave-${year}-1`,
      name: "Gelombang 1",
      sequence: 1,
      startsAt: asWibDate(1, 6, "00:00:00"),
      endsAt: asWibDate(4, 30, "23:59:59"),
      status: "OPEN",
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  });

  for (const [key, value, type, description] of settings) {
    await prisma.siteSetting.upsert({
      where: { key },
      update: {},
      create: {
        id: `base-setting-${key}`,
        key,
        value,
        type,
        description,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });
  }

  await prisma.testSession.upsert({
    where: { id: `base-tka-${year}-example` },
    update: {},
    create: {
      id: `base-tka-${year}-example`,
      name: "Jadwal TKA Gelombang 1",
      subject: "LITERASI_BAHASA_INDONESIA",
      status: "SCHEDULED",
      startsAt: asWibDate(1, 18, "08:00:00"),
      endsAt: asWibDate(1, 18, "10:00:00"),
      questionCount: 40,
    },
  });

  console.info(`Base data for ${academicYear} is ready.`);
}

seedBase()
  .catch((error: unknown) => {
    console.error("Base database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
