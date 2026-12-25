import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/domain/usecases/reviews_usecases.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../v2_icons.dart';
import '../widgets/v2/book_v2_atoms.dart';

/// Sharh yozish/tahrirlash sahifasiga uzatiladigan argumentlar.
///
/// Yangi sharh uchun marshrutga oddiy `String bookId` berish ham yetadi;
/// mavjud sharhni tahrirlashda esa reyting va matn oldindan to'ldirilishi
/// uchun shu obyekt uzatiladi. Kitob ma'lumoti (nom/muallif/muqova) berilmasa
/// sahifa uni o'zi o'qiydi.
class ReviewWriteArgs {
  final String bookId;
  final int? rating;
  final String? text;
  final String? title;
  final String? author;
  final String? coverUrl;

  const ReviewWriteArgs({
    required this.bookId,
    this.rating,
    this.text,
    this.title,
    this.author,
    this.coverUrl,
  });

  /// Tahrirlash rejimimi (mavjud sharh ustida ishlanyaptimi).
  bool get isEdit => rating != null || (text?.isNotEmpty ?? false);
}

/// V2ReviewWrite — `PUT /books/:id/reviews/my`.
/// Backend sharhni faqat kitob tugatilganda (progress ≥95%) qabul qiladi.
/// "Nimasi yoqdi?" teglari backendda yo'q (BACKEND_API §3.24 — B) — ko'rsatilmaydi.
class ReviewWritePage extends StatefulWidget {
  final String? bookId;

  /// Tahrirlashda mavjud sharh (reyting + matn).
  final int? initialRating;
  final String? initialText;
  final String? bookTitle;
  final String? bookAuthor;
  final String? coverUrl;

  const ReviewWritePage({
    super.key,
    this.bookId,
    this.initialRating,
    this.initialText,
    this.bookTitle,
    this.bookAuthor,
    this.coverUrl,
  });

  @override
  State<ReviewWritePage> createState() => _ReviewWritePageState();
}

class _ReviewWritePageState extends State<ReviewWritePage> {
  static const int _maxLength = 500;

  final TextEditingController _textController = TextEditingController();
  final FocusNode _focus = FocusNode();
  /// Yulduzlar, yuborish spinneri — faqat o'z bo'laklari tinglaydi (bosilganda
  /// butun sahifa qayta qurilmaydi).
  final ValueNotifier<int> _ratingN = ValueNotifier(5); // default: 5 yulduz
  final ValueNotifier<bool> _submitting = ValueNotifier(false);
  int get _rating => _ratingN.value;
  bool get _isSubmitting => _submitting.value;

  String? _title;
  String? _author;
  String? _cover;

  bool get _isEdit =>
      widget.initialRating != null ||
      (widget.initialText?.isNotEmpty ?? false);

  @override
  void initState() {
    super.initState();
    // Tahrirlashda mavjud sharh ko'rinib tursin — aks holda foydalanuvchi
    // eskisini ko'rmasdan yozadi va u ustiga yozib yuboriladi.
    if (widget.initialRating != null) {
      _ratingN.value = widget.initialRating!.clamp(1, 5);
    }
    if (widget.initialText != null) _textController.text = widget.initialText!;
    _title = widget.bookTitle;
    _author = widget.bookAuthor;
    _cover = widget.coverUrl;
    if (_title == null || _cover == null) _loadBook();
  }

  @override
  void dispose() {
    _textController.dispose();
    _focus.dispose();
    _ratingN.dispose();
    _submitting.dispose();
    super.dispose();
  }

  Future<void> _loadBook() async {
    final id = widget.bookId;
    if (id == null || !sl.isRegistered<GetBookUseCase>()) return;
    final res = await sl<GetBookUseCase>()(id);
    if (!mounted) return;
    res.fold((_) {}, (book) {
      final lang = apiLangFromLocale(context.locale);
      setState(() {
        _title ??= book.title.localize(lang);
        _author ??= book.authorNames(lang);
        _cover ??= book.coverUrl;
      });
    });
  }

  Future<void> _submit() async {
    if (widget.bookId == null || _isSubmitting) return;
    _submitting.value = true;

    final result = await sl<PutMyReviewUseCase>()(
      widget.bookId!,
      rating: _rating,
      text: _textController.text,
    );

    if (!mounted) return;
    _submitting.value = false;

    result.fold(
      (failure) => AppToast.showError(context, message: failure.message),
      (_) {
        AppToast.showSuccess(context, message: LocaleKeys.review_success.tr());
        context.pop(true);
      },
    );
  }

  String _rateLabel(int r) => switch (r) {
    1 => LocaleKeys.v2review_rate_1.tr(),
    2 => LocaleKeys.v2review_rate_2.tr(),
    3 => LocaleKeys.v2review_rate_3.tr(),
    4 => LocaleKeys.v2review_rate_4.tr(),
    _ => LocaleKeys.v2review_rate_5.tr(),
  };

