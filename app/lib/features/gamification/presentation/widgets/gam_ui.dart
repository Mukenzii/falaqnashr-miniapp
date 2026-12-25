import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart' hide TextDirection;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/widgets/connectivity_status_bar.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../profile/presentation/bloc/profile_bloc.dart';
import '../../../profile/presentation/bloc/profile_state.dart';
import '../../../profile/domain/profile_frames.dart';
import '../../../profile/presentation/widgets/framed_avatar.dart';
import '../../../profile/presentation/profile_avatar.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';

// ─────────────────────────────── Asosiy yordamchilar ──────────────────────

/// Maskot rasmlari (dizayn: e9f37d84… — to'liq bo'y, 6f092348… — avatar).
class GamAssets {
  GamAssets._();

  static const mascotFull = 'assets/images/v2/mascot_full.png';
  static const mascotAvatar = 'assets/images/v2/mascot_avatar.png';
  static const appLogo = 'assets/images/v2/app_logo.png';
  static const meAvatar = 'assets/images/v2/avatar_olmaxon.png';

  /// [mascotFull] asl kengligi (596×700).
  static const int mascotFullWidth = 596;

  /// [mascotAvatar] asl kengligi (320×320).
  static const int mascotAvatarWidth = 320;
}

/// Rasmni ekrandagi o'lchamiga yaqin decode qilish uchun `cacheWidth`:
/// mantiqiy kenglik × DPR, asl kenglikdan oshmaydi (kattalashtirilmaydi).
/// Ko'rinish o'zgarmaydi — faqat xotira va decode vaqti tejaladi.
int gamCacheWidth(BuildContext context, double logicalWidth, int sourceWidth) {
  final px = (logicalWidth * MediaQuery.devicePixelRatioOf(context)).ceil();
  return px < sourceWidth ? px : sourceWidth;
}

/// Dizayn kadrlari ~44px status zonasini o'z ichiga oladi: `52px` → status
/// bar + 8.
double gamTop(BuildContext context, double designTop) =>
    MediaQuery.paddingOf(context).top + math.max(0, designTop - 44);

/// Pastdan masofa — home-indikatorga tegmaydi.
double gamBottom(BuildContext context, double designBottom) =>
    math.max(designBottom, MediaQuery.viewPaddingOf(context).bottom + 8);

/// Dizayndagi matn: px o'lcham / qator balandligi / og'irlik. CSS kabi
/// yarim-oraliq tekis taqsimlanadi.
TextStyle gs(
  double size, {
  double? lh,
  FontWeight w = FontWeight.w400,
  Color? c,
  double? ls,
}) => TextStyle(
  fontFamily: 'Inter',
  fontSize: size,
  height: lh == null ? null : lh / size,
  fontWeight: w,
  color: c,
  letterSpacing: ls,
  leadingDistribution: TextLeadingDistribution.even,
);

/// "11px · 700 · .05em" overline.
TextStyle gsOver(Color c, {double ls = .55}) =>
    gs(11, lh: 14, w: FontWeight.w700, c: c, ls: ls);

String gamLang(BuildContext context) => apiLangFromLocale(context.locale);

extension GamText on LocalizedText {
  String of(BuildContext context) => localize(gamLang(context));
}

/// 162 → "2 soat 42 daq".
String gamDuration(int minutes) {
  final h = minutes ~/ 60;
  final m = minutes % 60;
  if (h == 0) {
    return LocaleKeys.v2gam_minutes_short.tr(namedArgs: {'n': '$m'});
  }
  if (m == 0) return LocaleKeys.v2gam_dur_h.tr(namedArgs: {'h': '$h'});
  return LocaleKeys.v2gam_dur_hm.tr(namedArgs: {'h': '$h', 'm': '$m'});
}

/// Hafta kuni qisqa nomi (Du, Se…).
String gamWeekday(DateTime d) => 'v2gam.weekday_${d.weekday}'.tr();

/// Oy bosh harfi (Y, F, M…).
String gamMonthInitial(DateTime d) => 'v2gam.month_${d.month}'.tr();

/// Joriy foydalanuvchi: ism (birinchi so'z) va avatar — ProfileBloc'dan.
@immutable
class GamMe {
  const GamMe({required this.firstName, required this.avatar, this.frame});

  final String? firstName;
  final ImageProvider avatar;

  /// Tanlangan profil ramkasi (reytingdagi o'z avatarim atrofida).
  final ProfileFrame? frame;

