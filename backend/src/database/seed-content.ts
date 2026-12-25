import 'reflect-metadata';
import { Readable } from 'stream';
import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

import configuration from '@config/configuration';
import { CryptoService } from '@modules/content/crypto/crypto.service';
import { StorageService } from '@storage';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';

loadEnv();

/**
 * Kontent seed: har chop etilgan kitob editioni uchun kichik HAQIQIY demo fayl
 * (audio → WAV, e-kitob → EPUB) yaratadi, productionдagi aynan crypto/storage
 * logikasi bilan AES-256-CTR'da shifrlab R2'ga (maxfiy bucket) yuklaydi va
 * EncryptedAsset (CONTENT + PREVIEW, status READY) yozadi. Shundan keyin
 * `GET /books/:id/preview` va `POST /books/:id/content` to'liq ishlaydi.
 *
 * E-kitob EPUB (reflowable) — mobil reader'da shrift/fon/sahifalash ishlashi
 * uchun. PDF (qotirilgan maket) reader sozlamalariga mos kelmaydi.
 *
 * Talab: R2 (R2_*) sozlangan + CONTENT_MASTER_KEK berilgan + `npm run seed`
 * bajarilgan (kitoblar mavjud). Server bilan BIR XIL KEK ishlatilishi shart.
 */

const EBOOK_MIME = 'application/epub+zip';
const AUDIO_MIME = 'audio/wav';

// ── Demo fayl generatorlari ────────────────────────────────────────

/** Qisqa, valid 16-bit PCM mono WAV (sinus ton). */
function makeWav(seconds: number, freq = 440, rate = 8000): Buffer {
  const samples = seconds * rate;
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    const v = Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 0.3 * 32767);
    buf.writeInt16LE(v, 44 + i * 2);
  }
  return buf;
}

// ── Minimal ZIP (STORE) yozuvchi — EPUB uchun (tashqi kutubxonasiz) ──

/** CRC-32 (jadvalsiz, bit-bit) — ZIP yozuvlari uchun. */
function crc32(buf: Buffer): number {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

/**
 * Siqilmagan (STORE) ZIP arxiv quradi. EPUB ZIP'dir; siqish ixtiyoriy, lekin
 * `mimetype` BIRINCHI va siqilmagan bo'lishi shart — entries tartibida beriladi.
 */
function zipStore(entries: ZipEntry[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);

    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0); // local file header signature
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(0, 8); // method = store
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18); // compressed size
    local.writeUInt32LE(e.data.length, 22); // uncompressed size
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28); // extra length
    name.copy(local, 30);
    parts.push(local, e.data);

    const cd = Buffer.alloc(46 + name.length);
    cd.writeUInt32LE(0x02014b50, 0); // central dir signature
    cd.writeUInt16LE(20, 4); // version made by
    cd.writeUInt16LE(20, 6); // version needed
    cd.writeUInt16LE(0, 8); // flags
    cd.writeUInt16LE(0, 10); // method
    cd.writeUInt16LE(0, 12); // mod time
    cd.writeUInt16LE(0, 14); // mod date
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(e.data.length, 20);
    cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30); // extra length
    cd.writeUInt16LE(0, 32); // comment length
    cd.writeUInt16LE(0, 34); // disk number
    cd.writeUInt16LE(0, 36); // internal attrs
    cd.writeUInt32LE(0, 38); // external attrs
    cd.writeUInt32LE(offset, 42); // local header offset
    name.copy(cd, 46);
    central.push(cd);

    offset += local.length + e.data.length;
  }

  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // end of central dir signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // cd start disk
  eocd.writeUInt16LE(entries.length, 8); // entries on this disk
  eocd.writeUInt16LE(entries.length, 10); // total entries
  eocd.writeUInt32LE(cdBuf.length, 12); // cd size
  eocd.writeUInt32LE(offset, 16); // cd offset
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...parts, cdBuf, eocd]);
}

const xmlEsc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Valid, minimal EPUB 3 quradi: `mimetype` (birinchi, siqilmagan) +
 * `META-INF/container.xml` + `OEBPS/content.opf` + `nav.xhtml` + XHTML boblar.
 * `chapters` — har biri paragraflar massivi (reflow uchun yetarli matn).
 */
