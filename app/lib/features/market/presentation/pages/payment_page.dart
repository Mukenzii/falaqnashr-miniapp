import 'dart:async';

import 'package:collection/collection.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/services/payment_service.dart';
import '../../../../core/constants/feature_switches.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../../injection_container.dart';
import '../../../purchases/domain/usecases/purchases_usecases.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../subscriptions/data/payme_cards_service.dart';
import '../../../subscriptions/domain/payment_provider.dart';
import '../../../subscriptions/presentation/widgets/add_card_sheet.dart';
import '../../../subscriptions/presentation/widgets/card_ui.dart';
import '../../../subscriptions/presentation/widgets/payment_checkout_view.dart';

/// Kitob xaridi to'lov sahifasi (v2 · V2Payment dizayni, faqat Payme):
/// `POST /purchases` (PENDING) → Payme checkout → holat so'rab turiladi →
/// PAID bo'lsa `pop(true)` (kitob sahifasi kirishni yangilaydi va xabar beradi).
class PaymentPage extends StatefulWidget {
  final String? bookId;
  final String? title;
  final String? author;
  final int? price;
  final String? coverUrl;

  const PaymentPage({
    super.key,
    this.bookId,
    this.title,
    this.author,
    this.price,
    this.coverUrl,
  });

  @override
  State<PaymentPage> createState() => _PaymentPageState();
}

class _PaymentPageState extends State<PaymentPage> with WidgetsBindingObserver {
  final PaymentGateway _gateway = PaymentGateway(sl<PaymentService>());
  final PaymeCardsService _cardsService = sl<PaymeCardsService>();
  PaymeCardsConfig _cardsCfg = PaymeCardsConfig.disabled;
  List<SavedCard> _cards = const [];
  String? _cardId;
  bool _methodPicked = false;

  bool _cardsCfgKnown = false;

  bool get _cardsUsable =>
      !sl<ReviewModeService>().isPaymentHidden &&
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true &&
      (_cardsCfgKnown
          ? _cardsCfg.usable
          : AppConfigService.current.supportsAutoRenew());

  CheckoutPhase _phase = CheckoutPhase.idle;
  PaymentProvider _provider = PaymentGateway.defaultProvider;
  Timer? _pollingTimer;

