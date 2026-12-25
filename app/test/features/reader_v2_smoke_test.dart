import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:falaq_nashr/core/theme/app_theme.dart';
import 'package:falaq_nashr/features/ebook_reader/data/highlight_service.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/pages/rate_book_page.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/pages/reader_quotes_page.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_bars.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_cover_page.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_session_end_sheet.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_settings_panel.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_theme.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_toc_sheet.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/share_quote_sheet.dart';
import 'package:falaq_nashr/features/library/data/models/library_models.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';

/// v2 reader ekranlari 390×844 da (Oq va Tun) xatosiz chiziladi —
/// toshish (overflow) va assert'lar yo'q.
void main() {
  late Directory dir;
  late HighlightService service;

  setUpAll(() async {
    SharedPreferences.setMockInitialValues({});
    await EasyLocalization.ensureInitialized();
  });

  setUp(() async {
    dir = await Directory.systemTemp.createTemp('reader_v2_smoke');
    Hive.init(dir.path);
    service = HighlightService();
    await service.init();
  });

  tearDown(() async {
    await Hive.close();
    await dir.delete(recursive: true);
  });

  Future<void> pump(WidgetTester t, Widget child, {bool dark = false}) async {
    t.view.physicalSize = const Size(390, 844);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.runAsync(() async {
      await t.pumpWidget(
        EasyLocalization(
          key: UniqueKey(),
          supportedLocales: const [Locale('uz')],
          path: 'assets/translations',
          fallbackLocale: const Locale('uz'),
          startLocale: const Locale('uz'),
          saveLocale: false,
          child: Builder(
            builder: (c) => MaterialApp(
              localizationsDelegates: c.localizationDelegates,
              supportedLocales: c.supportedLocales,
              locale: c.locale,
              theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
              home: child,
            ),
          ),
        ),
      );
      await Future<void>.delayed(const Duration(milliseconds: 300));
    });
    await t.pump(const Duration(milliseconds: 600));
  }

  for (final theme in [
    ReaderTheme.white,
    ReaderTheme.black,
    ReaderTheme.sepia,
  ]) {
    final p = ReaderPalette.of(theme);
    final dark = p.isDark;

    testWidgets('bars + cover + settings · ${theme.name}', (t) async {
      await pump(
        t,
        Scaffold(
          backgroundColor: p.bg,
          body: Stack(
            children: [
              Positioned(
                top: 90,
                left: 24,
                right: 24,
                bottom: 60,
                child: ReaderCoverPage(
                  palette: p,
                  title: "Habibimiz oramizda bo'lsalar",
                  author: 'Ahmad Shuqayriy',
                  publisherLine: 'Falaq Nashr, 2024',
                ),
              ),
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                child: ReaderTopBar(
                  palette: p,
                  title: "Habibimiz oramizda bo'lsalar",
                  subtitle: "1-bob · Va'daga sodiqlik",
                  bookmarked: true,
                  onBack: () {},
                  onSearch: () {},
                  onBookmark: () {},
                ),
              ),
              Positioned(
                bottom: 0,
                left: 0,
                right: 0,
                child: ReaderBottomBar(
                  palette: p,
                  currentPage: 12,
                  totalPages: 312,
                  onScrub: (_) {},
                  actions: const [],
                ),
              ),
            ],
          ),
        ),
        dark: dark,
      );
      expect(t.takeException(), isNull);
      await pump(
        t,
        Scaffold(
          body: Align(
            alignment: Alignment.bottomCenter,
            child: ReaderSettingsPanel(
              settings: ReaderSettings(theme: theme),
              onChanged: (_) {},
            ),
          ),
        ),
        dark: dark,
      );
      expect(t.takeException(), isNull);
    });

    testWidgets('sheets · ${theme.name}', (t) async {
      final marks = ValueNotifier<List<BookmarkModel>?>([
        BookmarkModel(
          id: '1',
          format: 'EBOOK',
          position: 7,
          createdAt: DateTime.now(),
        ),
        const BookmarkModel(
          id: '2',
          format: 'EBOOK',
          position: 41,
          note: 'Fatvo haqida',
        ),
      ]);
      await t.runAsync(
        () => service.add(
          bookId: 'b',
          blockStart: 0,
          offStart: 0,
          blockEnd: 0,
          offEnd: 10,
          text: "Odamning qadri gapirgan so'zida emas.",
          colorIndex: 0,
        ),
      );
      for (final tab in ReaderSheetTab.values) {
        await pump(
          t,
          Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () => showReaderTocSheet(
                    context,
                    initialTab: tab,
                    data: ReaderSheetData(
                      palette: p,
                      bookTitle: "Binafsha shu'lasi 2",
                      percent: 12,
                      currentPage: 62,
                      chapters: [
                        for (var i = 0; i < 9; i++)
                          ReaderTocChapter(
                            title: '${i + 1}-bob',
                            page: 5 + i * 25,
                            done: i < 3,
                            current: i == 3,
                          ),
                      ],
                      chapterOfPage: (_) => 'Muqaddima',
                      onJumpPage: (_) {},
                      highlights: service,
                      bookId: 'b',
                      pageOfHighlight: (_) => 62,
                      bookmarks: marks,
                    ),
                  ),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
          dark: dark,
        );
        await t.tap(find.text('open'));
        await t.pumpAndSettle();
        expect(t.takeException(), isNull, reason: tab.name);
      }

      await pump(
        t,
        Builder(
          builder: (context) => Scaffold(
            body: Column(
              children: [
                TextButton(
                  onPressed: () => showShareQuoteSheet(
                    context,
                    palette: p,
                    quote:
                        "Odamning qadri gapirgan so'zida emas, va'dasiga qanchalik sodiq qolganida." *
                        3,
                    bookTitle: "Habibimiz oramizda bo'lsalar",
                    author: 'Ahmad Shuqayriy',
                    caption: 'x',
                    onCopy: () {},
                  ),
                  child: const Text('share'),
                ),
                TextButton(
                  onPressed: () => showReaderSessionEndSheet(
                    context,
                    palette: p,
                    summary: const ReaderSessionSummary(
                      todayMinutes: 18,
                      goalMinutes: 20,
                      streakDays: 7,
                      acorns: 5,
                      pagesRead: 9,
                    ),
                  ),
                  child: const Text('end'),
                ),
              ],
            ),
          ),
        ),
        dark: dark,
      );
      await t.tap(find.text('share'));
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
      Navigator.of(t.element(find.text('share'))).pop();
      await t.pumpAndSettle();
      await t.tap(find.text('end'));
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
    });

    testWidgets('pages · ${theme.name}', (t) async {
      await pump(
        t,
        RateBookPage(
          palette: p,
          bookId: 'b',
          title: "Habibimiz oramizda bo'lsalar",
          author: 'Ahmad Shuqayriy',
          pages: 312,
          shareText: 'x',
          userName: 'Ali Valiyev',
          next: const RateBookNext(
            id: 'n',
            title: "Jannat bo'stonidagi oilaviy oqshomlar",
          ),
        ),
        dark: dark,
      );
      expect(t.takeException(), isNull);

      for (final withData in [false, true]) {
        if (withData) {
          await t.runAsync(
            () => service.add(
              bookId: 'b',
              blockStart: 1,
              offStart: 0,
              blockEnd: 1,
              offEnd: 5,
              text:
                  "Sabr — kutish emas, kutayotganda ham to'g'ri yo'lda qolish.",
              colorIndex: 2,
            ),
          );
        }
        await pump(
          t,
          ReaderQuotesPage(
            palette: p,
            bookId: 'b',
            bookTitle: "Habibimiz oramizda bo'lsalar",
            service: service,
            pageOf: (_) => 12,
            chapterOfPage: (_) => '1-bob',
            onShareHighlight: (_, _) {},
            onHighlightMore: (_, _) {},
            onShareBook: (_) {},
          ),
          dark: dark,
        );
        expect(t.takeException(), isNull);
      }
    });
  }
}
