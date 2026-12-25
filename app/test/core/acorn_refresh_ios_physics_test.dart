import 'dart:io';

import 'package:falaq_nashr/core/ui/acorn_refresh.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// iOS'da tortib yangilash: kontent joyida qolishi, faqat yong'oq tushishi
/// kerak (egasi qarori, 2026-10-31). 2.0.1 da bosh sahifadan boshqa
/// ekranlarda iOS'ning bouncing fizikasi qolib, butun sahifa pastga surilardi.
void main() {
  Future<({double top, int refreshes})> pullDown(
    WidgetTester tester,
    ScrollPhysics physics,
  ) async {
    var refreshes = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(platform: TargetPlatform.iOS),
        home: Scaffold(
          body: AcornRefresh(
            onRefresh: () async => refreshes++,
            child: ListView(
              physics: physics,
              children: [
                for (var i = 0; i < 30; i++)
                  SizedBox(
                    key: ValueKey('row$i'),
                    height: 80,
                    child: Text('row $i'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );

    final row0 = find.byKey(const ValueKey('row0'));
    final before = tester.getTopLeft(row0).dy;
    final g = await tester.startGesture(const Offset(200, 300));
    for (var i = 0; i < 15; i++) {
      await g.moveBy(const Offset(0, 20));
      await tester.pump(const Duration(milliseconds: 16));
    }
    // Barmoq hali ekranda — kontent qancha surilganini o'lchaymiz.
    final shift = tester.getTopLeft(row0).dy - before;
    await g.up();
    await tester.pumpAndSettle();
    return (top: shift, refreshes: refreshes);
  }

  testWidgets('iOS: clamping fizikasida kontent joyida, yangilanish ishlaydi', (
    tester,
  ) async {
    final r = await pullDown(
      tester,
      const ClampingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
    );
    expect(r.top, 0, reason: 'sahifa pastga surilmasligi kerak');
    expect(r.refreshes, 1, reason: 'tortish yangilanishni ishga tushiradi');
  });

  testWidgets('iOS: eski AlwaysScrollable fizikasi sahifani surardi (xato)', (
    tester,
  ) async {
    final r = await pullDown(tester, const AlwaysScrollableScrollPhysics());
    expect(r.top, greaterThan(50), reason: 'eski xato shu yerda takrorlanadi');
  });

  test('AcornRefresh ichida bouncing fizika qolib ketmagan', () {
    final offenders = <String>[];
    for (final f in Directory('lib').listSync(recursive: true)) {
      if (f is! File || !f.path.endsWith('.dart')) continue;
      final src = f.readAsStringSync();
      if (!src.contains('AcornRefresh(')) continue;
      if (src.contains('physics: const AlwaysScrollableScrollPhysics()') ||
          src.contains('BouncingScrollPhysics(')) {
        offenders.add(f.path);
      }
    }
    expect(offenders, isEmpty);
  });
}
