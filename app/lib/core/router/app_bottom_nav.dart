import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart'; // v2 book

import '../../features/main/presentation/continue_target.dart';
import '../../features/market/presentation/widgets/v2/continue_sheet.dart'; // v2 book
import '../localization/locale_keys.g.dart';
import '../services/audio_player_service.dart';
import '../theme/app_palette.dart';
import '../theme/app_tokens.dart';
import '../ui/app_icon.dart';
import '../utils/responsive.dart';
import '../widgets/book_cover.dart';

/// Pastki navigatsiya geometriyasi (V2NavBar). Sahifalar kontent oxirini
/// shu balandlikcha bo'sh qoldiradi — [AppBottomNav.contentInset].
class AppBottomNavMetrics {
  const AppBottomNavMetrics._(this.bottom);

  /// Kapsulaning ekran pastidan masofasi.
  final double bottom;

  static AppBottomNavMetrics of(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context).bottom;
    return AppBottomNavMetrics._(inset > 0 ? inset + 4 : 20);
  }

  /// Kapsula balandligi: 6 + 56 + 6 padding + 2 chegara.
  static const double barHeight = 70;

  /// "Davom et" tugmasi kapsuladan shuncha tepaga chiqib turadi.
  static const double continueRise = 34;

  /// Kapsula ustida suzib turadigan element (masalan reytingdagi "Siz"
  /// kartasi) uchun pastdan masofa — "Davom et" doirasi uni yopmasin.
  double get floatingBottom => bottom + barHeight + continueRise + 8;

  /// Fon gradienti: kapsula + "Davom et" chiqib turgan qismi (yaxlit fon yo'q).
  double get fadeHeight => bottom + 100;

  /// Scroll kontent pastidan qoldiriladigan joy.
  double get contentInset => bottom + 84;
}

class AppNavTab {
  const AppNavTab({
    required this.branchIndex,
    required this.labelKey,
    required this.icon,
  });

  final int branchIndex;
  final String labelKey;
  final AppIconData icon;
}

/// Suzuvchi kapsula: 2 tab · markazda "Davom et" · 2 tab.
class AppBottomNav extends StatelessWidget {
  const AppBottomNav({
    super.key,
    required this.left,
    required this.right,
    required this.currentBranch,
    required this.onTap,
  });

  final List<AppNavTab> left;
  final List<AppNavTab> right;
  final int currentBranch;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final m = AppBottomNavMetrics.of(context);

    Widget tab(AppNavTab t) => Expanded(
      child: _NavItem(
        tab: t,
        active: t.branchIndex == currentBranch,
        onTap: () => onTap(t.branchIndex),
      ),
    );

    return SizedBox(
      height: m.fadeHeight,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // Kontent kapsula ostida yumshoq so'nadi (transparent → bg, 22px).
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [c.bg.withValues(alpha: 0), c.bg],
                    stops: const [0, .55],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            left: 12,
            right: 12,
            bottom: m.bottom,
            child: ResponsiveCenter(
              maxWidth: 560,
              child: Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: c.surface,
                  borderRadius: BorderRadius.circular(AppRadius.hero),
                  border: Border.all(color: c.outline),
                  boxShadow: AppShadows.float(c.isDark),
                ),
                child: left.length == right.length
                    ? Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          for (final t in left) ...[
                            tab(t),
                            const SizedBox(width: 2),
                          ],
                          // "Davom et" o'rni — tugmaning o'zi kapsuladan 34px
                          // tepaga chiqib turadi, shuning uchun alohida qatlamda.
                          const Expanded(child: SizedBox(height: 56)),
                          for (final t in right) ...[
                            const SizedBox(width: 2),
                            tab(t),
                          ],
                        ],
                      )
                    // Tablar soni teng bo'lmasa (masalan app-config "Yutuqlar"ni
                    // yashirgan) — ikki yon teng kenglikda, "Davom et" o'rni
                    // aynan markazda qoladi (tugma alohida qatlamda markazlangan).
                    : _unevenRow(tab),
              ),
            ),
          ),
          // Kapsula ichki pastidan (chegara 1 + padding 6) tekislanadi.
          Positioned(
            left: 0,
            right: 0,
            bottom: m.bottom + 7,
            child: const Center(child: _ContinueButton()),
          ),
        ],
      ),
    );
  }
}

