import 'dart:async';

import 'package:collection/collection.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/payment_service.dart';
import '../../../../core/constants/feature_switches.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../market/domain/book_access_cache.dart';
import '../../../profile/presentation/bloc/profile_bloc.dart';
import '../../../profile/presentation/bloc/profile_event.dart';
import '../../../purchases/data/purchase_history_loader.dart';
import '../../../purchases/domain/purchase_record.dart';
import '../../data/models/subscription_plan_model.dart';
import '../../data/models/user_subscription_model.dart';
import '../../data/payme_cards_service.dart';
import '../../domain/payment_provider.dart';
import '../../domain/subscription_catalog.dart';
import '../../domain/usecases/subscriptions_usecases.dart';
import '../sub_format.dart';
import '../widgets/add_card_sheet.dart';
import '../widgets/card_ui.dart';
import '../widgets/pay_success_view.dart';
import '../widgets/payment_checkout_view.dart';
import '../widgets/premium_icon.dart';
import '../widgets/subscription_select_view.dart';

enum _Stage { select, checkout, success }

/// Obuna oqimi (v2): V2Subscription (tarif tanlash) → V2Payment (Payme) →
/// V2PaySuccess. Profil menyusi, premium sheet, kitob sahifasi va format
/// upsell'dan ochiladi; muvaffaqiyatli to'lovdan keyin `true` bilan yopiladi.
///
/// Oqim: `POST /subscriptions/subscribe` (PENDING) → Payme checkout → holat
/// so'rab turiladi → ACTIVE.
class SubscriptionPage extends StatefulWidget {
  const SubscriptionPage({super.key});

  @override
  State<SubscriptionPage> createState() => _SubscriptionPageState();
}

