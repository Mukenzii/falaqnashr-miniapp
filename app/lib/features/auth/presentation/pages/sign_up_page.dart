import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:mask_text_input_formatter/mask_text_input_formatter.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/constants/legal_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_button.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/utils/toast_helper.dart';
import '../bloc/auth_bloc.dart';
import '../bloc/auth_event.dart';
import '../bloc/auth_state.dart';
import '../widgets/auth_v2_kit.dart';
import 'verify_code_page.dart';

class SignUpPage extends StatefulWidget {
  const SignUpPage({super.key});

  @override
  State<SignUpPage> createState() => _SignUpPageState();
}

class _SignUpPageState extends State<SignUpPage> {
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final _phoneMaskFormatter = MaskTextInputFormatter(
    mask: '## ### ## ##',
    filter: {"#": RegExp(r'[0-9]')},
    type: MaskAutoCompletionType.lazy,
  );
  String? _nameError;

  // build ichida har safar yaratilmasin (va dispose qilinsin).
  late final TapGestureRecognizer _termsRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.termsOfService);
  late final TapGestureRecognizer _privacyRecognizer = TapGestureRecognizer()
    ..onTap = () => LegalLinks.open(LegalLinks.privacyPolicy);

  // Matn o'zgarganda butun sahifa emas, faqat "Hisob yaratish" tugmasi
  // qayta quriladi (ListenableBuilder, pastda).
  late final Listenable _fields = Listenable.merge([
    _nameController,
    _phoneController,
  ]);

  @override
  void dispose() {
    _termsRecognizer.dispose();
    _privacyRecognizer.dispose();
    _nameController.dispose();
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
            // Onboarding'ning oxirgi slaydidagi qo'l silkitayotgan maskot —
            // "Boshlash"dan keyin shu sahifa ochiladi.
            heroImage: 'assets/images/mascots/mascot4.png',
            heroFraction: 0.165,
            trailing: AppButton.ghost(
              label: LocaleKeys.auth_login.tr(),
              onPressed: () => context.go(AppRoutes.login),
            ),
            children: [
              AuthHeading(
                title: LocaleKeys.auth_welcome.tr(),
                subtitle: LocaleKeys.auth_enter_phone.tr(),
              ),
              const SizedBox(height: 24),
              // Name Field
              AuthTextField(
                label: LocaleKeys.auth_name_label.tr(),
                hintText: LocaleKeys.auth_name_hint.tr(),
                controller: _nameController,
                errorText: _nameError,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                onChanged: (val) {
                  if (_nameError != null) {
                    setState(() {
                      _nameError = null;
                    });
                  }
                },
                inputFormatters: [
                  FilteringTextInputFormatter.allow(
                    RegExp(r"[a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ\s]"),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              // Phone Number Field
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
                // Create Account Button
                ListenableBuilder(
                  listenable: _fields,
                  builder: (context, _) => AppButton(
                    label: LocaleKeys.auth_create_account.tr(),
                    loading: isLoading,
                    onPressed:
                        _phoneMaskFormatter.getUnmaskedText().length < 9 ||
                            _nameController.text.trim().isEmpty ||
                            isLoading
                        ? null
                        : () {
                            final name = _nameController.text.trim();

                            final nameRegex = RegExp(
                              r"^[a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ\s]+$",
                            );
                            if (!nameRegex.hasMatch(name)) {
                              setState(() {
                                _nameError = LocaleKeys
                                    .profile_name_only_letters
                                    .tr();
                              });
                              return;
                            }

                            final letterCount = name
                                .replaceAll(
                                  RegExp(r"[^a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ]"),
                                  "",
                                )
                                .length;
                            if (letterCount < 3) {
                              setState(() {
                                _nameError = LocaleKeys.profile_name_min_length
                                    .tr();
                              });
                              return;
                            }

                            final rawDigits = _phoneMaskFormatter
                                .getUnmaskedText();
                            final fullPhoneNumber = '+998$rawDigits';
                            context.read<AuthBloc>().add(
                              AuthSendOtpRequested(
                                phone: fullPhoneNumber,
                                fullName: name,
                              ),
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