  static GamMe of(BuildContext context, {bool listen = true}) {
    ProfileState? s;
    try {
      s = listen
          ? context.watch<ProfileBloc>().state
          : context.read<ProfileBloc>().state;
    } catch (_) {
      s = null;
    }
    final full = s?.user?.fullName.trim() ?? '';
    return GamMe(
      firstName: full.isEmpty ? null : full.split(RegExp(r'\s+')).first,
      avatar: s != null
          ? resolveAvatarImage(s)
          : const AssetImage(GamAssets.meAvatar),
      frame: s == null ? null : resolveProfileFrame(s),
    );
  }

  /// Bayram matnlari uchun: ism yoki "kitobxon".
  String get greetingName => firstName ?? LocaleKeys.v2gam_name_fallback.tr();
}

/// Matnni (va ixtiyoriy fayllarni) tizim "Ulashish" oynasi orqali yuborish.
Future<void> gamShare(
  BuildContext context,
  String text, {
  List<XFile>? files,
}) async {
  final box = context.findRenderObject() as RenderBox?;
  await SharePlus.instance.share(
    ShareParams(
      text: text.isEmpty ? null : text,
      files: files,
      sharePositionOrigin: box != null && box.hasSize
          ? box.localToGlobal(Offset.zero) & box.size
          : null,
    ),
  );
}

/// Taklif havolasini ulashadi (`POST /me/invites`).
///
/// Tez qayta bosish ikkinchi so'rov / ikkinchi "Ulashish" oynasini
/// ochmaydi.
Future<void> gamShareInvite(BuildContext context) async {
  if (_inviteSharing) return;
  _inviteSharing = true;
  try {
    final GamInvite invite;
    try {
      invite = await GamificationRepository.instance.createInvite();
    } catch (e) {
      if (context.mounted) gamShowError(context, e);
      return;
    }
    if (!context.mounted) return;
    await gamShare(context, invite.shareText.of(context));
  } catch (e) {
    debugPrint('[Gamification] invite share: $e');
  } finally {
    _inviteSharing = false;
  }
}

bool _inviteSharing = false;

/// Server amali xatosi — toast (server `message` i, bo'lmasa umumiy matn).
/// Ildiz navigator context'i bilan: sahifa yopilsa ham ko'rinadi.
void gamShowError(BuildContext context, Object error) {
  final message = error is ApiException && error.message.isNotEmpty
      ? error.message
      : LocaleKeys.errors_unexpected.tr();
  AppToast.showError(
    Navigator.of(context, rootNavigator: true).context,
    message: message,
  );
}

/// Status bar ikonkalari: yorug' fonda — qora, to'q fonda — oq.
class GamStatusBar extends StatelessWidget {
  const GamStatusBar({super.key, required this.child, this.lightIcons});

  final Widget child;

  /// `null` — mavzuga qarab.
  final bool? lightIcons;

  @override
  Widget build(BuildContext context) {
    final light = lightIcons ?? context.c.isDark;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: light ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: child,
    );
  }
}

// ─────────────────────────────── Yuklash ──────────────────────────────────

/// Repository'dan ma'lumot yuklaydi; [GamificationRepository.revision]
/// o'zgarsa yoki [reloadKey] almashsa — qayta yuklaydi. Qayta yuklash
/// paytida oldingi ma'lumot ko'rinib turadi.
class GamFuture<T> extends StatefulWidget {
  const GamFuture({
    super.key,
    required this.load,
    required this.builder,
    this.placeholderHeight = 120,
    this.reloadKey,
    this.frame,
    this.placeholder,
  });

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data) builder;
  final double placeholderHeight;
  final Object? reloadKey;

  /// Yuklanish / xato holatini o'raydi (ma'lumot yo'q paytda ham sarlavha va
  /// "Orqaga"/"Yopish" tugmasi ko'rinsin — butun sahifani o'raydigan
  /// [GamFuture] lar uchun).
  final Widget Function(BuildContext context, Widget child)? frame;

  /// Yuklanish skeleti (yakuniy ko'rinish o'lchamida — "sakrash" bo'lmasin).
  /// Berilmasa — [placeholderHeight] balandlikdagi kulrang blok.
  final WidgetBuilder? placeholder;

  @override
  State<GamFuture<T>> createState() => _GamFutureState<T>();
}

class _GamFutureState<T> extends State<GamFuture<T>> {
  late Future<T> _future;

  /// Ko'rinmay turganda (boshqa tab / ustida sahifa — `TickerMode` o'chiq)
  /// [GamificationRepository.revision] o'zgardi: so'rov hozir emas, ekran
  /// qayta ko'ringanda yuboriladi. Aks holda har sessiya yakunida yopiq
  /// "Yutuqlar" tabi ham 4–5 ta so'rov yuborardi.
  bool _stale = false;
  bool _visible = true;

