import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mask_text_input_formatter/mask_text_input_formatter.dart';
import 'package:smart_auth/smart_auth.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/global_button.dart';
import '../../../../core/widgets/global_otp_input.dart';
import '../../../../core/widgets/global_text_field.dart';
import '../../../../injection_container.dart';
import '../bloc/account_link_bloc.dart';
import '../bloc/account_link_event.dart';
import '../bloc/account_link_state.dart';

/// Telefon raqamni yangilash/bog'lash bottom sheet'i (OTP oqimi).
/// [onLinked] — raqam muvaffaqiyatli bog'langach chaqiriladi (profilni yangilash).
/// [currentPhone] — profildagi joriy raqam; aynan o'shani kiritishga urinilsa
/// SMS bekorga yuborilmaydi.
Future<void> showAccountPhoneSheet(
  BuildContext context, {
  required VoidCallback onLinked,
  String? currentPhone,
}) {
  return showModalBottomSheet(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => BlocProvider<AccountLinkBloc>(
      create: (_) => sl<AccountLinkBloc>(),
      child: _AccountPhoneSheet(onLinked: onLinked, currentPhone: currentPhone),
    ),
  );
}

class _AccountPhoneSheet extends StatefulWidget {
  final VoidCallback onLinked;
  final String? currentPhone;
  const _AccountPhoneSheet({required this.onLinked, this.currentPhone});

  @override
  State<_AccountPhoneSheet> createState() => _AccountPhoneSheetState();
}

class _AccountPhoneSheetState extends State<_AccountPhoneSheet> {
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _codeController = TextEditingController();
  final FocusNode _otpFocusNode = FocusNode();
  final _phoneMask = MaskTextInputFormatter(
    mask: '## ### ## ##',
    filter: {"#": RegExp(r'[0-9]')},
    type: MaskAutoCompletionType.lazy,
  );
  bool _codeSent = false;

  /// Kutilayotgan kod uzunligi: staging javobidagi kod uzunligi (6), aks
  /// holda prod backend — 5 (VerifyCodePage bilan bir xil qoida).
  int _codeLength = 5;

  // Matn o'zgarganda butun sheet emas, faqat tegishli tugma qayta quriladi
  // (ValueListenableBuilder, build ichida).

  @override
  void dispose() {
    // SMS User Consent tinglovchisi ochiq qolmasin.
    if (platIsAndroid) {
      SmartAuth.instance.removeUserConsentApiListener();
    }
    _phoneController.dispose();
    _codeController.dispose();
    _otpFocusNode.dispose();
    super.dispose();
  }

