import 'package:falaq_nashr/features/gamification/domain/gamification_feed.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('cards: server tanlagan kartalar, yo\'q bo\'lsa hammasi', () {
    final w = GamWrapped.fromJson({
      'year': 2026,
      'available': true,
      'hours': 0,
      'cards': ['TOP_PERCENT', 'LONGEST_BOOK', 'FAVORITE_CATEGORY'],
    });
    expect(w.shows('TOP_PERCENT'), isTrue);
    expect(w.shows('HOURS'), isFalse);
    expect(w.shows('LONGEST_STREAK'), isFalse);
    expect(w.lowActivity, isFalse);

    final old = GamWrapped.fromJson({'year': 2026, 'available': true});
    expect(old.cards, isNull);
    expect(old.shows('HOURS'), isTrue);
  });

  test('reason ACTIVITY — faollik yetmagan, sana kutish emas', () {
    final w = GamWrapped.fromJson({
      'year': 2026,
      'available': false,
      'reason': 'ACTIVITY',
      'availableFrom': '2026-12-20T00:00:00+05:00',
    });
    expect(w.lowActivity, isTrue);
    expect(w.windowClosed, isFalse);
    final notOpen = GamWrapped.fromJson({
      'year': 2026,
      'available': false,
      'reason': 'WINDOW',
      'availableFrom': '2099-12-20T00:00:00+05:00',
      'availableUntil': '2100-01-31T23:59:59+05:00',
    });
    expect(notOpen.lowActivity, isFalse);
    expect(notOpen.windowClosed, isFalse); // oyna hali ochilmagan (kelajak)
    expect(notOpen.availableFrom, isNotNull);
  });

  test('WINDOW — availableUntil o\'tgan: oyna yopildi', () {
    final closed = GamWrapped.fromJson({
      'year': 2025,
      'available': false,
      'reason': 'WINDOW',
      'availableFrom': '2025-12-20T00:00:00+05:00',
      'availableUntil': '2026-01-31T23:59:59+05:00',
    });
    expect(closed.windowClosed, isTrue);
    expect(closed.lowActivity, isFalse);
  });

  test('longestBook.minutes parse qilinadi', () {
    final w = GamWrapped.fromJson({
      'year': 2026,
      'available': true,
      'longestBook': {'hours': 0, 'minutes': 42, 'days': 3},
    });
    expect(w.longestBookHours, 0);
    expect(w.longestBookMinutes, 42);
    expect(w.longestBookDays, 3);
  });
}
