import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../../core/router/app_bottom_nav.dart' show openContinueTarget;
import '../../../core/router/app_routes.dart';
import '../../../core/services/audio_player_service.dart';
import '../../../core/services/review_mode_service.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../../../core/utils/localized_text.dart';
import '../../../core/widgets/guest_login_sheet.dart';
import '../../../core/widgets/premium_sheet.dart';
import '../../../injection_container.dart';
import '../../catalog/data/models/book_model.dart';
import '../../market/domain/book_access_cache.dart';
import 'continue_target.dart';
import 'home_subscription.dart';
import 'widgets/v2_kit.dart';

/// Asosiy sahifadagi umumiy o'tishlar.
class HomeActions {
  HomeActions._();

  static DateTime? _lastNavAt;

  /// Tez-tez (ikki marta) bosishdan himoya: oxirgi o'tishdan 700 ms o'tmagan
  /// bo'lsa `false` — sahifa ikki marta ochilmaydi.
  static bool tryNavigate() {
    final now = DateTime.now();
    final last = _lastNavAt;
    if (last != null && now.difference(last) < const Duration(milliseconds: 700)) {
      return false;
    }
    _lastNavAt = now;
    return true;
  }

  static void openBook(BuildContext context, String bookId) {
    if (bookId.isEmpty || !tryNavigate()) return;
    context.push(AppRoutes.bookDetails, extra: bookId);
  }

  static void _pushBook(BuildContext context, String bookId) {
    if (bookId.isEmpty) return;
    context.push(AppRoutes.bookDetails, extra: bookId);
  }

  /// Audio kartadagi "Tinglash" (▶) tugmasi:
  /// - joriy audio shu kitob bo'lsa — pleyer;
  /// - mehmon — kirish taklifi;
  /// - obunadagi kitob va obuna audioni qamramasa — V2Premium varag'i
  ///   (Silver → "Tinglash uchun Gold kerak", obunasiz → "Bu kitob obunada");
  /// - sotib olinmagan PURCHASE kitob — kitob sahifasi (xarid oqimi o'sha yerda);
  /// - aks holda pleyer ochiladi (kontentni pleyer o'zi yuklaydi).
  static Future<void> playAudio(
    BuildContext context,
    CatalogBookModel book,
    HomeSubscriptionInfo? sub,
  ) async {
    if (!tryNavigate()) return;
    final audio = AudioPlayerService.instance;
    if (audio.isBookActiveNotifier.value && audio.currentBookId == book.id) {
      await openContinueTarget(
        context,
        ContinueTargetService.instance.target.value,
      );
      return;
    }
    final loggedIn = sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    if (!loggedIn) {
      showGuestLoginSheet(context);
      return;
    }
    final lang = apiLangFromLocale(context.locale);
    final title = book.title.localize(lang);
    final paymentHidden = sl<ReviewModeService>().isPaymentHidden;
    if (!paymentHidden) {
      if (book.isSubscription) {
        // Bosh sahifadagi holat eskirgan bo'lishi mumkin (masalan premium
        // varaqdan obuna sotib olib qaytgan) — rad etishdan oldin qayta o'qiymiz.
        if (sub != null && sub.subsKnown && !sub.coversAudio) {
          sub = await HomeSubscriptionInfo.load();
          if (!context.mounted) return;
        }
        if (sub == null || !sub.subsKnown) {
          _pushBook(context, book.id);
          return;
        }
        if (!sub.coversAudio) {
          final seconds = audioSecondsOf(book);
          await showPremiumSheet(
            context,
            kind: sub.hasActive
                ? PremiumSheetKind.gold
                : PremiumSheetKind.subscription,
            bookTitle: title,
            coverUrl: book.coverUrl,
            detail: seconds == null ? null : formatListenDuration(seconds),
          );
          return;
        }
      } else if (book.isPurchase &&
          !BookAccessCache.instance.isPurchased(book.id)) {
        _pushBook(context, book.id);
        return;
      }
    }
    if (!context.mounted) return;
    await context.push(
      AppRoutes.ebookListen,
      extra: {
        'bookId': book.id,
        'isPreview': false,
        'title': title,
        'author': book.authorNames(lang),
        'coverUrl': book.coverUrl,
        'hasEbook': book.hasEbook,
        'isSaved': book.isSaved,
      },
    );
    await ContinueTargetService.instance.refresh();
  }
}
