import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../../core/localization/locale_keys.g.dart';
import '../../../../../core/router/app_routes.dart';
import '../../../../../core/services/audio_player_service.dart';
import '../../../../../core/theme/app_palette.dart';
import '../../../../../core/theme/app_tokens.dart';
import '../../../../../core/ui/app_button.dart';
import '../../../../../core/ui/app_icon.dart';
import '../../../../../core/ui/app_surfaces.dart';
import '../../../../../core/storage/auth_hive_service.dart';
import '../../../../../injection_container.dart';
import '../../../../catalog/data/models/book_model.dart';
import '../../../../catalog/domain/usecases/books_usecases.dart';
import '../../../../library/data/models/library_models.dart';
import '../../../../library/domain/usecases/library_usecases.dart';
import '../../../../main/presentation/continue_target.dart';
import '../../../domain/book_access_cache.dart';
import '../../v2_icons.dart';
import 'book_v2_atoms.dart';

/// "Doim oxirgi formatda ochilsin" — faqat qurilmada saqlanadi
/// (BACKEND_API §3.18). `true` (standart) — "Davom et" bosilganda oxirgi
/// format darhol ochiladi; `false` — ikki formatli kitobda shu oyna.
class ContinuePrefs {
  ContinuePrefs._();

  static const _key = 'v2_continue_always_last_format';
  static final ValueNotifier<bool> alwaysLastFormat = ValueNotifier(true);
  static bool _loaded = false;

  static Future<void> load() async {
    if (_loaded) return;
    _loaded = true;
    final p = await SharedPreferences.getInstance();
    alwaysLastFormat.value = p.getBool(_key) ?? true;
  }

  static Future<void> set(bool value) async {
    alwaysLastFormat.value = value;
    final p = await SharedPreferences.getInstance();
    await p.setBool(_key, value);
  }
}

/// "Davom et" tugmasi bosilganda (sozlamani hisobga oladi): ikki formatli
/// kitob va "Doim oxirgi formatda" o'chiq bo'lsa — oyna, aks holda oxirgi
/// format. Nav'dagi `onTap` shu funksiyaga ulanishi mumkin.
Future<void> handleContinueTap(BuildContext context, ContinueTarget? t) async {
  await ContinuePrefs.load();
  if (!context.mounted) return;
  if (t != null && t.isDual && !ContinuePrefs.alwaysLastFormat.value) {
    await showContinueSheet(context, t);
    return;
  }
  await openContinueFormat(context, t, t?.format);
}

/// Kitobni ko'rsatilgan formatda ochadi (audio → pleyer, e-kitob → reader).
Future<void> openContinueFormat(
  BuildContext context,
  ContinueTarget? t,
  ContinueFormat? format,
) async {
  final router = GoRouter.of(context);
  if (t == null || format == null) {
    router.go(AppRoutes.library);
    return;
  }
  final extra = <String, dynamic>{
    'bookId': t.bookId,
    'isPreview': false,
    'title': t.title,
    'author': t.author,
    'coverUrl': t.coverUrl,
    'isSaved': BookAccessCache.instance.isSaved(t.bookId),
  };
  // Kartalar/tugma tez-tez bosilganda sahifa ikki marta ochilmasin
  // (vaqtga bog'langan qulf — push future'i hech qachon tugamasa ham qotmaydi).
  final now = DateTime.now();
  final last = _lastOpenAt;
  if (last != null && now.difference(last) < const Duration(seconds: 1)) {
    return;
  }
  _lastOpenAt = now;
  if (format == ContinueFormat.audio) {
    await router.push(
      AppRoutes.ebookListen,
      extra: {...extra, 'hasEbook': t.hasEbook},
    );
  } else {
    await router.push(
      AppRoutes.ebookReader,
      extra: {...extra, 'hasAudio': t.hasAudio},
    );
  }
  await ContinueTargetService.instance.refresh();
}

DateTime? _lastOpenAt;

/// V2ContinueSheet — "Qanday davom etamiz?" (ikki formatli kitob).
Future<void> showContinueSheet(BuildContext context, ContinueTarget target) {
  final c = context.c;
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: c.surface,
    barrierColor: c.scrim,
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(
        top: Radius.circular(AppRadius.xl),
      ),
      side: BorderSide(color: c.outline),
    ),
    builder: (_) => _ContinueSheet(target: target),
  );
}

class _ContinueSheet extends StatefulWidget {
  const _ContinueSheet({required this.target});

  final ContinueTarget target;

  @override
  State<_ContinueSheet> createState() => _ContinueSheetState();
}

class _ContinueSheetState extends State<_ContinueSheet> {
  CatalogBookModel? _book;
  List<ProgressModel> _progress = const [];
  int? _lastChapter;

  ContinueTarget get t => widget.target;

