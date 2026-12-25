/// Ulashiladigan (va tashqaridan kelib ilovani ochadigan) havolalar.
///
/// Bu manzillar saytdagi yo'llar bilan bir xil bo'lishi shart:
/// App Links (`assetlinks.json`) va Universal Links
/// (`apple-app-site-association`) aynan shu yo'llarni tekshiradi.
/// Marshrut tomonidagi juftligi — `AppRoutes.bookDeepLink`.
class ShareLinks {
  ShareLinks._();

  static const String webBase = 'https://falaqnashr.uz';

  /// `https://falaqnashr.uz/book/<slug yoki id>`
  ///
  /// Ilova o'rnatilgan bo'lsa havola to'g'ridan-to'g'ri kitob sahifasini
  /// ochadi, aks holda brauzerda sayt ko'rinadi.
  ///
  /// [slug] berilgan bo'lsa o'sha ishlatiladi ("odam-bolish-qiyin") — havola
  /// o'qish uchun qulay bo'ladi. Backend `/books/:idOrSlug` da ikkalasini ham
  /// qabul qiladi, shuning uchun eski (id'li) havolalar ham ishlayveradi.
  static String book(String id, {String? slug}) {
    final value = (slug != null && slug.trim().isNotEmpty) ? slug.trim() : id;
    return '$webBase/book/$value';
  }
}
