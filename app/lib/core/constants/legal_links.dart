import 'package:url_launcher/url_launcher.dart';

/// Ilova uchun rasmiy huquqiy va shartnoma havolalari.
class LegalLinks {
  LegalLinks._();

  /// Maxfiylik siyosati (Privacy Policy)
  static const String privacyPolicy = 'https://falaqnashr.uz/privacy';

  /// Foydalanish shartlari (Terms of Service / Terms of Use)
  static const String termsOfService = 'https://falaqnashr.uz/terms';

  /// Ommaviy oferta (Public Offer)
  static const String publicOffer = 'https://falaqnashr.uz/offer';

  /// Havolani tashqi brauzerda xavfsiz ochish yordamchisi.
  static Future<bool> open(String urlString) async {
    try {
      final uri = Uri.parse(urlString);
      return await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      return false;
    }
  }
}
