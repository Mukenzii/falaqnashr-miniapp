import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// V2ReaderBars · tepa panel: orqaga, kitob nomi + joriy bob, qidirish,
/// xatcho'p (sahifa xatcho'pda bo'lsa to'ldirilgan).
class ReaderTopBar extends StatelessWidget {
  const ReaderTopBar({
    super.key,
    required this.palette,
    required this.title,
    required this.subtitle,
    required this.bookmarked,
    required this.onBack,
    this.onSearch,
    this.onBookmark,
  });

  final ReaderPalette palette;
  final String title;
  final String subtitle;
  final bool bookmarked;
  final VoidCallback onBack;
  final VoidCallback? onSearch;
  final VoidCallback? onBookmark;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    return Container(
      key: const ValueKey('reader_top_bar'),
      padding: EdgeInsets.fromLTRB(
        8 + ReaderInsets.left(context),
        ReaderInsets.top(context, 50),
        8 + ReaderInsets.right(context),
        8,
      ),
      decoration: BoxDecoration(
        color: p.bar,
        border: Border(bottom: BorderSide(color: p.line)),
      ),
      child: Row(
        children: [
          ReaderIconButton(
            icon: ReaderIcons.back,
            color: p.ink,
            tooltip: LocaleKeys.v2reader_back.tr(),
            onTap: onBack,
          ),
          const SizedBox(width: 2),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w700,
                    color: p.ink,
                  ),
                ),
                if (subtitle.isNotEmpty)
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 12,
                      height: 16 / 12,
                      color: p.soft,
                    ),
                  ),
              ],
            ),
          ),
          if (onSearch != null) ...[
            const SizedBox(width: 2),
            ReaderIconButton(
              icon: AppIcons.search,
              color: p.ink,
              iconSize: 22,
              tooltip: LocaleKeys.v2reader_search.tr(),
              onTap: onSearch,
            ),
          ],
          if (onBookmark != null) ...[
            const SizedBox(width: 2),
            ReaderIconButton(
              icon: bookmarked
                  ? ReaderIcons.bookmarkBar
                  : ReaderIcons.bookmarkBarOutline,
              color: p.primary,
              iconSize: 22,
              tooltip: LocaleKeys.v2reader_bookmark.tr(),
              onTap: onBookmark,
            ),
          ],
        ],
      ),
    );
  }
}

/// Pastki panel tugmasi (V2ReaderBars grid).
class ReaderBarAction {
  const ReaderBarAction({
    required this.icon,
    required this.label,
    required this.onTap,
    this.loading = false,
  });

  final AppIconData icon;
  final String label;
  final VoidCallback onTap;
  final bool loading;
}

/// V2ReaderBars · pastki panel: sahifa slayderi ("12 —●— 312") va
/// Mundarija · Iqtiboslar · Tinglash · Matn.
class ReaderBottomBar extends StatelessWidget {
  const ReaderBottomBar({
    super.key,
    required this.palette,
    required this.currentPage,
    required this.totalPages,
    required this.onScrub,
    required this.actions,
  });

  final ReaderPalette palette;
  final int currentPage;
  final int totalPages;

