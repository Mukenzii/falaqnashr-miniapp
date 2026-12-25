/// Kitob matnini nusxalash/ulashish chegarasi (DRM).
///
/// Butun sahifani (va shu yo'l bilan butun kitobni) ko'chirib olish
/// mumkin bo'lmasin — faqat qisqa iqtibos. Chegaradan oshsa matn jimgina
/// kesilmaydi, foydalanuvchiga ogohlantirish ko'rsatiladi.
class ReaderCopyPolicy {
  ReaderCopyPolicy._();

  static const int maxChars = 300;

  static bool allows(String text) {
    final length = text.trim().length;
    return length > 0 && length <= maxChars;
  }
}