  @override
  void initState() {
    super.initState();
    ContinuePrefs.load();
    _load();
  }

  Future<void> _load() async {
    final id = t.bookId;
    // `/library/continue` endi kitobni (to'liq `editions[]`) va ikkala format
    // progressini beradi (BACKEND_API §3.18) — qo'shimcha `GET /books/:id` va
    // `GET /progress` shart emas.
    if (t.hasServerDetail) {
      final chapter = await AudioPlayerService.instance.lastChapterIndexFor(id);
      if (!mounted) return;
      setState(() {
        _book = t.book;
        _progress = [?t.ebookProgress, ?t.audioProgress];
        // Server bobi (backend `order`) ustun: saqlangan soniya (`position`)
        // AYNAN shu bobga tegishli (boshqa qurilmada tinglangan bo'lishi
        // mumkin). Qurilmadagi bob — server bobni bilmasa.
        _lastChapter = t.audioProgress?.chapterIndex ?? chapter;
      });
      return;
    }
    final loggedIn = sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    final bookF = sl<GetBookUseCase>()(id);
    final progF = loggedIn ? sl<GetProgressUseCase>()(id) : null;
    final chapter = await AudioPlayerService.instance.lastChapterIndexFor(id);
    final book = await bookF;
    final prog = await progF;
    if (!mounted) return;
    setState(() {
      _lastChapter = chapter;
      book.fold((_) {}, (b) => _book = b);
      prog?.fold((_) {}, (list) => _progress = list);
    });
  }

  ProgressModel? _prog(String format) {
    for (final p in _progress) {
      if (p.format == format) return p;
    }
    return null;
  }

  /// Tinglash: "2-bob · 08:12".
  String _listenWhere() {
    final a = AudioPlayerService.instance;
    if (a.currentBookId == t.bookId && a.isBookActiveNotifier.value) {
      return LocaleKeys.v2book_chapter_at.tr(
        args: [
          '${a.currentChapterIndex + 1}',
          v2Clock(a.positionNotifier.value.inSeconds),
        ],
      );
    }
    final p = _prog('AUDIO');
    final ch = _lastChapter ?? (t.chapter == null ? null : t.chapter! - 1);
    if (p != null && p.position > 0) {
      if (ch == null) return v2Clock(p.position);
      return LocaleKeys.v2book_chapter_at.tr(
        args: ['${ch + 1}', v2Clock(p.position)],
      );
    }
    return LocaleKeys.v2book_cs_from_start.tr();
  }

  /// Tinglash: "5 soat 58 daqiqa qoldi" (umumiy davomiylikdan taxmin).
  String? _listenLeft() {
    final dur = _book?.audioEdition?.durationSeconds;
    if (dur == null || dur <= 0) return null;
    // Oxirgi format e-kitob bo'lsa ham audio progressi bor bo'lishi mumkin
    // — ilgari bu holatda "qoldi" umuman ko'rsatilmasdi.
    final double done = t.format == ContinueFormat.audio
        ? t.percent
        : ((_prog('AUDIO')?.percent ?? 0) / 100).clamp(0.0, 1.0);
    final left = (dur * (1 - done)).round();
    if (left <= 0) return null;
    return LocaleKeys.v2book_cs_left.tr(args: [v2DurationLong(left)]);
  }

  /// O'qish: "54-bet · 22%".
  String _readWhere() {
    final p = _prog('EBOOK');
    if (p != null && p.position > 0) {
      // Bosma bet (server) — kartadagi "259 / 507 bet" bilan bir xil;
      // `position` qurilma sahifasi (shrift/ekranga bog'liq).
      return LocaleKeys.v2book_cs_page_percent.tr(
        args: ['${p.printPage ?? p.position}', '${p.percent.round()}'],
      );
    }
    if (t.format == ContinueFormat.ebook && (t.page ?? 0) > 0) {
      return LocaleKeys.v2book_cs_page_percent.tr(
        args: ['${t.page}', '${(t.percent * 100).round()}'],
      );
    }
    return LocaleKeys.v2book_cs_from_start.tr();
  }

  /// O'qish: "Taxminan 3 soat qoldi" (bosma bet sonidan taxmin).
  String? _readLeft() {
    final minutes = v2ReadingMinutes(_book?.ebookEdition?.pageCount);
    if (minutes == null) return null;
    final p = _prog('EBOOK');
    final done = p != null
        ? p.percent / 100
        : (t.format == ContinueFormat.ebook ? t.percent : 0.0);
    final left = (minutes * (1 - done.clamp(0.0, 1.0))).round();
    if (left <= 0) return null;
    final label = left >= 60
        ? LocaleKeys.v2book_dur_long_h.tr(args: ['${(left / 60).round()}'])
        : LocaleKeys.v2book_dur_long_m.tr(args: ['${math.max(1, left)}']);
    return LocaleKeys.v2book_cs_read_left.tr(args: [label]);
  }

