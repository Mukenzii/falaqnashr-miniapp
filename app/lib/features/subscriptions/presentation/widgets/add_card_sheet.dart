import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../injection_container.dart';
import '../../data/payme_cards_service.dart';
import 'card_ui.dart';
import 'sub_ui.dart';

/// "Yangi karta" sheet'i: raqam + muddat → Payme SMS kodi → tasdiqlash →
/// serverda saqlash. Karta raqami va kod faqat Payme'ga ketadi; serverga
/// tasdiqlangan token yuboriladi. Saqlangan kartani qaytaradi (bekor —
/// `null`).
Future<SavedCard?> showAddCardSheet(BuildContext context) async {
  final service = sl<PaymeCardsService>();
  final cfg = await service.config();
  if (!context.mounted) return null;
  return showAppSheet<SavedCard>(
    context,
    builder: (_) => _AddCardForm(service: service, config: cfg),
  );
}

enum _Step { card, code }

class _AddCardForm extends StatefulWidget {
  const _AddCardForm({required this.service, required this.config});

  final PaymeCardsService service;
  final PaymeCardsConfig config;

  @override
  State<_AddCardForm> createState() => _AddCardFormState();
}

class _AddCardFormState extends State<_AddCardForm> {
  final _number = TextEditingController();
  final _expire = TextEditingController();
  final _code = TextEditingController();
  final _numberFocus = FocusNode();
  final _expireFocus = FocusNode();
  final _codeFocus = FocusNode();

  _Step _step = _Step.card;
  bool _busy = false;
  String? _error;
  String? _token;

  /// `cards.verify` dan kelgan tasdiqlangan token — serverga saqlash xato
  /// bersa, qayta urinishda SMS kod qayta yuborilmaydi (u allaqachon
  /// ishlatilgan), faqat saqlash takrorlanadi.
  String? _verifiedToken;
  String? _phone;
  int _resendIn = 0;
  Timer? _timer;

  String get _lang => apiLangFromLocale(context.locale);

  @override
  void initState() {
    super.initState();
    // Skrinshot himoyasi bu yerda yoqilmaydi: ScreenProtector global —
    // yopilganda o'chirish o'quvchi/pleyer (DRM) himoyasini ham o'chirardi.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _numberFocus.requestFocus();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _number.dispose();
    _expire.dispose();
    _code.dispose();
    _numberFocus.dispose();
    _expireFocus.dispose();
    _codeFocus.dispose();
    super.dispose();
  }

  String get _digits => _number.text.replaceAll(' ', '');

  /// `MM/YY` → Payme `MMYY`; noto'g'ri bo'lsa `null`.
  String? get _expireValue {
    final m = RegExp(r'^(\d{2})/(\d{2})$').firstMatch(_expire.text);
    if (m == null) return null;
    final month = int.parse(m[1]!);
    if (month < 1 || month > 12) return null;
    return '${m[1]}${m[2]}';
  }

