import 'package:falaq_nashr/features/ebook_reader/domain/highlight_category.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_copy_policy.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ReaderCopyPolicy', () {
    test("qisqa iqtibosga ruxsat", () {
      expect(ReaderCopyPolicy.allows('Ilm — nurdir.'), isTrue);
    });

    test("chegaradagi uzunlik ruxsat etiladi", () {
      expect(ReaderCopyPolicy.allows('a' * ReaderCopyPolicy.maxChars), isTrue);
    });

    test("butun sahifa (chegaradan uzun) taqiqlanadi", () {
      expect(
        ReaderCopyPolicy.allows('a' * (ReaderCopyPolicy.maxChars + 1)),
        isFalse,
      );
    });

    test("bo'sh/probel matn taqiqlanadi", () {
      expect(ReaderCopyPolicy.allows('   '), isFalse);
    });
  });

  group('HighlightCategory', () {
    test("eski 4 rang indeksi o'z turkumiga tushadi", () {
      expect(HighlightCategory.all.length, greaterThanOrEqualTo(4));
      for (var i = 0; i < 4; i++) {
        expect(HighlightCategory.of(i), same(HighlightCategory.all[i]));
      }
    });

    test("noma'lum indeks chegaraga siqiladi", () {
      expect(HighlightCategory.of(-1), same(HighlightCategory.all.first));
      expect(HighlightCategory.of(99), same(HighlightCategory.all.last));
    });
  });
}