  Future<void> _open(ContinueFormat format) async {
    final router = GoRouter.of(context);
    Navigator.of(context).pop();
    // Sheet yopilgach root context bilan ochamiz.
    final ctx = router.routerDelegate.navigatorKey.currentContext;
    if (ctx == null) return;
    await openContinueFormat(ctx, t, format);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lastAudio = t.format == ContinueFormat.audio;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Center(child: SheetGrab()),
            const SizedBox(height: 14),
            Row(
              children: [
                V2Cover(url: t.coverUrl, width: 48, height: 72, radius: 8),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        LocaleKeys.v2book_cs_subtitle.tr(args: [t.title]),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Cap(c, size: 12),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        LocaleKeys.v2book_cs_title.tr(),
                        style: TextStyle(
                          fontSize: 19,
                          height: 24 / 19,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                ),
                AppIconButton(
                  icon: V2Icons.close,
                  iconSize: 22,
                  tooltip: LocaleKeys.v2book_close.tr(),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ],
            ),
            const SizedBox(height: 14),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _FormatCard(
                      icon: V2Icons.headphones,
                      title: LocaleKeys.v2book_listen.tr(),
                      where: _listenWhere(),
                      left: _listenLeft(),
                      last: lastAudio,
                      onTap: () => _open(ContinueFormat.audio),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _FormatCard(
                      icon: V2Icons.openBook,
                      title: LocaleKeys.v2book_read.tr(),
                      where: _readWhere(),
                      left: _readLeft(),
                      last: !lastAudio,
                      onTap: () => _open(ContinueFormat.ebook),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            ValueListenableBuilder<bool>(
              valueListenable: ContinuePrefs.alwaysLastFormat,
              builder: (context, on, _) => Semantics(
                toggled: on,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => ContinuePrefs.set(!on),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 52),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                LocaleKeys.v2book_cs_always_last.tr(),
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: c.ink,
                                ),
                              ),
                              Text(
                                LocaleKeys.v2book_cs_hold_hint.tr(),
                                style: v2Cap(c),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                        _V2Switch(value: on),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            V2PillButton(
              onPressed: () => _open(t.format),
              background: c.primaryStrong,
              pressedBackground: c.primaryPressed,
              foreground: c.onPrimary,
              icon: lastAudio ? V2Icons.play : V2Icons.openBook,
              iconSize: 18,
              label: lastAudio
                  ? LocaleKeys.v2book_listen_continue.tr()
                  : LocaleKeys.v2book_read_continue.tr(),
            ),
          ],
        ),
      ),
    );
  }
}

/// Format kartasi (`padding:14; r20; gap:6`). Oxirgi format — primarySoft +
/// `inset 0 0 0 2px primary` + "Oxirgi" belgisi.
class _FormatCard extends StatelessWidget {
  const _FormatCard({
    required this.icon,
    required this.title,
    required this.where,
    required this.last,
    required this.onTap,
    this.left,
  });

  final AppIconData icon;
  final String title;
  final String where;
  final String? left;
  final bool last;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final radius = BorderRadius.circular(20);
    return Semantics(
      button: true,
      child: Material(
        color: last ? c.primarySoft : c.surfaceSunken,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.all(14),
            foregroundDecoration: last
                ? BoxDecoration(
                    borderRadius: radius,
                    border: Border.all(color: c.primary, width: 2),
                  )
                : null,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: c.surface,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      alignment: Alignment.center,
                      child: AppIcon(icon, size: 24, color: c.primary),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 17,
                        height: 22 / 17,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      where,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        height: 18 / 13,
                        fontWeight: FontWeight.w600,
                        color: c.primary,
                      ),
                    ),
                    if (left != null) ...[
                      const SizedBox(height: 6),
                      Text(left!, style: v2Cap(c)),
                    ],
                  ],
                ),
                if (last)
                  Positioned(
                    right: -4,
                    top: -4,
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 22),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      decoration: BoxDecoration(
                        color: c.primaryStrong,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        LocaleKeys.v2book_cs_last.tr(),
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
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

/// 52x32 switch: o'chiq — track, yoqiq — primary; oq tugmacha 26.
class _V2Switch extends StatelessWidget {
  const _V2Switch({required this.value});

  final bool value;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return AnimatedContainer(
      duration: AppMotion.fast,
      width: 52,
      height: 32,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: value ? c.primary : c.track,
        borderRadius: BorderRadius.circular(999),
      ),
      child: AnimatedAlign(
        duration: AppMotion.fast,
        curve: Curves.easeOutCubic,
        alignment: value ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          width: 26,
          height: 26,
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
    );
  }
}
