import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../content/domain/content_service.dart';
import '../../../market/domain/book_access_cache.dart';
import '../../../ebook_listen/presentation/widgets/listen_format.dart';
import '../../../subscriptions/presentation/widgets/format_upsell_sheet.dart';
import '../../data/models/notification_model.dart';
import '../v2_icons.dart';
import '../widgets/v2_notif_kit.dart';

/// V2NotifDetail. [notification] bo'lsa — to'liq ko'rinish (refId bo'lsa
/// kitob kartasi, "Tinglash" / "Kitob sahifasi"). Eski chaqiruvlar uchun
/// [title]/[body]/[date] ham qabul qilinadi.
///
/// v2 maydonlari (`eyebrow`, `meta[]`, `actions[]`, `deepLink`, `sender`,
/// BACKEND_API.md §3.25) serverdan olinadi; eski yozuvlarda bo'lmasa —
/// eyebrow turdan/`subtype`dan, chiplar kitob nashrlaridan, sender
/// "Falaq Nashr". Kitobga bog'liq bo'lmagan turlarda (`ACHIEVEMENT`,
/// `SUBSCRIPTION_EXPIRY`, `SYSTEM`) tugmalar `actions[]`/`deepLink` dan.
class NotificationDetailPage extends StatefulWidget {
  const NotificationDetailPage({
    super.key,
    this.notification,
    this.title,
    this.body,
    this.date,
  });

  final NotificationModel? notification;
  final String? title;
  final String? body;
  final String? date;

  @override
  State<NotificationDetailPage> createState() => _NotificationDetailPageState();
}

class _NotificationDetailPageState extends State<NotificationDetailPage> {
  static const String _sender = 'Falaq Nashr';

  CatalogBookModel? _book;
  bool _bookLoading = false;
  bool _listenLoading = false;

  String? get _refId {
    final id = widget.notification?.refId;
    return id == null || id.isEmpty ? null : id;
  }

  @override
  void initState() {
    super.initState();
    final id = _refId;
    if (id != null) _loadBook(id);
  }

  Future<void> _loadBook(String id) async {
    setState(() => _bookLoading = true);
    final res = await sl<GetBookUseCase>()(id);
    if (!mounted) return;
    setState(() {
      _bookLoading = false;
      _book = res.fold((_) => null, (b) => b);
    });
  }

  String? _eyebrow(NotificationModel n, CatalogBookModel? book) {
    final fromServer = n.eyebrow;
    if (fromServer != null) return fromServer;
    return switch (n.type) {
      NotificationType.newBook =>
        n.subtype == 'NEW_AUDIO_EDITION' ||
                (book != null && book.hasAudio && !book.hasEbook)
            ? LocaleKeys.v2notif_eyebrow_new_audio.tr()
            : LocaleKeys.v2notif_eyebrow_new_book.tr(),
      NotificationType.reviewReply => LocaleKeys.v2notif_eyebrow_review.tr(),
      NotificationType.reminder => LocaleKeys.v2notif_eyebrow_reminder.tr(),
      NotificationType.promo => LocaleKeys.v2notif_eyebrow_promo.tr(),
      NotificationType.licenseExpiry => LocaleKeys.v2notif_eyebrow_license.tr(),
      NotificationType.achievement ||
      NotificationType.subscriptionExpiry ||
      NotificationType.system ||
      NotificationType.unknown => null,
    };
  }

  /// `falaq://…` havolasi ilovada ochiladimi (tugma ko'rsatish uchun).
  static bool _canOpen(String link) => _target(link) != null;

  /// `falaq://book/:id[/listen]`, `falaq://subscription`, `falaq://rewards`,
  /// `falaq://achievements` → ichki marshrut. Noma'lum → `null`.
  static ({String route, String? bookId, bool listen})? _target(String link) {
    final uri = Uri.tryParse(link);
    if (uri == null || uri.scheme != 'falaq') return null;
    final segs = [
      if (uri.host.isNotEmpty) uri.host,
      ...uri.pathSegments.where((e) => e.isNotEmpty),
    ];
    if (segs.isEmpty) return null;
    switch (segs.first) {
      case 'book':
        if (segs.length < 2) return null;
        return (
          route: AppRoutes.bookDetails,
          bookId: segs[1],
          listen: segs.length > 2 && segs[2] == 'listen',
        );
      case 'subscription':
        return (route: AppRoutes.subscription, bookId: null, listen: false);
      case 'payment-cards':
        return (route: AppRoutes.paymentCards, bookId: null, listen: false);
      case 'rewards':
        return (route: AppRoutes.gamRewards, bookId: null, listen: false);
      case 'achievements':
        return (route: AppRoutes.achievements, bookId: null, listen: false);
    }
    return null;
  }