  /// Slayder qo'yib yuborilganda (1-based sahifa).
  final ValueChanged<int> onScrub;
  final List<ReaderBarAction> actions;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    // Dizayn: padding 14/20/28, qatorlar orasi 12. Slayderning bosish maydoni
    // kattaroq (8px yuqori/past) — shu sabab 14 → 6 va 12 → 4.
    return Container(
      key: const ValueKey('reader_bottom_bar'),
      padding: EdgeInsets.fromLTRB(
        20 + ReaderInsets.left(context),
        6,
        20 + ReaderInsets.right(context),
        ReaderInsets.bottom(context, 28),
      ),
      decoration: BoxDecoration(
        color: p.bar,
        border: Border(top: BorderSide(color: p.line)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ReaderPageScrubber(
            palette: p,
            currentPage: currentPage,
            totalPages: totalPages,
            onScrub: onScrub,
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              for (final a in actions)
                Expanded(
                  child: _BarButton(action: a, palette: p),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _BarButton extends StatelessWidget {
  const _BarButton({required this.action, required this.palette});

  final ReaderBarAction action;
  final ReaderPalette palette;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    return Semantics(
      button: true,
      label: action.label,
      excludeSemantics: true,
      child: ReaderTap(
        radius: 14,
        onTap: action.loading ? null : action.onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 52),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 22,
                height: 22,
                child: action.loading
                    ? Padding(
                        padding: const EdgeInsets.all(2),
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: p.ink,
                        ),
                      )
                    : AppIcon(action.icon, size: 22, color: p.ink),
              ),
              const SizedBox(height: 4),
              Text(
                action.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 11,
                  height: 14 / 11,
                  fontWeight: FontWeight.w600,
                  color: p.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "12 —●— 312": 4px yo'l, 18px tutqich (3px rBar halqa). Sudrab turganda
/// faqat raqam yangilanadi; sahifaga o'tish qo'yib yuborilganda bir marta.
class ReaderPageScrubber extends StatefulWidget {
  const ReaderPageScrubber({
    super.key,
    required this.palette,
    required this.currentPage,
    required this.totalPages,
    required this.onScrub,
  });

  final ReaderPalette palette;
  final int currentPage;
  final int totalPages;
  final ValueChanged<int> onScrub;

  @override
  State<ReaderPageScrubber> createState() => _ReaderPageScrubberState();
}

class _ReaderPageScrubberState extends State<ReaderPageScrubber> {
  int? _dragPage;

  int get _total => widget.totalPages < 1 ? 1 : widget.totalPages;

  double _fractionOf(int page) =>
      _total > 1 ? ((page - 1) / (_total - 1)).clamp(0.0, 1.0) : 1.0;

  int _pageAt(double dx, double width) {
    if (width <= 0) return widget.currentPage;
    final f = (dx / width).clamp(0.0, 1.0);
    return (f * (_total - 1)).round() + 1;
  }

  void _update(double dx, double width) {
    final page = _pageAt(dx, width);
    if (page != _dragPage) setState(() => _dragPage = page);
  }

  void _commit() {
    final page = _dragPage;
    setState(() => _dragPage = null);
    if (page != null && page != widget.currentPage) widget.onScrub(page);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.palette;
    final page = (_dragPage ?? widget.currentPage).clamp(1, _total);
    final label = TextStyle(
      fontFamily: 'Inter',
      fontSize: 12,
      height: 16 / 12,
      color: p.soft,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    final enabled = _total > 1;
    return Row(
      children: [
        Text('$page', style: label),
        const SizedBox(width: 12),
        Expanded(
          child: LayoutBuilder(
            builder: (context, c) {
              final w = c.maxWidth;
              final f = _fractionOf(page);
              return Semantics(
                slider: true,
                value: '$page / $_total',
                label: LocaleKeys.v2reader_page_slider.tr(),
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onHorizontalDragStart: enabled
                      ? (d) => _update(d.localPosition.dx, w)
                      : null,
                  onHorizontalDragUpdate: enabled
                      ? (d) => _update(d.localPosition.dx, w)
                      : null,
                  onHorizontalDragEnd: enabled ? (_) => _commit() : null,
                  onHorizontalDragCancel: enabled
                      ? () => setState(() => _dragPage = null)
                      : null,
                  onTapUp: enabled
                      ? (d) {
                          _update(d.localPosition.dx, w);
                          _commit();
                        }
                      : null,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: SizedBox(
                      height: 16,
                      child: Stack(
                        clipBehavior: Clip.none,
                        alignment: Alignment.centerLeft,
                        children: [
                          Positioned(
                            left: 0,
                            right: 0,
                            top: 6,
                            height: 4,
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: p.track,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                          Positioned(
                            left: 0,
                            top: 6,
                            height: 4,
                            width: w * f,
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: p.primary,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                          // 18px tutqich + 3px rBar halqa (dizaynda
                          // content-box: jami 24px).
                          Positioned(
                            left: w * f - 12,
                            top: -4,
                            width: 24,
                            height: 24,
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: p.primary,
                                shape: BoxShape.circle,
                                border: Border.all(color: p.bar, width: 3),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(width: 12),
        Text('$_total', style: label),
      ],
    );
  }
}
