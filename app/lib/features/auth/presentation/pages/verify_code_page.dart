import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:async';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:smart_auth/smart_auth.dart';

import '../../../../core/constants/legal_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../main/presentation/widgets/v2_kit.dart';
import '../bloc/auth_bloc.dart';
import '../bloc/auth_event.dart';
import '../bloc/auth_state.dart';
import '../widgets/auth_v2_kit.dart';

class VerifyCodePage extends StatefulWidget {
  final String phoneNumber;

  const VerifyCodePage({super.key, required this.phoneNumber});

  @override
  State<VerifyCodePage> createState() => _VerifyCodePageState();
}

class _VerifyCodePageState extends State<VerifyCodePage> {
  final TextEditingController _otpController = TextEditingController();
  final FocusNode _otpFocusNode = FocusNode();
  Timer? _timer;

  /// Qayta yuborish taymeri — har soniyada faqat taymer matni qayta
  /// quriladi (butun sahifa emas).
  final ValueNotifier<int> _remainingSeconds = ValueNotifier(80);
  bool _isVerifying = false;

  /// Kutilayotgan kod uzunligi: staging javobidagi kod uzunligi (6), aks holda
  /// hozirgi prod backend — 5. Avto-tekshiruv shu uzunlikda ishga tushadi.
  int _codeLength = 5;

