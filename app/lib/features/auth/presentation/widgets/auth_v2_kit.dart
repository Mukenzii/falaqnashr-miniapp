import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:async';
import 'dart:io';
import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:pinput/pinput.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/utils/responsive.dart';
import '../../../main/presentation/widgets/v2_kit.dart';

/// Kirish / ro'yxatdan o'tish / OTP sahifalarining umumiy v2 qismlari.
///
/// Onboarding'ning davomi: o'sha yuqori panel (logo + nom), o'sha "hero"
/// karta (maskot + yumshoq doira), chapga tekislangan sarlavha va pill
/// tugmalar. Asosiy tugma pastga mahkamlangan — klaviatura ochilganda ham
/// uning ustida turadi (Scaffold body klaviatura balandligicha qisqaradi).

/// Testlar Apple tugmasi bor (iOS) holatni ham chizishi uchun. Ilovada doim
/// `null` — shart o'zgarmagan: tugma faqat `platIsIOS` da.
@visibleForTesting
bool? debugAuthForceAppleButton;

bool get authShowAppleButton => debugAuthForceAppleButton ?? platIsIOS;

/// iOS uslubidagi "drawer" egri chizig'i (onboarding bilan bir xil).
const Curve _kEase = Cubic(0.32, 0.72, 0, 1);

/// Planshetda forma va tugma bitta blok bo'lib markazda turadi — tugma
/// ekranning eng pastiga, maydonlardan uzoqqa tushib qolmaydi.
const double _kTabletBodyMaxHeight = 720;

/// Hero shundan past ekranda ko'rsatilmaydi (320x568 kabi) — telefon
/// maydoni birinchi ekranda to'liq ko'rinsin.
const double _kHeroMinScreen = 640;

/// Sahifa skeleti: yuqori panel, aylantiriladigan kontent (hero + forma) va
/// pastga mahkamlangan tugmalar bloki.
class AuthShell extends StatelessWidget {
  const AuthShell({
    super.key,
    required this.trailing,
    required this.children,
    required this.bottomBuilder,
    this.leading,
    this.heroImage,
    this.heroFraction = 0.22,
  });

  /// Chapdagi element (masalan "orqaga"). Berilmasa — logo va ilova nomi.
  final Widget? leading;

  /// O'ngdagi matnli tugma (Kirish ↔ Hisob yaratish).
  final Widget trailing;

  /// Maskot rasmi. Kichik ekranda, katta shriftda va klaviatura ochiqligida
  /// ko'rsatilmaydi — forma uchun joy qoladi.
  final String? heroImage;

  /// Hero balandligi — ekran balandligining ulushi.
  final double heroFraction;

  final List<Widget> children;

  /// Pastki blok; `keyboardOpen` bo'lsa faqat asosiy tugma qoldiriladi.
  final Widget Function(BuildContext context, bool keyboardOpen) bottomBuilder;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final mq = MediaQuery.of(context);
    final keyboardOpen = mq.viewInsets.bottom > 0;
    final reduce = mq.disableAnimations;

    // Hero o'lchami klaviaturaga bog'liq emas (ekranning to'liq balandligidan)
    // — klaviatura yopilganda karta sakramay, o'z joyiga qaytadi.
    // Katta shriftda forma o'zi ko'p joy oladi — hero tezroq kichrayadi.
    final usable = mq.size.height - mq.viewPadding.vertical;
    final textScale = mq.textScaler.scale(1).clamp(1.0, 2.0);
    final heroHeight = math.min(
      220.0,
      math.min(usable, 860.0) * heroFraction / (textScale * textScale),
    );
    final heroAllowed =
        heroImage != null && usable >= _kHeroMinScreen && heroHeight >= 120;
    final bodyMaxHeight = context.isTablet
        ? _kTabletBodyMaxHeight
        : double.infinity;

