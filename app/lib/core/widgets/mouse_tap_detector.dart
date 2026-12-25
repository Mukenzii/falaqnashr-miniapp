import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';

/// SICHQONCHA bosishini gesture arenasidan MUSTAQIL ushlaydi (Mac'da ishlaydigan
/// iOS ilova, iPad + sichqoncha/trackpad).
///
/// Mac'da (to'liq ekran) reader'dagi "ekranni bosib panellarni chiqarish"
/// ishlamayotgani xabar qilingan. Sababi Mac'siz aniqlanmadi; Flutter'ning
/// o'zida sichqoncha bosishi `GestureDetector.onTap` bilan ishlaydi (testda
/// tekshirilgan — kursor bir necha piksel siljisa ham). Bu vidjet ehtiyot
/// chorasi: pointer hodisalari Flutter'ga yetib kelsa-yu, tap arenada yutqazsa
/// (raqib gestlar, platforma o'ziga xosligi) — xom "bosildi → deyarli siljimay
/// qo'yib yuborildi" holatini o'zi aniqlaydi. Hodisalar umuman yetib kelmasa
/// (masalan ularni native qatlam yutsa) — bu ham yordam bermaydi.
///
/// Faqat `PointerDeviceKind.mouse` uchun ishlaydi. Barmoq/stylus bosishlari
/// uchun odatdagi `GestureDetector` ishlatiladi — u yerda sichqonchani
/// `supportedDevices` orqali o'chirib qo'yish kerak, aks holda bitta bosish ikki
/// marta ishlaydi.
class MouseTapDetector extends StatefulWidget {
  const MouseTapDetector({
    super.key,
    required this.onTap,
    required this.child,
    this.onPointerDown,
  });

  final VoidCallback onTap;
  final Widget child;

  /// Sichqoncha bosilgan zahoti (masalan klaviatura fokusini olish uchun).
  final VoidCallback? onPointerDown;

  /// Ichkaridagi o'z bosishiga ega vidjetni (tugma) o'rash uchun: uning ustidagi
  /// sichqoncha bosishi [onTap]ni ishga tushirmaydi.
  static Widget exclude({required Widget child}) => _MouseTapExclude(child);

  /// Sichqoncha uchun ruxsat etilgan siljish (logik piksel).
  static const double slop = 12;
  static const Duration maxDuration = Duration(milliseconds: 700);

  @override
  State<MouseTapDetector> createState() => _MouseTapDetectorState();
}

class _MouseTapDetectorState extends State<MouseTapDetector> {
  Offset? _downPosition;
  Duration? _downTime;
  bool _claimedByChild = false;

  void _onDown(PointerDownEvent e) {
    // Bola vidjet Listener'i bizdan OLDIN ishlaydi (hit-test yo'li ichkaridan
    // tashqariga) — bayroq shu bosish uchun allaqachon qo'yilgan bo'ladi.
    final claimed = _claimedByChild;
    _claimedByChild = false;
    if (claimed ||
        e.kind != PointerDeviceKind.mouse ||
        e.buttons != kPrimaryButton) {
      _downPosition = null;
      return;
    }
    _downPosition = e.position;
    _downTime = e.timeStamp;
    widget.onPointerDown?.call();
  }

  void _onUp(PointerUpEvent e) {
    final down = _downPosition;
    final downTime = _downTime;
    _downPosition = null;
    if (down == null || downTime == null) return;
    if ((e.position - down).distance > MouseTapDetector.slop) return; // sudrash
    if (e.timeStamp - downTime > MouseTapDetector.maxDuration) return;
    widget.onTap();
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: _onDown,
      onPointerUp: _onUp,
      onPointerCancel: (_) => _downPosition = null,
      child: widget.child,
    );
  }
}

class _MouseTapExclude extends StatelessWidget {
  const _MouseTapExclude(this.child);

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: (e) {
        if (e.kind != PointerDeviceKind.mouse) return;
        context
                .findAncestorStateOfType<_MouseTapDetectorState>()
                ?._claimedByChild =
            true;
      },
      child: child,
    );
  }
}
