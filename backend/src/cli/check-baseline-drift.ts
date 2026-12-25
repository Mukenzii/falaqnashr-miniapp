/**
 * Baseline sxemasining migratsiyalardan ajralib ketmaganini tekshiradi.
 *
 * `src/database/baseline-schema.ts` DDL'i `migration:generate` bilan, ya'ni
 * **entity metadata'sidan** olingan. Shuning uchun migratsiyalarda xom SQL
 * bilan yaratilgan obyektlar (kengaytmalar, entity'da e'lon qilinmagan
 * indekslar, partial unique cheklovlar) unga **avtomatik tushmaydi** —
 * `migration:generate` ularni ko'rmaydi, ya'ni farq ham ko'rsatmaydi.
 *
 * Bootstrap baseline'ga kirgan migratsiyalarni "bajarilgan" deb belgilaydi,
 * shuning uchun tushib qolgan obyekt o'sha muhitda **hech qachon** paydo
 * bo'lmaydi. Bu skript aynan shu holatni ushlaydi.
 *
 * Solishtirish **nom bo'yicha emas, struktura bo'yicha**: TypeORM indeksga
 * jadval+ustun hashidan nom beradi (`IDX_4dc5a4...`), migratsiya esa o'qiladigan
 * nom yozadi (`IDX_audit_logs_actor`) — bir xil indeks ikki xil nom bilan
 * turadi. Shuning uchun kalit: jadval + ustunlar + unique + usul + `WHERE`.
 *
 * Ishlatish: `npm run schema:check` (baza kerak emas, faqat matn tahlili).
 */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { BASELINE_MIGRATIONS } from '@database/baseline-schema';

const MIGRATIONS_DIR = join(__dirname, '..', 'database', 'migrations');
const BASELINE_FILE = join(__dirname, '..', 'database', 'baseline-schema.ts');

