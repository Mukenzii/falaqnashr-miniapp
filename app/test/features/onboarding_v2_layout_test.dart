// ignore_for_file: implementation_imports
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:easy_localization/src/localization.dart';
import 'package:easy_localization/src/translations.dart';
import 'package:falaq_nashr/core/theme/app_theme.dart';
import 'package:falaq_nashr/features/on_boarding/presentation/pages/on_boarding_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// v2 onboarding — har xil ekran, rejim va shrift o'lchamida toshmaydi.
/// `ONB_SHOT_DIR` berilsa, har holat PNG qilib saqlanadi (vizual tekshiruv).
Future<void> _loadInter() async {
  final loader = FontLoader('Inter');
  for (final w in ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) {
    final f = File('assets/fonts/static/Inter_18pt-$w.ttf');
    if (f.existsSync()) {
      loader.addFont(Future.value(ByteData.view(f.readAsBytesSync().buffer)));
    }
  }
  await loader.load();
}

class _Case {
  const _Case(this.name, this.size, {this.dark = false, this.scale = 1.0});

  final String name;
  final Size size;
  final bool dark;
  final double scale;
}

const _cases = [
  _Case('phone_light', Size(390, 844)),
  _Case('phone_dark', Size(390, 844), dark: true),
  _Case('small_phone', Size(320, 568)),
  _Case('big_text', Size(360, 760), scale: 1.3),
  _Case('landscape', Size(844, 390)),
  _Case('tablet_dark', Size(820, 1180), dark: true),
];

void main() {
  setUpAll(() async {
    await _loadInter();
    final uz = jsonDecode(
      File('assets/translations/uz.json').readAsStringSync(),
    ) as Map<String, dynamic>;
    Localization.load(const Locale('uz'), translations: Translations(uz));
  });

  for (final k in _cases) {
    testWidgets('onboarding toshmaydi: ${k.name}', (tester) async {
      tester.view.physicalSize = k.size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      final boundary = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(
          key: boundary,
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: k.dark ? AppTheme.darkTheme : AppTheme.lightTheme,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(k.scale)),
              child: child!,
            ),
            home: const OnBoardingPage(),
          ),
        ),
      );
      // Rasmlarni haqiqiy decode qilish (aks holda bo'sh joy chiziladi).
      await tester.runAsync(() async {
        for (final e in tester.widgetList<Image>(find.byType(Image))) {
          await precacheImage(e.image, tester.element(find.byType(Scaffold)));
        }
      });
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);

      final dir = Platform.environment['ONB_SHOT_DIR'];
      if (dir != null) {
        await tester.runAsync(() async {
          final ro = boundary.currentContext!.findRenderObject()!
              as RenderRepaintBoundary;
          final img = await ro.toImage();
          final png = await img.toByteData(format: ui.ImageByteFormat.png);
          File(
            '$dir/onb_${k.name}.png',
          ).writeAsBytesSync(png!.buffer.asUint8List());
        });
      }
    });
  }
}