  /// Yaratilgan (PENDING) xarid — ilovaga qaytganda holati tekshiriladi.
  String? _pendingOrderId;
  bool _done = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Diskdagi oxirgi holat — kartalar bloki birinchi kadrdan chiziladi.
    final cfg = _cardsService.cachedConfig;
    if (cfg != null) {
      _cardsCfg = cfg;
      _cardsCfgKnown = true;
    }
    final cached = _cardsService.cachedCards;
    if (cached != null && cached.isNotEmpty) {
      _cards = cached;
      _cardId =
          (cached.firstWhereOrNull((c) => c.isDefault) ?? cached.first).id;
    }
    _loadCards();
  }

  Future<void> _loadCards() async {
    // Reliz kaliti o'chiq — kartalar so'ralmaydi.
    if (!kPaymeCardsEnabled) return;
    final cfg = await _cardsService.config();
    List<SavedCard>? cards;
    if (cfg.usable) {
      try {
        cards = await _cardsService.list();
      } catch (_) {}
    }
    if (!mounted) return;
    setState(() {
      _cardsCfg = cfg;
      _cardsCfgKnown = true;
      if (cards != null) _cards = cards;
      if (!_cards.any((c) => c.id == _cardId)) _cardId = null;
      if (!_methodPicked && _cardId == null && _cards.isNotEmpty) {
        _cardId =
            (_cards.firstWhereOrNull((c) => c.isDefault) ?? _cards.first).id;
      }
    });
  }

  Future<void> _addCard() async {
    final card = await showAddCardSheet(context);
    if (card == null || !mounted) return;
    AppToast.showSuccess(context, message: LocaleKeys.v2card_added.tr());
    setState(() {
      _cards = [..._cards.where((c) => c.id != card.id), card];
      _cardId = card.id;
      _methodPicked = true;
    });
    unawaited(_loadCards());
  }

  /// Saqlangan karta bilan: `isPending` bo'lsa holat so'rab turiladi.
  Future<void> _payByCard(String orderId, String cardId) async {
    try {
      final r = await _cardsService.pay(
        type: PaymentOrderType.book.code,
        orderId: orderId,
        cardId: cardId,
      );
      if (!mounted) return;
      if (r.isPaid || r.isPending) {
        _pendingOrderId = orderId;
        if (r.isPaid) await _check(orderId);
        if (!_done && mounted) {
          setState(() => _phase = CheckoutPhase.waiting);
          _startPolling(orderId);
        }
      } else {
        // Aniq to'lanmadi — kutish emas, rad xabari.
        setState(() => _phase = CheckoutPhase.idle);
        AppToast.showError(context, message: LocaleKeys.v2pay_declined.tr());
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _phase = CheckoutPhase.idle);
      AppToast.showError(context, message: cardErrorMessage(e));
      if (e is ApiException && e.code == 'PAYME_CARD_REQUIRED') {
        unawaited(_loadCards());
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pollingTimer?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Payme'dan qaytdi — keyingi polling'ni kutmasdan tekshiramiz.
    final pending = _pendingOrderId;
    if (state == AppLifecycleState.resumed && pending != null) {
      _check(pending);
    }
  }

  Future<void> _pay() async {
    if (sl<ReviewModeService>().isPaymentHidden) return;
    final bookId = widget.bookId;
    if (bookId == null || _phase != CheckoutPhase.idle) return;
    setState(() => _phase = CheckoutPhase.starting);

    // 1) PENDING xarid
    final createRes = await sl<CreatePurchaseUseCase>()(bookId);
    if (!mounted) return;
    final purchase = createRes.fold((_) => null, (p) => p);
    if (purchase == null) {
      setState(() => _phase = CheckoutPhase.idle);
      createRes.fold(
        (f) => AppToast.showError(context, message: f.message),
        (_) {},
      );
      return;
    }

    // 2a) Saqlangan karta — ilova ichida.
    final cardId = _cardsUsable ? _cardId : null;
    if (cardId != null) {
      await _payByCard(purchase.id, cardId);
      return;
    }

    // 2) Provayder (Payme) checkout'i va yo'naltirish
    try {
      final uri = await _gateway.checkoutUri(
        _provider,
        type: PaymentOrderType.book,
        orderId: purchase.id,
      );
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (launched) {
        setState(() => _phase = CheckoutPhase.waiting);
        _startPolling(purchase.id);
      } else {
        setState(() => _phase = CheckoutPhase.idle);
        AppToast.showError(context, message: LocaleKeys.v2pay_open_error.tr());
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _phase = CheckoutPhase.idle);
      // Xom istisno matni (Dart/Dio) foydalanuvchiga ko'rsatilmaydi.
      debugPrint('payment checkout error: $e');
      AppToast.showError(context, message: LocaleKeys.v2pay_open_error.tr());
    }
  }

  /// ~5 daqiqa (3s × 100) — undan keyin foydalanuvchi to'lov holatini
  /// kutib qolmaydi, server cheksiz so'rov olmaydi.
  static const int _maxPollAttempts = 100;

  void _startPolling(String orderId) {
    _pendingOrderId = orderId;
    _pollingTimer?.cancel();
    var attempts = 0;
    var inFlight = false;
    _pollingTimer = Timer.periodic(const Duration(seconds: 3), (timer) async {
      // Oldingi so'rov hali tugamagan — ustma-ust so'rov (va ikki marta pop)
      // bo'lmasin.
      if (inFlight) return;
      if (++attempts > _maxPollAttempts) {
        timer.cancel();
        if (mounted && _phase == CheckoutPhase.waiting) {
          setState(() => _phase = CheckoutPhase.idle);
          // MOBILE_V2 §8: jim qaytmaslik — to'lov fonda tasdiqlanishi mumkin
          // (obuna oqimidagi bilan bir xil xabar).
          AppToast.showInfo(
            context,
            message: LocaleKeys.v2pay_status_timeout.tr(),
          );
        }
        return;
      }
      inFlight = true;
      try {
        await _check(orderId);
      } catch (e) {
        debugPrint('[PaymentPage] Polling error: $e');
      } finally {
        inFlight = false;
      }
    });
  }

  Future<void> _check(String orderId) async {
    bool isPaid;
    try {
      final st = await _gateway.status(
        _provider,
        type: PaymentOrderType.book,
        orderId: orderId,
      );
      isPaid = st.isPaid;
      if (st.isFailed) {
        // Payme bekor qildi — kutish to'xtaydi, aniq xabar (qayta to'lash
        // yangi xarid buyurtmasini ochadi).
        if (_done || _pendingOrderId != orderId) return;
        _pollingTimer?.cancel();
        _pendingOrderId = null;
        if (!mounted) return;
        setState(() => _phase = CheckoutPhase.idle);
        AppToast.showError(context, message: LocaleKeys.v2pay_cancelled.tr());
        return;
      }
    } catch (e) {
      debugPrint('[PaymentPage] Status error: $e');
      return;
    }
    if (!isPaid || _done || !mounted) return;
    _done = true;
    _pollingTimer?.cancel();
    _pendingOrderId = null;
    // To'lov tasdiqlandi (GET status — mutatsiya emas, kesh o'zi
    // eskirmaydi): xaridlar, kutubxona va kitob kirish huquqi (`hasAccess`)
    // keshlari tozalanadi — qaytgandagi so'rovlar yangi holatni olsin.
    unawaited(
      sl<HttpCache>().invalidatePrefixes([
        '/api/v1/purchases/me',
        ...CachePolicy.libraryPaths,
        '/api/v1/books',
      ]),
    );
    setState(() => _phase = CheckoutPhase.idle);
    context.pop(true);
  }

  void _cancelWaiting() {
    _pollingTimer?.cancel();
    setState(() => _phase = CheckoutPhase.idle);
  }

  @override
  Widget build(BuildContext context) {
    return PaymentCheckoutView(
      leading: BookCover(
        source: widget.coverUrl ?? '',
        width: 36,
        height: 54,
        radius: 6,
      ),
      itemTitle: widget.title ?? '',
      itemTitleMaxLines: 2,
      itemSubtitle: widget.author ?? '',
      priceLabel: LocaleKeys.v2pay_book_price.tr(),
      price: widget.price,
      provider: _provider,
      onProvider: (p) => setState(() => _provider = p),
      note: LocaleKeys.v2pay_note_book.tr(),
      phase: _phase,
      onPay: _pay,
      onCancelWaiting: _cancelWaiting,
      cards: _cardsUsable
          ? CheckoutCards(
              cards: _cards,
              selectedId: _cardId,
              onSelect: (id) => setState(() {
                _cardId = id;
                _methodPicked = true;
              }),
              onAdd: _cards.length < _cardsCfg.maxCards ? _addCard : null,
            )
          : null,
    );
  }
}
