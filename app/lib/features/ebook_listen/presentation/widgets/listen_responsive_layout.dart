import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/utils/responsive.dart';
import '../../../market/presentation/widgets/v2/book_v2_sections.dart'
    show BookBackdrop;
import 'listen_book_cover.dart';

/// Tinglash sahifasi maketi (V2Player → Player.dc.html).
///
/// - **Portret**: tepada `tint` band (ekran tepasidan muqova pastidan 18px
///   yuqorigacha), header (44), muqova (216x324 gacha — joy yetmasa
///   kichrayadi), nom/muallif/bob, ijro chizig'i, boshqaruv; pastki qator
///   ekran pastiga qotirilgan (dizayndagi `margin-top: auto`).
/// - **Gorizontal**: chapda tint panelda muqova, o'ngda header va boshqaruv
///   (balandlik yetmasa scroll).
/// - Juda past ekran / juda katta shrift: hammasi bitta scroll'da.
class ListenResponsiveLayout extends StatelessWidget {
  const ListenResponsiveLayout({
    super.key,
    required this.topBar,
    required this.coverImagePath,
    required this.info,
    required this.progressBar,
    required this.controls,
    required this.bottomBar,
  });

  final Widget topBar;
  final String coverImagePath;
  final Widget info;
  final Widget progressBar;
  final Widget controls;
  final Widget bottomBar;

  /// Planshetda pastki qism (nom, chiziq, boshqaruv) shu kenglikda.
  static const double columnMaxWidth = 560;

  static const double _header = 44;

  /// Header bilan muqova orasi.
  static const double _coverGap = 18;
  static const double _bottomRow = 48;