  void _startResendTimer(int seconds) {
    _timer?.cancel();
    setState(() => _resendIn = seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return t.cancel();
      setState(() => _resendIn = _resendIn > 0 ? _resendIn - 1 : 0);
      if (_resendIn == 0) t.cancel();
    });
  }

  Future<void> _submitCard() async {
    if (_busy) return;
    if (_digits.length != 16) {
      setState(() => _error = LocaleKeys.v2card_invalid_number.tr());
      _numberFocus.requestFocus();
      return;
    }
    final expire = _expireValue;
    if (expire == null) {
      setState(() => _error = LocaleKeys.v2card_invalid_expire.tr());
      _expireFocus.requestFocus();
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final token = await widget.service.createCard(
        widget.config,
        number: _digits,
        expire: expire,
        lang: _lang,
      );
      final sent = await widget.service.sendCode(
        widget.config,
        token: token,
        lang: _lang,
      );
      if (!mounted) return;
      setState(() {
        _token = token;
        _phone = sent.phone;
        _step = _Step.code;
        _busy = false;
      });
      _startResendTimer(sent.waitSeconds);
      _codeFocus.requestFocus();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = cardErrorMessage(e);
      });
    }
  }

  Future<void> _resend() async {
    final token = _token;
    if (token == null || _busy || _resendIn > 0) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final sent = await widget.service.sendCode(
        widget.config,
        token: token,
        lang: _lang,
      );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _phone = sent.phone ?? _phone;
      });
      _startResendTimer(sent.waitSeconds);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = cardErrorMessage(e);
      });
    }
  }

  Future<void> _submitCode() async {
    final token = _token;
    if (token == null || _busy) return;
    final code = _code.text.trim();
    if (_verifiedToken == null && code.length < 4) {
      setState(() => _error = LocaleKeys.v2card_invalid_code.tr());
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final verified = _verifiedToken ??= await widget.service.verify(
        widget.config,
        token: token,
        code: code,
        lang: _lang,
      );
      final card = await widget.service.save(verified);
      if (!mounted) return;
      Navigator.of(context).pop(card);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = cardErrorMessage(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    final isCode = _step == _Step.code;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              isCode
                  ? LocaleKeys.v2card_code_title.tr()
                  : LocaleKeys.v2card_add_title.tr(),
              textAlign: TextAlign.center,
              style: subText(
                20,
                height: 26,
                weight: FontWeight.w700,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              isCode
                  ? (_phone == null || _phone!.isEmpty
                        ? LocaleKeys.v2card_code_sub_plain.tr()
                        : LocaleKeys.v2card_code_sub.tr(args: [_phone!]))
                  : LocaleKeys.v2card_add_sub.tr(),
              textAlign: TextAlign.center,
              style: subText(14, height: 20, color: c.inkSoft),
            ),
            const SizedBox(height: 18),
            if (!isCode) ...[
              _Label(LocaleKeys.v2card_number.tr()),
              const SizedBox(height: 6),
              _CardField(
                controller: _number,
                focusNode: _numberFocus,
                hint: '0000 0000 0000 0000',
                autofill: AutofillHints.creditCardNumber,
                formatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(16),
                  _GroupFormatter(),
                ],
                enabled: !_busy,
                onChanged: (v) {
                  if (_error != null) setState(() => _error = null);
                  if (v.replaceAll(' ', '').length == 16) {
                    _expireFocus.requestFocus();
                  }
                },
                textInputAction: TextInputAction.next,
              ),
              const SizedBox(height: 12),
              _Label(LocaleKeys.v2card_expire.tr()),
              const SizedBox(height: 6),
              SizedBox(
                width: 140,
                child: _CardField(
                  controller: _expire,
                  focusNode: _expireFocus,
                  hint: LocaleKeys.v2card_expire_hint.tr(),
                  autofill: AutofillHints.creditCardExpirationDate,
                  formatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(4),
                    _ExpiryFormatter(),
                  ],
                  enabled: !_busy,
                  onChanged: (_) {
                    if (_error != null) setState(() => _error = null);
                  },
                  textInputAction: TextInputAction.done,
                  onSubmitted: (_) => _submitCard(),
                ),
              ),
            ] else ...[
              _CardField(
                controller: _code,
                focusNode: _codeFocus,
                hint: '••••••',
                autofill: AutofillHints.oneTimeCode,
                formatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(6),
                ],
                enabled: !_busy,
                center: true,
                onChanged: (v) {
                  if (_error != null) setState(() => _error = null);
                  if (v.length == 6) _submitCode();
                },
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submitCode(),
              ),
              const SizedBox(height: 6),
              Center(
                child: TextButton(
                  onPressed: _resendIn > 0 || _busy ? null : _resend,
                  child: Text(
                    _resendIn > 0
                        ? LocaleKeys.v2card_resend_in.tr(
                            args: [
                              '${_resendIn ~/ 60}:'
                                  '${(_resendIn % 60).toString().padLeft(2, '0')}',
                            ],
                          )
                        : LocaleKeys.v2card_resend.tr(),
                    style: subText(
                      14,
                      weight: FontWeight.w600,
                      color: _resendIn > 0 || _busy ? c.inkMuted : c.primary,
                    ),
                  ),
                ),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: subText(13, height: 18, color: c.errorStrong),
              ),
            ],
            const SizedBox(height: 18),
            AppButton(
              label: isCode
                  ? LocaleKeys.v2card_confirm.tr()
                  : LocaleKeys.v2card_continue.tr(),
              loading: _busy,
              onPressed: isCode ? _submitCode : _submitCard,
            ),
            const SizedBox(height: 12),
            Text(
              LocaleKeys.v2card_secure_note.tr(),
              textAlign: TextAlign.center,
              style: subText(12, height: 17, color: c.inkMuted),
            ),
          ],
        ),
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    style: subText(13, weight: FontWeight.w600, color: context.c.inkSoft),
  );
}

class _CardField extends StatelessWidget {
  const _CardField({
    required this.controller,
    required this.focusNode,
    required this.hint,
    required this.formatters,
    required this.enabled,
    required this.onChanged,
    required this.textInputAction,
    this.autofill,
    this.onSubmitted,
    this.center = false,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final String hint;
  final List<TextInputFormatter> formatters;
  final bool enabled;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onSubmitted;
  final TextInputAction textInputAction;
  final String? autofill;
  final bool center;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    OutlineInputBorder border(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: color, width: 1.5),
    );
    final style = TextStyle(
      fontSize: center ? 22 : 17,
      letterSpacing: center ? 6 : 1,
      fontFeatures: const [FontFeature.tabularFigures()],
      color: c.ink,
    );
    return TextField(
      controller: controller,
      focusNode: focusNode,
      enabled: enabled,
      keyboardType: TextInputType.number,
      textInputAction: textInputAction,
      inputFormatters: formatters,
      autofillHints: autofill == null ? null : [autofill!],
      autocorrect: false,
      enableSuggestions: false,
      textAlign: center ? TextAlign.center : TextAlign.start,
      cursorColor: c.primary,
      style: style,
      onChanged: onChanged,
      onSubmitted: onSubmitted,
      decoration: InputDecoration(
        isDense: true,
        hintText: hint,
        hintStyle: style.copyWith(color: c.inkMuted),
        filled: true,
        fillColor: c.bg,
        constraints: const BoxConstraints(minHeight: 52),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 15,
        ),
        enabledBorder: border(c.border),
        disabledBorder: border(c.border),
        focusedBorder: border(c.primary),
        border: border(c.border),
      ),
    );
  }
}

/// `8600069195406311` → `8600 0691 9540 6311`.
class _GroupFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final digits = newValue.text.replaceAll(' ', '');
    final b = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && i % 4 == 0) b.write(' ');
      b.write(digits[i]);
    }
    final text = b.toString();
    return TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }
}

/// `0399` → `03/99`.
class _ExpiryFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final digits = newValue.text.replaceAll('/', '');
    final text = digits.length <= 2
        ? digits
        : '${digits.substring(0, 2)}/${digits.substring(2)}';
    return TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }
}
