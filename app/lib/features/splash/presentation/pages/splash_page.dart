import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../injection_container.dart';
import '../../../../core/storage/auth_hive_service.dart';

class SplashPage extends StatefulWidget {
  const SplashPage({super.key});

  @override
  State<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends State<SplashPage>
    with SingleTickerProviderStateMixin {
  late AnimationController _animationController;
  late Animation<double> _fadeAnimation;

  /// Native splash bilan bir xil fon — faqat logo yumshoq paydo bo'lishi
  /// uchun qisqa pauza. Marshrut uchun kerakli ma'lumotlar (token, onboarding)
  /// allaqachon xotirada; uzoq kutish ilovani sekin ko'rsatardi.
  static const Duration _fadeDuration = Duration(milliseconds: 350);

  @override
  void initState() {
    super.initState();

    _animationController = AnimationController(
      vsync: this,
      duration: _fadeDuration,
    );
    _fadeAnimation = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(parent: _animationController, curve: Curves.easeIn),
    );
    _animationController.forward();

    _navigate();
  }

  Future<void> _navigate() async {
    await Future.delayed(_fadeDuration);
    if (!mounted) return;

    final authService = sl<AuthHiveService>();
    final onboardingSeen = authService.isOnboardingSeen();
    final hasToken = authService.getAccessToken()?.isNotEmpty == true;

    // Qurilmani ro'yxatga olish bu yerda emas — Application'dagi AuthBloc
    // listener'i (ishga tushishdagi auth tekshiruvi va login) bir marta qiladi.

    // Ilova ulashilgan havola bilan ochilgan bo'lsa — kirish talab qilmaymiz.
    // Kitob sahifasini mehmon ham ko'ra oladi, ro'yxatdan o'tish ekrani esa
    // havolani bosgan odamni to'sib qo'yardi.
    final initialRoute =
        WidgetsBinding.instance.platformDispatcher.defaultRouteName;
    final openedByDeepLink = initialRoute.startsWith('/book/') ||
        initialRoute == AppRoutes.openDeepLink ||
        initialRoute.startsWith('${AppRoutes.openDeepLink}/');

    if (!onboardingSeen) {
      context.go(AppRoutes.onboarding);
    } else if (hasToken || openedByDeepLink) {
      context.go(AppRoutes.main);
    } else {
      context.go(AppRoutes.signUp);
    }
  }

  @override
  void dispose() {
    _animationController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // Brend rangi — temaga bog'liq emas. Native splash (launch_background.xml)
      // ham shu rangda: ilova temasi tizimnikidan farq qilsa ham sakrash bo'lmaydi.
      backgroundColor: AppColors.primary,
      body: FadeTransition(
        opacity: _fadeAnimation,
        child: Center(
          child: SvgPicture.asset('assets/icons/type_logo.svg', height: 80.h),
        ),
      ),
    );
  }
}