  @override
  Widget build(BuildContext context) {
    final c = context.c;

    return Scaffold(
      backgroundColor: c.bg,
      body: Column(
        children: [
          V2PageHeader(
            leadingIcon: V2Icons.close,
            leadingTooltip: LocaleKeys.v2book_close.tr(),
            onLeading: () => Navigator.of(context).maybePop(),
            // Tahrirlashda — "Sharhni tahrirlash" (yangi sharh emas).
            title: _isEdit
                ? LocaleKeys.v2review_edit_mine.tr()
                : LocaleKeys.v2review_write_title.tr(),
          ),
          Expanded(
            child: SingleChildScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _bookRow(c),
                  _ratingBlock(c),
                  _opinion(c),
                  if (!_isEdit) _rewardNote(c),
                  const SizedBox(height: 24),
                ],
              ),
            ),
          ),
          // Klaviatura holati faqat pastki panelda o'qiladi — klaviatura
          // animatsiyasida butun sahifa har kadrda qayta qurilmasin.
          Builder(
            builder: (context) => V2BottomBar(
              compact: MediaQuery.viewInsetsOf(context).bottom > 0,
              children: [
                Expanded(
                  child: ValueListenableBuilder<bool>(
                    valueListenable: _submitting,
                    builder: (context, submitting, _) => AppButton(
                      label: LocaleKeys.v2review_send.tr(),
                      loading: submitting,
                      onPressed: _submit,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _bookRow(AppPalette c) {
    if (_title == null) return const SizedBox(height: 8);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      child: Row(
        children: [
          V2Cover(url: _cover, width: 56, height: 84, radius: 8),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _title!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 16,
                    height: 21 / 16,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                if (_author != null && _author!.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(_author!, style: v2Cap(c)),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _ratingBlock(AppPalette c) {
    return ValueListenableBuilder<int>(
      valueListenable: _ratingN,
      builder: (context, rating, _) => _ratingContent(c, rating),
    );
  }

  Widget _ratingContent(AppPalette c, int rating) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
      child: Column(
        children: [
          Text(
            LocaleKeys.v2review_liked_q.tr(),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (var i = 1; i <= 5; i++) ...[
                if (i > 1) const SizedBox(width: 6),
                Semantics(
                  button: true,
                  selected: i <= rating,
                  label: '$i',
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => _ratingN.value = i,
                    child: AppIcon(
                      V2Icons.star,
                      size: 40,
                      color: i <= rating ? c.gold : c.track,
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Text(
            _rateLabel(rating),
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: c.accentStrong,
            ),
          ),
        ],
      ),
    );
  }

  Widget _opinion(AppPalette c) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            LocaleKeys.v2review_opinion.tr(),
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 8),
          GestureDetector(
            onTap: () => _focus.requestFocus(),
            // Fokus o'zgarganda faqat chegara qayta quriladi (TextField —
            // `child`).
            child: ListenableBuilder(
              listenable: _focus,
              builder: (context, field) => Container(
                constraints: const BoxConstraints(minHeight: 132),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: c.surfaceSunken,
                  borderRadius: BorderRadius.circular(14),
                  // Dizayndagi `inset 0 0 0 2px primary` — joy egallamasin
                  // deb chegara doim bor, fokussiz shaffof.
                  border: Border.all(
                    color: _focus.hasFocus
                        ? c.primary
                        : c.primary.withValues(alpha: 0),
                    width: 2,
                  ),
                ),
                child: field,
              ),
              child: TextField(
                controller: _textController,
                focusNode: _focus,
                minLines: 4,
                maxLines: null,
                keyboardType: TextInputType.multiline,
                inputFormatters: [
                  LengthLimitingTextInputFormatter(_maxLength),
                ],
                cursorColor: c.primary,
                style: TextStyle(fontSize: 15, height: 22 / 15, color: c.ink),
                decoration: InputDecoration.collapsed(
                  hintText: LocaleKeys.v2review_hint.tr(),
                  hintStyle: TextStyle(
                    fontSize: 15,
                    height: 22 / 15,
                    color: c.inkMuted,
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            // Har harfda faqat hisoblagich yangilanadi.
            child: ValueListenableBuilder<TextEditingValue>(
              valueListenable: _textController,
              builder: (context, value, _) => Text(
                LocaleKeys.v2review_counter.tr(
                  args: ['${value.text.length}', '$_maxLength'],
                ),
                style: v2Cap(c, size: 12),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _rewardNote(AppPalette c) {
    return ValueListenableBuilder(
      valueListenable: GamificationRepository.instance.config,
      builder: (context, config, _) => Container(
        margin: const EdgeInsets.fromLTRB(20, 6, 20, 0),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: c.accentSoft,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            const AcornIcon(size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: Text.rich(
                TextSpan(
                  style: TextStyle(fontSize: 14, height: 19 / 14, color: c.ink),
                  children: v2Markup(
                    LocaleKeys.v2review_reward.tr(
                      args: ['${config.reviewReward}'],
                    ),
                    bold: const TextStyle(fontWeight: FontWeight.w700),
                    accent: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
