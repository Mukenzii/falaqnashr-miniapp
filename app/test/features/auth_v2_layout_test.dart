// ignore_for_file: implementation_imports
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:easy_localization/easy_localization.dart';
import 'package:easy_localization/src/localization.dart';
import 'package:easy_localization/src/translations.dart';
import 'package:falaq_nashr/core/network/form_status.dart';
import 'package:falaq_nashr/core/theme/app_theme.dart';
import 'package:falaq_nashr/core/ui/app_button.dart';
import 'package:falaq_nashr/features/auth/presentation/bloc/auth_bloc.dart';
import 'package:falaq_nashr/features/auth/presentation/bloc/auth_event.dart';
import 'package:falaq_nashr/features/auth/presentation/bloc/auth_state.dart';
import 'package:falaq_nashr/features/auth/presentation/pages/login_page.dart';
import 'package:falaq_nashr/features/auth/presentation/pages/sign_up_page.dart';
import 'package:falaq_nashr/features/auth/presentation/pages/verify_code_page.dart';
import 'package:falaq_nashr/features/auth/presentation/widgets/auth_v2_kit.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

/// v2 auth (kirish / ro'yxatdan o'tish / OTP) — har xil ekran, rejim, shrift
/// va ochiq klaviaturada toshmaydi; asosiy tugma klaviatura ustida qoladi.
/// `AUTH_SHOT_DIR` berilsa, har holat PNG qilib saqlanadi (vizual tekshiruv).
Future<void> _loadInter() async {
  final loader = FontLoader('Inter');
  for (final w in ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) {
    final f = File('assets/fonts/static/Inter_18pt-$w.ttf');
    if (f.existsSync()) {
      loader.addFont(Future.value(ByteData.view(f.readAsBytesSync().buffer)));
    }
  }
  await loader.load();
}

