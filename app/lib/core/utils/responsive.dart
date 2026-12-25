import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

/// Planshet va gorizontal rejim uchun moslashuv yordamchilari.
///
/// Ilova dizayni telefon uchun (393x852) chizilgan va butun kod `flutter_screenutil`
/// ning `.w` / `.h` / `.sp` kengaytmalariga tayanadi. ScreenUtil koeffitsienti
/// `ekran_kengligi / designSize.width` bo'lgani uchun 1280dp keng planshetda u
/// ~3.2x ga chiqib, tugma va ikonkalarni ulkan qilib yuborardi.
///
/// Shu sababli `designSize` qurilmaga qarab hisoblanadi ([designSizeFor]), qolgan
/// moslashuv esa shu fayldagi breakpoint va yordamchilar orqali qilinadi.
class Responsive {
  const Responsive._();

  /// Telefon / planshet chegarasi (Material breakpoint).
  static const double tabletBreakpoint = 600;

  /// Katta planshet (10"+ va desktop).
  static const double largeTabletBreakpoint = 900;

  /// Telefon dizayni — kod shu o'lchamlarga qarab yozilgan.
  static const Size phoneDesignSize = Size(393, 852);

  /// Planshetda ScreenUtil koeffitsienti shu qiymatlardan oshmaydi.
  /// Telefondagi dizayn shuncha marta kattalashadi — ortiq emas.
  static const double _tabletMaxScale = 1.12;
  static const double _largeTabletMaxScale = 1.22;

  /// Ekran o'lchamiga mos ScreenUtil `designSize`.
  ///
  /// Koeffitsient ekranning **qisqa tomoni**dan hisoblanadi, shuning uchun
  /// qurilma aylantirilganda o'lchamlar o'zgarmaydi: portretdagi tugma
  /// gorizontalda ham xuddi shunday bo'lib qoladi. Ilgari koeffitsient
  /// kenglikdan olinardi va gorizontal holatda hamma narsa 2-3 barobar
  /// kattalashib ketardi.
  ///
  /// Planshetda koeffitsient yuqoridan cheklanadi — aks holda 800dp keng
  /// qurilmada u 2x dan oshib ketadi.
  static Size designSizeFor(Size screen) {
    final shortest = math.min(screen.width, screen.height);

    // Telefon + portret — ilovaning asosiy holati. Bu yerda hech narsa
    // o'zgarmaydi: dizayn qanday chizilgan bo'lsa, shunday qoladi. (Quyidagi
    // formula kalta ekranlarda `.h` koeffitsientini oshirib yuborardi:
    // 320x568 qurilmada 0.667 o'rniga 0.814 — vertikal masofalar kattalashib,
    // kontent sig'may qolishi mumkin edi.)
    if (shortest < tabletBreakpoint && screen.height >= screen.width) {
      return phoneDesignSize;
    }

    var scale = shortest / phoneDesignSize.width;
    if (shortest >= largeTabletBreakpoint) {
      scale = math.min(scale, _largeTabletMaxScale);
    } else if (shortest >= tabletBreakpoint) {
      scale = math.min(scale, _tabletMaxScale);
    }
    if (scale <= 0) return phoneDesignSize;
    return Size(screen.width / scale, screen.height / scale);
  }

  static bool isTabletSize(Size size) =>
      math.min(size.width, size.height) >= tabletBreakpoint;
}

extension ResponsiveContext on BuildContext {
  Size get _screen => MediaQuery.sizeOf(this);

  /// Qurilmaning qisqa tomoni — orientatsiya o'zgarganda ham o'zgarmaydi.
  double get shortestSide => _screen.shortestSide;

  bool get isTablet => shortestSide >= Responsive.tabletBreakpoint;

  bool get isLargeTablet => shortestSide >= Responsive.largeTabletBreakpoint;

  bool get isLandscape => _screen.width > _screen.height;

  /// Planshet gorizontal holatda — eng muammoli holat: kenglik katta, balandlik kam.
  bool get isTabletLandscape => isTablet && isLandscape;

  /// Bir ustunli kontent (forma, ro'yxat, sozlamalar) uchun eng katta kenglik.
  ///
  /// Planshetda kontentni butun ekran bo'ylab cho'zish o'rniga markazda ushlab
  /// turadi — aks holda kartalar cho'zilib, matn qatorlari o'qib bo'lmas darajada
  /// uzun bo'lib ketadi.
  double get contentMaxWidth {
    if (isTablet) return isLandscape ? 760 : 720;
    // Telefon gorizontal: kenglik ~850dp ga chiqadi va portret uchun chizilgan
    // kartalar/tugmalar butun ekran bo'ylab cho'zilib ketadi. Telefon
    // portretida esa hech qanday cheklov yo'q — dizayn o'z holicha qoladi.
    if (isLandscape) return 600;
    return double.infinity;
  }

