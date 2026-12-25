import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:mask_text_input_formatter/mask_text_input_formatter.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/constants/legal_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/utils/toast_helper.dart';
import '../bloc/auth_bloc.dart';
import '../bloc/auth_event.dart';
import '../bloc/auth_state.dart';
import '../widgets/auth_v2_kit.dart';
import 'verify_code_page.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final TextEditingController _phoneController = TextEditingController();
  final _phoneMaskFormatter = MaskTextInputFormatter(
    mask: '## ### ## ##',
    filter: {"#": RegExp(r'[0-9]')},
    type: MaskAutoCompletionType.lazy,
  );

  // build ichida har safar yaratilmasin (va dispose qilinsin).
  late final TapGestureRecognizer _termsRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.termsOfService);
  late final TapGestureRecognizer _privacyRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.privacyPolicy);

  // Matn o'zgarganda butun sahifa emas, faqat "Kirish" tugmasi qayta
  // quriladi (ValueListenableBuilder, pastda).

  @override
  void dispose() {
    _termsRecognizer.dispose();
    _privacyRecognizer.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      child: BlocConsumer<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state.lastAction == AuthAction.sendOtp) {
            if (state.status == FormStatus.success &&
                state.phone != null &&
                state.responseData == null) {
              // Faqat bu sahifa hozir ko'rinayotgan bo'lsa toast ko'rsatib, push qilamiz.
              if (ModalRoute.of(context)?.isCurrent == true) {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (context) =>
                        VerifyCodePage(phoneNumber: state.phone!),
                  ),
                );
              }
            } else if (state.status == FormStatus.failure &&
                state.errorMessage != null) {
              if (ModalRoute.of(context)?.isCurrent == true) {
                AppToast.showError(context, message: state.errorMessage!);
              }
            }
          } else if (state.lastAction == AuthAction.googleLogin ||
              state.lastAction == AuthAction.appleLogin) {
            if (state.status == FormStatus.success) {
              context.go(AppRoutes.main);
            } else if (state.status == FormStatus.failure &&
                state.errorMessage != null) {
              AppToast.showError(context, message: state.errorMessage!);
            }
          }
        },
        builder: (context, state) {
          final isLoading = state.status == FormStatus.loading;

          return AuthShell(
            heroImage: 'assets/images/v2/mascot_full.png',
            heroFraction: 0.24,
            trailing: AppButton.ghost(
              label: LocaleKeys.auth_create_account.tr(),
              onPressed: () => context.go(AppRoutes.signUp),
            ),
            children: [
              AuthHeading(
                title: LocaleKeys.auth_login_title.tr(),
                subtitle: LocaleKeys.auth_login_subtitle.tr(),
              ),
              const SizedBox(height: 24),
              AuthTextField(
                label: LocaleKeys.auth_phone_label.tr(),
                hintText: LocaleKeys.auth_phone_hint.tr(),
                prefixText: '+998',
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.done,
                inputFormatters: [_phoneMaskFormatter],
              ),
              const SizedBox(height: 24),
              const AuthOrDivider(),
              const SizedBox(height: 16),
              AuthSocialButtons(
                enabled: !isLoading,
                onApple: () {
                  if (!isLoading) {
                    context.read<AuthBloc>().add(
                      const AuthAppleLoginRequested(),
                    );
                  }
                },
                onGoogle: () {
                  if (!isLoading) {
                    context.read<AuthBloc>().add(
                      const AuthGoogleLoginRequested(),
                    );
                  }
                },
              ),
            ],
            bottomBuilder: (context, keyboardOpen) => Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Login Button
                ValueListenableBuilder<TextEditingValue>(
                  valueListenable: _phoneController,
                  builder: (context, _, _) => AppButton(
                    label: LocaleKeys.auth_login.tr(),
                    loading: isLoading,
                    onPressed:
                        _phoneMaskFormatter.getUnmaskedText().length < 9 ||
                            isLoading
                        ? null
                        : () {
                            final rawDigits = _phoneMaskFormatter
                                .getUnmaskedText();
                            final fullPhoneNumber = '+998$rawDigits';
                            context.read<AuthBloc>().add(
                              AuthSendOtpRequested(phone: fullPhoneNumber),
                            );
                          },
                  ),
                ),
                // Klaviatura ochiqligida faqat asosiy tugma — forma uchun joy.
                if (!keyboardOpen) ...[
                  const SizedBox(height: 4),
                  // Skip/Continue (login'siz bosh sahifaga).
                  AppButton.ghost(
                    label: LocaleKeys.auth_continue.tr(),
                    expand: true,
                    onPressed: isLoading
                        ? null
                        : () => context.go(AppRoutes.main),
                  ),
                  const SizedBox(height: 8),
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
}
