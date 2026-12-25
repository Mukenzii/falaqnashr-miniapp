import 'package:flutter/widgets.dart';
import 'package:equatable/equatable.dart';

/// Converts an app [Locale] into the API's `x-lang` code:
/// `uz` · `uz-Cyrl` · `ru` · `en`. Used to localize content fields.
String apiLangFromLocale(Locale locale) {
  if (locale.languageCode == 'uz' && (locale.scriptCode == 'Cyrl' || locale.countryCode == 'Cyrl')) {
    return 'uz-Cyrl';
  }
  return locale.languageCode;
}

/// Multilingual content field from the API, e.g.
/// `{ "uz": "O'tkan kunlar", "uz-Cyrl": "Ўтган кунлар" }`.
///
/// The backend returns the full object and the app picks the script it needs
/// (see MOBILE_FLUTTER doc §2). Use [localize] at display time.
class LocalizedText extends Equatable {
  final Map<String, String> values;

  const LocalizedText(this.values);

  factory LocalizedText.fromJson(dynamic json) {
    if (json is Map) {
      return LocalizedText(
        json.map((key, value) => MapEntry(key.toString(), value?.toString() ?? '')),
      );
    }
    if (json is String) {
      return LocalizedText({'uz': json});
    }
    return const LocalizedText({});
  }

  /// Returns the value for [lang], falling back to `uz`, then any first value.
  /// For `ru` (and `uz-Cyrl`) the Cyrillic variant is preferred over Latin,
  /// since backend content often lacks a real `ru` translation.
  String localize(String lang) {
    if (values.isEmpty) return '';
    final direct = values[lang];
    if (direct != null && direct.isNotEmpty) return direct;
    if (lang == 'ru') {
      final cyrl = values['uz-Cyrl'];
      if (cyrl != null && cyrl.isNotEmpty) return cyrl;
    }
    return values['uz'] ?? values.values.first;
  }

  bool get isEmpty => values.isEmpty;

  Map<String, dynamic> toJson() => values;

  @override
  List<Object?> get props => [values];
}