    final hero = heroAllowed
        ? Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: AuthHero(image: heroImage!, height: heroHeight),
          )
        : null;
    const collapsed = SizedBox(width: double.infinity, height: 8);

    final form = SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Klaviatura ochilganda hero yig'iladi (klaviatura bilan bir
          // vaqtda), yopilganda qaytadi. Kam harakat rejimida — animatsiyasiz.
          if (heroAllowed && reduce)
            keyboardOpen ? collapsed : hero!
          else if (heroAllowed)
            AnimatedCrossFade(
              duration: AppMotion.base,
              firstCurve: Curves.easeOut,
              secondCurve: Curves.easeOut,
              sizeCurve: _kEase,
              crossFadeState: keyboardOpen
                  ? CrossFadeState.showSecond
                  : CrossFadeState.showFirst,
              firstChild: hero!,
              secondChild: collapsed,
            )
          else
            collapsed,
          ...children,
        ],
      ),
    );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: c.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: c.bg,
        // Klaviatura ochilsa body qisqaradi — pastdagi tugma klaviatura
        // ustida qoladi (ilgari klaviatura uni yopib qo'yardi).
        resizeToAvoidBottomInset: true,
        body: SafeArea(
          child: ResponsiveCenter(
            maxWidth: 480,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _AuthTopBar(leading: leading, trailing: trailing),
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, box) => Center(
                      child: SizedBox(
                        height: math.min(box.maxHeight, bodyMaxHeight),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Expanded(
                              child: Stack(
                                children: [
                                  Positioned.fill(child: form),
                                  // Kontent pastki blok ostiga kirsa, chegara
                                  // chiziq o'rniga yumshoq so'nish.
                                  Positioned(
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    height: 20,
                                    child: IgnorePointer(
                                      child: DecoratedBox(
                                        decoration: BoxDecoration(
                                          gradient: LinearGradient(
                                            begin: Alignment.topCenter,
                                            end: Alignment.bottomCenter,
                                            colors: [
                                              c.bg.withValues(alpha: 0),
                                              c.bg,
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Padding(
                              padding: EdgeInsets.fromLTRB(
                                20,
                                8,
                                20,
                                keyboardOpen ? 12 : 16,
                              ),
                              child: bottomBuilder(context, keyboardOpen),
                            ),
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
      ),
    );
  }
}

// ── Yuqori panel ───────────────────────────────────────────────────────────

class _AuthTopBar extends StatelessWidget {
  const _AuthTopBar({required this.trailing, this.leading});

  final Widget? leading;
  final Widget trailing;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 60),
      child: Padding(
        padding: EdgeInsets.fromLTRB(leading != null ? 8 : 20, 0, 8, 0),
        child: Row(
          children: [
            if (leading != null) ...[
              leading!,
              const Spacer(),
            ] else ...[
              ExcludeSemantics(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(9),
                  child: Image.asset(
                    'assets/images/v2/app_logo.png',
                    width: 32,
                    height: 32,
                    cacheWidth: 96,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              // Tor ekranda nom so'nib qisqaradi — o'ngdagi tugma sig'adi.
              Expanded(
                child: Text(
                  'Falaq Nashr',
                  maxLines: 1,
                  softWrap: false,
                  overflow: TextOverflow.fade,
                  style: v2Text(17, 22, weight: FontWeight.w800, color: c.ink),
                ),
              ),
            ],
            trailing,
          ],
        ),
      ),
    );
  }
}

// ── Hero karta ─────────────────────────────────────────────────────────────

/// Onboarding hero'sining ixcham varianti: yumshoq ko'k fon, orqada doira,
/// maskot pastdan "mo'ralab" turadi (karta pastki cheti uni kesadi).
class AuthHero extends StatelessWidget {
  const AuthHero({super.key, required this.image, required this.height});

  final String image;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final h = height;
    final imageHeight = h * 1.22;
    return ExcludeSemantics(
      child: SizedBox(
        height: h,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(AppRadius.xl + 4),
          child: ColoredBox(
            color: c.primarySoft,
            child: LayoutBuilder(
              builder: (context, box) {
                final w = box.maxWidth;
                final disc = math.min(w * 0.8, h * 1.3);
                return Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      left: (w - disc) / 2,
                      top: h * 0.34,
                      width: disc,
                      height: disc,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: c.primaryMuted.withValues(
                            alpha: c.isDark ? 0.22 : 0.45,
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      left: 0,
                      right: 0,
                      top: h * 0.1,
                      height: imageHeight,
                      child: Image.asset(
                        image,
                        fit: BoxFit.contain,
                        alignment: Alignment.topCenter,
                        cacheHeight: (imageHeight * dpr).round(),
                        filterQuality: FilterQuality.medium,
                        excludeFromSemantics: true,
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

// ── Matnlar ────────────────────────────────────────────────────────────────

/// Sarlavha + izoh (onboarding slaydidagi bilan bir xil tipografiya).
/// Tarjimalardagi majburiy `\n` markazlangan v1 uchun edi — chapga
/// tekislangan matnda tabiiy o'raladi.
class AuthHeading extends StatelessWidget {
  const AuthHeading({super.key, required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          header: true,
          child: Text(
            title,
            style: v2Text(
              28,
              34,
              weight: FontWeight.w800,
              letterSpacing: -0.56,
              color: c.ink,
            ),
          ),
        ),
        const SizedBox(height: 8),
        Text(authFlow(subtitle), style: v2Text(16, 24, color: c.inkSoft)),
      ],
    );
  }
}

/// v1 tarjimalaridagi qator ko'chirishlarini olib tashlaydi.
String authFlow(String s) => s.replaceAll(RegExp(r'\s*\n\s*'), ' ').trim();

/// "Foydalanish shartlari" va "Maxfiylik siyosati" havolalari.
class AuthTermsText extends StatelessWidget {
  const AuthTermsText({
    super.key,
    required this.termsRecognizer,
    required this.privacyRecognizer,
  });

  final TapGestureRecognizer termsRecognizer;
  final TapGestureRecognizer privacyRecognizer;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final link = v2Text(13, 18, weight: FontWeight.w600, color: c.inkSoft)
        .copyWith(
          decoration: TextDecoration.underline,
          decorationColor: c.inkMuted,
        );
    return Text.rich(
      TextSpan(
        style: v2Text(13, 18, color: c.inkMuted),
        children: [
          TextSpan(text: '${authFlow(LocaleKeys.auth_terms_text.tr())} '),
          TextSpan(
            text: LocaleKeys.auth_terms.tr(),
            style: link,
            recognizer: termsRecognizer,
          ),
          TextSpan(text: LocaleKeys.auth_and.tr()),
          TextSpan(
            text: LocaleKeys.auth_privacy.tr(),
            style: link,
            recognizer: privacyRecognizer,
          ),
        ],
      ),
      textAlign: TextAlign.center,
    );
  }
}

// ── Kiritish maydonlari ────────────────────────────────────────────────────

/// v2 matn maydoni (Profilni tahrirlash sahifasidagi bilan bir xil shakl):
/// 52 px, 14 radius, fokusda ko'k chegara, xatoda qizil chegara va izoh.
class AuthTextField extends StatelessWidget {
  const AuthTextField({
    super.key,
    required this.label,
    required this.controller,
    this.hintText,
    this.prefixText,
    this.errorText,
    this.keyboardType,
    this.inputFormatters,
    this.onChanged,
    this.textCapitalization = TextCapitalization.none,
    this.textInputAction,
  });

  final String label;
  final TextEditingController controller;
  final String? hintText;

  /// Maydon ichidagi o'zgarmas boshlanish (masalan "+998").
  final String? prefixText;
  final String? errorText;
  final TextInputType? keyboardType;
  final List<TextInputFormatter>? inputFormatters;
  final ValueChanged<String>? onChanged;
  final TextCapitalization textCapitalization;
  final TextInputAction? textInputAction;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final hasError = errorText != null;
    OutlineInputBorder border(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(AppRadius.md),
      borderSide: BorderSide(color: color, width: 1.5),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label,
          style: v2Text(13, 18, weight: FontWeight.w600, color: c.inkSoft),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          keyboardType: keyboardType,
          inputFormatters: inputFormatters,
          onChanged: onChanged,
          textCapitalization: textCapitalization,
          textInputAction: textInputAction,
          autocorrect: false,
          enableSuggestions: prefixText == null,
          cursorColor: c.primary,
          keyboardAppearance: c.isDark ? Brightness.dark : Brightness.light,
          style: v2Text(16, 22, weight: FontWeight.w500, color: c.ink),
          decoration: InputDecoration(
            isDense: true,
            hintText: hintText,
            hintStyle: v2Text(16, 22, color: c.inkMuted),
            filled: true,
            fillColor: hasError ? c.errorSoft : c.surface,
            constraints: const BoxConstraints(minHeight: 52),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 15,
            ),
            prefixIcon: prefixText == null
                ? null
                : Padding(
                    padding: const EdgeInsets.only(left: 16, right: 12),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          prefixText!,
                          style: v2Text(
                            16,
                            22,
                            weight: FontWeight.w600,
                            color: c.ink,
                          ),
                        ),
                        const SizedBox(width: 12),
                        SizedBox(
                          width: 1,
                          height: 20,
                          child: ColoredBox(color: c.border),
                        ),
                      ],
                    ),
                  ),
            prefixIconConstraints: const BoxConstraints(),
            enabledBorder: border(hasError ? c.errorStrong : c.border),
            focusedBorder: border(hasError ? c.errorStrong : c.primary),
            border: border(c.border),
          ),
        ),
        if (hasError) ...[
          const SizedBox(height: 6),
          Text(
            errorText!,
            style: v2Text(
              13,
              18,
              weight: FontWeight.w500,
              color: c.errorStrong,
            ),
          ),
        ],
      ],
    );
  }
}

/// OTP kataklari — [GlobalOtpInput] bilan bir xil xulq (SMS autofill
/// `oneTimeCode`, faqat raqam, avtofokus), v2 ko'rinishida. Kataklar
/// kenglikka moslashadi: 6 xonali kod 320 px ekranga ham sig'adi.
class AuthOtpField extends StatefulWidget {
  const AuthOtpField({
    super.key,
    required this.controller,
    required this.focusNode,
    required this.length,
    required this.onCompleted,
    this.hasError = false,
    this.isSuccess = false,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final int length;
  final bool hasError;
  final bool isSuccess;
  final ValueChanged<String> onCompleted;

  @override
  State<AuthOtpField> createState() => _AuthOtpFieldState();
}

class _AuthOtpFieldState extends State<AuthOtpField>
    with WidgetsBindingObserver {
  Timer? _revealTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.focusNode.addListener(_reveal);
  }

  @override
  void didUpdateWidget(AuthOtpField old) {
    super.didUpdateWidget(old);
    if (old.focusNode != widget.focusNode) {
      old.focusNode.removeListener(_reveal);
      widget.focusNode.addListener(_reveal);
    }
  }

  @override
  void dispose() {
    _revealTimer?.cancel();
    widget.focusNode.removeListener(_reveal);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Klaviatura ko'tarilganda faqat kursor emas, butun kataklar qatori
  /// ko'rinib tursin (past ekranlarda pastki yarmi tugma ostida qolardi).
  @override
  void didChangeMetrics() => _reveal();

  void _reveal() {
    if (!widget.focusNode.hasFocus) return;
    // Klaviatura animatsiyasi tugashini kutadi (har kadrda metrika
    // o'zgaradi) va maydonning o'z "kursorni ko'rsat" siljishidan keyin
    // ishlaydi — aks holda u bizning siljishni bekor qiladi.
    _revealTimer?.cancel();
    _revealTimer = Timer(const Duration(milliseconds: 120), () {
      if (!mounted || !widget.focusNode.hasFocus) return;
      final box = context.findRenderObject();
      if (box is! RenderBox || !box.hasSize) return;
      // Pastdan zaxira — pastki blok ustidagi so'nish kataklarni yopmasin.
      box.showOnScreen(
        rect: Offset.zero & (box.size + const Offset(0, 28)),
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : AppMotion.fast,
        curve: Curves.easeOut,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final length = widget.length;
    final reduce = MediaQuery.disableAnimationsOf(context);
    return LayoutBuilder(
      builder: (context, box) {
        const gap = 10.0;
        final cell = math.min(
          56.0,
          (box.maxWidth - gap * (length - 1)) / length,
        );
        final base = PinTheme(
          width: cell,
          height: 60,
          textStyle: v2Text(
            24,
            30,
            weight: FontWeight.w700,
            color: c.ink,
          ).copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: Colors.transparent, width: 1.5),
          ),
        );
        PinTheme framed(Color fill, Color line) => base.copyWith(
          decoration: base.decoration!.copyWith(
            color: fill,
            border: Border.all(color: line, width: 1.5),
          ),
        );
        final error = framed(c.errorSoft, c.errorStrong);
        final success = framed(c.successSoft, c.successStrong);
        final filled = framed(c.surface, c.border);

        return Pinput(
          length: length,
          controller: widget.controller,
          focusNode: widget.focusNode,
          autofocus: true,
          onCompleted: widget.onCompleted,
          defaultPinTheme: widget.hasError
              ? error
              : (widget.isSuccess ? success : base),
          submittedPinTheme: widget.hasError
              ? error
              : (widget.isSuccess ? success : filled),
          focusedPinTheme: framed(c.surface, c.primary),
          errorPinTheme: error,
          forceErrorState: widget.hasError,
          separatorBuilder: (_) => const SizedBox(width: gap),
          mainAxisAlignment: MainAxisAlignment.center,
          pinAnimationType: reduce
              ? PinAnimationType.none
              : PinAnimationType.scale,
          animationDuration: AppMotion.fast,
          animationCurve: Curves.easeOut,
          isCursorAnimationEnabled: !reduce,
          cursor: Container(
            width: 2,
            height: 24,
            decoration: BoxDecoration(
              color: c.primary,
              borderRadius: BorderRadius.circular(1),
            ),
          ),
          // ── SMS autofill (iOS + Android klaviatura taklifi) ──
          autofillHints: const [AutofillHints.oneTimeCode],
          keyboardType: TextInputType.number,
          keyboardAppearance: c.isDark ? Brightness.dark : Brightness.light,
          textInputAction: TextInputAction.done,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          hapticFeedbackType: HapticFeedbackType.lightImpact,
          showCursor: true,
        );
      },
    );
  }
}

// ── Ijtimoiy tarmoq orqali kirish ──────────────────────────────────────────

/// "yoki" ajratgichi — telefon formasi va Google/Apple tugmalari orasida.
class AuthOrDivider extends StatelessWidget {
  const AuthOrDivider({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    Widget line() => Expanded(
      child: SizedBox(height: 1, child: ColoredBox(color: c.outline)),
    );
    return Row(
      children: [
        line(),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(
            LocaleKeys.auth_or.tr(),
            style: v2Text(13, 18, weight: FontWeight.w500, color: c.inkMuted),
          ),
        ),
        line(),
      ],
    );
  }
}

/// Google va (iOS'da) Apple tugmalari. Kenglik yetsa yonma-yon, aks holda
/// ustma-ust.
class AuthSocialButtons extends StatelessWidget {
  const AuthSocialButtons({
    super.key,
    required this.enabled,
    required this.onGoogle,
    required this.onApple,
  });

  final bool enabled;
  final VoidCallback onGoogle;
  final VoidCallback onApple;

  @override
  Widget build(BuildContext context) {
    final google = _SocialButton(
      label: LocaleKeys.auth_signup_google.tr(),
      iconPath: 'assets/icons/google.svg',
      enabled: enabled,
      onPressed: onGoogle,
    );
    if (!authShowAppleButton) return google;

    final apple = _SocialButton(
      label: LocaleKeys.auth_signup_apple.tr(),
      iconPath: 'assets/icons/apple.svg',
      tintIcon: true,
      enabled: enabled,
      onPressed: onApple,
    );
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    return LayoutBuilder(
      builder: (context, box) {
        if (box.maxWidth / textScale >= 340) {
          return Row(
            children: [
              Expanded(child: apple),
              const SizedBox(width: 12),
              Expanded(child: google),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [apple, const SizedBox(height: 12), google],
        );
      },
    );
  }
}

class _SocialButton extends StatefulWidget {
  const _SocialButton({
    required this.label,
    required this.iconPath,
    required this.enabled,
    required this.onPressed,
    this.tintIcon = false,
  });

  final String label;
  final String iconPath;
  final bool enabled;
  final bool tintIcon;
  final VoidCallback onPressed;

  @override
  State<_SocialButton> createState() => _SocialButtonState();
}

class _SocialButtonState extends State<_SocialButton> {
  bool _pressed = false;

  void _set(bool v) {
    if (_pressed != v) setState(() => _pressed = v);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final enabled = widget.enabled;
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => _set(true) : null,
        onTapUp: enabled ? (_) => _set(false) : null,
        onTapCancel: enabled ? () => _set(false) : null,
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedContainer(
          duration: AppMotion.fast,
          curve: Curves.easeOut,
          constraints: const BoxConstraints(minHeight: 52),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: _pressed ? c.surfaceSunken : c.surface,
            borderRadius: BorderRadius.circular(AppRadius.pill),
            border: Border.all(color: c.border, width: 1.5),
          ),
          child: Opacity(
            opacity: enabled ? 1 : 0.5,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                SvgPicture.asset(
                  widget.iconPath,
                  width: 20,
                  height: 20,
                  colorFilter: widget.tintIcon
                      ? ColorFilter.mode(c.ink, BlendMode.srcIn)
                      : null,
                ),
                const SizedBox(width: 10),
                Flexible(
                  child: Text(
                    widget.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: v2Text(
                      16,
                      20,
                      weight: FontWeight.w600,
                      color: c.ink,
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
