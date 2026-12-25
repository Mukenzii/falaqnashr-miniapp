import 'package:falaq_nashr/core/theme/app_theme.dart';
import 'package:falaq_nashr/core/utils/responsive.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_book_cover.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_bottom_bar.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_player_controls.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_progress_bar.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_responsive_layout.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_sleep_timer_sheet.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_speed_sheet.dart';
import 'package:falaq_nashr/features/ebook_listen/presentation/widgets/listen_top_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _app({required bool dark, required Widget home}) {
  return Builder(
    builder: (context) {
      final size = MediaQuery.sizeOf(context);
      return ScreenUtilInit(
        designSize: Responsive.designSizeFor(size),
        minTextAdapt: true,
        builder: (_, _) => MaterialApp(
          theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
          home: home,
        ),
      );
    },
  );
}

Widget _player() {
  return Scaffold(
    body: ListenResponsiveLayout(
      topBar: ListenTopBar(
        isBookmarked: false,
        onBookmarkTap: () {},
        onShareTap: () {},
        onBackPressed: () {},
        showDownload: true,
        onDownloadTap: () {},
      ),
      coverImagePath: 'assets/images/svetok_pustiny.png',
      info: const ListenBookInfo(
        bookTitle: 'Jannat bo\'stonidagi oilaviy oqshomlar va suhbatlar',
        authorName: 'Hasson Shamsi Posho',
        chapterLabel: '12-bob · 40 tadan',
      ),
      controls: ListenPlayerControls(
        isPlaying: true,
        playbackSpeed: 1.1,
        sleepLabel: '29:59',
        onPlayPauseTap: () {},
        onRewind15: () {},
        onForward30: () {},
        onSleepTimerTap: () {},
        onSpeedTap: () {},
      ),
      progressBar: ListenProgressBar(
        currentPosition: const Duration(minutes: 12),
        totalDuration: const Duration(hours: 1, minutes: 5),
        bufferedPosition: const Duration(minutes: 30),
        onSeek: (_) {},
      ),
      bottomBar: ListenBottomBar(
        onReadTap: () {},
        onChaptersTap: () {},
        onNextChapterTap: () {},
        onPrevChapterTap: () {},
        isPrevEnabled: false,
      ),
    ),
  );
}

void _setUp(WidgetTester tester, Size size, double textScale) {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
}

void _expectNoLayoutError(WidgetTester tester) {
  // Overflow/layout xatolari testda exception bo'lib chiqadi.
  final error = tester.takeException();
  if (error is FlutterError) debugPrint(error.toStringDeep());
  expect(error, isNull);
}

void main() {
  const sizes = <String, Size>{
    'dizayn (390x844)': Size(390, 844),
    'telefon portret': Size(393, 852),
    'kichik telefon': Size(320, 568),
    'telefon gorizontal': Size(852, 393),
    'planshet portret': Size(800, 1280),
    'planshet gorizontal': Size(1280, 800),
    'katta planshet portret': Size(1024, 1366),
  };

  for (final entry in sizes.entries) {
    for (final textScale in [1.0, 1.3]) {
      for (final dark in [false, true]) {
        testWidgets(
          '${entry.key} x$textScale dark=$dark — overflow yo\'q',
          (tester) async {
            _setUp(tester, entry.value, textScale);
            await tester.pumpWidget(_app(dark: dark, home: _player()));
            await tester.pump();
            _expectNoLayoutError(tester);

            // Muqova 2:3 nisbatda va ekran ichida.
            final cover = tester.getRect(find.byType(ListenCoverArt));
            expect(cover.width / cover.height, closeTo(2 / 3, 0.01));
            expect(cover.height, greaterThan(100));
            expect(cover.height, lessThanOrEqualTo(420));
            expect(cover.left, greaterThanOrEqualTo(0));
            expect(cover.right, lessThanOrEqualTo(entry.value.width));

            // Progress chizig'i boshqaruv bilan bir ustunda.
            final bar = tester.getRect(find.byType(ListenProgressBar));
            final controls = tester.getRect(find.byType(ListenPlayerControls));
            expect((bar.center.dx - controls.center.dx).abs(), lessThan(1));
            expect(bar.width, lessThanOrEqualTo(ListenResponsiveLayout.columnMaxWidth));

            // Portretda pastki qator ekranga qotirilgan (gorizontalda va juda
            // past ekranda — scroll maketi, pastki qator scroll ichida).
            final scrolls = find
                .descendant(
                  of: find.byType(ListenResponsiveLayout),
                  matching: find.byType(SingleChildScrollView),
                )
                .evaluate()
                .isNotEmpty;
            if (!scrolls) {
              final bottom = tester.getRect(find.byType(ListenBottomBar));
              expect(bottom.bottom, lessThanOrEqualTo(entry.value.height));
            }
          },
        );
      }
    }
  }

  testWidgets('dizayn o\'lchamida muqova 216x324', (tester) async {
    _setUp(tester, const Size(390, 844), 1);
    await tester.pumpWidget(_app(dark: false, home: _player()));
    await tester.pump();
    final cover = tester.getRect(find.byType(ListenCoverArt));
    expect(cover.width, closeTo(216, 0.01));
    expect(cover.height, closeTo(324, 0.01));
  });

  for (final size in const [Size(390, 844), Size(320, 568)]) {
    for (final textScale in [1.0, 1.3]) {
      testWidgets('tezlik va taymer sheet\'lari ${size.width}x${size.height} '
          'x$textScale — overflow yo\'q', (tester) async {
        _setUp(tester, size, textScale);
        for (final sheet in const <Widget>[
          ListenSpeedSheet(),
          ListenSleepTimerSheet(),
        ]) {
          await tester.pumpWidget(
            _app(
              dark: false,
              home: Scaffold(
                body: Align(
                  alignment: Alignment.bottomCenter,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                    child: sheet,
                  ),
                ),
              ),
            ),
          );
          await tester.pump();
          _expectNoLayoutError(tester);
        }
      });
    }
  }
}
