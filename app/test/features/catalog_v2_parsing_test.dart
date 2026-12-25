import 'package:falaq_nashr/features/catalog/data/models/author_model.dart';
import 'package:falaq_nashr/features/catalog/data/models/banner_model.dart';
import 'package:falaq_nashr/features/catalog/data/models/book_extras_models.dart';
import 'package:falaq_nashr/features/catalog/data/models/book_model.dart';
import 'package:falaq_nashr/features/catalog/data/models/search_result_model.dart';
import 'package:flutter_test/flutter_test.dart';

/// Jonli staging javoblaridan (2026-10-30) olingan shakllar.
void main() {
  test('GET /search — counts, authors, match ranges/snippet', () {
    final r = SearchResultModel.fromJson({
      'counts': {'all': 2, 'ebook': 2, 'audio': 2, 'authors': 1},
      'authors': [
        {
          'id': 'a1',
          'name': {'uz': 'Abdulla Qodiriy'},
          'initials': 'AQ',
          'bookCount': 2,
          'series': null,
        },
      ],
      'books': {
        'items': [
          {
            'book': {
              'id': 'b1',
              'title': {'uz': "O'tkan kunlar"},
              'editions': [],
            },
            'match': {
              'field': 'TITLE',
              'snippet': null,
              'ranges': [
                [3, 4],
                [7, 8],
              ],
            },
          },
          {
            'book': {'id': 'b2', 'title': 'X'},
            'match': {
              'field': 'DESCRIPTION',
              'snippet': 'Tarixiy roman.',
              'ranges': [
                [8, 13],
              ],
            },
          },
        ],
        'meta': {'total': 2, 'page': 1, 'limit': 20, 'hasNextPage': false},
      },
    });
    expect(r.counts.all, 2);
    expect(r.counts.authors, 1);
    expect(r.authors.single.bookCount, 2);
    expect(r.books.items.first.match!.inTitle, isTrue);
    expect(r.books.items.first.match!.ranges, [(3, 4), (7, 8)]);
    expect(r.books.items.last.match!.inDescription, isTrue);
    expect(r.books.items.last.match!.snippet, 'Tarixiy roman.');
    expect(r.books.meta.total, 2);
  });

  test('reviews/summary — distribution foizdan ulushga', () {
    final s = ReviewSummaryModel.fromJson({
      'avgRating': 4.76,
      'ratingCount': 128,
      'reviewCount': 96,
      'distribution': {'1': 2, '2': 3, '3': 9, '4': 24, '5': 61},
    });
    expect(s.ratingCount, 128);
    expect(s.distribution[5], closeTo(.61, 1e-9));
    expect(s.distribution[1], closeTo(.02, 1e-9));
  });

  test('chapters — order bo\'yicha saralanadi', () {
    final c = BookChaptersModel.fromJson({
      'format': 'AUDIO',
      'items': [
        {'order': 1, 'title': {'uz': 'Ikki'}, 'durationSeconds': 1445},
        {'order': 0, 'title': {'uz': 'Bir'}, 'durationSeconds': 760},
      ],
    });
    expect(c.items.map((e) => e.order), [0, 1]);
    expect(c.items.first.durationSeconds, 760);
  });

  test('comingSoonFormats — "Tez orada" nashri yasaladi, hasAudio false', () {
    final b = CatalogBookModel.fromJson({
      'id': 'b1',
      'title': {'uz': 'Kitob'},
      'comingSoonFormats': ['AUDIO'],
      'editions': [
        {'id': 'e1', 'format': 'EBOOK', 'pageCount': 312, 'chapterCount': null},
      ],
    });
    expect(b.hasEbook, isTrue);
    expect(b.hasAudio, isFalse);
    expect(b.audioEdition?.isComingSoon, isTrue);
  });

  test('author stats va follow javobi', () {
    final a = AuthorModel.fromJson({
      'id': 'a1',
      'name': {'uz': 'A'},
      'bookCount': 2,
      'audioBookCount': 2,
      'avgRating': 4.65,
      'readersCount': 1,
      'followersCount': 0,
      'isFollowedByMe': false,
    });
    expect(a.hasStats, isTrue);
    final f = AuthorFollowModel.fromJson({
      'followersCount': 1,
      'isFollowedByMe': true,
    });
    final b = a.copyWithFollow(
      isFollowedByMe: f.isFollowedByMe,
      followersCount: f.followersCount,
    );
    expect(b.followersCount, 1);
    expect(b.isFollowedByMe, isTrue);
    expect(b.avgRating, 4.65);
  });

  test('banner v2 maydonlari', () {
    final b = BannerModel.fromJson({
      'id': 'b',
      'title': {'uz': '29% tejang'},
      'subtitle': null,
      'targetType': 'BOOK_LISTEN',
      'targetBookId': 'x',
      'eyebrow': {'uz': 'GOLD · 1 YIL'},
      'backgroundColor': '#13264F',
    });
    expect(b.isBookTarget, isTrue);
    expect(b.eyebrow!.localize('uz'), 'GOLD · 1 YIL');
    expect(b.backgroundColor, '#13264F');
  });
}
