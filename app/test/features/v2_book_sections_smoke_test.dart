import 'dart:io';

import 'package:falaq_nashr/core/theme/app_theme.dart';
import 'package:falaq_nashr/features/catalog/data/models/review_model.dart';
import 'package:falaq_nashr/features/market/presentation/v2_icons.dart';
import 'package:falaq_nashr/features/market/presentation/widgets/v2/book_v2_atoms.dart';
import 'package:falaq_nashr/features/market/presentation/widgets/v2/book_v2_sections.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

/// v2 kitob sahifasi bo'limlari — light/dark, 390 kenglikda toshmasdan
/// chiziladi (dizayn: V2BookDual).
Future<void> _loadInter() async {
  final loader = FontLoader('Inter');
  for (final w in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    final f = File('assets/fonts/static/Inter_24pt-$w.ttf');
    if (f.existsSync()) {
      loader.addFont(Future.value(ByteData.view(f.readAsBytesSync().buffer)));
    }
  }
  await loader.load();
}

Widget _page(ThemeData theme) => ScreenUtilInit(
  designSize: const Size(390, 844),
  builder: (_, _) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: theme,
    home: Builder(
      builder: (context) => Scaffold(
        body: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const V2PageHeader(title: ''),
              const BookHero(
                coverUrl: null,
                title: 'Yusufning qizi',
                author: 'Josim Al-Umron',
                badge: _Badge(),
              ),
              const BookFormatSwitch(
                left: BookFormatTab(
                  icon: V2Icons.openBook,
                  title: 'E-kitob',
                  subtitle: '248 bet',
                  selected: true,
                ),
                right: BookFormatTab(
                  icon: V2Icons.headphones,
                  title: 'Audio',
                  subtitle: '7 s 40 d',
                ),
              ),
              const BookStatsGrid(
                stats: [
                  BookStat(value: '4.81', label: '96 sharh', star: true),
                  BookStat(value: '248', label: 'bet'),
                  BookStat(value: '18', label: 'bob'),
                  BookStat(value: '5 soat', label: "o'qish"),
                ],
              ),
              const BookChaptersSection(
                title: 'Mundarija',
                total: 18,
                rows: [
                  BookChapterRow(
                    number: 1,
                    title: 'Muqaddima',
                    label: "O'qilgan ✓",
                    trailing: '1-bet',
                    state: BookChapterState.done,
                  ),
                  BookChapterRow(
                    number: 2,
                    title: "Uzoq yo'l boshi",
                    label: 'Hozir · 54-bet',
                    trailing: '14-bet',
                    state: BookChapterState.current,
                  ),
                ],
              ),
              const BookAboutSection(
                title: 'Kitob haqida',
                text:
                    "Payg'ambarimiz sollallohu alayhi vasallamning oila, do'stlik va kundalik hayotdagi go'zal xulqlari haqida samimiy hikoyalar. Har bir bob — bugungi kun uchun amaliy saboq, oddiy tilda va iliq ohangda.",
                tags: ['Diniy', 'Siyrat', 'Oila'],
              ),
              const BookAuthorCard(name: 'Ahmad Shuqayriy', booksLabel: '3 ta kitob'),
              BookReviewsPreview(
                loading: false,
                nudge: const ReviewRewardNudge(reward: 15),
                reviews: const [
                  ReviewModel(
                    id: '1',
                    userName: 'Madina',
                    rating: 5,
                    text:
                        "Oilaviy kechalarda bolalarimizga o'qib beryapmiz. Tili juda yengil.",
                  ),
                ],
              ),
              const BookLockedCard(
                title: 'Bu kitob Gold obunada',
                body:
                    "Sizda Silver bor. Gold'ga o'tsangiz — barcha audio va yangi kitoblar ochiladi.",
                actionLabel: "Gold'ga o'tish",
                onAction: null,
              ),
              const SizedBox(height: 40),
            ],
          ),
        ),
      ),
    ),
  ),
);

class _Badge extends StatelessWidget {
  const _Badge();

  @override
  Widget build(BuildContext context) => const BookBadge(
    label: 'E-kitob + Audio · Obunada',
    background: Color(0xFFEEF3FC),
    foreground: Color(0xFF4D7DDD),
  );
}

void main() {
  setUpAll(_loadInter);

  for (final dark in [false, true]) {
    testWidgets('kitob bo\'limlari toshmaydi (${dark ? 'dark' : 'light'})', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 2000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        _page(dark ? AppTheme.darkTheme : AppTheme.lightTheme),
      );
      await tester.pump();
      expect(tester.takeException(), isNull);
      if (Platform.environment['V2_GOLDEN'] == '1') {
        await expectLater(
          find.byType(Scaffold),
          matchesGoldenFile('goldens/v2_book_${dark ? 'dark' : 'light'}.png'),
        );
      }
    });
  }
}