  /// Vaqtinchalik tarmoq xatosida (sovuq start, zaif signal) darhol "Yuklab
  /// bo'lmadi" ko'rsatmay, bir marta jimgina qayta uriniladi.
  Future<T> _load() async {
    _failed = false;
    try {
      return await widget.load();
    } catch (e) {
      if (e is GamAuthRequired) rethrow; // mehmon — qayta urinish ma'nosiz
      // Oflayn — kutib qayta urinish befoyda; internet qaytganda
      // [_onConnectivity] o'zi yuklaydi.
      if (!ConnectivityStatusBar.online.value) {
        _failed = true;
        rethrow;
      }
      await Future<void>.delayed(const Duration(milliseconds: 1500));
      try {
        return await widget.load();
      } catch (_) {
        _failed = true;
        rethrow;
      }
    }
  }

  /// Oxirgi yuklash xato bilan tugadi (internet qaytganda qayta yuklash uchun).
  bool _failed = false;

  void _onConnectivity() {
    if (ConnectivityStatusBar.online.value && _failed && _visible) _reload();
  }

  @override
  void initState() {
    super.initState();
    _future = _load();
    GamificationRepository.instance.revision.addListener(_onRevision);
    ConnectivityStatusBar.online.addListener(_onConnectivity);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _visible = TickerMode.valuesOf(context).enabled;
    if (_visible && _stale) {
      _stale = false;
      _future = _load();
    }
  }

  @override
  void didUpdateWidget(GamFuture<T> old) {
    super.didUpdateWidget(old);
    if (old.reloadKey != widget.reloadKey) _future = _load();
  }

  @override
  void dispose() {
    GamificationRepository.instance.revision.removeListener(_onRevision);
    ConnectivityStatusBar.online.removeListener(_onConnectivity);
    super.dispose();
  }

  void _onRevision() {
    if (!mounted) return;
    if (!_visible) {
      _stale = true;
      return;
    }
    _reload();
  }

  void _reload() {
    if (mounted) setState(() => _future = _load());
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
    future: _future,
    builder: (context, snap) {
      if (snap.hasData ||
          (snap.connectionState == ConnectionState.done && !snap.hasError)) {
        return widget.builder(context, snap.data as T);
      }
      final frame = widget.frame;
      if (snap.hasError) {
        // Mehmon — xato emas, kirish taklifi (so'rov yuborilmagan).
        final box = snap.error is GamAuthRequired
            ? const GamSignInPrompt()
            : GamErrorBox(onRetry: _reload);
        return frame == null ? box : frame(context, box);
      }
      final placeholder =
          widget.placeholder?.call(context) ??
          GamSkeletonBox(height: widget.placeholderHeight);
      return frame == null ? placeholder : frame(context, placeholder);
    },
  );
}

/// Mehmon uchun bo'sh holat: maskot + "Yutuqlaringizni saqlash uchun
/// tizimga kiring" + "Kirish" (kirish sahifasi, `showGuestLoginSheet` dagi
/// bilan bir xil marshrut).
class GamSignInPrompt extends StatelessWidget {
  const GamSignInPrompt({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.fromLTRB(32, 24, 32, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Image.asset(
            GamAssets.mascotFull,
            width: 128,
            height: 150,
            cacheWidth: gamCacheWidth(context, 128, GamAssets.mascotFullWidth),
            fit: BoxFit.contain,
            excludeFromSemantics: true,
          ),
          const SizedBox(height: 16),
          Text(
            LocaleKeys.v2gam_guest_title.tr(),
            textAlign: TextAlign.center,
            style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
          ),
          const SizedBox(height: 8),
          Text(
            LocaleKeys.v2gam_guest_body.tr(),
            textAlign: TextAlign.center,
            style: gs(14, lh: 20, c: c.inkSoft),
          ),
          const SizedBox(height: 20),
          AppButton(
            label: LocaleKeys.v2gam_guest_login.tr(),
            onPressed: () => GoRouter.of(context).go(AppRoutes.signUp),
          ),
        ],
      ),
    );
  }
}

/// Yuklanish skeleti bloki (kulrang, yumaloq burchak).
class GamSkeletonBox extends StatelessWidget {
  const GamSkeletonBox({
    super.key,
    required this.height,
    this.margin = const EdgeInsets.symmetric(horizontal: 20),
    this.radius = AppRadius.xl,
  });

