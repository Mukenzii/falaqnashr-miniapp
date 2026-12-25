import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/constants/feature_switches.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../data/payme_cards_service.dart';
import '../../domain/usecases/subscriptions_usecases.dart';
import '../v2_icons.dart';
import '../widgets/add_card_sheet.dart';
import '../widgets/card_ui.dart';
import '../widgets/sub_ui.dart';

/// Profil → "To'lov kartalari": saqlangan Payme kartalari — qo'shish,
/// asosiy qilish, o'chirish. Asosiy karta to'lov ekranida birinchi
/// tanlanadi va avtomatik uzaytirishda ishlatiladi.
class PaymentCardsPage extends StatefulWidget {
  const PaymentCardsPage({super.key});

  @override
  State<PaymentCardsPage> createState() => _PaymentCardsPageState();
}

class _PaymentCardsPageState extends State<PaymentCardsPage> {
  final PaymeCardsService _service = sl<PaymeCardsService>();

  PaymeCardsConfig _cfg = PaymeCardsConfig.disabled;
  List<SavedCard> _cards = const [];
  bool _loading = true;
  bool _failed = false;
  bool _busy = false;

  /// Avtomatik uzaytirish kartasi (`renewCard.id`) — o'chirish ogohlantirishi
  /// uchun. Karta o'chirilsa server bayroqni darhol o'chiradi.
  String? _renewCardId;

  @override
  void initState() {
    super.initState();
    // Diskdagi oxirgi ro'yxat bilan darhol chiziladi, tarmoq javobi
    // kelgach yangilanadi (spinner faqat birinchi marta).
    final cfg = _service.cachedConfig;
    final cached = _service.cachedCards;
    if (cfg != null && cached != null) {
      _cfg = cfg;
      _cards = cached;
      _loading = false;
      _hasData = true;
    }
    _load();
  }

  /// Ro'yxat bir marta bo'lsa ham ko'rsatilgan (bo'sh bo'lsa ham).
  bool _hasData = false;

  Future<void> _load() async {
    setState(() {
      _loading = !_hasData;
      _failed = false;
    });
    // Uchala so'rov bir-biriga bog'liq emas — parallel.
    final cfgF = _service.config(force: true);
    final subsF = sl<GetMySubscriptionUseCase>()();
    final cardsF = _service.list();
    final cfg = await cfgF;
    try {
      final cards = await cardsF;
      final subs = await subsF;
      if (!mounted) return;
      setState(() {
        _cfg = cfg;
        _cards = cards;
        _hasData = true;
        _renewCardId = subs.fold(
          (_) => null,
          (l) => l
              .where((s) => s.isActive && s.autoRenew)
              .map((s) => s.renewCardId)
              .firstWhere((id) => id != null, orElse: () => null),
        );
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _cfg = cfg;
        _loading = false;
        _failed = true;
      });
    }
  }

  Future<void> _add() async {
    final card = await showAddCardSheet(context);
    if (card == null || !mounted) return;
    AppToast.showSuccess(context, message: LocaleKeys.v2card_added.tr());
    await _load();
  }

