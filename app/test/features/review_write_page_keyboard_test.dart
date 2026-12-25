import 'dart:async';

import 'package:falaq_nashr/features/market/presentation/pages/review_write_page.dart';
import 'package:falaq_nashr/features/profile/presentation/bloc/profile_bloc.dart';
import 'package:falaq_nashr/features/profile/presentation/bloc/profile_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';

/// Sahifa faqat `state`/`stream`ni o'qiydi (BlocBuilder) — shu yetarli.
class _FakeProfileBloc extends Fake implements ProfileBloc {
  @override
  ProfileState get state => const ProfileState();
  @override
  Stream<ProfileState> get stream => const Stream.empty();
  @override
  bool get isClosed => false;
  @override
  Future<void> close() async {}
}

Widget _page() => ScreenUtilInit(
  designSize: const Size(393, 852),
  builder: (_, _) => MaterialApp(
    home: BlocProvider<ProfileBloc>.value(
      value: _FakeProfileBloc(),
      child: const ReviewWritePage(bookId: 'b1'),
    ),
  ),
);

void main() {
  // Redmi Note 13 Pro: 1080x2400 @ 2.75 ≈ 393x873 dp. Emoji paneli ~ 460dp.
  for (final keyboard in [0.0, 300.0, 460.0, 560.0]) {
    testWidgets('klaviatura ${keyboard.toInt()}dp — toshish yo\'q', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(393, 873);
      tester.view.devicePixelRatio = 1;
      tester.view.viewInsets = FakeViewPadding(bottom: keyboard);
      addTearDown(tester.view.reset);

      await tester.pumpWidget(_page());
      await tester.pump();
      expect(tester.takeException(), isNull);

      // Yuborish tugmasi mavjud va unga yetib borsa bo'ladi (scroll bilan).
      final button = find.text('v2review.send');
      expect(button, findsOneWidget);
      await tester.ensureVisible(button);
      await tester.pump();
      final rect = tester.getRect(button);
      expect(rect.bottom, lessThanOrEqualTo(873 - keyboard + 0.5));
    });
  }

  testWidgets('klaviatura yopiq — tugma avvalgidek ekran pastida', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(393, 873);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_page());
    await tester.pump();
    final rect = tester.getRect(find.text('v2review.send'));
    expect(rect.center.dy, greaterThan(873 * 0.85)); // Spacer ishlayapti
  });
}