extension on AppBottomNav {
  Widget _unevenRow(Widget Function(AppNavTab) tab) {
    final side = left.length > right.length ? left.length : right.length;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          flex: side,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (final t in left) ...[tab(t), const SizedBox(width: 2)],
            ],
          ),
        ),
        const Expanded(child: SizedBox(height: 56)),
        Expanded(
          flex: side,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (final t in right) ...[const SizedBox(width: 2), tab(t)],
            ],
          ),
        ),
      ],
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.tab,
    required this.active,
    required this.onTap,
  });

  final AppNavTab tab;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = active ? c.primary : c.inkSoft;
    final label = tab.labelKey.tr();
    return Semantics(
      selected: active,
      button: true,
      label: label,
      excludeSemantics: true,
      // Tanlov darhol almashadi: eski tab foni so'nib "yonib o'chmasin",
      // bosilganda ham hech qanday to'lqin/highlight yo'q.
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          decoration: BoxDecoration(
            color: active ? c.primarySoft : Colors.transparent,
            borderRadius: BorderRadius.circular(26),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AppIcon(tab.icon, color: fg, fillOpacity: active ? .18 : 0),
              const SizedBox(height: 2),
              // Uzun yorliq (RU/EN, katta tizim shrifti) "…" bilan
              // qirqilmaydi — kerak bo'lsa biroz kichrayadi.
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    label,
                    maxLines: 1,
                    style: TextStyle(
                      fontSize: 11,
                      height: 14 / 11,
                      fontWeight: active ? FontWeight.w700 : FontWeight.w600,
                      color: fg,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Markaziy "Davom et": 64px doira, progress halqa, muqova, format nishoni.
/// Mini-pleyer vazifasini ham bajaradi.
class _ContinueButton extends StatelessWidget {
  const _ContinueButton();

  @override
  Widget build(BuildContext context) {
    final audio = AudioPlayerService.instance;
    return AnimatedBuilder(
      animation: Listenable.merge([
        ContinueTargetService.instance.target,
        audio.isPlayingNotifier,
      ]),
      builder: (context, _) {
        final c = context.c;
        final t = ContinueTargetService.instance.target.value;
        final playing = audio.isPlayingNotifier.value;
        final label = LocaleKeys.nav_continue.tr();
        final a11y = t == null
            ? LocaleKeys.nav_continue_empty.tr()
            : LocaleKeys.nav_continue_a11y.tr(
                args: [
                  // Bob/sahifa noma'lum (masalan v1 yozgan eski progress) —
                  // "Kitob,  · 6%" kabi bo'sh bo'lak qolmasin.
                  '${[t.title, _where(t)].where((s) => s.isNotEmpty).join(', ')}'
                      ' · ${(t.percent * 100).round()}%',
                ],
              );

        return Semantics(
          button: true,
          label: a11y,
          excludeSemantics: true,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => handleContinueTap(context, t),
            // v2 book: ikki formatli kitobda bosib turish — format tanlash
            // oynasi (V2ContinueSheet).
            // Ikki formatli kitob — format tanlash oynasi. Bitta formatli
            // bo'lsa ham bosib turish "o'lik" bo'lmasin: odatdagidek ochiladi.
            onLongPress: t == null
                ? null
                : () {
                    HapticFeedback.mediumImpact();
                    if (t.isDual) {
                      showContinueSheet(context, t);
                    } else {
                      handleContinueTap(context, t);
                    }
                  },
            child: SizedBox(
              width: 72,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      color: c.surface,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(color: c.bg, spreadRadius: 4),
                        ...AppShadows.float(c.isDark),
                      ],
                    ),
                    child: Stack(
                      clipBehavior: Clip.none,
                      alignment: Alignment.center,
                      children: [
                        // r=28.5, stroke 3.5 → 64px ichida.
                        Positioned.fill(
                          child: Padding(
                            padding: const EdgeInsets.all(1.75),
                            child: CircularProgressIndicator(
                              value: t?.percent ?? 0,
                              strokeWidth: 3.5,
                              strokeCap: StrokeCap.round,
                              backgroundColor: c.track,
                              color: c.primary,
                            ),
                          ),
                        ),
                        if (t != null)
                          BookCover(
                            source: t.coverUrl ?? '',
                            width: 30,
                            height: 45,
                            radius: 4,
                          )
                        else
                          AppIcon(AppIcons.book, size: 26, color: c.primary),
                        if (t != null)
                          Positioned(
                            right: -3,
                            bottom: -3,
                            child: Container(
                              width: 26,
                              height: 26,
                              decoration: BoxDecoration(
                                color: c.primaryStrong,
                                shape: BoxShape.circle,
                                boxShadow: [
                                  BoxShadow(color: c.surface, spreadRadius: 3),
                                ],
                              ),
                              alignment: Alignment.center,
                              child: AppIcon(
                                t.format == ContinueFormat.ebook
                                    ? AppIcons.openBook
                                    : (playing
                                          ? AppIcons.pause
                                          : AppIcons.play),
                                size: 13,
                                strokeWidth: 2.2,
                                color: Colors.white,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 2),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11,
                        height: 14 / 11,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  static String _where(ContinueTarget t) {
    if (t.format == ContinueFormat.audio && t.chapter != null) {
      return LocaleKeys.v2library_chapter_n.tr(args: ['${t.chapter}']);
    }
    if (t.page != null && t.page! > 0) {
      return LocaleKeys.v2book_page_n.tr(args: ['${t.page}']);
    }
    return '';
  }
}

/// Oxirgi kitobni ochadi: audio → pleyer, e-kitob → reader. Kitob yo'q
/// bo'lsa — kutubxona. Qaytgach manba yangilanadi. ("Davom et" bilan bir xil
/// `extra` — isSaved/hasAudio ham uzatiladi.)
Future<void> openContinueTarget(BuildContext context, ContinueTarget? t) =>
    openContinueFormat(context, t, t?.format);
