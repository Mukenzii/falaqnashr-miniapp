class ApiConstants {
  ApiConstants._();

  /// Backend manzili. Standart — prod. Staging build:
  /// `flutter build apk -Pdemo=true --dart-define=API_BASE_URL=https://falaq.dinmuhammad.uz`
  /// (demo paketi `.demo` — prod ilova yonida alohida o'rnatiladi).
  static const String _configuredBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://api.falaqnashr.uz',
  );

  /// Staging'ga ulanganmi (sinov belgisi va staging qulayliklari uchun).
  static bool get isStaging => _sameOrigin
      ? _sameOriginStaging
      : !mainBaseUrl.contains('api.falaqnashr.uz');

  /// Web (Mini App) build: `--dart-define=API_BASE_URL=origin` means "the
  /// address the app is served from", so one build runs on any domain; the
  /// web server there forwards `/api/` to the backend. Such a build says
  /// whether that backend is the staging one with `API_STAGING=true`.
  static const bool _sameOrigin = _configuredBaseUrl == 'origin';
  static const bool _sameOriginStaging = bool.fromEnvironment('API_STAGING');

  static String get mainBaseUrl =>
      _sameOrigin ? Uri.base.origin : _configuredBaseUrl;
}