  /// Android: SMS User Consent API — tizim bir marta "shu xabarni o'qishga
  /// ruxsat berasizmi?" deb so'raydi va rozilikdan keyin kodni o'zi qo'yadi.
  /// iOS: `AutofillGroup` + `AutofillHints.oneTimeCode` orqali klaviatura
  /// tepasida taklif chiqadi — OTP field fokuslanganda avtomatik ishga tushadi.
  Future<void> _listenForOtp() async {
    // iOS uchun alohida harakat shart emas: AutofillGroup + focusNode yetarli.
    if (platIsIOS) {
      // Focus'ni OTP field'ga o'tkazib, iOS autofill'ni jonlantirish.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _otpFocusNode.requestFocus();
      });
      return;
    }
    // Android: User Consent API.
    try {
      final res = await SmartAuth.instance.getSmsWithUserConsentApi();
      final code = res.data?.code;
      if (code != null && code.isNotEmpty && mounted) {
        _codeController.text = code;
      }
    } catch (_) {
      // Ruxsat berilmadi yoki qo'llab-quvvatlanmaydi — qo'lda kiritiladi.
    }
  }

  String get _fullPhone => '+998${_phoneMask.getUnmaskedText()}';

  /// Faqat raqamlarni qoldiradi — "+998 33 977 07 05" va "+998339770705"
  /// bir xil deb qaralishi uchun.
  String _digits(String? v) => (v ?? '').replaceAll(RegExp(r'[^0-9]'), '');

  /// Kiritilgan raqam profildagi joriy raqam bilan bir xilmi.
  bool get _isSameAsCurrent {
    final current = _digits(widget.currentPhone);
    if (current.isEmpty) return false;
    return _digits(_fullPhone) == current;
  }

  /// "Kod yuborish" bosilganda: bir xil raqamga bekorga SMS yubormaymiz.
  void _requestCode(BuildContext context) {
    FocusScope.of(context).unfocus();
    if (_isSameAsCurrent) {
      AppToast.showWarning(
        context,
        message: LocaleKeys.account_link_same_phone.tr(),
      );
      return;
    }
    context.read<AccountLinkBloc>().add(AccountLinkPhoneRequested(_fullPhone));
  }

  void _onState(BuildContext context, AccountLinkState state) {
    if (state.status == FormStatus.success) {
      if (state.action == AccountLinkAction.phoneRequest) {
        // Toast ko'rsatilmaydi: kod maydonining o'zi ochilishi "kod yuborildi"
        // degani, ortiqcha xabar faqat ekranni to'sadi.
        final otp = state.otpCode;
        setState(() {
          _codeSent = true;
          if (otp != null && otp.length >= 4) _codeLength = otp.length;
        });
        if (state.otpCode != null && state.otpCode!.isNotEmpty) {
          _codeController.text = state.otpCode!;
        } else {
          _listenForOtp();
        }
      } else if (state.action == AccountLinkAction.phoneVerify) {
        Navigator.of(context).pop();
        widget.onLinked();
      }
    } else if (state.status == FormStatus.failure &&
        state.errorMessage != null) {
      final msg = state.isConflict
          ? LocaleKeys.account_link_conflict.tr()
          : state.errorMessage!;
      AppToast.showError(context, message: msg);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;

    return BlocConsumer<AccountLinkBloc, AccountLinkState>(
      listener: _onState,
      builder: (context, state) {
        final isLoading = state.status == FormStatus.loading;

        return Padding(
          padding: EdgeInsets.only(bottom: bottomInset),
          child: Container(
            decoration: BoxDecoration(
              color: isDark ? const Color(0xFF1D1E24) : Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
            ),
            padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 24.h),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 40.w,
                    height: 4.h,
                    decoration: BoxDecoration(
                      color: isDark
                          ? const Color(0xFF3E4049)
                          : const Color(0xFFE5E7EB),
                      borderRadius: BorderRadius.circular(2.r),
                    ),
                  ),
                ),
                SizedBox(height: 20.h),
                Text(
                  LocaleKeys.account_link_phone_section.tr(),
                  style: AppTypography.headlineBold.copyWith(
                    color: isDark ? Colors.white : Colors.black,
                    fontSize: 18.sp,
                  ),
                ),
                SizedBox(height: 16.h),
                GlobalTextField(
                  label: LocaleKeys.auth_phone_label.tr(),
                  hintText: LocaleKeys.auth_phone_hint.tr(),
                  prefixText: "+998 ",
                  controller: _phoneController,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [_phoneMask],
                ),
                SizedBox(height: 12.h),
                if (!_codeSent)
                  ValueListenableBuilder<TextEditingValue>(
                    valueListenable: _phoneController,
                    builder: (context, _, _) {
                      final phoneReady =
                          _phoneMask.getUnmaskedText().length >= 9;
                      return GlobalButton(
                        text: LocaleKeys.account_link_send_code.tr(),
                        isLoading:
                            isLoading &&
                            state.action == AccountLinkAction.phoneRequest,
                        onPressed: (!phoneReady || isLoading)
                            ? null
                            : () => _requestCode(context),
                      );
                    },
                  )
                else ...[
                  Text(
                    LocaleKeys.auth_code_label.tr(),
                    style: AppTypography.bodyRegular.copyWith(
                      color: isDark ? Colors.white : Colors.black,
                      fontSize: 14.sp,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  // Login sahifasidagi bilan bir xil: SMS avtomatik to'ldiriladi
                  // (Android — User Consent, iOS — AutofillGroup + oneTimeCode).
                  AutofillGroup(
                    child: Center(
                      child: GlobalOtpInput(
                        controller: _codeController,
                        focusNode: _otpFocusNode,
                        length: _codeLength,
                        autofocus: true,
                        onCompleted: (_) => FocusScope.of(context).unfocus(),
                      ),
                    ),
                  ),
                  SizedBox(height: 12.h),
                  ValueListenableBuilder<TextEditingValue>(
                    valueListenable: _codeController,
                    builder: (context, code, _) {
                      final codeReady = code.text.trim().length >= _codeLength;
                      return GlobalButton(
                        text: LocaleKeys.account_link_verify.tr(),
                        isLoading:
                            isLoading &&
                            state.action == AccountLinkAction.phoneVerify,
                        onPressed: (!codeReady || isLoading)
                            ? null
                            : () {
                                FocusScope.of(context).unfocus();
                                context.read<AccountLinkBloc>().add(
                                  AccountLinkPhoneVerifyRequested(
                                    phone: _fullPhone,
                                    code: _codeController.text.trim(),
                                  ),
                                );
                              },
                      );
                    },
                  ),
                  SizedBox(height: 4.h),
                  TextButton(
                    onPressed: isLoading
                        ? null
                        : () => context.read<AccountLinkBloc>().add(
                            AccountLinkPhoneRequested(_fullPhone),
                          ),
                    child: Text(
                      LocaleKeys.auth_resend_code.tr(),
                      style: AppTypography.bodyRegular.copyWith(
                        color: AppColors.primary,
                        fontSize: 14.sp,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}