  /// Sahifaning yon paddingi — planshetda kontentni markazda ushlab turadi.
  ///
  /// Mavjud `EdgeInsets.symmetric(horizontal: 16.w)` o'rniga qo'yiladi:
  /// telefonda aynan o'sha 16.w qoladi, planshetda esa yon bo'shliq kengayib,
  /// kontent [maxContentWidth] dan oshmaydi. Vidjet daraxti o'zgarmagani uchun
  /// `CrossAxisAlignment.stretch` va Sliver'lar avvalgidek ishlayveradi.
  EdgeInsets pageHorizontalPadding(
    double phonePadding, {
    double? maxContentWidth,
  }) {
    final limit = maxContentWidth ?? contentMaxWidth;
    if (limit == double.infinity) {
      return EdgeInsets.symmetric(horizontal: phonePadding);
    }
    final side = math.max(phonePadding, (_screen.width - limit) / 2);
    return EdgeInsets.symmetric(horizontal: side);
  }

  /// Forma/matn sahifalari uchun tor variant (kirish, tasdiqlash va h.k.).
  EdgeInsets formHorizontalPadding(double phonePadding) =>
      pageHorizontalPadding(phonePadding, maxContentWidth: 480);

  /// Kitob gridi uchun `childAspectRatio` ni ustun kengligiga qarab qayta
  /// hisoblaydi.
  ///
  /// Karta ikki qismdan iborat: muqova (kengligiga proporsional) va tagidagi
  /// matn bloki (kenglikdan mustaqil, faqat shrift koeffitsientiga bog'liq).
  /// Telefon uchun tanlangan qat'iy nisbat planshetda kartalar ostida katta
  /// bo'sh joy qoldiradi, chunki ustun kengaygan sari muqova balandligi ham
  /// ortadi, matn bloki esa deyarli o'zgarmaydi.
  ///
  /// [phoneRatio] — telefon dizaynidagi mavjud qiymat, [coverAspect] — muqova
  /// rasmining kenglik/balandlik nisbati.
  double bookGridAspectRatio({
    required int columns,
    required double phoneRatio,
    double coverAspect = 0.72,
    double horizontalPadding = 16,
    double crossAxisSpacing = 12,
    int phoneColumns = 3,
  }) {
    // Koeffitsient: `.w` kengaytmasi bilan bir xil (matn bloki ham shunga
    // qarab kattalashadi).
    final scale = ScreenUtil().scaleWidth;

    final phoneWidth =
        (Responsive.phoneDesignSize.width -
            horizontalPadding * 2 -
            crossAxisSpacing * (phoneColumns - 1)) /
        phoneColumns;
    final phoneHeight = phoneWidth / phoneRatio;
    // Matn bloki balandligi (telefon dizaynida, koeffitsientsiz).
    final textBlock = phoneHeight - phoneWidth / coverAspect;

    final width =
        (_screen.width -
            horizontalPadding * scale * 2 -
            crossAxisSpacing * scale * (columns - 1)) /
        columns;
    // Matn bloki tizim shrift koeffitsienti bilan ham cho'ziladi — hisobga
    // olinmasa karta ostidagi nom/narx qirqilib qoladi.
    final height = width / coverAspect + textBlock * scale * textScale;
    if (height <= 0) return phoneRatio;
    return width / height;
  }

  /// Tizim shrift koeffitsienti (Sozlamalar > Displey > Shrift o'lchami).
  ///
  /// `.sp` allaqachon ekran kengligiga moslashadi, lekin tizim koeffitsienti
  /// uning ustiga ko'paytiriladi — qat'iy `.h` balandlikli konteynerlar shu
  /// sababli to'lib ketardi.
  double get textScale => MediaQuery.textScalerOf(this).scale(1);

  /// Gorizontal kitob ro'yxatining balandligi.
  ///
  /// Muqova o'lchami shriftga bog'liq emas, uning ostidagi matn bloki esa
  /// bog'liq — shuning uchun faqat matn qismi koeffitsientga ko'paytiriladi.
  /// [textBlock] telefon dizaynidagi matn bloki balandligi (`.h` bilan).
  double bookRowHeight({required double coverHeight, required double textBlock}) =>
      coverHeight + textBlock * textScale;

  /// Grid ustunlari soni — kitob kartalari va shunga o'xshash panjaralar uchun.
  int gridColumns({int phone = 2}) {
    final w = _screen.width;
    // Juda keng oynalar (Mac'da to'liq ekran, tashqi monitor): ustun sonini
    // oshirmasak kartalar 350dp gacha kattalashib ketadi.
    if (w >= 2200) return phone + 8;
    if (w >= 1800) return phone + 6;
    if (w >= 1400) return phone + 4;
    if (w >= 1100) return phone + 3;
    if (w >= 840) return phone + 2;
    if (w >= 600) return phone + 1;
    return phone;
  }
}

/// Kontentni planshetda markazda, cheklangan kenglikda ushlab turadi.
///
/// Telefonda hech narsa o'zgarmaydi — `maxWidth` cheksiz bo'lgani uchun
/// bola vidjet odatdagidek to'liq kenglikni egallaydi.
class ResponsiveCenter extends StatelessWidget {
  const ResponsiveCenter({super.key, required this.child, this.maxWidth});

  final Widget child;

  /// Berilmasa [ResponsiveContext.contentMaxWidth] ishlatiladi.
  final double? maxWidth;

  @override
  Widget build(BuildContext context) {
    final limit = maxWidth ?? context.contentMaxWidth;
    if (limit == double.infinity) return child;
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: limit),
        child: child,
      ),
    );
  }
}
