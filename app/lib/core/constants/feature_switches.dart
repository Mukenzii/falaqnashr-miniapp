/// Reliz kalitlari — server sozlamasidan qat'i nazar build vaqtida
/// belgilanadigan funksiyalar.
library;

/// Payme Subscribe: saqlangan kartalar, karta bilan to'lov, avtomatik
/// uzaytirish va "To'lov kartalari" sahifasi.
///
/// 2026-11: prod Payme kassasida karta saqlash yopiq (`-31303
/// cards_cannot_be_saved`), shuning uchun reliz build'da **o'chiq** — to'lov
/// faqat Payme sahifasi orqali (v1 dagi kabi). Server `supportsAutoRenew`
/// yoki kartalar sozlamasini yoqsa ham bu build'da ko'rinmaydi.
///
/// Yoqish (masalan staging'da karta sinovi uchun):
/// `--dart-define=PAYME_CARDS=true`.
const bool kPaymeCardsEnabled = bool.fromEnvironment('PAYME_CARDS');