  final double height;
  final EdgeInsetsGeometry margin;
  final double radius;

  @override
  Widget build(BuildContext context) => Container(
    height: height,
    margin: margin,
    decoration: BoxDecoration(
      color: context.c.surfaceSunken,
      borderRadius: BorderRadius.circular(radius),
    ),
  );
}

class GamErrorBox extends StatelessWidget {
  const GamErrorBox({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Oflayn: "Yuklab bo'lmadi" + tugma o'rniga bitta sokin qator —
    // internet qaytganda [GamFuture] o'zi qayta yuklaydi.
    if (!ConnectivityStatusBar.online.value) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        child: Text(
          LocaleKeys.v2gam_offline_hint.tr(),
          textAlign: TextAlign.center,
          style: gs(14, lh: 20, c: c.inkMuted),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            LocaleKeys.v2gam_load_error.tr(),
            textAlign: TextAlign.center,
            style: gs(14, lh: 20, c: c.inkSoft),
          ),
          const SizedBox(height: 8),
          AppButton.ghost(
            label: LocaleKeys.v2gam_retry.tr(),
            onPressed: onRetry,
          ),
        ],
      ),
    );
  }
}

// ─────────────────────────────── Sarlavha ─────────────────────────────────

/// `44 | sarlavha | 44` sarlavha qatori (17/22 · 700).
class GamTopBar extends StatelessWidget {
  const GamTopBar({
    super.key,
    required this.title,
    this.leading,
    this.trailing,
    this.gap = 8,
    this.color,
  });

  final String title;
  final Widget? leading;
  final Widget? trailing;
  final double gap;
  final Color? color;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 44,
    child: Row(
      children: [
        SizedBox(width: 44, height: 44, child: leading),
        SizedBox(width: gap),
        Expanded(
          child: Text(
            title,
            textAlign: TextAlign.center,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: gs(
              17,
              lh: 22,
              w: FontWeight.w700,
              c: color ?? context.c.ink,
            ),
          ),
        ),
        SizedBox(width: gap),
        SizedBox(width: 44, height: 44, child: trailing),
      ],
    ),
  );
}

/// Orqaga tugmasi (44, ikonka 24).
class GamBackButton extends StatelessWidget {
  const GamBackButton({super.key, this.icon = AppIcons.back, this.onPressed});

  final AppIconData icon;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => AppIconButton(
    icon: icon,
    tooltip: LocaleKeys.v2gam_back.tr(),
    onPressed: onPressed ?? () => Navigator.of(context).maybePop(),
  );
}

// ─────────────────────────────── Tugmalar ─────────────────────────────────