class _SubscriptionPageState extends State<SubscriptionPage>
    with WidgetsBindingObserver {
  static const String _cacheKey = 'subscription_data';

  final PaymentGateway _gateway = PaymentGateway(sl<PaymentService>());
  final PaymeCardsService _cardsService = sl<PaymeCardsService>();

  /// Saqlangan karta yo'li (Payme Subscribe). O'chiq bo'lsa ekran avvalgidek.
  PaymeCardsConfig _cardsCfg = PaymeCardsConfig.disabled;
  List<SavedCard> _cards = const [];

  /// Tanlangan karta; `null` — Payme sahifasi orqali.
  String? _cardId;

  /// Foydalanuvchi usulni o'zi tanlagan — kartalar qayta yuklanganda tanlov
  /// standart kartaga qaytarilmaydi.
  bool _methodPicked = false;

  /// To'lov ekranidagi "Avtomatik uzaytirish" (karta bilan to'lashda).
  /// Standart o'chiq: pul yechilishiga foydalanuvchi o'zi rozilik beradi.
  bool _autoRenewChoice = false;

  /// Faol obunadagi switch so'rovi ketmoqda.
  bool _autoRenewBusy = false;

  /// Shu to'lovda ishlatilgan karta (muvaffaqiyatdan keyin avto-uzaytirish).
  String? _paidCardId;

  SubLoadState _loadState = SubLoadState.loading;
  PlanCatalog _catalog = PlanCatalog.from(const []);
  List<UserSubscriptionModel> _subs = const [];
  UserSubscriptionModel? _active;

  /// Tanlangan muddat + tarif. setState emas — tanlov o'zgarganda faqat
  /// [SubscriptionSelectView] ichidagi tablar/kartalar/CTA qayta quriladi.
  final ValueNotifier<SubSelection> _selection = ValueNotifier((
    period: null,
    id: null,
  ));

  PlanPeriod? get _period => _selection.value.period;
  String? get _selectedId => _selection.value.id;

  _Stage _stage = _Stage.select;
  CheckoutPhase _phase = CheckoutPhase.idle;
  PaymentProvider _provider = PaymentGateway.defaultProvider;

  Timer? _pollingTimer;
  String? _pendingSubId;
  bool _finishing = false;
  bool _restoring = false;
  bool _openingReceipt = false;

  /// Muvaffaqiyat ekrani uchun: to'langan obuna va tarif.
  String? _paidSubId;

  /// Status javobidagi `acornsAwarded` (server haqiqatda bergan son).
  int? _paidAcorns;
  PlanOffer? _paidOffer;

  PlanOffer? get _selected => _catalog.byId(_selectedId);

  bool get _isAuthenticated =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _readCache();
    _seedCards();
    _loadAll();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pollingTimer?.cancel();
    _selection.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    // Payme'dan qaytdi — to'lov holatini darhol tekshiramiz.
    final pending = _pendingSubId;
    if (pending != null) {
      _checkPaymentStatus(pending);
    } else if (_stage == _Stage.select) {
      _loadAll();
    }
  }

  // ── Ma'lumot ────────────────────────────────────────────────────────────

  void _readCache() {
    final cached = sl<BlocCache>().read(_cacheKey);
    if (cached == null) return;
    try {
      final plans = (cached['plans'] as List? ?? const [])
          .whereType<Map>()
          .map((m) => SubscriptionPlanModel.fromJson(m.cast<String, dynamic>()))
          .toList();
      final activeRaw = cached['activeSub'];
      final active = activeRaw is Map
          ? UserSubscriptionModel.fromJson(activeRaw.cast<String, dynamic>())
          : null;
      _applyPlans(plans);
      _active = active != null && active.isActive ? active : null;
      if (!_catalog.isEmpty) _loadState = SubLoadState.ready;
    } catch (_) {}
  }

  Future<void> _loadAll({bool invalidateCache = false}) async {
    if (invalidateCache) {
      await sl<HttpCache>().invalidatePrefixes(CachePolicy.subscriptionPaths);
      await sl<BlocCache>().delete(_cacheKey);
    }
    final hadData = !_catalog.isEmpty;
    if (!hadData && mounted) {
      setState(() => _loadState = SubLoadState.loading);
    }

    final plansFuture = sl<GetPlansUseCase>()();
    final meFuture = sl<GetMySubscriptionUseCase>()();
    if (_isAuthenticated) unawaited(_loadCards(force: invalidateCache));
    final plansRes = await plansFuture;
    final meRes = await meFuture;
    if (!mounted) return;

    // Mehmon yoki xato: obunalar ma'lum emas → oldingi holat saqlanadi.
    final subs = meRes.fold((_) => null, (list) => list);
    final plans = plansRes.fold((_) => null, (list) => list);

    if (plans != null) {
      // `/subscriptions/me` xato bersa — keshdagi faol obuna saqlanadi.
      final active = subs != null ? effectiveActiveSubscription(subs) : _active;
      unawaited(
        sl<BlocCache>().write(_cacheKey, {
          'plans': plans.map((p) => p.toJson()).toList(),
          'activeSub': active?.toJson(),
        }),
      );
    }

    setState(() {
      if (plans != null) _applyPlans(plans);
      if (subs != null) {
        _subs = subs;
        _active = effectiveActiveSubscription(subs);
      }
      if (!_catalog.isEmpty) {
        _loadState = SubLoadState.ready;
      } else if (plans != null || !hadData) {
        _loadState = SubLoadState.failure;
      }
    });
  }

  /// Karta sozlamasi hali bir marta ham kelmagan (birinchi ochilish) — bu
  /// holatda app-config `supportsAutoRenew` ga tayaniladi, blok keyin
  /// "sakrab" chiqmasin.
  bool _cardsCfgKnown = false;

  bool get _cardsUsable =>
      _isAuthenticated &&
      !_paymentHidden &&
      (_cardsCfgKnown
          ? _cardsCfg.usable
          : AppConfigService.current.supportsAutoRenew());

  bool get _paymentHidden => sl<ReviewModeService>().isPaymentHidden;

  /// Kartalar va sozlama. Xato — karta yo'li ko'rinmaydi / oldingi ro'yxat.
  DateTime? _cardsLoadedAt;

  /// [force] bo'lmasa, 60 s ichida qayta so'ralmaydi (har ilovaga qaytishda
  /// `/payments/payme/cards` — kesh yo'q yo'l — takrorlanmasin).
  Future<void> _loadCards({bool force = false}) async {
    // Reliz kaliti o'chiq — kartalar so'ralmaydi (prod'ga keraksiz so'rov yo'q).
    if (!kPaymeCardsEnabled) return;
    final at = _cardsLoadedAt;
    if (!force &&
        at != null &&
        DateTime.now().difference(at) < const Duration(seconds: 60)) {
      return;
    }
    _cardsLoadedAt = DateTime.now();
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

  /// Diskdagi oxirgi sozlama/kartalar — birinchi kadrdan to'g'ri chizish.
  void _seedCards() {
    if (!_isAuthenticated) return;
    final cfg = _cardsService.cachedConfig;
    if (cfg != null) {
      _cardsCfg = cfg;
      _cardsCfgKnown = true;
    }
    final cards = _cardsService.cachedCards;
    if (cards != null && cards.isNotEmpty) {
      _cards = cards;
      _cardId = (cards.firstWhereOrNull((c) => c.isDefault) ?? cards.first).id;
    }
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
    unawaited(_loadCards(force: true));
  }

  // -- Avtomatik uzaytirish (faol obuna) --

  bool get _autoRenewOn => _subs.any((s) => s.isActive && s.autoRenew);

  /// Keyingi yechish sanasi — faol obunalarning eng kech tugashi.
  DateTime? get _renewDate {
    DateTime? last;
    for (final s in _subs) {
      final e = s.expiresAt;
      if (s.isActive && e != null && (last == null || e.isAfter(last))) {
        last = e;
      }
    }
    return last;
  }

  Future<void> _toggleAutoRenew(bool enable) async {
    if (_autoRenewBusy) return;
    String? cardId;
    if (enable) {
      if (_cards.isEmpty) {
        final card = await showAddCardSheet(context);
        if (card == null || !mounted) return;
        setState(() => _cards = [card]);
        unawaited(_loadCards(force: true));
        cardId = card.id;
      } else {
        cardId =
            (_cards.firstWhereOrNull((c) => c.isDefault) ?? _cards.first).id;
      }
    }
    setState(() => _autoRenewBusy = true);
    try {
      await _cardsService.setAutoRenew(enabled: enable, cardId: cardId);
      await _loadAll(invalidateCache: true);
      if (!mounted) return;
      AppToast.showSuccess(
        context,
        message: enable
            ? LocaleKeys.v2card_auto_enabled.tr()
            : LocaleKeys.v2card_auto_disabled.tr(),
      );
    } catch (e) {
      if (mounted) AppToast.showError(context, message: cardErrorMessage(e));
    } finally {
      if (mounted) setState(() => _autoRenewBusy = false);
    }
  }

  Widget? _autoRenewBlock() {
    final active = _active;
    final on = _autoRenewOn;
    // Avtomatik uzaytirish yoqilgan bo'lsa switch karta yo'li o'chiq /
    // sozlama kelmagan holatda ham ko'rinadi — foydalanuvchi uni har doim
    // o'chira olishi kerak. Yoqish esa faqat karta yo'li ishlaganda.
    final canEnable =
        _cardsUsable && AppConfigService.current.supportsAutoRenew();
    if (active == null || !active.isPaidSource || (!on && !canEnable)) {
      return null;
    }
    String subtitle;
    if (!on) {
      subtitle = LocaleKeys.v2card_auto_off.tr();
    } else {
      // Yechiladigan karta faqat `renewCard` dan (backend 2026-11-06) —
      // asosiy kartadan taxmin qilinmaydi.
      final renewSub = _subs.firstWhereOrNull((s) => s.autoRenew && s.isActive);
      final last4 =
          renewSub?.renewCardLast4 ??
          _cards.firstWhereOrNull((c) => c.id == renewSub?.renewCardId)?.last4;
      final date = _renewDate;
      subtitle = last4 != null && date != null
          ? LocaleKeys.v2card_auto_on.tr(
              args: [formatLongDate(context, date), last4],
            )
          : LocaleKeys.v2card_auto_on_plain.tr();
    }
    return SwitchRow(
      title: LocaleKeys.v2card_auto_title.tr(),
      subtitle: subtitle,
      value: on,
      busy: _autoRenewBusy,
      onChanged: on || canEnable ? _toggleAutoRenew : null,
    );
  }

  /// Katalogni yangilaydi va tanlovni saqlaydi. Standart (dizayn): eng uzun
  /// muddat + Gold.
  void _applyPlans(List<SubscriptionPlanModel> plans) {
    _catalog = PlanCatalog.from(plans);
    if (_catalog.isEmpty) return;
    final periods = _catalog.periods;
    var period = _period;
    if (period == null || !periods.contains(period)) {
      period = periods.last;
    }
    var selectedId = _selectedId;
    final inPeriod = _catalog.offersFor(period);
    if (!inPeriod.any((o) => o.id == selectedId)) {
      final keepTier = _catalog.byId(selectedId)?.tier ?? SubTier.gold;
      selectedId =
          (inPeriod.firstWhereOrNull((o) => o.tier == keepTier) ??
                  inPeriod.first)
              .id;
    }
    _selection.value = (period: period, id: selectedId);
  }

  void _onPeriod(PlanPeriod period) {
    if (period == _period) return;
    final tier = _selected?.tier;
    final inPeriod = _catalog.offersFor(period);
    if (inPeriod.isEmpty) return;
    _selection.value = (
      period: period,
      id: (inPeriod.firstWhereOrNull((o) => o.tier == tier) ?? inPeriod.first)
          .id,
    );
  }

  // ── "Tiklash" ───────────────────────────────────────────────────────────

  /// `POST /subscriptions/restore`: server to'langan, lekin faollashmagan
  /// buyurtmalarni Payme holati bilan solishtirib faollashtiradi va obunalar
  /// ro'yxatini qaytaradi. Endpoint xato bersa — holatni keshsiz qayta o'qiymiz.
  Future<void> _restore() async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (_restoring) return;
    setState(() => _restoring = true);
    final res = await sl<RestoreSubscriptionsUseCase>()();
    final restored = res.fold((_) => null, (r) => r);
    // Server holati o'zgargan bo'lishi mumkin — keshni har holda tozalaymiz.
    await _loadAll(invalidateCache: true);
    unawaited(BookAccessCache.instance.refresh());
    if (!mounted) return;
    setState(() => _restoring = false);
    if ((restored?.restoredCount ?? 0) > 0 || _active != null) {
      AppToast.showSuccess(
        context,
        message: LocaleKeys.v2sub_restore_found.tr(),
      );
    } else if (restored == null) {
      // Tarmoq/server xatosi — "hech narsa topilmadi" deb chalg'itmaymiz.
      res.fold((f) => AppToast.showError(context, message: f.message), (_) {});
    } else {
      AppToast.showInfo(context, message: LocaleKeys.v2sub_restore_none.tr());
    }
  }

  // ── To'lov ──────────────────────────────────────────────────────────────

  void _openCheckout(PlanOffer offer) {
    if (sl<ReviewModeService>().isPaymentHidden) return;
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (isDowngradeOffer(offer: offer, catalog: _catalog, active: _active)) {
      return;
    }
    setState(() {
      _selection.value = (period: _period, id: offer.id);
      _stage = _Stage.checkout;
    });
  }

  void _backToSelect() {
    _stopWaiting();
    setState(() => _stage = _Stage.select);
  }

  void _stopWaiting() {
    _pollingTimer?.cancel();
    // Tugallanmagan karta to'lovi — keyingi (masalan Payme sahifasi) to'lov
    // muvaffaqiyatida eski karta bilan avto-uzaytirish yoqilmasin.
    _paidCardId = null;
    if (_phase != CheckoutPhase.idle) {
      setState(() => _phase = CheckoutPhase.idle);
    }
  }

  Future<void> _pay() async {
    if (sl<ReviewModeService>().isPaymentHidden) return;
    // Faol obuna bo'lsa ham to'lovga ruxsat: backend yangi muddatni mavjud
    // obunaning expiresAt'i ustiga qo'shadi (stacking), muddat yo'qolmaydi.
    final offer = _selected;
    if (offer == null || _phase != CheckoutPhase.idle) return;
    setState(() => _phase = CheckoutPhase.starting);

    // 1) PENDING obuna.
    final subRes = await sl<SubscribeUseCase>()(offer.id);
    if (!mounted) return;
    final subId = subRes.fold((_) => null, (id) => id);
    if (subId == null) {
      setState(() => _phase = CheckoutPhase.idle);
      subRes.fold(
        (f) => AppToast.showError(context, message: f.message),
        (_) {},
      );
      return;
    }

    // 2a) Saqlangan karta — ilova ichida, Payme sahifasisiz.
    final cardId = _cardsUsable ? _cardId : null;
    _paidCardId = null;
    if (cardId != null) {
      await _payByCard(subId, cardId);
      return;
    }

    // 2) Provayder (Payme) checkout'i.
    try {
      final uri = await _gateway.checkoutUri(
        _provider,
        type: PaymentOrderType.subscription,
        orderId: subId,
      );
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (launched) {
        setState(() => _phase = CheckoutPhase.waiting);
        _startPolling(subId);
      } else {
        setState(() => _phase = CheckoutPhase.idle);
        AppToast.showError(context, message: LocaleKeys.v2pay_open_error.tr());
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _phase = CheckoutPhase.idle);
      // Masalan stagingda `503 Payme to'lovi sozlanmagan` — server matni.
      AppToast.showError(
        context,
        message: e is ApiException && e.message.isNotEmpty
            ? e.message
            : LocaleKeys.v2pay_open_error.tr(),
      );
    }
  }

  /// `POST /payments/payme/pay`. `isPending` — natija hali noma'lum: na
  /// muvaffaqiyat, na xato; holat so'rab turiladi (pul yechilayotgan bo'lishi
  /// mumkin — "to'lanmadi" deyish ikkinchi marta to'lashga undardi).
  Future<void> _payByCard(String subId, String cardId) async {
    _paidCardId = cardId;
    try {
      final r = await _cardsService.pay(
        type: PaymentOrderType.subscription.code,
        orderId: subId,
        cardId: cardId,
        // Rozilik to'lov bilan birga: chek fonda tasdiqlansa ham (foydalanuvchi
        // sahifadan chiqib ketgan bo'lsa ham) server bayroqni o'zi qo'yadi.
        autoRenew:
            _autoRenewChoice && AppConfigService.current.supportsAutoRenew(),
      );
      if (!mounted) return;
      if (r.isPaid) {
        _pendingSubId = subId;
        // `acorns: 0` — yong'oq navbatdan keladi, status qayta so'raladi.
        await _onPaymentSuccessful(subId, acorns: 0);
      } else if (r.isPending) {
        setState(() => _phase = CheckoutPhase.waiting);
        _startPolling(subId);
      } else {
        // Aniq to'lanmadi (pending ham emas) — kutish emas, rad xabari.
        _paidCardId = null;
        setState(() => _phase = CheckoutPhase.idle);
        AppToast.showError(context, message: LocaleKeys.v2pay_declined.tr());
      }
    } catch (e) {
      _paidCardId = null;
      if (!mounted) return;
      setState(() => _phase = CheckoutPhase.idle);
      AppToast.showError(context, message: cardErrorMessage(e));
      if (e is ApiException && e.code == 'PAYME_CARD_REQUIRED') {
        unawaited(_loadCards(force: true));
      }
    }
  }

  void _startPolling(String subId) {
    _pendingSubId = subId;
    _pollingTimer?.cancel();
    var attempts = 0;
    var inFlight = false; // oldingi so'rov tugamaguncha yangisi yuborilmaydi
    _pollingTimer = Timer.periodic(const Duration(seconds: 2), (timer) async {
      if (inFlight) return;
      if (++attempts > 60) {
        timer.cancel();
        _paidCardId = null;
        if (mounted && _phase == CheckoutPhase.waiting) {
          setState(() => _phase = CheckoutPhase.idle);
          // MOBILE_V2 §8: jim qaytmaslik — to'lov fonda tasdiqlanishi mumkin.
          AppToast.showInfo(
            context,
            message: LocaleKeys.v2pay_status_timeout.tr(),
          );
        }
        return;
      }
      inFlight = true;
      try {
        final st = await _gateway.status(
          _provider,
          type: PaymentOrderType.subscription,
          orderId: subId,
        );
        if (st.isPaid && mounted && timer.isActive) {
          timer.cancel(); // muvaffaqiyat bir marta qayta ishlanadi
          await _onPaymentSuccessful(subId, acorns: st.acornsAwarded);
        } else if (st.isFailed && timer.isActive) {
          _onPaymentFailed(subId);
        }
      } catch (e) {
        debugPrint('[SubscriptionPage] Polling error: $e');
      } finally {
        inFlight = false;
      }
    });
  }

  Future<void> _checkPaymentStatus(String subId) async {
    try {
      final st = await _gateway.status(
        _provider,
        type: PaymentOrderType.subscription,
        orderId: subId,
      );
      if (st.isPaid && mounted) {
        await _onPaymentSuccessful(subId, acorns: st.acornsAwarded);
      } else if (st.isFailed) {
        _onPaymentFailed(subId);
      }
    } catch (_) {}
  }

  /// Payme to'lovni bekor qildi (`FAILED`) — 2 daqiqa kutib turmasdan
  /// darhol to'xtatib, aniq xabar beriladi. Qayta to'lash yangi buyurtma
  /// ochadi.
  void _onPaymentFailed(String subId) {
    if (_finishing || _pendingSubId != subId) return;
    _pollingTimer?.cancel();
    _pendingSubId = null;
    _paidCardId = null;
    if (!mounted) return;
    setState(() => _phase = CheckoutPhase.idle);
    AppToast.showError(context, message: LocaleKeys.v2pay_cancelled.tr());
  }

  Future<void> _onPaymentSuccessful(String subId, {int? acorns}) async {
    if (_finishing || _pendingSubId != subId) return;
    _finishing = true;
    _pollingTimer?.cancel();
    _pendingSubId = null;
    final paidOffer = _selected;
    try {
      // Yong'oq navbat orqali beriladi — birinchi javobda `0` bo'lishi
      // mumkin (backend: odatda ~1 s). Bir necha marta qayta so'raymiz.
      for (var i = 0; i < 4 && acorns == 0; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 600));
        try {
          acorns = (await _gateway.status(
            _provider,
            type: PaymentOrderType.subscription,
            orderId: subId,
          )).acornsAwarded;
        } catch (_) {
          break;
        }
      }
      // Karta bilan "Avtomatik uzaytirish" yoqilgan holda to'langan bo'lsa,
      // bayroqni server faollashtirishda o'zi qo'ygan (`pay(autoRenew:)`).
      // Haqiqiy holat qayta yuklangan obunadan o'qiladi — `pay` javobidan emas.
      final wantedAutoRenew =
          _paidCardId != null &&
          _autoRenewChoice &&
          AppConfigService.current.supportsAutoRenew();
      _paidCardId = null;
      await _loadAll(invalidateCache: true);
      unawaited(BookAccessCache.instance.refresh());
      if (!mounted) return;
      if (wantedAutoRenew && !_autoRenewOn) {
        AppToast.showInfo(
          context,
          message: LocaleKeys.v2pay_autorenew_failed.tr(),
        );
      }
      try {
        context.read<ProfileBloc>().add(const ProfileLoadRequested());
      } catch (_) {}
      final paidSub = _subs.firstWhereOrNull((s) => s.id == subId);
      setState(() {
        _phase = CheckoutPhase.idle;
        _stage = _Stage.success;
        _paidSubId = subId;
        _paidAcorns = acorns;
        _paidOffer = _catalog.byId(paidSub?.planId) ?? paidOffer;
      });
    } finally {
      _finishing = false;
    }
  }

  // ── Muvaffaqiyat ────────────────────────────────────────────────────────

  UserSubscriptionModel? get _paidSub =>
      _subs.firstWhereOrNull((s) => s.id == _paidSubId);

  /// "Chekni ko'rish": server to'lov yozuvi (`GET /payments/me`) topilsa —
  /// o'sha (chek tafsiloti `GET /payments/:id` dan); Payme webhook hali
  /// yetib kelmagan bo'lsa — obuna ma'lumotidan yasalgan chek.
  Future<void> _openReceipt() async {
    if (_openingReceipt) return;
    _openingReceipt = true;
    final sub = _paidSub;
    final offer = _paidOffer;
    final lang = apiLangFromLocale(context.locale);
    final fallback = PurchaseRecord(
      id: _paidSubId ?? '',
      kind: PurchaseKind.subscription,
      amount: offer?.price,
      date: (sub?.createdAt ?? DateTime.now()).toLocal(),
      tier: offer?.tier ?? (sub == null ? null : tierOfSubscription(sub)),
      periodDays: offer?.plan.periodDays ?? 0,
      planName: offer?.plan.name ?? sub?.planName,
      validFrom: sub?.startsAt?.toLocal(),
      validUntil: (sub?.expiresAt ?? _active?.expiresAt)?.toLocal(),
      provider: _provider,
    );
    try {
      final payment = await PurchaseHistoryLoader.latestSubscriptionPayment(
        lang: lang,
        planId: sub?.planId ?? offer?.id,
        notBefore: sub?.createdAt,
      );
      if (!mounted) return;
      await context.push(AppRoutes.receipt, extra: payment ?? fallback);
    } finally {
      _openingReceipt = false;
    }
  }

  /// "Tinglashni boshlash": kitob/pleyer ustidan ochilgan bo'lsa — o'sha
  /// joyga qaytamiz (kirish huquqi yangilangan); tab sahifasidan (profil)
  /// ochilgan bo'lsa — Asosiy'ga.
  void _finish() {
    final router = GoRouter.of(context);
    final matches = router.routerDelegate.currentConfiguration.matches;
    final below = matches.length >= 2 ? matches[matches.length - 2] : null;
    if (below == null || below is ShellRouteMatch) {
      router.go(AppRoutes.main);
    } else {
      context.pop(true);
    }
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: _stage == _Stage.select,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_stage == _Stage.checkout) {
          _backToSelect();
        } else if (_stage == _Stage.success) {
          context.pop(true);
        }
      },
      child: AnimatedSwitcher(
        duration: const Duration(milliseconds: 200),
        child: KeyedSubtree(
          key: ValueKey(_stage),
          child: switch (_stage) {
            _Stage.select => _buildSelect(),
            _Stage.checkout => _buildCheckout(),
            _Stage.success => _buildSuccess(),
          },
        ),
      ),
    );
  }

  Widget _buildSelect() {
    return SubscriptionSelectView(
      state: _loadState,
      catalog: _catalog,
      active: _active,
      selection: _selection,
      onPeriod: _onPeriod,
      onSelect: (o) => _selection.value = (period: _period, id: o.id),
      onCta: _openCheckout,
      onRestore: _restore,
      restoring: _restoring,
      onRetry: () => _loadAll(),
      onRefresh: () => _loadAll(invalidateCache: true),
      activeExtra: _autoRenewBlock(),
    );
  }

  Widget _buildCheckout() {
    final offer = _selected;
    if (offer == null) return _buildSelect();
    final lang = apiLangFromLocale(context.locale);
    final subtitle = switch (offer.tier) {
      SubTier.gold => LocaleKeys.v2pay_plan_gold.tr(),
      SubTier.silver => LocaleKeys.v2pay_plan_silver.tr(),
      null => offer.plan.description?.localize(lang) ?? '',
    };
    return PaymentCheckoutView(
      leading: PremiumIcon(tier: offer.tier, width: 52, height: 45),
      itemTitle: planOfferLabel(offer, lang),
      itemSubtitle: subtitle,
      onChange: _backToSelect,
      priceLabel: LocaleKeys.v2pay_plan_price.tr(),
      price: offer.price,
      provider: _provider,
      onProvider: (p) => setState(() => _provider = p),
      note: LocaleKeys.v2pay_note_subscription.tr(),
      phase: _phase,
      onPay: _pay,
      onCancelWaiting: _stopWaiting,
      onBack: _backToSelect,
      cards: _cardsUsable
          ? CheckoutCards(
              cards: _cards,
              selectedId: _cardId,
              onSelect: (id) => setState(() {
                _cardId = id;
                _methodPicked = true;
              }),
              onAdd: _cards.length < _cardsCfg.maxCards ? _addCard : null,
              autoRenew: AppConfigService.current.supportsAutoRenew()
                  ? _autoRenewChoice
                  : null,
              onAutoRenew: (v) => setState(() => _autoRenewChoice = v),
            )
          : null,
    );
  }

  Widget _buildSuccess() {
    final sub = _paidSub;
    return PaySuccessView(
      tier: _paidOffer?.tier ?? (sub == null ? null : tierOfSubscription(sub)),
      until: sub?.expiresAt ?? _active?.expiresAt,
      acornBonus: _paidAcorns,
      onStart: _finish,
      onReceipt: _openReceipt,
    );
  }
}
