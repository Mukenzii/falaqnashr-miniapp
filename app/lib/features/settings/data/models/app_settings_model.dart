import '../../../../core/utils/localized_text.dart';

/// GET /api/v1/settings javobidagi `data.contacts` bloki uchun modellar.
///
/// Javob shakli:
/// ```json
/// { "data": { "contacts": {
///     "phones": ["+998 ..."],
///     "socials": [{ "name": "Telegram ...", "link": "https://t.me/..." }]
/// } } }
/// ```
class SocialLinkModel {
  final String name;
  final String link;

  const SocialLinkModel({required this.name, required this.link});

  factory SocialLinkModel.fromJson(Map<String, dynamic> json) {
    return SocialLinkModel(
      name: (json['name'] ?? '').toString(),
      link: (json['link'] ?? '').toString(),
    );
  }
}

class AppContactsModel {
  final List<String> phones;
  final List<SocialLinkModel> socials;

  const AppContactsModel({required this.phones, required this.socials});

  factory AppContactsModel.fromJson(Map<String, dynamic> json) {
    final rawPhones = json['phones'];
    final rawSocials = json['socials'];
    return AppContactsModel(
      phones: rawPhones is List
          ? rawPhones
              .map((e) => e.toString())
              .where((e) => e.trim().isNotEmpty)
              .toList()
          : const <String>[],
      socials: rawSocials is List
          ? rawSocials
              .whereType<Map>()
              .map((e) => SocialLinkModel.fromJson(
                    e.map((k, v) => MapEntry(k.toString(), v)),
                  ))
              .where((e) => e.link.trim().isNotEmpty)
              .toList()
          : const <SocialLinkModel>[],
    );
  }
}

/// "Yordam" sahifasi ma'lumoti. Manba — `GET /api/v1/settings` javobidagi
/// ixtiyoriy `data.support` bloki; u bo'lmasa mavjud `data.contacts`dan
/// yig'iladi. Kutilayotgan shakl:
/// ```json
/// { "data": {
///   "contacts": { ... },
///   "support": {
///     "phones": ["+998 99 011 66 06"],
///     "email": "support@falaq.uz",
///     "telegram": "https://t.me/falaqnashr",
///     "instagram": "https://www.instagram.com/falaqnashr/",
///     "website": "https://falaq.uz",
///     "workingHours": { "uz": "Du–Ju, 9:00–18:00", "ru": "Пн–Пт, 9:00–18:00", "en": "Mon–Fri, 9:00–18:00" },
///     "faq": [ { "question": { "uz": "..." }, "answer": { "uz": "..." } } ]
///   }
/// } }
/// ```
class SupportFaqItem {
  final LocalizedText question;
  final LocalizedText answer;

  const SupportFaqItem({required this.question, required this.answer});
}

class SupportInfoModel {
  final List<String> phones;
  final String? email;
  final List<SocialLinkModel> socials;
  final LocalizedText workingHours;
  final List<SupportFaqItem> faq;

  const SupportInfoModel({
    this.phones = const [],
    this.email,
    this.socials = const [],
    this.workingHours = const LocalizedText({}),
    this.faq = const [],
  });

  bool get isEmpty =>
      phones.isEmpty && (email ?? '').isEmpty && socials.isEmpty && faq.isEmpty;

  static String? _str(dynamic v) {
    final s = v?.toString().trim();
    return s == null || s.isEmpty ? null : s;
  }

  factory SupportInfoModel.from({
    Map<String, dynamic>? support,
    required AppContactsModel contacts,
  }) {
    final j = support ?? const <String, dynamic>{};
    final phones = <String>[
      if (j['phones'] is List)
        ...(j['phones'] as List).map(_str).whereType<String>(),
      if (_str(j['phone']) != null) _str(j['phone'])!,
    ];
    final socials = <SocialLinkModel>[
      for (final key in const ['telegram', 'instagram', 'website'])
        if (_str(j[key]) != null)
          SocialLinkModel(name: key, link: _str(j[key])!),
    ];
    // `support` blokida yo'q bo'lgan havolalar `contacts.socials`dan.
    for (final s in contacts.socials) {
      if (!socials.any((e) => e.link == s.link)) socials.add(s);
    }
    final faqRaw = j['faq'];
    return SupportInfoModel(
      phones: phones.isNotEmpty ? phones : contacts.phones,
      email: _str(j['email']),
      socials: socials,
      workingHours: LocalizedText.fromJson(j['workingHours']),
      faq: faqRaw is List
          ? faqRaw
                .whereType<Map>()
                .map(
                  (m) => SupportFaqItem(
                    question: LocalizedText.fromJson(m['question']),
                    answer: LocalizedText.fromJson(m['answer']),
                  ),
                )
                .where((f) => !f.question.isEmpty && !f.answer.isEmpty)
                .toList()
          : const [],
    );
  }
}

class AppSettingsModel {
  final AppContactsModel contacts;
  final SupportInfoModel support;

  /// Xom `data` — oxirgi muvaffaqiyatli javobni keshlash uchun.
  final Map<String, dynamic> raw;

  const AppSettingsModel({
    required this.contacts,
    this.support = const SupportInfoModel(),
    this.raw = const {},
  });

  factory AppSettingsModel.fromJson(Map<String, dynamic> json) {
    final c = json['contacts'];
    final contacts = c is Map
        ? AppContactsModel.fromJson(c.map((k, v) => MapEntry(k.toString(), v)))
        : const AppContactsModel(phones: [], socials: []);
    final s = json['support'];
    return AppSettingsModel(
      contacts: contacts,
      support: SupportInfoModel.from(
        support: s is Map ? s.map((k, v) => MapEntry(k.toString(), v)) : null,
        contacts: contacts,
      ),
      raw: json,
    );
  }
}