/// Haqiqiy AuthBloc o'rniga — faqat holat beradi, eventlarni yutadi.
class _StubAuthBloc extends Bloc<AuthEvent, AuthState> implements AuthBloc {
  _StubAuthBloc(super.initialState);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Case {
  const _Case(
    this.name,
    this.size, {
    this.dark = false,
    this.scale = 1.0,
    this.reduceMotion = false,
    this.keyboard = 0,
    this.apple = false,
    this.state = const AuthState(),
  });

  final String name;
  final Size size;
  final bool dark;
  final double scale;
  final bool reduceMotion;
  final double keyboard;
  final bool apple;
  final AuthState state;
}

const _base = [
  _Case('phone_light', Size(390, 844)),
  _Case('phone_dark', Size(390, 844), dark: true),
  _Case('small_phone', Size(320, 568)),
  _Case('big_text', Size(360, 760), scale: 1.3),
  _Case('keyboard', Size(390, 844), keyboard: 300),
  _Case('keyboard_small', Size(320, 568), keyboard: 260),
  _Case('tablet', Size(820, 1180)),
  _Case('tablet_dark', Size(820, 1180), dark: true),
  _Case('reduced_motion', Size(390, 844), keyboard: 300, reduceMotion: true),
];

const _formExtra = [
  _Case('ios_apple', Size(390, 844), apple: true),
  _Case('ios_apple_small', Size(320, 568), apple: true, dark: true),
  _Case(
    'loading',
    Size(390, 844),
    state: AuthState(status: FormStatus.loading),
  ),
];

const _otpExtra = [
  _Case(
    'error',
    Size(390, 844),
    state: AuthState(
      status: FormStatus.failure,
      lastAction: AuthAction.verifyOtp,
      errorMessage: "Tasdiqlash kodi noto'g'ri",
      otpCode: '123456',
    ),
  ),
  _Case(
    'staging_code_dark',
    Size(390, 844),
    dark: true,
    state: AuthState(
      status: FormStatus.success,
      lastAction: AuthAction.sendOtp,
      otpCode: '123456',
    ),
  ),
];

enum _Screen { login, signup, otp }

Widget _page(_Screen s) => switch (s) {
  _Screen.login => const LoginPage(),
  _Screen.signup => const SignUpPage(),
  _Screen.otp => const VerifyCodePage(phoneNumber: '+998901234567'),
};

void main() {
  setUpAll(() async {
    await _loadInter();
    final uz =
        jsonDecode(File('assets/translations/uz.json').readAsStringSync())
            as Map<String, dynamic>;
    Localization.load(const Locale('uz'), translations: Translations(uz));
  });

  for (final screen in _Screen.values) {
    final cases = [
      ..._base,
      ...(screen == _Screen.otp ? _otpExtra : _formExtra),
    ];
    for (final k in cases) {
      testWidgets('auth ${screen.name} toshmaydi: ${k.name}', (tester) async {
        tester.view.physicalSize = k.size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        debugAuthForceAppleButton = k.apple;
        addTearDown(() => debugAuthForceAppleButton = null);

        final bloc = _StubAuthBloc(k.state);
        addTearDown(bloc.close);

        final boundary = GlobalKey();
        await tester.pumpWidget(
          RepaintBoundary(
            key: boundary,
            child: BlocProvider<AuthBloc>.value(
              value: bloc,
              child: MaterialApp(
                debugShowCheckedModeBanner: false,
                theme: k.dark ? AppTheme.darkTheme : AppTheme.lightTheme,
                builder: (context, child) => MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    textScaler: TextScaler.linear(k.scale),
                    disableAnimations: k.reduceMotion,
                  ),
                  child: child!,
                ),
                home: _page(screen),
              ),
            ),
          ),
        );
        // Rasm va SVG'larni haqiqiy decode qilish.
        await tester.runAsync(() async {
          for (final e in tester.widgetList<Image>(find.byType(Image))) {
            await precacheImage(e.image, tester.element(find.byType(Scaffold)));
          }
          await Future<void>.delayed(const Duration(milliseconds: 50));
        });
        await tester.pump();

        // Klaviatura holati (qurilmadagi ketma-ketlik): avval maydon
        // fokuslanadi va to'ldiriladi, keyin klaviatura ko'tariladi.
        final fields = find.byType(TextField);
        if (k.keyboard > 0) {
          if (screen == _Screen.signup) {
            await tester.enterText(fields.first, 'Ali Valiyev');
          }
          if (screen != _Screen.otp) {
            await tester.enterText(fields.last, '901234567');
          }
          await tester.pump();
          for (var i = 1; i <= 4; i++) {
            tester.view.viewInsets = FakeViewPadding(
              bottom: k.keyboard * i / 4,
            );
            await tester.pump(const Duration(milliseconds: 60));
          }
        }
        await tester.pump(const Duration(milliseconds: 400));
        await tester.pump(const Duration(milliseconds: 400));
        expect(tester.takeException(), isNull);

        // Asosiy tugma doim ekranda va klaviatura ustida to'liq ko'rinadi.
        final primary = find.byWidgetPredicate(
          (w) => w is AppButton && w.variant == AppButtonVariant.primary,
        );
        expect(primary, findsOneWidget);
        final rect = tester.getRect(primary);
        expect(rect.top, greaterThanOrEqualTo(0));
        expect(
          rect.bottom,
          lessThanOrEqualTo(k.size.height - k.keyboard),
          reason: 'asosiy tugma klaviatura ostida qolmasin',
        );
        if (k.keyboard > 0 && screen != _Screen.otp) {
          expect(
            tester.widget<AppButton>(primary).onPressed,
            isNotNull,
            reason: 'to\'ldirilgan forma — tugma faol',
          );
          // Yozilayotgan maydon ham ko'rinib turadi (tugma ostida emas).
          final field = tester.getRect(fields.last);
          expect(field.top, greaterThanOrEqualTo(0));
          expect(field.bottom, lessThanOrEqualTo(rect.top));
        }
        if (k.keyboard > 0 && screen == _Screen.otp) {
          // OTP kataklari to'liq ko'rinadi (faqat kursor emas).
          final cells = tester.getRect(find.byType(AuthOtpField));
          expect(cells.top, greaterThanOrEqualTo(0));
          expect(cells.bottom, lessThanOrEqualTo(rect.top));
        }

        final dir = Platform.environment['AUTH_SHOT_DIR'];
        if (dir != null) {
          await tester.runAsync(() async {
            final ro =
                boundary.currentContext!.findRenderObject()!
                    as RenderRepaintBoundary;
            final img = await ro.toImage();
            final png = await img.toByteData(format: ui.ImageByteFormat.png);
            File(
              '$dir/auth_${screen.name}_${k.name}.png',
            ).writeAsBytesSync(png!.buffer.asUint8List());
          });
        }
      });
    }
  }

  testWidgets('auth signup: ism xatosi chiqadi va toshmaydi', (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final bloc = _StubAuthBloc(const AuthState());
    addTearDown(bloc.close);
    final boundary = GlobalKey();
    await tester.pumpWidget(
      RepaintBoundary(
        key: boundary,
        child: BlocProvider<AuthBloc>.value(
          value: bloc,
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.lightTheme,
            home: const SignUpPage(),
          ),
        ),
      ),
    );
    await tester.pump();
    final fields = find.byType(TextField);
    await tester.enterText(fields.first, 'Al');
    await tester.enterText(fields.last, '901234567');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pump();
    await tester.tap(
      find.byWidgetPredicate(
        (w) => w is AppButton && w.variant == AppButtonVariant.primary,
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));
    expect(tester.takeException(), isNull);
    expect(find.text('profile.name_min_length'.tr()), findsOneWidget);

    final dir = Platform.environment['AUTH_SHOT_DIR'];
    if (dir != null) {
      await tester.runAsync(() async {
        final ro =
            boundary.currentContext!.findRenderObject()!
                as RenderRepaintBoundary;
        final img = await ro.toImage();
        final png = await img.toByteData(format: ui.ImageByteFormat.png);
        File(
          '$dir/auth_signup_name_error.png',
        ).writeAsBytesSync(png!.buffer.asUint8List());
      });
    }
  });
}