  // build ichida har safar yaratilmasin (va dispose qilinsin).
  late final TapGestureRecognizer _termsRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.termsOfService);
  late final TapGestureRecognizer _privacyRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.privacyPolicy);

  @override
  void initState() {
    super.initState();
    _startTimer();
    // Tugma holati `ValueListenableBuilder` orqali yangilanadi — setState yo'q.
    _otpController.addListener(() {
      if (_otpController.text.length >= _codeLength) {
        _verifyCode();
      }
    });
    _listenForOtp();
  }

  void _startTimer() {
    _remainingSeconds.value = 80;
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_remainingSeconds.value > 0) {
        _remainingSeconds.value--;
      } else {
        timer.cancel();
      }
    });
  }

  static String _formatTime(int remainingSeconds) {
    int minutes = remainingSeconds ~/ 60;
    int seconds = remainingSeconds % 60;
    return '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
  }

  @override
  void dispose() {
    _timer?.cancel();
    _remainingSeconds.dispose();
    _termsRecognizer.dispose();
    _privacyRecognizer.dispose();
    _otpController.dispose();
    _otpFocusNode.dispose();
    if (platIsAndroid) {
      SmartAuth.instance.removeUserConsentApiListener();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Basic mask for phone number ending
    String maskedPhone = widget.phoneNumber;
    if (widget.phoneNumber.length >= 4) {
      maskedPhone =
          '*** ${widget.phoneNumber.substring(widget.phoneNumber.length - 4)}';
    }

    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      child: BlocConsumer<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state.status != FormStatus.loading) {
            _isVerifying = false;
          }
          // Resend (sendOtp) — bu page yerda qoladi, faqat toast ko'rsatamiz.
          if (state.lastAction == AuthAction.sendOtp) {
            if (state.status == FormStatus.success) {
              AppToast.showSuccess(
                context,
                message: state.successMessage ?? "Kod qayta yuborildi",
              );
            } else if (state.status == FormStatus.failure &&
                state.errorMessage != null) {
              AppToast.showError(context, message: state.errorMessage!);
            }
            return;
          }

          if (state.lastAction != AuthAction.verifyOtp) return;
          if (state.status == FormStatus.success &&
              state.responseData != null) {
            context.go(AppRoutes.main);
          } else if (state.status == FormStatus.failure &&
              state.errorMessage != null) {
            AppToast.showError(context, message: state.errorMessage!);
          }
        },
        builder: (context, state) {
          final c = context.c;
          final otp = state.otpCode;
          // Faqat kod kelganda yangilanadi: qayta yuborish paytida (loading)
          // yoki u xato bersa (masalan 60 s kutish) holatda `otpCode` yo'q —
          // uzunlik 5 ga qaytib ketsa, 6 xonali kodni kiritib bo'lmasdi.
          if (otp != null && otp.length >= 4) _codeLength = otp.length;
          final isLoading = state.status == FormStatus.loading;
          final hasError =
              state.lastAction == AuthAction.verifyOtp &&
              state.status == FormStatus.failure;
          final isSuccess =
              state.lastAction == AuthAction.verifyOtp &&
              state.status == FormStatus.success;

          return AuthShell(
            heroImage: 'assets/images/mascots/mascot1.png',
            heroFraction: 0.2,
            leading: AppIconButton(
              icon: AppIcons.back,
              tooltip: LocaleKeys.v2home_back_a11y.tr(),
              onPressed: isLoading ? null : () => Navigator.pop(context),
            ),
            trailing: AppButton.ghost(
              label: LocaleKeys.auth_login.tr(),
              onPressed: isLoading ? null : () => context.go(AppRoutes.login),
            ),
            children: [
              AuthHeading(
                title: LocaleKeys.auth_verify_title.tr(),
                subtitle: LocaleKeys.auth_verify_subtitle.tr(
                  args: [maskedPhone],
                ),
              ),
              // Staging javobidagi kod — prod build'da bloc uni tashlab yuboradi.
              if (state.otpCode != null) ...[
                const SizedBox(height: 12),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: c.primarySoft,
                      borderRadius: BorderRadius.circular(AppRadius.pill),
                    ),
                    child: Text(
                      "Tasdiqlash kodi: ${state.otpCode}",
                      style: v2Text(
                        14,
                        20,
                        weight: FontWeight.w700,
                        color: c.primary,
                      ),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 24),

              // OTP Input
              Semantics(
                label: LocaleKeys.auth_code_label.tr(),
                child: AutofillGroup(
                  child: AuthOtpField(
                    controller: _otpController,
                    focusNode: _otpFocusNode,
                    // Kod uzunligi: staging javobida kod keladi (6 xona);
                    // prod'da kelmaydi — hozirgi backend 5 xonali.
                    length: _codeLength,
                    hasError: hasError,
                    isSuccess: isSuccess,
                    onCompleted: (value) {
                      _verifyCode();
                    },
                  ),
                ),
              ),
              if (hasError) ...[
                const SizedBox(height: 12),
                Text(
                  state.errorMessage ?? LocaleKeys.auth_code_incorrect.tr(),
                  textAlign: TextAlign.center,
                  style: v2Text(
                    14,
                    20,
                    weight: FontWeight.w500,
                    color: c.errorStrong,
                  ),
                ),
              ],
              const SizedBox(height: 20),

              // Didn't get + Send again / Resend Code
              ValueListenableBuilder<int>(
                valueListenable: _remainingSeconds,
                builder: (context, remainingSeconds, _) {
                  final didntGet = Text(
                    LocaleKeys.auth_didnt_get.tr(),
                    style: v2Text(14, 20, color: c.inkSoft),
                  );
                  if (remainingSeconds > 0) {
                    return Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: [
                        didntGet,
                        Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(text: LocaleKeys.auth_send_again.tr()),
                              TextSpan(
                                text: _formatTime(remainingSeconds),
                                style: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: c.ink,
                                  fontFeatures: const [
                                    FontFeature.tabularFigures(),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          style: v2Text(14, 20, color: c.inkMuted),
                        ),
                      ],
                    );
                  }
                  return Wrap(
                    alignment: WrapAlignment.center,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 2,
                    children: [
                      didntGet,
                      Semantics(
                        button: true,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                          onTap: () {
                            _startTimer();
                            context.read<AuthBloc>().add(
                              AuthSendOtpRequested(
                                phone: widget.phoneNumber,
                                fullName: state.fullName ?? '',
                              ),
                            );
                          },
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(minHeight: 44),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                              ),
                              child: Align(
                                widthFactor: 1,
                                child: Text(
                                  LocaleKeys.auth_resend_code.tr(),
                                  style: v2Text(
                                    14,
                                    20,
                                    weight: FontWeight.w700,
                                    color: c.primary,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ],
            bottomBuilder: (context, keyboardOpen) => Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ValueListenableBuilder<TextEditingValue>(
                  valueListenable: _otpController,
                  builder: (context, otp, _) => AppButton(
                    label: LocaleKeys.auth_verify_number.tr(),
                    loading: isLoading,
                    onPressed: (isLoading || otp.text.length < _codeLength)
                        ? null
                        : _verifyCode,
                  ),
                ),
                if (!keyboardOpen) ...[
                  const SizedBox(height: 12),
                  AuthTermsText(
                    termsRecognizer: _termsRecognizer,
                    privacyRecognizer: _privacyRecognizer,
                  ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  void _listenForOtp() async {
    if (platIsIOS) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _otpFocusNode.requestFocus();
        }
      });
      return;
    }
    if (!platIsAndroid) return;
    try {
      final res = await SmartAuth.instance.getSmsWithUserConsentApi();
      if (res.hasData && res.data?.code != null && mounted) {
        _otpController.text = res.data!.code!;
        _verifyCode();
      }
    } catch (_) {}
  }

  void _verifyCode() {
    if (_otpController.text.length < _codeLength) return;
    if (_isVerifying) return;
    _isVerifying = true;
    context.read<AuthBloc>().add(
      AuthVerifyOtpRequested(
        phone: widget.phoneNumber,
        code: _otpController.text,
      ),
    );
  }
}
