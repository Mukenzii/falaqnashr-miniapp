import 'package:falaq_nashr/core/widgets/mouse_tap_detector.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Reader sahifasidagi tuzilma: bosish zonasi ichida gorizontal PageView.
Widget _reader({
  required VoidCallback onToggle,
  required bool withFix,
  VoidCallback? onButton,
}) {
  final pages = PageView(
    children: [
      Column(
        children: [
          const Expanded(child: Text('sahifa 1')),
          MouseTapDetector.exclude(
            child: ElevatedButton(
              onPressed: onButton ?? () {},
              child: const Text('Sharh qoldirish'),
            ),
          ),
        ],
      ),
      const Text('sahifa 2'),
    ],
  );
  final detector = GestureDetector(
    onTap: onToggle,
    behavior: HitTestBehavior.opaque,
    // Tuzatilgan variantda sichqoncha GestureDetector'dan olib tashlangan.
    supportedDevices: withFix
        ? const {
            PointerDeviceKind.touch,
            PointerDeviceKind.stylus,
            PointerDeviceKind.invertedStylus,
            PointerDeviceKind.unknown,
          }
        : null,
    child: pages,
  );
  return MaterialApp(
    home: Scaffold(
      body: withFix
          ? MouseTapDetector(onTap: onToggle, child: detector)
          : detector,
    ),
  );
}

Future<void> _mouseClick(
  WidgetTester tester,
  Offset at, {
  Offset drift = Offset.zero,
  Duration hold = const Duration(milliseconds: 80),
}) async {
  // Vaqt tamg'alari aniq beriladi — aks holda test hodisalarida hammasi 0
  // bo'lib, "uzoq bosish" tekshiruvi ishlamaydi.
  final g = await tester.createGesture(kind: PointerDeviceKind.mouse);
  await g.down(at, timeStamp: Duration.zero);
  await tester.pump(hold);
  if (drift != Offset.zero) await g.moveBy(drift, timeStamp: hold);
  await g.up(timeStamp: hold);
  await tester.pump(const Duration(milliseconds: 400));
}

void main() {
  const center = Offset(400, 250);

  testWidgets('eski kod ham 3px siljishli sichqoncha bosishini ushlaydi', (
    tester,
  ) async {
    // Flutter'da tap chegarasi sichqoncha uchun ham ~18px — ya'ni Mac'dagi
    // muammoning sababi "kursor siljishi" EMAS (bu gumon shu test bilan rad
    // etilgan; test shu bilimni saqlab turadi).
    var toggles = 0;
    await tester.pumpWidget(_reader(onToggle: () => toggles++, withFix: false));
    await _mouseClick(tester, center, drift: const Offset(3, 1));
    expect(toggles, 1);
  });

  testWidgets('sichqoncha: 3px siljish bilan bosish — bir marta ishlaydi', (
    tester,
  ) async {
    var toggles = 0;
    await tester.pumpWidget(_reader(onToggle: () => toggles++, withFix: true));
    await _mouseClick(tester, center, drift: const Offset(3, 1));
    expect(toggles, 1);
  });

  testWidgets('sichqoncha: siljishsiz bosish — ikki marta EMAS, bir marta', (
    tester,
  ) async {
    var toggles = 0;
    await tester.pumpWidget(_reader(onToggle: () => toggles++, withFix: true));
    await _mouseClick(tester, center);
    expect(toggles, 1);
  });

  testWidgets('barmoq bilan bosish avvalgidek bir marta ishlaydi', (
    tester,
  ) async {
    var toggles = 0;
    await tester.pumpWidget(_reader(onToggle: () => toggles++, withFix: true));
    await tester.tapAt(center);
    await tester.pump(const Duration(milliseconds: 400));
    expect(toggles, 1);
  });

  testWidgets('sichqoncha bilan sudrash va uzoq bosish — tap emas', (
    tester,
  ) async {
    var toggles = 0;
    await tester.pumpWidget(_reader(onToggle: () => toggles++, withFix: true));
    await _mouseClick(tester, center, drift: const Offset(40, 0));
    await _mouseClick(tester, center, hold: const Duration(seconds: 1));
    expect(toggles, 0);
  });

  testWidgets('ichkaridagi tugma bosilsa — tugma ishlaydi, panel almashmaydi', (
    tester,
  ) async {
    var toggles = 0;
    var pressed = 0;
    await tester.pumpWidget(
      _reader(
        onToggle: () => toggles++,
        withFix: true,
        onButton: () => pressed++,
      ),
    );
    await _mouseClick(tester, tester.getCenter(find.text('Sharh qoldirish')));
    expect(pressed, 1);
    expect(toggles, 0);
    // Keyingi oddiy bosish yana ishlaydi (bayroq "yopishib" qolmagan).
    await _mouseClick(tester, center);
    expect(toggles, 1);
  });
}
