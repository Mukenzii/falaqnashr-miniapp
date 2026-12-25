import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../injection_container.dart';
import '../localization/locale_keys.g.dart';
import '../network/network_info.dart';
import '../theme/app_palette.dart';
import '../theme/app_tokens.dart';
import '../ui/app_icon.dart';

// V2Online / V2Offline ikonkalari (dizayn SVG path'lari 1:1).
const _wifiIcon = AppIconData(
  'M2 9.3a15 15 0 0 1 20 0M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0M12 20h.01',
);
const _wifiOffIcon = AppIconData(
  'M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5-2.7M19 12.9a10 10 0 0 0-3-2.1M2 9.3a15 15 0 0 1 4.4-2.6M22 9.3A15 15 0 0 0 11 5.1M12 20h.01',
);

/// Tarmoq holati xabari (V2Online): ekran tepasida suzuvchi toast —
/// internet qaytganda yashil "Internet qayta ulandi", uzilganda qizil
/// "Internet aloqasi yo'q". Bir necha soniyadan keyin o'zi yashirinadi
/// (sahifa sarlavhasini doimiy yopib turmasligi uchun); asosiy sahifa oflayn
/// holatni o'zi ko'rsatadi ([online] orqali).
///
/// Ilova darajasida bitta nusxa (`MaterialApp.builder` Stack'i) — barcha
/// sahifalar ustida. [suppressed] (splash) — xabar ko'rsatilmaydi, lekin
/// holat ([online]) baribir kuzatiladi.
class ConnectivityStatusBar extends StatefulWidget {
  const ConnectivityStatusBar({super.key, this.suppressed = false});

  final bool suppressed;

  /// Joriy holat (true — onlayn). v2 home oflayn ko'rinishini shundan oladi.
  static final ValueNotifier<bool> online = ValueNotifier<bool>(true);

  @override
  State<ConnectivityStatusBar> createState() => _ConnectivityStatusBarState();
}

class _ConnectivityStatusBarState extends State<ConnectivityStatusBar>
    with SingleTickerProviderStateMixin {
  StreamSubscription<List<ConnectivityResult>>? _subscription;
  Timer? _hideTimer;
  bool _isOnline = true;
  bool _visible = false;
  bool _initialized = false;

  /// "pop" kirish animatsiyasi (.5s, cubic-bezier(.2,.9,.3,1.2)).
  late final AnimationController _pop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 500),
  );

  static const Curve _popCurve = Cubic(.2, .9, .3, 1.2);

  @override
  void initState() {
    super.initState();
    _initConnectivity();
  }

  @override
  void didUpdateWidget(covariant ConnectivityStatusBar old) {
    super.didUpdateWidget(old);
    // Splash'da ko'rsatilmagan xabar keyin (eskirgan holda) chiqib qolmasin.
    if (widget.suppressed && _visible) {
      _hideTimer?.cancel();
      _visible = false;
    }
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _hideTimer?.cancel();
    _pop.dispose();
    super.dispose();
  }

  Future<void> _initConnectivity() async {
    // iOS'da birinchi `checkConnectivity` soxta `none` berishi mumkin —
    // NetworkInfo qisqa qayta urinish bilan tekshiradi.
    final online = await sl<NetworkInfo>().isConnected;
    if (!mounted) return;
    _apply(online, initial: true);
    _subscription = Connectivity().onConnectivityChanged.listen((
      results,
    ) async {
      var online = !_isOffline(results);
      // Uzilish xabarini tasdiqlaymiz — vaqtinchalik `none` toast chiqarmasin.
      if (!online) online = await sl<NetworkInfo>().isConnected;
      if (mounted) _apply(online);
    });
  }

  bool _isOffline(List<ConnectivityResult> results) =>
      results.isEmpty || results.every((r) => r == ConnectivityResult.none);

  void _apply(bool online, {bool initial = false}) {
    ConnectivityStatusBar.online.value = online;
    if (initial) {
      _isOnline = online;
      _initialized = true;
      if (!online) _show();
      return;
    }
    if (_initialized && online == _isOnline) return;
    _isOnline = online;
    _initialized = true;
    _show();
  }

  void _show() {
    if (widget.suppressed) return;
    _hideTimer?.cancel();
    setState(() => _visible = true);
    _pop.forward(from: 0);
    _hideTimer = Timer(Duration(seconds: _isOnline ? 3 : 4), () {
      if (mounted) setState(() => _visible = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Dizayn: top 52 = status bar (47) + 5.
    final top = MediaQuery.paddingOf(context).top + 5;
    final bg = _isOnline ? c.successStrong : c.errorStrong;
    final fg = c.bg;
    final title = _isOnline
        ? LocaleKeys.v2home_online_title.tr()
        : LocaleKeys.v2home_offline_title.tr();

    TextStyle style(double size, double lh, FontWeight w, Color color) =>
        TextStyle(
          fontFamily: 'Inter',
          fontSize: size,
          height: lh / size,
          fontWeight: w,
          color: color,
          leadingDistribution: TextLeadingDistribution.even,
        );

    return Positioned(
      left: 16,
      right: 16,
      top: top,
      // Ilova darajasida Scaffold/Material yo'q — matn uslubi (standart
      // "xato" chizig'i) Material'dan olinsin.
      child: Material(
        type: MaterialType.transparency,
        child: IgnorePointer(
          ignoring: !_visible,
          child: AnimatedOpacity(
            opacity: _visible ? 1 : 0,
            duration: AppMotion.base,
            child: AnimatedBuilder(
              animation: _pop,
              builder: (context, child) {
                final v = _pop.value;
                return Opacity(
                  opacity: (v / .7).clamp(0.0, 1.0),
                  child: Transform.scale(
                    scale: .7 + .3 * _popCurve.transform(v),
                    child: child,
                  ),
                );
              },
              child: Semantics(
                liveRegion: true,
                container: true,
                child: GestureDetector(
                  onTap: () => setState(() => _visible = false),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 56),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: bg,
                      borderRadius: BorderRadius.circular(AppRadius.lg),
                      boxShadow: AppShadows.float(c.isDark),
                    ),
                    child: Row(
                      children: [
                        AppIcon(
                          _isOnline ? _wifiIcon : _wifiOffIcon,
                          size: 22,
                          strokeWidth: 2.2,
                          color: fg,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                title,
                                style: style(15, 20, FontWeight.w700, fg),
                              ),
                              if (!_isOnline)
                                Text(
                                  LocaleKeys.v2home_offline_sub.tr(),
                                  style: style(
                                    13,
                                    18,
                                    FontWeight.w400,
                                    fg.withValues(alpha: .85),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
