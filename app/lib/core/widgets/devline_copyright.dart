import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../constants/legal_links.dart';

/// "© 2026 Devline." — ishlab chiquvchi belgisi (profil sahifasining pastida).
///
/// Ixcham, lekin aniq ko'rinadigan matn; bosilganda Devline sayti tashqi brauzerda
/// ochiladi. Yil qurilma sanasidan olinadi — har yili qo'lda yangilash shart
/// emas.
class DevlineCopyright extends StatelessWidget {
  const DevlineCopyright({super.key});

  static const String siteUrl = 'https://devline.uz/';

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    // Aniq ko'rinib turadigan, lekin asosiy matndan sokinroq rang.
    final color = isDark ? Colors.white70 : const Color(0xFF4B5563);

    return Semantics(
      link: true,
      label: 'Devline — devline.uz',
      excludeSemantics: true,
      child: InkWell(
        onTap: () => LegalLinks.open(siteUrl),
        borderRadius: BorderRadius.circular(8.r),
        child: Padding(
          // Matn kichik — bosish maydoni barmoq uchun yetarli bo'lsin.
          padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 10.h),
          child: Text(
            '© ${DateTime.now().year} Devline.',
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 13.sp,
              fontWeight: FontWeight.w500,
              letterSpacing: 0.2,
              color: color,
            ),
          ),
        ),
      ),
    );
  }
}