/// Rangli pill tugma (oq fonli "Sovg'ani ochish", accent "Ochish"…).
class GamPillButton extends StatefulWidget {
  const GamPillButton({
    super.key,
    required this.label,
    required this.onPressed,
    required this.background,
    required this.foreground,
    this.icon,
    this.iconSize = 20,
    this.height = 52,
    this.fontSize = 16,
    this.fontWeight = FontWeight.w700,
    this.horizontalPadding = 20,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final Color background;
  final Color foreground;
  final AppIconData? icon;
  final double iconSize;
  final double height;
  final double fontSize;
  final FontWeight fontWeight;
  final double horizontalPadding;
  final bool expand;

  @override
  State<GamPillButton> createState() => _GamPillButtonState();
}

class _GamPillButtonState extends State<GamPillButton> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final w = widget;
    return Semantics(
      button: true,
      label: w.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _down = true),
        onTapUp: (_) => setState(() => _down = false),
        onTapCancel: () => setState(() => _down = false),
        onTap: w.onPressed,
        child: AnimatedOpacity(
          duration: AppMotion.fast,
          opacity: _down ? .8 : 1,
          child: Container(
            constraints: BoxConstraints(minHeight: w.height),
            width: w.expand ? double.infinity : null,
            padding: EdgeInsets.symmetric(horizontal: w.horizontalPadding),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: w.background,
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (w.icon != null) ...[
                  AppIcon(w.icon!, size: w.iconSize, color: w.foreground),
                  const SizedBox(width: 8),
                ],
                Flexible(
                  child: Text(
                    w.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: gs(
                      w.fontSize,
                      lh: 20,
                      w: w.fontWeight,
                      c: w.foreground,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Kichik pill: ikonka + matn (accentSoft "+20 yong'oq", "8 kun").
class GamChip extends StatelessWidget {
  const GamChip({
    super.key,
    required this.label,
    this.leading,
    this.minHeight = 36,
    this.padding = const EdgeInsets.symmetric(horizontal: 14),
    this.fontSize = 14,
    this.fontWeight = FontWeight.w700,
    this.gap = 6,
  });

  final String label;
  final Widget? leading;
  final double minHeight;
  final EdgeInsets padding;
  final double fontSize;
  final FontWeight fontWeight;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      constraints: BoxConstraints(minHeight: minHeight),
      padding: padding,
      decoration: BoxDecoration(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (leading != null) ...[leading!, SizedBox(width: gap)],
          Text(
            label,
            style: gs(fontSize, w: fontWeight, c: c.accentStrong),
          ),
        ],
      ),
    );
  }
}

/// 44x26 switch (GoalSheet "Eslatma").
class GamSwitch extends StatelessWidget {
  const GamSwitch({super.key, required this.value, required this.onChanged});

  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      toggled: value,
      child: GestureDetector(
        onTap: () => onChanged(!value),
        child: AnimatedContainer(
          duration: AppMotion.fast,
          width: 44,
          height: 26,
          padding: const EdgeInsets.all(2),
          alignment: value ? Alignment.centerRight : Alignment.centerLeft,
          decoration: BoxDecoration(
            color: value ? c.primaryStrong : c.divider,
            borderRadius: BorderRadius.circular(13),
          ),
          child: Container(
            width: 22,
            height: 22,
            decoration: const BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
              boxShadow: [
                BoxShadow(
                  color: Color(0x33000000),
                  blurRadius: 3,
                  offset: Offset(0, 1),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────── Tablar ───────────────────────────────────

/// Statistika segmenti: Hafta | Oy | Yil (32px, radius 12/9, 13/600).
/// Ustunlar teng — eng keng yozuvga qarab.
class GamSegmented extends StatelessWidget {
  const GamSegmented({
    super.key,
    required this.labels,
    required this.index,
    required this.onChanged,
  });

  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final style = gs(13, w: FontWeight.w600);
    final scaler = MediaQuery.textScalerOf(context);
    var maxW = 0.0;
    for (final l in labels) {
      final tp = TextPainter(
        text: TextSpan(text: l, style: style),
        textDirection: TextDirection.ltr,
        textScaler: scaler,
        maxLines: 1,
      )..layout();
      maxW = math.max(maxW, tp.width);
      tp.dispose();
    }
    final tabW = maxW.ceilToDouble() + 20;
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < labels.length; i++) ...[
            if (i > 0) const SizedBox(width: 2),
            Semantics(
              selected: i == index,
              button: true,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onChanged(i),
                child: AnimatedContainer(
                  // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                  duration: Duration.zero,
                  width: tabW,
                  height: 32,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i == index ? c.surfaceElevated : Colors.transparent,
                    borderRadius: BorderRadius.circular(9),
                    boxShadow: i == index ? AppShadows.card(c.isDark) : null,
                  ),
                  child: Text(
                    labels[i],
                    maxLines: 1,
                    style: style.copyWith(
                      color: i == index ? c.ink : c.inkSoft,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Ikki teng tab (Do'stlar | Global, Oylik | Yillik): 44px, radius 16/12.
class GamTabs extends StatelessWidget {
  const GamTabs({
    super.key,
    required this.labels,
    required this.index,
    required this.onChanged,
  });

  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++) ...[
            if (i > 0) const SizedBox(width: 4),
            Expanded(
              child: Semantics(
                selected: i == index,
                button: true,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onChanged(i),
                  child: AnimatedContainer(
                    // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                    duration: Duration.zero,
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: i == index ? c.surface : Colors.transparent,
                      borderRadius: BorderRadius.circular(12),
                      boxShadow: i == index ? AppShadows.card(c.isDark) : null,
                    ),
                    child: Text(
                      labels[i],
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: gs(
                        15,
                        w: FontWeight.w700,
                        c: i == index ? c.ink : c.inkSoft,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Davr chipi (36px: chip / chipOn).
class GamPeriodChip extends StatelessWidget {
  const GamPeriodChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? c.primaryStrong : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            height: 36,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            alignment: Alignment.center,
            child: Text(
              label,
              style: gs(
                14,
                w: FontWeight.w600,
                c: selected ? c.onPrimary : c.ink,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────── Nishon ───────────────────────────────────

/// Nishon doirasi: ochilgan — oltin/ko'k halqa, qulfli — surfaceSunken.
class BadgeMedal extends StatelessWidget {
  const BadgeMedal({
    super.key,
    required this.badge,
    this.size = 72,
    this.iconSize = 32,
  });

  final GamBadge badge;
  final double size;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final (bg, rim, fg) = !badge.unlocked
        ? (c.surfaceSunken, c.surfaceSunken, c.inkMuted)
        : badge.style == GamBadgeStyle.blue
        ? (c.primarySoft, c.primary, c.primary)
        : (c.accentSoft, c.gold, c.accent);
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bg,
        shape: BoxShape.circle,
        border: Border.all(color: rim, width: 3),
      ),
      child: BadgeGlyph(badge: badge, size: iconSize, color: fg),
    );
  }
}

/// Nishon ikonkasi: server SVG'si bo'lsa — u, aks holda mahalliy.
class BadgeGlyph extends StatelessWidget {
  const BadgeGlyph({
    super.key,
    required this.badge,
    required this.size,
    required this.color,
    this.medal = false,
    this.strokeWidth = 1.8,
  });

  final GamBadge badge;
  final double size;
  final Color color;

  /// V2Badge medali — oy/uchqun to'ldiriladi.
  final bool medal;
  final double strokeWidth;

  @override
  Widget build(BuildContext context) {
    final url = badge.iconUrl;
    if (url != null && url.startsWith('http')) {
      return SvgPicture.network(
        url,
        width: size,
        height: size,
        colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
      );
    }
    return AppIcon(
      medal ? GamIcons.badgeMedal(badge.icon) : GamIcons.badge(badge.icon),
      size: size,
      color: color,
      strokeWidth: strokeWidth,
    );
  }
}

/// Grid elementi: medal + nom (+ qulfli bo'lsa progress chizig'i).
class BadgeTile extends StatelessWidget {
  const BadgeTile({
    super.key,
    required this.badge,
    this.onTap,
    this.onLongPress,
    this.showRule = false,
  });

  final GamBadge badge;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;

  /// Barcha nishonlar ro'yxatida — shart matni ham.
  final bool showRule;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final name = badge.name.of(context);
    final label = badge.showsProgress
        ? '$name · ${badge.current}/${badge.target}'
        : name;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      onLongPress: onLongPress,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          BadgeMedal(badge: badge),
          const SizedBox(height: 6),
          Text(
            label,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: gs(
              13,
              lh: 17,
              w: FontWeight.w600,
              c: badge.unlocked ? c.ink : c.inkSoft,
            ),
          ),
          if (showRule) ...[
            const SizedBox(height: 2),
            Text(
              badge.description.of(context),
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: gs(12, lh: 16, c: c.inkSoft),
            ),
          ],
          if (badge.showsProgress) ...[
            const SizedBox(height: 6),
            SizedBox(
              width: 56,
              child: GamBar(
                value: badge.progress,
                height: 4,
                track: c.track,
                fill: c.primary,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Progress chizig'i (pill), qiymat o'zgarganda silliq to'ladi.
class GamBar extends StatelessWidget {
  const GamBar({
    super.key,
    required this.value,
    required this.track,
    required this.fill,
    this.height = 8,
  });

  final double value;
  final Color track;
  final Color fill;
  final double height;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: value.clamp(0.0, 1.0)),
    duration: AppMotion.slow,
    curve: Curves.easeOutCubic,
    builder: (context, v, _) => ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.pill),
      // To'liq kenglik: Stack o'lchami to'ldirilgan qismdan olinmasin (aks
      // holda fon ko'rinmaydi, 0 da bar butunlay yo'qoladi).
      child: SizedBox(
        height: height,
        width: double.infinity,
        child: Stack(
          children: [
            Positioned.fill(child: ColoredBox(color: track)),
            FractionallySizedBox(
              alignment: AlignmentDirectional.centerStart,
              widthFactor: v,
              heightFactor: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: fill,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

// ─────────────────────────────── Avatarlar ────────────────────────────────

/// Bosh harfli avatar. [neutral] — surfaceSunken/inkSoft (mini-reyting).
class InitialsAvatar extends StatelessWidget {
  const InitialsAvatar({
    super.key,
    required this.initials,
    this.size = 40,
    this.fontSize = 13,
    this.tone,
    this.seed = '',
    this.neutral = false,
    this.fontWeight = FontWeight.w800,
  });

  final String initials;
  final double size;
  final double fontSize;
  final String? tone;
  final String seed;
  final bool neutral;
  final FontWeight fontWeight;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    const tones = ['blue', 'accent', 'success', 'violet'];
    final t = tone ?? tones[seed.hashCode.abs() % tones.length];
    final (bg, fg) = neutral
        ? (c.surfaceSunken, c.inkSoft)
        : switch (t) {
            'accent' => (c.accentSoft, c.accentStrong),
            'success' => (c.successSoft, c.successStrong),
            'violet' =>
              c.isDark
                  ? (const Color(0xFF2A2140), const Color(0xFFC4B5FD))
                  : (const Color(0xFFF1ECFB), c.save),
            _ => (c.primarySoft, c.isDark ? c.primary : c.primaryStrong),
          };
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
      child: Text(
        initials,
        style: gs(fontSize, w: fontWeight, c: fg),
      ),
    );
  }
}

ImageProvider? gamImage(String? url) {
  if (url == null || url.isEmpty) return null;
  if (url.startsWith('http')) return CachedNetworkImageProvider(url);
  return AssetImage(url);
}

/// Reyting avatari: o'zim — profil rasmi; boshqalar — rasm yoki bosh harf.
class LbAvatar extends StatelessWidget {
  const LbAvatar({
    super.key,
    required this.entry,
    this.size = 40,
    this.initialsFontSize = 13,
  });

  final LbEntry entry;
  final double size;
  final double initialsFontSize;

  @override
  Widget build(BuildContext context) {
    final me = entry.isMe ? GamMe.of(context) : null;
    final image = me != null ? me.avatar : gamImage(entry.avatarUrl);
    if (image == null) {
      return InitialsAvatar(
        initials: entry.initials,
        size: size,
        fontSize: initialsFontSize,
        tone: entry.tone,
        seed: entry.userId,
      );
    }
    final circle = GamCircleImage(image: image, size: size);
    // O'z ramkam — boshqalarniki backend yuborgach qo'shiladi.
    final frame = me?.frame;
    if (frame == null) return circle;
    return FramedAvatar(size: size, frame: frame, child: circle);
  }
}

class GamCircleImage extends StatelessWidget {
  const GamCircleImage({super.key, required this.image, required this.size});

  final ImageProvider image;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: context.c.accentSoft,
      shape: BoxShape.circle,
      image: DecorationImage(image: image, fit: BoxFit.cover),
    ),
  );
}

// ─────────────────────────────── Animatsiyalar ────────────────────────────

const Curve _popCurve = Cubic(.2, .9, .3, 1.2);

/// `.pop` — scale .7 → 1.05 → 1, shaffoflik 0 → 1 (500ms).
class PopIn extends StatefulWidget {
  const PopIn({
    super.key,
    required this.child,
    this.delay = Duration.zero,
    this.duration = const Duration(milliseconds: 500),
    this.from = .7,
    this.alignment = Alignment.center,
  });

  final Widget child;
  final Duration delay;
  final Duration duration;
  final double from;
  final Alignment alignment;

  @override
  State<PopIn> createState() => _PopInState();
}

class _PopInState extends State<PopIn> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: widget.duration,
  );
  late final Animation<double> _scale = TweenSequence<double>([
    TweenSequenceItem(
      tween: Tween(
        begin: widget.from,
        end: 1.05,
      ).chain(CurveTween(curve: _popCurve)),
      weight: 70,
    ),
    TweenSequenceItem(
      tween: Tween(begin: 1.05, end: 1.0).chain(CurveTween(curve: _popCurve)),
      weight: 30,
    ),
  ]).animate(_c);
  late final Animation<double> _opacity = TweenSequence<double>([
    TweenSequenceItem(
      tween: Tween(begin: 0.0, end: 1.0).chain(CurveTween(curve: _popCurve)),
      weight: 70,
    ),
    TweenSequenceItem(tween: ConstantTween(1.0), weight: 30),
  ]).animate(_c);

  @override
  void initState() {
    super.initState();
    if (widget.delay == Duration.zero) {
      _c.forward();
    } else {
      Future.delayed(widget.delay, () {
        if (mounted) _c.forward();
      });
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _c,
    child: widget.child,
    builder: (context, child) => Opacity(
      opacity: _opacity.value.clamp(0.0, 1.0),
      child: Transform.scale(
        scale: _scale.value,
        alignment: widget.alignment,
        child: child,
      ),
    ),
  );
}

/// Konfetti bo'lagi. [x] — kenglik ulushi (0..1) yoki 390px kadrdagi px.
class ConfettiPiece {
  const ConfettiPiece({
    required this.x,
    required this.top,
    required this.color,
    required this.delay,
    this.width = 8,
    this.height = 12,
    this.path,
  });

  final double x;
  final double top;
  final Color color;

  /// Soniya.
  final double delay;
  final double width;
  final double height;

  /// Berilsa — shakl (yong'oq/uchqun), aks holda 2px radiusli to'rtburchak.
  final String? path;
}

/// LevelUp / LeaderWin konfettisi (`.fall`, 2.6s).
const List<ConfettiPiece> kRibbonConfetti = [
  ConfettiPiece(x: .06, top: 80, color: Color(0xFFF08C14), delay: 0),
  ConfettiPiece(x: .18, top: 30, color: Color(0xFFBACDF2), delay: .6),
  ConfettiPiece(x: .30, top: 120, color: Color(0xFFFBC539), delay: 1.1),
  ConfettiPiece(x: .48, top: 40, color: Color(0xFF97CCB5), delay: .3),
  ConfettiPiece(x: .62, top: 100, color: Color(0xFFF08C14), delay: 1.5),
  ConfettiPiece(x: .76, top: 20, color: Color(0xFFBACDF2), delay: .9),
  ConfettiPiece(x: .90, top: 90, color: Color(0xFFFBC539), delay: .2),
];

/// Tushayotgan konfetti: har bo'lak o'z kechikishidan keyin cheksiz
/// takrorlanadi (translateY [from] → [to], aylanish, shaffoflik).
class ConfettiRain extends StatefulWidget {
  const ConfettiRain({
    super.key,
    required this.pieces,
    this.period = const Duration(milliseconds: 2600),
    this.from = -30,
    this.to = 300,
    this.rotation = 220,
    this.pixelX = false,
  });

  final List<ConfettiPiece> pieces;
  final Duration period;
  final double from;
  final double to;

  /// Gradus.
  final double rotation;

  /// `true` — [ConfettiPiece.x] 390px kadrdagi piksel.
  final bool pixelX;

  @override
  State<ConfettiRain> createState() => _ConfettiRainState();
}

class _ConfettiRainState extends State<ConfettiRain>
    with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  Duration _elapsed = Duration.zero;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((d) => setState(() => _elapsed = d))..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    // Har kadrda qayta chiziladi — ota qatlamdan ajratamiz.
    child: RepaintBoundary(
      child: LayoutBuilder(
        builder: (context, cons) {
          final w = cons.maxWidth;
          final periodMs = widget.period.inMilliseconds;
          return Stack(
            clipBehavior: Clip.hardEdge,
            children: [
              for (final p in widget.pieces)
                () {
                  final local = _elapsed.inMilliseconds - (p.delay * 1000);
                  if (local < 0) return const SizedBox.shrink();
                  final t = (local % periodMs) / periodMs;
                  final e = Curves.easeIn.transform(t);
                  final y = widget.from + (widget.to - widget.from) * e;
                  final opacity = t < .15
                      ? Curves.easeIn.transform(t / .15)
                      : 1 - Curves.easeIn.transform((t - .15) / .85);
                  final left = widget.pixelX ? p.x * w / 390 : p.x * w;
                  return Positioned(
                    left: left,
                    top: p.top + y,
                    child: Opacity(
                      opacity: opacity.clamp(0.0, 1.0),
                      child: Transform.rotate(
                        angle: widget.rotation * e * math.pi / 180,
                        child: p.path == null
                            ? Container(
                                width: p.width,
                                height: p.height,
                                decoration: BoxDecoration(
                                  color: p.color,
                                  borderRadius: BorderRadius.circular(2),
                                ),
                              )
                            : GamShape(
                                path: p.path!,
                                color: p.color,
                                size: p.width,
                              ),
                      ),
                    ),
                  );
                }(),
            ],
          );
        },
      ),
    ),
  );
}

/// Gorizontal punktir chiziq (`border-top: 1.5px dashed`).
class GamDashedLine extends StatelessWidget {
  const GamDashedLine({
    super.key,
    required this.color,
    this.thickness = 1.5,
    this.dash = 4.5,
    this.gap = 4.5,
  });

  final Color color;
  final double thickness;
  final double dash;
  final double gap;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size(double.infinity, thickness),
    painter: _DashPainter(color, thickness, dash, gap),
  );
}

class _DashPainter extends CustomPainter {
  _DashPainter(this.color, this.thickness, this.dash, this.gap);

  final Color color;
  final double thickness;
  final double dash;
  final double gap;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    var x = 0.0;
    while (x < size.width) {
      canvas.drawRect(
        Rect.fromLTWH(x, 0, math.min(dash, size.width - x), thickness),
        paint,
      );
      x += dash + gap;
    }
  }

  @override
  bool shouldRepaint(_DashPainter old) =>
      old.color != color || old.thickness != thickness;
}