function makeEpub(title: string, chapters: string[][]): Buffer {
  const items = chapters.map((paras, i) => {
    const n = i + 1;
    const xhtml =
      `<?xml version="1.0" encoding="utf-8"?>\n` +
      `<!DOCTYPE html>\n` +
      `<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="uz" lang="uz">\n` +
      `<head><meta charset="utf-8"/><title>${xmlEsc(title)} — ${n}</title></head>\n` +
      `<body>\n<h1>${n}-bob</h1>\n` +
      paras.map((p) => `<p>${xmlEsc(p)}</p>`).join('\n') +
      `\n</body>\n</html>`;
    return { id: `ch${n}`, file: `ch${n}.xhtml`, title: `${n}-bob`, xhtml };
  });

  const manifest = items
    .map((c) => `    <item id="${c.id}" href="${c.file}" media-type="application/xhtml+xml"/>`)
    .join('\n');
  const spine = items.map((c) => `    <itemref idref="${c.id}"/>`).join('\n');
  const navList = items
    .map((c) => `        <li><a href="${c.file}">${c.title}</a></li>`)
    .join('\n');

  const opf =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">\n` +
    `  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n` +
    `    <dc:identifier id="bookid">urn:uuid:falaq-demo-${Date.now()}</dc:identifier>\n` +
    `    <dc:title>${xmlEsc(title)}</dc:title>\n` +
    `    <dc:language>uz</dc:language>\n` +
    `  </metadata>\n` +
    `  <manifest>\n` +
    `    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n` +
    `${manifest}\n` +
    `  </manifest>\n` +
    `  <spine>\n${spine}\n  </spine>\n` +
    `</package>`;

  const nav =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<!DOCTYPE html>\n` +
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="uz" lang="uz">\n` +
    `<head><meta charset="utf-8"/><title>${xmlEsc(title)}</title></head>\n` +
    `<body>\n  <nav epub:type="toc" id="toc">\n    <h1>Mundarija</h1>\n    <ol>\n` +
    `${navList}\n    </ol>\n  </nav>\n</body>\n</html>`;

  const container =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n` +
    `  <rootfiles>\n` +
    `    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>\n` +
    `  </rootfiles>\n</container>`;

  const entries: ZipEntry[] = [
    // mimetype BIRINCHI va siqilmagan bo'lishi shart (EPUB OCF talabi).
    { name: 'mimetype', data: Buffer.from(EBOOK_MIME, 'ascii') },
    { name: 'META-INF/container.xml', data: Buffer.from(container, 'utf8') },
    { name: 'OEBPS/content.opf', data: Buffer.from(opf, 'utf8') },
    { name: 'OEBPS/nav.xhtml', data: Buffer.from(nav, 'utf8') },
    ...items.map((c) => ({ name: `OEBPS/${c.file}`, data: Buffer.from(c.xhtml, 'utf8') })),
  ];
  return zipStore(entries);
}

// Demo matn (reflow/sahifalash ko'rinishi uchun yetarli hajm).
const LOREM =
  'Bu — Falaq platformasining demo elektron kitobi. Matn reflowable EPUB ' +
  'formatida saqlanadi, shuning uchun mobil ilovada shriftni almashtirish, ' +
  "o'lchamini kattalashtirish va fon temasini (oq/sepiya/qora) o'zgartirish " +
  "mumkin. Sahifalar ekran o'lchamiga qarab avtomatik qayta oqadi.";

const DEMO_FULL: string[][] = [
  [LOREM, LOREM, LOREM],
  [LOREM, LOREM, LOREM],
  [LOREM, LOREM, LOREM],
];
const DEMO_PREVIEW: string[][] = [['Bepul namuna. ' + LOREM, LOREM]];

async function main() {
  const config = new ConfigService(configuration());
  const crypto = new CryptoService(config);
  const storage = new StorageService(config);

  if (!crypto.enabled) {
    console.error('❌ CONTENT_MASTER_KEK berilmagan — shifrlash mumkin emas.');
    process.exit(1);
  }
  if (!storage.configured) {
    console.error('❌ R2 sozlanmagan (R2_* env) — yuklash mumkin emas.');
    process.exit(1);
  }

  const ds = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['src/**/*.entity.ts'],
    synchronize: false,
  });
  await ds.initialize();

  const editionRepo = ds.getRepository(BookEdition);
  const assetRepo = ds.getRepository(EncryptedAsset);

  // Chop etilgan kitoblarning editionlari.
  const editions = await editionRepo
    .createQueryBuilder('e')
    .innerJoin(Book, 'b', 'b.id = e."bookId"')
    .where('b.status = :s', { s: BookStatus.PUBLISHED })
    .getMany();

  if (editions.length === 0) {
    console.log("ℹ️  Chop etilgan kitob editioni yo'q. Avval `npm run seed`.");
    await ds.destroy();
    return;
  }

  type Outcome = 'created' | 'replaced' | 'skipped';

  interface AssetOpts {
    order?: number;
    title?: { uz: string; 'uz-Cyrl': string };
    durationSeconds?: number;
  }

  /** Bitta asset (CONTENT bob yoki PREVIEW): shifrlash → R2 → DB. Idempotent. */
  async function makeAsset(
    edition: BookEdition,
    kind: AssetKind,
    plain: Buffer,
    mime: string,
    opts: AssetOpts = {},
  ): Promise<Outcome> {
    const order = opts.order ?? 0;
    const existing = await assetRepo.findOne({
      where: { editionId: edition.id, kind, order },
    });
    // Allaqachon tayyor VA mo'ljaldagi formatda — o'tkazamiz.
    if (existing && existing.status === AssetStatus.READY && existing.mime === mime) {
      return 'skipped';
    }

    // Almashtirilayotgan bo'lsa (masalan eski PDF → EPUB) eski obyektni tozalaymiz.
    const wasReady = existing?.status === AssetStatus.READY;
    if (existing?.r2Key) {
      await storage.deleteContent(existing.r2Key).catch(() => undefined);
    }

    const dek = crypto.generateDek();
    const iv = crypto.generateContentIv();
    const cipher = crypto.createContentCipher(dek, iv);
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);

    const key = storage.buildObjectKey(
      `content/${edition.id}/${kind.toLowerCase()}_${order}`,
      'enc',
    );
    await storage.uploadStream(key, Readable.from(ciphertext), 'application/octet-stream');

    const wrap = crypto.wrapDek(dek);
    const asset = existing ?? assetRepo.create({ editionId: edition.id, kind, order });
    asset.status = AssetStatus.READY;
    asset.r2Key = key;
    asset.rawKey = null;
    asset.iv = iv.toString('hex');
    asset.wrappedDek = wrap.wrappedDek;
    asset.wrapIv = wrap.wrapIv;
    asset.wrapAuthTag = wrap.wrapAuthTag;
    asset.kekId = wrap.kekId;
    asset.mime = mime;
    asset.sizeBytes = plain.length;
    asset.order = order;
    asset.title = opts.title ?? null;
    asset.durationSeconds = opts.durationSeconds ?? null;
    asset.previewLocked = false;
    asset.processingError = null;
    await assetRepo.save(asset);
    return wasReady ? 'replaced' : 'created';
  }

  let created = 0;
  let replaced = 0;
  let skipped = 0;
  const bump = (o: Outcome) => {
    if (o === 'created') created++;
    else if (o === 'replaced') replaced++;
    else skipped++;
  };

  // Demo audio bob davomiyliklari (sekund) — namoyish uchun.
  const AUDIO_CHAPTERS = [3, 4, 2];

  for (const edition of editions) {
    const isAudio = edition.format === BookFormat.AUDIO;

    if (isAudio) {
      // Audio — bir nechta bob (order 0,1,2), har biri alohida fayl.
      for (let i = 0; i < AUDIO_CHAPTERS.length; i++) {
        const secs = AUDIO_CHAPTERS[i];
        bump(
          await makeAsset(edition, AssetKind.CONTENT, makeWav(secs), AUDIO_MIME, {
            order: i,
            title: { uz: `${i + 1}-bob`, 'uz-Cyrl': `${i + 1}-боб` },
            durationSeconds: secs,
          }),
        );
      }
      bump(await makeAsset(edition, AssetKind.PREVIEW, makeWav(1), AUDIO_MIME));
      // Edition jami davomiyligi = boblar yig'indisi.
      const total = AUDIO_CHAPTERS.reduce((a, b) => a + b, 0);
      await editionRepo.update({ id: edition.id }, { durationSeconds: total });
    } else {
      // E-kitob — bitta CONTENT (order 0) + bitta PREVIEW.
      bump(
        await makeAsset(
          edition,
          AssetKind.CONTENT,
          makeEpub('Falaq demo kitobi', DEMO_FULL),
          EBOOK_MIME,
        ),
      );
      bump(
        await makeAsset(
          edition,
          AssetKind.PREVIEW,
          makeEpub('Falaq demo — bepul namuna', DEMO_PREVIEW),
          EBOOK_MIME,
        ),
      );
    }
  }

  await ds.destroy();
  console.log(
    `\n✅ Kontent seed tugadi: ${editions.length} edition — ` +
      `${created} yangi, ${replaced} almashtirilgan, ${skipped} o'tkazilgan asset.`,
  );
  console.log(
    `   Audio — ${AUDIO_CHAPTERS.length} bob (WAV), e-kitob — EPUB. ` +
      'GET /preview va POST /content (chapters[]) ishlaydi.',
  );
}

main().catch((err) => {
  console.error('❌ Kontent seed xatosi:', err);
  process.exit(1);
});