  Future<void> _actions(SavedCard card) async {
    final action = await showAppSheet<String>(
      context,
      builder: (ctx) {
        final c = ctx.c;
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                PayBrandBadge.card(card.brand),
                const SizedBox(width: 10),
                Text(
                  cardShortLabel(card),
                  style: subText(18, weight: FontWeight.w700, color: c.ink),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              LocaleKeys.v2card_expires.tr(args: [card.expireLabel]),
              textAlign: TextAlign.center,
              style: subText(13, color: c.inkSoft),
            ),
            const SizedBox(height: 20),
            if (!card.isDefault) ...[
              AppButton.soft(
                label: LocaleKeys.v2card_make_default.tr(),
                icon: AppIcons.check,
                onPressed: () => Navigator.of(ctx).pop('default'),
              ),
              const SizedBox(height: 10),
            ],
            AppButton.ghost(
              label: LocaleKeys.v2card_remove.tr(),
              icon: AppIcons.trash,
              expand: true,
              onPressed: () => Navigator.of(ctx).pop('remove'),
            ),
          ],
        );
      },
    );
    if (!mounted || action == null) return;
    if (action == 'default') {
      await _run(
        () => _service.setDefault(card.id),
        LocaleKeys.v2card_default_set.tr(),
      );
    } else if (action == 'remove') {
      final ok = await showCardConfirmSheet(
        context,
        title: LocaleKeys.v2card_remove_title.tr(),
        body:
            (_renewCardId == card.id
                    ? LocaleKeys.v2card_remove_body_renew
                    : LocaleKeys.v2card_remove_body)
                .tr(args: [card.last4]),
        confirmLabel: LocaleKeys.v2card_remove.tr(),
      );
      if (!ok || !mounted) return;
      await _run(
        () => _service.remove(card.id),
        LocaleKeys.v2card_removed.tr(),
      );
    }
  }

  Future<void> _run(Future<void> Function() op, String success) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await op();
      if (!mounted) return;
      AppToast.showSuccess(context, message: success);
      await _load();
    } catch (e) {
      if (mounted) AppToast.showError(context, message: cardErrorMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final canAdd = _cfg.usable && _cards.length < _cfg.maxCards && !_busy;
    Widget body;
    if (_loading) {
      body = const Center(child: CircularProgressIndicator());
    } else if (_failed && _cards.isEmpty) {
      body = Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                LocaleKeys.v2card_load_error.tr(),
                textAlign: TextAlign.center,
                style: subText(16, weight: FontWeight.w600, color: c.ink),
              ),
              const SizedBox(height: 14),
              AppButton.soft(
                label: LocaleKeys.v2card_retry.tr(),
                expand: false,
                onPressed: _load,
              ),
            ],
          ),
        ),
      );
    } else {
      body = RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            if (_cards.isEmpty) ...[
              const SizedBox(height: 24),
              Center(
                child: Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: c.primarySoft,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: AppIcon(SubIcons.lock, size: 32, color: c.primary),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                LocaleKeys.v2card_empty_title.tr(),
                textAlign: TextAlign.center,
                style: subText(
                  19,
                  height: 25,
                  weight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                LocaleKeys.v2card_empty_body.tr(),
                textAlign: TextAlign.center,
                style: subText(14, height: 20, color: c.inkSoft),
              ),
              const SizedBox(height: 24),
            ],
            for (final card in _cards) ...[
              _CardRow(card: card, onTap: _busy ? null : () => _actions(card)),
              const SizedBox(height: 10),
            ],
            if (_cfg.usable)
              AddCardTile(onTap: canAdd ? _add : null)
            else
              Text(
                LocaleKeys.v2card_error_unavailable.tr(),
                textAlign: TextAlign.center,
                style: subText(13, height: 18, color: c.inkSoft),
              ),
            if (_cfg.usable && _cards.length >= _cfg.maxCards) ...[
              const SizedBox(height: 8),
              Text(
                LocaleKeys.v2card_limit.tr(args: ['${_cfg.maxCards}']),
                textAlign: TextAlign.center,
                style: subText(12, color: c.inkMuted),
              ),
            ],
            const SizedBox(height: 20),
            Text(
              LocaleKeys.v2card_secure_note.tr(),
              textAlign: TextAlign.center,
              style: subText(12, height: 17, color: c.inkMuted),
            ),
          ],
        ),
      );
    }
    return SubScaffold(
      body: Column(
        children: [
          SubHeader(
            title: LocaleKeys.v2card_title.tr(),
            backIcon: SubIcons.back,
            backTooltip: LocaleKeys.v2sub_back.tr(),
          ),
          Expanded(child: SubMaxWidth(child: body)),
        ],
      ),
    );
  }
}

/// Saqlangan karta qatori (bosilganda amallar sheet'i).
class _CardRow extends StatelessWidget {
  const _CardRow({required this.card, required this.onTap});

  final SavedCard card;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      label: cardShortLabel(card),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 64),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            children: [
              PayBrandBadge.card(card.brand),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      cardShortLabel(card),
                      style: subText(16, weight: FontWeight.w600, color: c.ink),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      LocaleKeys.v2card_expires.tr(args: [card.expireLabel]),
                      style: subText(12, height: 16, color: c.inkSoft),
                    ),
                  ],
                ),
              ),
              if (card.isDefault) ...[
                CardTag(LocaleKeys.v2card_default.tr()),
                const SizedBox(width: 8),
              ],
              AppIcon(AppIcons.chevronRight, size: 20, color: c.inkMuted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Profil menyusi uchun: karta yo'li yoqilganmi (sozlama keshdan).
/// Reader App rejimida (iOS review / US) hech qachon yoqilmaydi.
Future<bool> paymentCardsAvailable() async =>
    kPaymeCardsEnabled &&
    !sl<ReviewModeService>().isPaymentHidden &&
    (await sl<PaymeCardsService>().config()).usable;

/// Sinxron taxmin: diskdagi oxirgi sozlama, bo'lmasa app-config
/// `supportsAutoRenew`. Reader App rejimida doim `false`.
bool paymentCardsAvailableSync() =>
    !sl<ReviewModeService>().isPaymentHidden &&
    (sl<PaymeCardsService>().cachedConfig?.usable ??
        AppConfigService.current.supportsAutoRenew());
