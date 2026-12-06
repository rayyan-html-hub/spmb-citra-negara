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
  [
    "school_vision",
    "Menjadi sekolah vokasi yang unggul, berkarakter, dan siap berkarya.",
    "STRING",
    "Visi sekolah",
  ],
  [
    "school_mission",
    "Menyelenggarakan pendidikan vokasi bermutu, membangun karakter, dan mengembangkan kompetensi sesuai kebutuhan dunia kerja.",
    "STRING",
    "Misi sekolah",
  ],
  ["school_address", site.contact.address, "STRING", "Alamat sekolah"],
  ["school_telephone", site.contact.telephone, "STRING", "Telepon sekolah"],
  ["school_email", site.contact.email, "STRING", "Email sekolah"],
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
        careerProspects: [...major.careerProspects],
        sortOrder: index + 1,
      },
      create: {
        ...major,
        careerProspects: [...major.careerProspects],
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
