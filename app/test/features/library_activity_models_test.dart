import 'package:falaq_nashr/features/activity/data/activity_models.dart';
import 'package:falaq_nashr/features/library/data/models/library_models.dart';
import 'package:flutter_test/flutter_test.dart';

/// Staging (2026-10-30) javoblaridan olingan shakllar.
void main() {
  group('ContinueReadingModel (GET /library/continue)', () {
    final json = {
      'book': {
        'id': 'b1',
        'title': {'uz': 'Mehrobdan chayon'},
        'editions': [
          {'id': 'e1', 'format': 'AUDIO', 'durationSeconds': 54000},
          {'id': 'e2', 'format': 'EBOOK', 'pageCount': 280},
        ],
      },
      'progress': {
        'bookId': 'b1',
        'format': 'EBOOK',
        'position': 12,
        'percent': 7.25,
        'chapterIndex': 0,
        'printPage': 21,
        'finishedAt': null,
        'updatedAt': '2026-10-30T07:44:32.979Z',
      },
      'lastFormat': 'EBOOK',
      'lastOpenedAt': '2026-10-30T07:44:32.979Z',
      'ebookProgress': {
        'bookId': 'b1',
        'format': 'EBOOK',
        'position': 12,
        'percent': 7.25,
        'chapterIndex': 0,
        'printPage': 21,
        'updatedAt': '2026-10-30T07:44:32.979Z',
        'remainingSeconds': null,
        'remainingMinutes': 312,
        'printPageTotal': 280,
        'chapterDurationSeconds': null,
        'completedChapters': [],
      },
      'audioProgress': {
        'bookId': 'b1',
        'format': 'AUDIO',
        'position': 120,
        'percent': 3.5,
        'chapterIndex': 1,
        'updatedAt': '2026-10-30T07:44:31.773Z',
        'completedChapters': [0],
      },
    };

    test('parses both formats, last format and server extras', () {
      final m = ContinueReadingModel.fromJson(json);
      expect(m.book.hasAudio, isTrue);
      expect(m.book.hasEbook, isTrue);
      expect(m.lastFormat, 'EBOOK');
      expect(m.lastIsAudio, isFalse);
      expect(m.lastProgress?.percent, 7.25);
      expect(m.ebookProgress?.printPage, 21);
      expect(m.ebookProgress?.printPageTotal, 280);
      expect(m.ebookProgress?.remainingMinutes, 312);
      expect(m.progressFor('AUDIO')?.chapterIndex, 1);
      expect(m.progressFor('AUDIO')?.position, 120);
      expect(m.audioProgress?.completedChapters, [0]);
    });

    test('old shape (only progress) still works', () {
      final m = ContinueReadingModel.fromJson({
        'book': {'id': 'b2', 'title': {'uz': 'X'}},
        'progress': {'bookId': 'b2', 'format': 'AUDIO', 'position': 5, 'percent': 40},
      });
      expect(m.lastFormat, 'AUDIO');
      expect(m.lastIsAudio, isTrue);
      expect(m.progressFor('AUDIO')?.percent, 40);
      expect(m.progressFor('EBOOK'), isNull);
    });
  });

  test('LibraryCounts parses server keys, skips DOWNLOADED', () {
    final c = LibraryCounts.fromJson({
      'ALL': 9,
      'NOW_READING': 3,
      'AUDIO': 3,
      'SAVED': 2,
      'PURCHASED': 1,
      'FINISHED': 0,
    });
    expect(c[LibraryTab.all], 9);
    expect(c[LibraryTab.audio], 3);
    expect(c[LibraryTab.finished], 0);
    expect(c[LibraryTab.downloaded], isNull);
    expect(LibraryTab.audio.apiValue, 'AUDIO');
    expect(LibraryTab.finished.apiValue, 'FINISHED');
  });

  test('LibraryPageModel reads myProgress per item', () {
    final page = LibraryPageModel.fromJson({
      'items': [
        {
          'id': 'b1',
          'title': {'uz': 'A'},
          'myProgress': {
            'percent': 7.25,
            'status': 'IN_PROGRESS',
            'lastFormat': 'EBOOK',
            'chapterTitle': null,
            'remainingMinutes': 312,
            'lastOpenedAt': '2026-10-30T07:44:32.979Z',
          },
        },
        {'id': 'b2', 'title': {'uz': 'B'}},
      ],
      'meta': {'total': 2, 'page': 1, 'limit': 20, 'hasNextPage': false},
    });
    expect(page.page.items.length, 2);
    expect(page.progress['b1']?.percent, 7.25);
    expect(page.progress['b1']?.isStarted, isTrue);
    expect(page.progress['b1']?.isFinished, isFalse);
    expect(page.progress.containsKey('b2'), isFalse);
  });

  test('BookmarkModel parses chapterIndex / percent / locator', () {
    final e = BookmarkModel.fromJson({
      'id': 'x',
      'bookId': 'b1',
      'format': 'EBOOK',
      'position': 12,
      'note': 't',
      'chapterIndex': 0,
      'percent': 7.3,
      'locator': {'offStart': 0, 'blockStart': 41},
      'createdAt': '2026-10-30T07:44:56.785Z',
    });
    expect(e.percent, 7.3);
    expect(e.locator, const BookmarkLocator(blockStart: 41));
    expect(e.withPosition(99).position, 99);
    expect(e.withPosition(99).locator, e.locator);

    final a = BookmarkModel.fromJson({
      'id': 'y',
      'format': 'AUDIO',
      'position': 95,
      'note': null,
      'chapterIndex': 2,
      'percent': null,
      'locator': null,
    });
    expect(a.chapterIndex, 2);
    expect(a.locator, isNull);
    expect(a.note, isNull);
  });

  group('activity', () {
    test('heartbeat JSON only contains HeartbeatDto fields', () {
      final from = DateTime.utc(2026, 10, 30, 7, 44);
      final hb = ActivityHeartbeat(
        seq: 1,
        sentAt: from.add(const Duration(seconds: 60)),
        from: from,
        to: from.add(const Duration(seconds: 60)),
        isAudio: false,
        position: const ActivityPosition(
          percent: 8.123,
          chapterIndex: 0,
          printPage: 0, // < 1 — yuborilmaydi
        ),
        pageTurns: [from.add(const Duration(seconds: 10))],
      );
      final j = hb.toJson();
      expect(j.keys.toSet(), {'seq', 'sentAt', 'interval', 'ebook', 'app'});
      final ebook = j['ebook'] as Map;
      expect(ebook['percent'], 8.12);
      expect(ebook.containsKey('printPage'), isFalse);
      expect(ebook['pageTurns'], ['2026-10-30T07:44:10.000Z']);

      final audio = ActivityHeartbeat(
        seq: 2,
        sentAt: from,
        from: from,
        to: from,
        isAudio: true,
        position: const ActivityPosition(chapterIndex: 3),
        playingSeconds: 42,
        positionSeconds: 552,
        playbackRate: 1.25,
      ).toJson();
      expect(audio.containsKey('ebook'), isFalse);
      expect(audio['audio'], {
        'chapterIndex': 3,
        'playingSeconds': 42,
        'positionSeconds': 552,
        'playbackRate': 1.25,
      });
    });

    test('heartbeat / end results parse', () {
      final hb = ActivityResult.fromJson({
        'acceptedSeconds': 60,
        'today': {
          'dayKey': '2026-10-30',
          'minutes': 1,
          'pages': 3,
          'goalMinutes': 20,
          'goalReached': false,
        },
        'session': {'minutes': 1, 'pages': 3, 'acornsEarned': 1},
        'streak': {'current': 0},
        'acornsEarned': 1,
        'acornsTotal': 1,
        'celebrations': [],
      });
      expect(hb.acceptedSeconds, 60);
      expect(hb.today?.goalMinutes, 20);
      expect(hb.sessionPages, 3);
      expect(hb.sessionAcorns, 1);
      expect(hb.streak, 0);
      expect(hb.acornsTotal, 1);

      final end = ActivityResult.fromJson({
        'summary': {'minutes': 1, 'pages': 3, 'acornsEarned': 1, 'seconds': 60},
        'today': {'minutes': 1, 'pages': 3, 'goalMinutes': 20},
        'streak': {'current': 0},
        'celebrations': [
          {'id': 'c1', 'type': 'GOAL_REACHED', 'payload': {}},
        ],
      });
      expect(end.sessionMinutes, 1);
      expect(end.celebrations.single['type'], 'GOAL_REACHED');
    });

    test('batch result: RETRY is not final', () {
      final ok = BatchSessionResult.tryParse({
        'clientSessionId': 'a',
        'status': 'REJECTED',
        'acceptedSeconds': 0,
        'reason': 'gamification.time_too_old',
      });
      final retry = BatchSessionResult.tryParse({
        'clientSessionId': 'b',
        'status': 'RETRY',
      });
      expect(ok?.isFinal, isTrue);
      expect(retry?.isFinal, isFalse);
    });
  });
}
