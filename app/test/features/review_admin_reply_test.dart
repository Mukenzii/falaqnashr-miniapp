import 'package:falaq_nashr/features/catalog/data/models/review_model.dart';
import 'package:falaq_nashr/features/market/presentation/widgets/admin_reply_block.dart';
import 'package:falaq_nashr/features/market/presentation/widgets/v2/book_v2_sections.dart';
import 'package:falaq_nashr/features/market/presentation/widgets/v2/review_v2_widgets.dart';
import 'package:falaq_nashr/features/notifications/data/models/notification_model.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> _review({Object? adminReply = const Object()}) => {
  'id': 'r1',
  'bookId': 'b1',
  'userName': 'Aziz Azizov',
  'rating': 5,
  'text': 'Juda yaxshi kitob',
  'createdAt': '2026-09-20T10:00:00.000Z',
  if (adminReply is! Object || adminReply != const Object())
    'adminReply': adminReply,
};

void main() {
  group('ReviewModel.adminReply', () {
    test('javob bor', () {
      final r = ReviewModel.fromJson(
        _review(
          adminReply: {
            'text': 'Rahmat!',
            'authorName': 'Admin',
            'createdAt': '2026-09-21T08:30:00.000Z',
          },
        ),
      );
      expect(r.adminReply?.text, 'Rahmat!');
      expect(r.adminReply?.authorName, 'Admin');
      expect(r.adminReply?.createdAt, DateTime.utc(2026, 9, 21, 8, 30));
    });

    test('null / maydon yo\'q (eski backend) / bo\'sh matn → javob yo\'q', () {
      expect(ReviewModel.fromJson(_review(adminReply: null)).adminReply, isNull);
      expect(ReviewModel.fromJson(_review()).adminReply, isNull);
      expect(
        ReviewModel.fromJson(_review(adminReply: {'text': '  '})).adminReply,
        isNull,
      );
      expect(
        ReviewModel.fromJson(_review(adminReply: 'buzuq')).adminReply,
        isNull,
      );
    });
  });

  test('REVIEW_REPLY turi taniladi va sozlamalarga shu nom bilan ketadi', () {
    final n = NotificationModel.fromJson({
      'id': 'n1',
      'type': 'REVIEW_REPLY',
      'title': 't',
      'body': 'b',
      'refId': 'book-1',
    });
    expect(n.type, NotificationType.reviewReply);
    expect(n.refId, 'book-1'); // bosilganda shu kitob ochiladi
    expect(NotificationType.reviewReply.toApiString(), 'REVIEW_REPLY');
    const prefs = NotificationPreferences(disabledTypes: ['REVIEW_REPLY']);
    expect(prefs.isEnabled(NotificationType.reviewReply), isFalse);
    expect(prefs.isEnabled(NotificationType.newBook), isTrue);
  });

  group('v2 sharh kartalari', () {
    const reply = AdminReplyModel(
      text: 'Fikringiz uchun rahmat! Keyingi kitoblarimizni ham kuzatib boring.',
      authorName: 'Admin',
    );
    final review = ReviewModel(
      id: 'r1',
      userName: 'Aziz Azizov',
      rating: 4.5,
      text: 'Juda yaxshi kitob, hammaga tavsiya qilaman. ' * 4,
      // Sana yo'q: nisbiy sana .plural() — testda EasyLocalization yo'q.
      adminReply: reply,
    );

    Future<void> pump(
      WidgetTester tester, {
      required Widget child,
      required double textScale,
    }) async {
      tester.view.physicalSize = const Size(393, 852);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = textScale;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearAllTestValues);
      await tester.pumpWidget(
        ScreenUtilInit(
          designSize: const Size(393, 852),
          builder: (_, _) => MaterialApp(
            home: Scaffold(
              body: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Center(child: child),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
    }

    for (final scale in [1.0, 1.3]) {
      testWidgets("kitob sahifasi kartasi: belgi chiqadi, to'liq blok yo'q (x$scale)", (
        tester,
      ) async {
        await pump(
          tester,
          child: BookReviewPreviewCard(review: review, onTap: () {}),
          textScale: scale,
        );
        expect(find.byType(AdminRepliedBadge), findsOneWidget);
        expect(find.byType(AdminReplyBlock), findsNothing);
      });

      testWidgets("ro'yxat qatori: to'liq javob matni ko'rinadi (x$scale)", (
        tester,
      ) async {
        await pump(
          tester,
          child: V2ReviewTile(review: review),
          textScale: scale,
        );
        expect(find.byType(AdminReplyBlock), findsOneWidget);
        expect(find.text(reply.text), findsOneWidget);
      });
    }
  });
}