  /// Boshqaruv bilan pastki qator orasidagi eng kichik masofa.
  static const double _minGap = 16;
  static const double _minCover = 96;
  static const double _scrollCover = 150;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final landscape = constraints.maxWidth > constraints.maxHeight;
        return landscape
            ? _landscape(context, constraints)
            : _portrait(context, constraints);
      },
    );
  }

  double _top(BuildContext context) =>
      math.max(MediaQuery.viewPaddingOf(context).top + 4, 12.0);

  double _bottom(BuildContext context) =>
      math.max(28.0, MediaQuery.viewPaddingOf(context).bottom + 8);

  Widget _column(Widget child) =>
      ResponsiveCenter(maxWidth: columnMaxWidth, child: child);

  /// Band + header + muqova. Band — muqovaning xiralashtirilgan nusxasi
  /// (kitob rangi oq va qora fonda ham seziladi), pastga qarab sahifa
  /// foniga silliq o'tadi. [extra] — ortiqcha balandlik: yarmi muqova
  /// tepasiga, qolgani muqova ostiga beriladi.
  Widget _hero(
    BuildContext context,
    double top,
    double coverH, {
    double extra = 0,
  }) {
    final half = (extra / 2).floorToDouble();
    final coverTop = top + _header + _coverGap + half;
    final bandH = math.max(460.0, coverTop + coverH);
    return SizedBox(
      height: coverTop + coverH + (extra - half),
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned(
            left: 0,
            right: 0,
            top: 0,
            height: bandH,
            child: _CoverBackdrop(coverImagePath: coverImagePath),
          ),
          Positioned(left: 0, right: 0, top: top, child: topBar),
          Positioned(
            left: 0,
            right: 0,
            top: coverTop,
            child: Center(
              child: ListenCoverArt(
                coverImagePath: coverImagePath,
                height: coverH,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Nom, chiziq, boshqaruv. [compact] — gorizontal rejim (balandlik kam).
  List<Widget> _details({bool compact = false}) => [
    SizedBox(height: compact ? 8 : 20),
    _column(info),
    SizedBox(height: compact ? 12 : 20),
    _column(progressBar),
    SizedBox(height: compact ? 8 : 10),
    _column(controls),
  ];

  Widget _portrait(BuildContext context, BoxConstraints constraints) {
    final top = _top(context);
    final bottom = _bottom(context);
    final maxCover = context.isTablet ? 420.0 : ListenCoverArt.designHeight;

    // Muqovadan boshqa hamma narsaning YUQORI bahosi (nom 2 qator) —
    // muqovaga kamida [_minCover] qolmasa, scroll maketiga o'tamiz.
    final ts = MediaQuery.textScalerOf(context).scale(1);
    final fixed =
        top +
        _header +
        _coverGap +
        20 +
        (28 * 2 + 4 + 20 + 10 + 24) * ts +
        20 +
        (30 + 18 * ts) +
        10 +
        76 +
        _minGap +
        _bottomRow +
        bottom;
    if (constraints.maxHeight - fixed < _minCover) {
      return SingleChildScrollView(
        child: Column(
          children: [
            _hero(context, top, _scrollCover),
            ..._details(),
            const SizedBox(height: 24),
            _column(bottomBar),
            SizedBox(height: bottom),
          ],
        ),
      );
    }

    return Stack(
      children: [
        Positioned.fill(
          bottom: bottom + _bottomRow + _minGap,
          child: Column(
            children: [
              Flexible(
                child: LayoutBuilder(
                  builder: (context, c) {
                    final room = c.maxHeight - top - _header - _coverGap;
                    final coverH = room.clamp(0.0, maxCover).toDouble();
                    // Ortiqcha joy faqat pastki qator oldiga to'planmasin:
                    // 60% muqova atrofiga, qolgani pastga (Flexible bo'shi).
                    final extra = (math.max(0.0, room - coverH) * .6).floorToDouble();
                    return _hero(context, top, coverH, extra: extra);
                  },
                ),
              ),
              ..._details(),
            ],
          ),
        ),
        Positioned(
          left: 0,
          right: 0,
          bottom: bottom,
          child: _column(bottomBar),
        ),
      ],
    );
  }

  Widget _landscape(BuildContext context, BoxConstraints constraints) {
    final pad = MediaQuery.viewPaddingOf(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          flex: 5,
          child: Stack(
            fit: StackFit.expand,
            children: [
              _CoverBackdrop(coverImagePath: coverImagePath, fade: false),
              Padding(
              padding: EdgeInsets.fromLTRB(
                pad.left + 16,
                pad.top + 16,
                16,
                pad.bottom + 16,
              ),
              child: LayoutBuilder(
                builder: (context, box) {
                  final h = math.min(
                    ListenCoverArt.designHeight,
                    math.min(
                      box.maxHeight,
                      box.maxWidth / ListenCoverArt.aspect,
                    ),
                  );
                  return Center(
                    child: ListenCoverArt(
                      coverImagePath: coverImagePath,
                      height: math.max(0.0, h),
                    ),
                  );
                },
              ),
            ),
            ],
          ),
        ),
        Expanded(
          flex: 6,
          child: Padding(
            padding: EdgeInsets.only(right: pad.right),
            child: Column(
              children: [
                SizedBox(height: _top(context)),
                topBar,
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, box) => SingleChildScrollView(
                      child: ConstrainedBox(
                        constraints: BoxConstraints(minHeight: box.maxHeight),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            ..._details(compact: true),
                            const SizedBox(height: 12),
                            bottomBar,
                            SizedBox(height: math.max(8.0, pad.bottom)),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Pleyer foni — kitob sahifasidagi bilan bir xil ([BookBackdrop]:
/// xira muqova 45%, pastga qarab sahifa foniga o'tadi). Mahalliy (asset)
/// muqovada — oddiy `tint`.
class _CoverBackdrop extends StatelessWidget {
  const _CoverBackdrop({required this.coverImagePath, this.fade = true});

  final String coverImagePath;
  final bool fade;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ColoredBox(
      color: fade ? Colors.transparent : c.tint,
      child: LayoutBuilder(
        builder: (context, box) => BookBackdrop(
          coverUrl: coverImagePath,
          height: box.maxHeight,
          opacity: .65,
        ),
      ),
    );
  }
}
