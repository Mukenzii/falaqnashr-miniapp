import 'package:flutter/material.dart';

import 'http_inspector.dart';

/// HTTP inspektor yoqilganda ekran chetida suzib turadigan yashil doira:
/// ichida so'rovlar soni, bosilsa so'rovlar ro'yxati ochiladi, barmoq bilan
/// boshqa joyga surish mumkin. O'chiq paytda hech narsa chizmaydi.
class HttpInspectorBubble extends StatefulWidget {
  const HttpInspectorBubble({super.key});

  @override
  State<HttpInspectorBubble> createState() => _HttpInspectorBubbleState();
}

class _HttpInspectorBubbleState extends State<HttpInspectorBubble> {
  static const double _size = 52;

  /// Ekrandagi joy (chap-yuqori burchak). `null` — o'ng chetda, o'rtada.
  Offset? _pos;

  @override
  Widget build(BuildContext context) {
    final inspector = HttpInspector.instance;
    return ValueListenableBuilder<bool>(
      valueListenable: inspector.active,
      builder: (context, on, _) {
        if (!on) return const SizedBox.shrink();
        final screen = MediaQuery.sizeOf(context);
        final pad = MediaQuery.paddingOf(context);
        final pos =
            _pos ?? Offset(screen.width - _size - 8, screen.height * .45);
        return Stack(
          children: [
            Positioned(
              left: pos.dx,
              top: pos.dy,
              child: GestureDetector(
                onTap: inspector.showInspector,
                onPanUpdate: (d) => setState(() {
                  final p = (_pos ?? pos) + d.delta;
                  _pos = Offset(
                    p.dx.clamp(0, screen.width - _size),
                    p.dy.clamp(pad.top, screen.height - _size - pad.bottom),
                  );
                }),
                child: Semantics(
                  button: true,
                  label: 'HTTP inspector',
                  child: Container(
                    width: _size,
                    height: _size,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E8449),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 2),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x40000000),
                          blurRadius: 8,
                          offset: Offset(0, 3),
                        ),
                      ],
                    ),
                    child: ValueListenableBuilder<int>(
                      valueListenable: inspector.calls,
                      builder: (context, n, _) => Text(
                        n > 999 ? '999+' : '$n',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          decoration: TextDecoration.none,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