/** `CREATE [UNIQUE] INDEX nom ON jadval [USING usul] (ustunlar) [WHERE shart]`. */
const CREATE_INDEX =
  /CREATE\s+(UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF NOT EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?\s+ON\s+(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?\s*(?:USING\s+(\w+)\s*)?\(((?:[^()]|\([^()]*\))*)\)\s*(WHERE[^`;]*)?/gi;

const CREATE_EXTENSION = /CREATE\s+EXTENSION\s+(?:IF NOT EXISTS\s+)?"?([A-Za-z0-9_-]+)"?/gi;

/**
 * Izohlarni olib tashlaydi. Izohda "CREATE INDEX" so'zlari uchrashi mumkin
 * (masalan shu faylning sarlavhasida), ularni SQL deb sanash soxta
 * ogohlantirish berardi. Satr izohlari faqat satr boshida olinadi — satr
 * o'rtasidagi `//` manzil ichida bo'lishi mumkin.
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
}

/** Indeksning nomidan mustaqil o'ziga xosligi. */
interface IndexShape {
  key: string;
  name: string;
  /** Qaysi migratsiya yaratgan — xato xabarida ko'rsatiladi. */
  file?: string;
}

/**
 * Nom va bezaklarni tashlab, taqqoslanadigan matnga keltiradi: qo'shtirnoq
 * olib tashlanadi, registr kichiklashtiriladi, bo'shliqlar bir xil qilinadi.
 * `ASC`/`DESC` ham tashlanadi — indeksning **borligi** tekshiriladi, tartib
 * yo'nalishi emas.
 */
function normalize(sql: string): string {
  return sql.replace(/"/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizeColumns(columns: string): string {
  return columns
    .split(/,(?![^(]*\))/)
    .map((column) => normalize(column).replace(/\s+(asc|desc)$/, ''))
    .join(',');
}

function parseIndexes(source: string): IndexShape[] {
  const shapes: IndexShape[] = [];
  CREATE_INDEX.lastIndex = 0;
  for (let m = CREATE_INDEX.exec(source); m; m = CREATE_INDEX.exec(source)) {
    const [, unique, name, table, method, columns, where] = m;
    const key = [
      normalize(table),
      normalizeColumns(columns),
      unique ? 'unique' : 'plain',
      method ? normalize(method) : 'btree',
      where ? normalize(where).replace(/[`'"]+$/, '') : '',
    ].join('|');
    shapes.push({ key, name });
  }
  return shapes;
}

function parseExtensions(source: string): string[] {
  const names: string[] = [];
  CREATE_EXTENSION.lastIndex = 0;
  for (let m = CREATE_EXTENSION.exec(source); m; m = CREATE_EXTENSION.exec(source)) {
    names.push(m[1].toLowerCase());
  }
  return names;
}

const DROP_INDEX =
  /DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?/gi;

const DROP_CONSTRAINT = /DROP\s+CONSTRAINT\s+(?:IF EXISTS\s+)?"?([A-Za-z0-9_]+)"?/gi;

/**
 * Migratsiyalar indeks nomini ba'zan `static readonly` konstantada saqlab,
 * SQL'ga shablon orqali qo'yadi. Tekshiruv matn ustida ishlaganidan
 * konstantalar o'rniga qiymatlari qo'yiladi, aks holda `DROP INDEX
 * "${X.INDEX}"` nomsiz ko'rinadi.
 */
function inlineStringConstants(source: string): string {
  const declaration = /readonly\s+([A-Z][A-Z0-9_]*)\s*(?::[^=]+)?=\s*'([^']*)'/g;
  let inlined = source;
  for (let m = declaration.exec(source); m; m = declaration.exec(source)) {
    const [, name, value] = m;
    const reference = new RegExp('\\$\\{[A-Za-z0-9_]+\\.' + name + '\\}', 'g');
    inlined = inlined.replace(reference, value);
  }
  return inlined;
}

function parseDroppedNames(source: string): string[] {
  const names: string[] = [];
  for (const pattern of [DROP_INDEX, DROP_CONSTRAINT]) {
    pattern.lastIndex = 0;
    for (let m = pattern.exec(source); m; m = pattern.exec(source)) names.push(m[1]);
  }
  return names;
}

/**
 * Cheklovlar: `CONSTRAINT "nom" FOREIGN KEY|UNIQUE|CHECK|PRIMARY KEY (...)`.
 * Ikki shaklda uchraydi — `ALTER TABLE ... ADD CONSTRAINT` (migratsiyalar) va
 * `CREATE TABLE` ichida (baseline). Ikkisi ham tahlil qilinadi, aks holda
 * bir xil cheklov ikki xil joyda yozilgani uchun soxta "yo'q" chiqardi.
 */
const CONSTRAINT =
  /CONSTRAINT\s+"?([A-Za-z0-9_]+)"?\s+(FOREIGN KEY|UNIQUE|CHECK|PRIMARY KEY)\s*\(((?:[^()]|\([^()]*\))*)\)\s*(?:REFERENCES\s+"?([A-Za-z0-9_]+)"?\s*\(([^)]*)\))?((?:\s+ON\s+(?:DELETE|UPDATE)\s+(?:CASCADE|SET NULL|SET DEFAULT|RESTRICT|NO ACTION))*)/gi;

const ALTER_TABLE_HEAD = /ALTER\s+TABLE\s+(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?/gi;
const CREATE_TABLE_HEAD =
  /CREATE\s+TABLE\s+(?:IF NOT EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?\s*\(/gi;

/** Cheklovning nomidan mustaqil o'ziga xosligi. */
interface ConstraintShape {
  key: string;
  name: string;
  file?: string;
}

function referentialAction(tail: string, action: 'DELETE' | 'UPDATE'): string {
  const match = new RegExp(
    `ON\\s+${action}\\s+(CASCADE|SET NULL|SET DEFAULT|RESTRICT|NO ACTION)`,
    'i',
  ).exec(tail);
  // Postgres standarti — ko'rsatilmasa NO ACTION. Normallashtirmasak
  // baseline'dagi bo'shashtirilgan harakat farq qilib ko'rinmasdi.
  return match ? normalize(match[1]) : 'no action';
}

/**
 * Matndagi har bir cheklovni jadvaliga bog'laydi: `ALTER TABLE` va
 * `CREATE TABLE` sarlavhalarining o'rinlari yig'iladi, cheklov esa
 * o'zidan oldingi eng yaqin sarlavhaga tegishli bo'ladi.
 */
function parseConstraints(source: string): ConstraintShape[] {
  const heads: Array<{ index: number; table: string }> = [];
  for (const pattern of [ALTER_TABLE_HEAD, CREATE_TABLE_HEAD]) {
    pattern.lastIndex = 0;
    for (let m = pattern.exec(source); m; m = pattern.exec(source)) {
      heads.push({ index: m.index, table: normalize(m[1]) });
    }
  }
  heads.sort((a, b) => a.index - b.index);

  const shapes: ConstraintShape[] = [];
  CONSTRAINT.lastIndex = 0;
  for (let m = CONSTRAINT.exec(source); m; m = CONSTRAINT.exec(source)) {
    const [, name, kind, columns, refTable, refColumns, tail] = m;
    const head = [...heads].reverse().find((candidate) => candidate.index < m!.index);
    if (!head) continue;
    const key = [
      head.table,
      normalize(kind),
      normalizeColumns(columns),
      refTable ? normalize(refTable) : '',
      refColumns ? normalizeColumns(refColumns) : '',
      refTable ? referentialAction(tail ?? '', 'DELETE') : '',
      refTable ? referentialAction(tail ?? '', 'UPDATE') : '',
    ].join('|');
    shapes.push({ key, name });
  }
  return shapes;
}

/** Faqat `up()` tanasi — `down()` dagi SQL yakuniy sxemaga ta'sir qilmaydi. */
function extractUpBody(source: string): string {
  const up = /async up\s*\(/.exec(source);
  if (!up) return '';
  const down = /async down\s*\(/.exec(source);
  // `down()` `up()` dan oldin yozilgan bo'lsa kesish bo'sh matn berardi va
  // migratsiyaning hamma obyekti jimgina o'tkazib yuborilardi. Bunday holatda
  // butun faylni qaytaramiz: ortiqcha tekshirish xavfsizroq.
  if (!down || down.index < up.index) return source;
  return source.slice(up.index, down.index);
}

/**
 * `UNIQUE` cheklov va shartsiz `UNIQUE INDEX` Postgres'da bir xil narsa:
 * cheklov o'z ostida indeks yaratadi. Migratsiya birini, baseline esa
 * ikkinchisini yozgan bo'lishi mumkin, shuning uchun ikki yo'nalishda
 * ham ekvivalent kalit hisoblanadi.
 */
function uniqueIndexKey(table: string, columns: string): string {
  return [table, columns, 'unique', 'btree', ''].join('|');
}

function uniqueConstraintKey(table: string, columns: string): string {
  return [table, 'unique', columns, '', '', '', ''].join('|');
}

/**
 * Qat'iy ifodalar mos kelmagan SQL **jimgina tushib qolardi** va guard
 * baribir "toza" deb chiqardi. Shuning uchun bo'sh ifoda bilan sanab,
 * qat'iy tahlil natijasi bilan solishtiramiz: farq bo'lsa — muammo.
 */
const LOOSE_INDEX = /CREATE\s+(?:UNIQUE\s+)?INDEX/gi;
const LOOSE_EXTENSION = /CREATE\s+EXTENSION/gi;
const LOOSE_CONSTRAINT =
  /CONSTRAINT\s+"?[A-Za-z0-9_]+"?\s+(?:FOREIGN KEY|UNIQUE|CHECK|PRIMARY KEY)/gi;

function countMatches(source: string, pattern: RegExp): number {
  pattern.lastIndex = 0;
  let count = 0;
  while (pattern.exec(source)) count += 1;
  return count;
}

/** Tahlil qilinmagan SQL qolmaganini tekshiradi. */
function unparsedProblems(label: string, source: string): string[] {
  const checks: Array<[string, RegExp, number]> = [
    ['CREATE INDEX', LOOSE_INDEX, parseIndexes(source).length],
    ['CREATE EXTENSION', LOOSE_EXTENSION, parseExtensions(source).length],
    ['CONSTRAINT', LOOSE_CONSTRAINT, parseConstraints(source).length],
  ];
  const problems: string[] = [];
  for (const [kind, pattern, parsed] of checks) {
    const loose = countMatches(source, pattern);
    if (loose === parsed) continue;
    problems.push(
      `${label}: ${loose} ta "${kind}" bor, lekin ${parsed} tasi tahlil qilindi — ` +
        'tekshiruv ifodasi bu yozilishni qamramaydi',
    );
  }
  return problems;
}

function main(): void {
  const baseline = stripComments(readFileSync(BASELINE_FILE, 'utf8'));
  // Shakl → nom: baseline **migratsiyalardagi** nomni ishlatishi kerak
  // (production shu nomlarni oladi), aks holda keyingi migratsiyaning
  // `DROP INDEX "nom"` i bootstrap qilingan muhitda yiqilardi.
  const baselineIndexNames = new Map(parseIndexes(baseline).map((s) => [s.key, s.name]));
  const baselineConstraintNames = new Map(parseConstraints(baseline).map((s) => [s.key, s.name]));
  const baselineIndexes = new Set(baselineIndexNames.keys());
  const baselineExtensions = new Set(parseExtensions(baseline));
  const baselineConstraints = new Set(baselineConstraintNames.keys());
  const files = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith('.ts'));

  const problems: string[] = [];
  problems.push(...unparsedProblems('baseline-schema.ts', baseline));
  // Sinflar bo'yicha: "0 cheklov tekshirildi" jimgina o'tib ketmasin.
  const checked = { indexes: 0, extensions: 0, constraints: 0 };

  // Yakuniy holat: baseline migratsiyalari tartibida yaratilgan indekslar,
  // o'sha oraliqda `up()` da o'chirilganlari olib tashlangan. Nomsiz
  // solishtirish uchun shakl saqlanadi, DROP esa nom beradi — shuning
  // uchun ikkisi birga kuzatiladi.
  const expected = new Map<string, IndexShape>();
  const expectedExtensions = new Set<string>();
  const expectedConstraints = new Map<string, ConstraintShape>();

  for (const [timestamp, className] of [...BASELINE_MIGRATIONS].sort((a, b) => a[0] - b[0])) {
    const file = files.find((candidate) => candidate.startsWith(`${timestamp}-`));
    if (!file) {
      problems.push(`${className}: ro'yxatda bor, lekin migratsiya fayli topilmadi`);
      continue;
    }
    const source = inlineStringConstants(
      stripComments(readFileSync(join(MIGRATIONS_DIR, file), 'utf8')),
    );
    const upBody = extractUpBody(source);
    problems.push(...unparsedProblems(file, upBody));

    for (const name of parseDroppedNames(upBody)) {
      expected.delete(name);
      expectedConstraints.delete(name);
    }
    for (const shape of parseIndexes(upBody)) expected.set(shape.name, { ...shape, file });
    for (const extension of parseExtensions(upBody)) expectedExtensions.add(extension);
    for (const shape of parseConstraints(upBody)) {
      expectedConstraints.set(shape.name, { ...shape, file });
    }
  }

  for (const shape of expected.values()) {
    checked.indexes += 1;
    const baselineName = baselineIndexNames.get(shape.key);
    if (baselineName !== undefined) {
      if (baselineName !== shape.name) {
        problems.push(
          `${shape.file}: indeks nomi farq qiladi — migratsiya "${shape.name}", ` +
            `baseline "${baselineName}"`,
        );
      }
      continue;
    }
    const [table, columns, uniqueness, method, where] = shape.key.split('|');
    if (
      uniqueness === 'unique' &&
      method === 'btree' &&
      where === '' &&
      baselineConstraints.has(uniqueConstraintKey(table, columns))
    ) {
      continue;
    }
    problems.push(`${shape.file}: "${shape.name}" (${shape.key}) baseline-schema.ts da yo'q`);
  }
  for (const extension of expectedExtensions) {
    checked.extensions += 1;
    if (baselineExtensions.has(extension)) continue;
    problems.push(`"${extension}" kengaytmasi baseline-schema.ts da yo'q`);
  }
  for (const shape of expectedConstraints.values()) {
    checked.constraints += 1;
    const baselineName = baselineConstraintNames.get(shape.key);
    if (baselineName !== undefined) {
      if (baselineName !== shape.name) {
        problems.push(
          `${shape.file}: cheklov nomi farq qiladi — migratsiya "${shape.name}", ` +
            `baseline "${baselineName}"`,
        );
      }
      continue;
    }
    const [table, kind, columns] = shape.key.split('|');
    if (kind === 'unique' && baselineIndexes.has(uniqueIndexKey(table, columns))) continue;
    problems.push(`${shape.file}: "${shape.name}" (${shape.key}) baseline-schema.ts da yo'q`);
  }

  // Teskari yo'nalish: baseline **ro'yxatdan tashqari** migratsiyalarning
  // obyektlarini o'z ichiga olmasligi kerak. DDL entity'lardan qayta
  // generatsiya qilinsa, u yangi ustun/indekslarni ham olib keladi, ro'yxat
  // esa qisqa qoladi — natijada toza bazada `migration:run` "ustun allaqachon
  // bor" bilan yiqilardi. `BASELINE_MIGRATIONS` va DDL doim birga yangilanadi.
  const baselineTimestamps = new Set(BASELINE_MIGRATIONS.map(([timestamp]) => timestamp));
  for (const file of files) {
    const timestamp = Number(file.split('-')[0]);
    if (!Number.isFinite(timestamp) || baselineTimestamps.has(timestamp)) continue;
    const raw = stripComments(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
    const upBody = extractUpBody(inlineStringConstants(raw));
    for (const shape of parseIndexes(upBody)) {
      if (!baselineIndexes.has(shape.key)) continue;
      problems.push(
        `${file}: "${shape.name}" baseline'da bor, lekin migratsiya ` +
          "BASELINE_MIGRATIONS ro'yxatida emas",
      );
    }
    for (const shape of parseConstraints(upBody)) {
      if (!baselineConstraints.has(shape.key)) continue;
      problems.push(
        `${file}: "${shape.name}" baseline'da bor, lekin migratsiya ` +
          "BASELINE_MIGRATIONS ro'yxatida emas",
      );
    }
  }

  if (problems.length > 0) {
    console.error(`Baseline migratsiyalardan ajralib ketgan (${problems.length} muammo):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(
      '\nYechim — muammo turiga qarab:\n' +
        "  - baseline'da yo'q: obyektni `applyRawSqlObjects` ga so'zma-so'z ko'chiring\n" +
        "  - migratsiya uni o'chirgan: kutilgan obyektlar ro'yxatidan tushishi uchun\n" +
        '    `up()` dagi DROP yozilishi tanilayotganini tekshiring\n' +
        "  - baseline'da bor, lekin ro'yxatda emas: `BASELINE_MIGRATIONS` ga qo'shing\n" +
        "    (DDL va ro'yxat doim birga yangilanadi)\n" +
        '  - tahlil qilinmadi: tekshiruv ifodasini shu yozilishga moslang',
    );
    process.exit(1);
  }

  console.log(
    `Baseline toza: ${BASELINE_MIGRATIONS.length} migratsiyada ` +
      `${checked.indexes} indeks, ${checked.constraints} cheklov, ` +
      `${checked.extensions} kengaytma tekshirildi.`,
  );
}

main();
