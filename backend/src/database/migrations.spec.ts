import * as fs from 'fs';
import * as path from 'path';

/**
 * Migratsiya fayllari **faqat migratsiya klassini** eksport qiladi.
 *
 * Nega test: TypeORM `migrations` globidagi har bir faylning
 * **hamma eksportini** migratsiya deb oladi va klass nomini
 * tekshiradi. Konstanta eksport qilinsa, butun `migration:run`
 * "Object migration name is wrong. Migration class name should have
 * a JavaScript timestamp appended" bilan yiqiladi — ya'ni bitta
 * qo'shimcha `export` **barcha** migratsiyalarni to'xtatadi.
 *
 * Buni `tsc` ham, boshqa testlar ham ko'rmaydi: xato faqat
 * deploy paytida, `migration:run` da chiqadi. Ikki migratsiya
 * bo'lishadigan ma'lumot glob tashqarisida turishi kerak
 * (masalan `src/database/level-unlocks.data.ts`).
 */
describe('migratsiya fayllari', () => {
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((file) => file.endsWith('.ts'));

  it("bo'sh emas", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it.each(files)('%s — yagona eksport: timestamp bilan tugaydigan klass', (file) => {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    const exports = source
      .split('\n')
      .filter((line) => line.startsWith('export '))
      .map((line) => line.trim());

    expect(exports).toHaveLength(1);
    expect(exports[0]).toMatch(
      /^export class [A-Za-z0-9_]*\d{13} implements MigrationInterface \{$/,
    );
  });
});
