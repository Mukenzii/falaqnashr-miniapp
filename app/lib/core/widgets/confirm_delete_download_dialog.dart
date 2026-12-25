import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../localization/locale_keys.g.dart';

/// Yuklab olingan kontentni o'chirishdan OLDIN tasdiq so'raydi.
///
/// Yuklama yuzlab MB bo'lishi mumkin — tasodifan bosilgan bitta tugma bilan
/// o'chib ketmasin (qayta yuklash internet va vaqt talab qiladi).
/// `true` — foydalanuvchi "O'chirish"ni tasdiqladi.
Future<bool> confirmDeleteDownload(
  BuildContext context, {
  required String message,
}) async {
  final isDark = Theme.of(context).brightness == Brightness.dark;
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (context) {
      return AlertDialog(
        backgroundColor: isDark ? const Color(0xFF1D2027) : Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16.r),
        ),
        title: Text(
          LocaleKeys.download_delete_title.tr(),
          style: TextStyle(
            fontFamily: 'Inter',
            fontSize: 18.sp,
            fontWeight: FontWeight.w700,
            color: isDark ? Colors.white : const Color(0xFF0F1115),
          ),
        ),
        content: Text(
          message,
          style: TextStyle(
            fontFamily: 'Inter',
            fontSize: 14.sp,
            color: isDark ? Colors.white70 : const Color(0xFF4A4D54),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(
              LocaleKeys.download_cancel.tr(),
              style: TextStyle(
                fontFamily: 'Inter',
                color: isDark ? Colors.white54 : Colors.black54,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.redAccent,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8.r),
              ),
            ),
            child: Text(
              LocaleKeys.download_delete.tr(),
              style: const TextStyle(
                fontFamily: 'Inter',
                color: Colors.white,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      );
    },
  );
  return confirmed == true;
}

/// Kitob yuklamasi uchun tasdiq matni ([size] — "258 Mb", bo'lmasa bo'sh).
String deleteBookDownloadMessage(String title, [String size = '']) => size.isEmpty
    ? LocaleKeys.download_delete_confirm_book.tr(args: [title])
    : LocaleKeys.download_delete_confirm_book_size.tr(args: [title, size]);