  void _openLink(String link) {
    final t = _target(link);
    if (t == null) return;
    final book = _book;
    if (t.bookId != null) {
      if (t.listen && book != null && book.id == t.bookId && book.hasAudio) {
        _listen(book);
      } else {
        context.push(AppRoutes.bookDetails, extra: t.bookId);
      }
    } else if (t.route == AppRoutes.achievements) {
      context.go(t.route); // pastki menyu tabi
    } else {
      context.push(t.route);
    }
  }

  /// Aniq davomiylik ("6 soat 12 daq", "45 son") — pleyerdagi bilan bir xil;
  /// avval 1 daqiqadan kami "0 d" bo'lib chiqardi.
  String _duration(int seconds) => ListenFormat.exact(seconds);

  void _openBook() {
    final id = _refId;
    if (id != null) context.push(AppRoutes.bookDetails, extra: id);
  }

  /// Kitob sahifasidagi "Tinglash" bilan bir xil: kirish huquqi bo'lmasa —
  /// preview, bo'lsa — bob metadata'si oldindan yuklanadi.
  Future<void> _listen(CatalogBookModel book) async {
    if (_listenLoading) return;
    final lang = apiLangFromLocale(context.locale);
    final access = BookAccessCache.instance;
    if (!access.isResolved) await access.refresh();
    if (!mounted) return;
    final accessible =
        sl<ReviewModeService>().isPaymentHidden ||
        book.isFree ||
        access.isPurchased(book.id) ||
        (book.isSubscription && access.hasActiveSub);
    final extra = <String, dynamic>{
      'bookId': book.id,
      'isPreview': !accessible,
      'title': book.title.localize(lang),
      'author': book.authorNames(lang),
      'coverUrl': book.coverUrl,
      'isSaved': access.isSaved(book.id),
      'hasEbook': book.hasEbook,
    };
    if (!accessible) {
      context.push(AppRoutes.ebookListen, extra: extra);
      return;
    }
    setState(() => _listenLoading = true);
    final result = await sl<ContentService>().getFullContentResponse(
      book.id,
      format: ContentFormat.audio,
    );
    if (!mounted) return;
    setState(() => _listenLoading = false);
    result.fold(
      (failure) {
        if (isFormatNotCovered(failure)) {
          showFormatUpsellSheet(context, message: failure.message);
          return;
        }
        context.push(AppRoutes.ebookListen, extra: extra);
      },
      (content) {
        extra['preloadedContent'] = content;
        context.push(AppRoutes.ebookListen, extra: extra);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final n = widget.notification;
    final book = _book;
    final lang = apiLangFromLocale(context.locale);
    final side = context.pageHorizontalPadding(0);

    final title = n?.title ?? widget.title ?? '';
    final body = n?.body ?? widget.body ?? '';
    final meta = n != null
        ? LocaleKeys.v2notif_detail_meta.tr(
            namedArgs: {
              'when':
                  '${notifDayLabel(context, n.createdAt)}, ${notifTime(n.createdAt)}',
              'sender': n.sender ?? _sender,
            },
          )
        : widget.date;

    final serverMeta = n?.meta ?? const <String>[];
    final chips = <(AppIconData?, String)>[
      for (final m in serverMeta) (null, m),
      if (serverMeta.isEmpty && (book?.audioEdition?.durationSeconds ?? 0) > 0)
        (
          NotifIcons.headphones,
          _duration(book!.audioEdition!.durationSeconds!),
        ),
      if (serverMeta.isEmpty && (book?.ebookEdition?.pageCount ?? 0) > 0)
        (
          null,
          LocaleKeys.v2notif_pages.tr(
            args: ['${book!.ebookEdition!.pageCount}'],
          ),
        ),
    ];

    final showHero = _refId != null && (_bookLoading || book != null);
    // "Tinglash" asosiy tugma — faqat audio kitobda yoki havola aniq
    // tinglashga olib borsa. E-kitobi ham bor kitobda (masalan "o'qishni
    // davom ettiring" eslatmasi) — "Kitob sahifasi": u yerda "Davom et"
    // foydalanuvchi o'qiyotgan formatni ochadi.
    final listenLink = n?.deepLink?.contains('/listen') ?? false;
    final canListen =
        book != null && book.hasAudio && (!book.hasEbook || listenLink);
    // Kitobsiz bildirishnoma: tugmalar serverdagi `actions[]` (yoki bitta
    // `deepLink`) dan — faqat ilova ocha oladigan havolalar.
    final linkActions = _refId != null || n == null
        ? const <NotificationAction>[]
        : [
            ...n.actions.where((a) => _canOpen(a.deepLink)),
            if (n.actions.isEmpty &&
                n.deepLink != null &&
                _canOpen(n.deepLink!))
              NotificationAction(
                label: LocaleKeys.v2notif_open.tr(),
                deepLink: n.deepLink!,
              ),
          ];

    return NotifStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            NotifHeader(
              title: LocaleKeys.v2notif_detail_title.tr(),
              designTop: 54,
              bottom: 6,
              gap: 4,
              backIcon: NotifIcons.backBold,
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  side.left + 20,
                  8,
                  side.right + 20,
                  24,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (showHero) ...[
                      _Hero(
                        eyebrow: n == null ? null : _eyebrow(n, book),
                        bookTitle: book?.title.localize(lang),
                        coverUrl: book?.coverUrl ?? n?.imageUrl,
                      ),
                      const SizedBox(height: 18),
                    ],
                    if (meta != null && meta.isNotEmpty) ...[
                      Text(
                        meta,
                        style: TextStyle(
                          fontSize: 12,
                          height: 18 / 12,
                          color: c.inkSoft,
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 22,
                        height: 28 / 22,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    if (body.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      SelectableText(
                        body,
                        style: TextStyle(
                          fontSize: 16,
                          height: 24 / 16,
                          color: c.inkSoft,
                        ),
                      ),
                    ],
                    if (chips.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final (icon, label) in chips)
                            _Chip(icon: icon, label: label),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),
            if (_refId != null)
              Container(
                padding: EdgeInsets.fromLTRB(
                  20,
                  14,
                  20,
                  notifBottomInset(context, 30),
                ),
                decoration: BoxDecoration(
                  color: c.surface,
                  border: Border(top: BorderSide(color: c.outline)),
                  boxShadow: AppShadows.up(c.isDark),
                ),
                child: ResponsiveCenter(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (canListen) ...[
                        AppButton(
                          label: LocaleKeys.v2notif_listen.tr(),
                          icon: NotifIcons.play,
                          loading: _listenLoading,
                          onPressed: () => _listen(book),
                        ),
                        const SizedBox(height: 8),
                        AppButton.ghost(
                          label: LocaleKeys.v2notif_book_page.tr(),
                          expand: true,
                          onPressed: _openBook,
                        ),
                      ] else
                        AppButton(
                          label: LocaleKeys.v2notif_book_page.tr(),
                          onPressed: _openBook,
                        ),
                    ],
                  ),
                ),
              ),
            if (linkActions.isNotEmpty)
              Container(
                padding: EdgeInsets.fromLTRB(
                  20,
                  14,
                  20,
                  notifBottomInset(context, 30),
                ),
                decoration: BoxDecoration(
                  color: c.surface,
                  border: Border(top: BorderSide(color: c.outline)),
                  boxShadow: AppShadows.up(c.isDark),
                ),
                child: ResponsiveCenter(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      for (final (i, a) in linkActions.indexed) ...[
                        if (i > 0) const SizedBox(height: 8),
                        if (i == 0)
                          AppButton(
                            label: a.label,
                            onPressed: () => _openLink(a.deepLink),
                          )
                        else
                          AppButton.ghost(
                            label: a.label,
                            expand: true,
                            onPressed: () => _openLink(a.deepLink),
                          ),
                      ],
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// To'q ko'k kitob kartasi (200px): eyebrow, kitob nomi, qiyshiq muqova.
class _Hero extends StatelessWidget {
  const _Hero({this.eyebrow, this.bookTitle, this.coverUrl});

  final String? eyebrow;
  final String? bookTitle;
  final String? coverUrl;

  /// Hero ustidagi ranglar — fon ikkala rejimda ham to'q.
  static const Color _eyebrowColor = Color(0xFF9DBBF5);
  static const Color _titleColor = Color(0xFFF2F4F7);

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final cover = coverUrl;
    return Container(
      height: 200,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.hero,
        borderRadius: BorderRadius.circular(AppRadius.xl),
      ),
      child: Stack(
        children: [
          if (cover != null && cover.isNotEmpty)
            Positioned(
              right: 20,
              top: 24,
              child: Transform.rotate(
                angle: 5 * 3.1415926535 / 180,
                child: Container(
                  width: 100,
                  height: 150,
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x59000000),
                        blurRadius: 24,
                        offset: Offset(0, 12),
                      ),
                    ],
                  ),
                  child: NotifNetworkImage(url: cover, width: 100, height: 150),
                ),
              ),
            ),
          Positioned(
            left: 18,
            bottom: 18,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 190),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (eyebrow != null)
                    Text(
                      eyebrow!,
                      style: const TextStyle(
                        fontSize: 11,
                        height: 14 / 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.55,
                        color: _eyebrowColor,
                      ),
                    ),
                  if (bookTitle != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      bookTitle!,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 20,
                        height: 25 / 20,
                        fontWeight: FontWeight.w700,
                        color: _titleColor,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Kichik chip (32px, 13/600, surfaceSunken).
class _Chip extends StatelessWidget {
  const _Chip({required this.icon, required this.label});

  final AppIconData? icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      constraints: const BoxConstraints(minHeight: 32),
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            AppIcon(icon!, size: 16, color: c.ink),
            const SizedBox(width: 6),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: c.ink,
            ),
          ),
        ],
      ),
    );
  }
}
