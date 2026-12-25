import 'dart:js_interop';
import 'dart:js_interop_unsafe';

JSObject? get _webApp {
  final tg = globalContext.getProperty<JSAny?>('Telegram'.toJS);
  if (tg == null || !tg.isA<JSObject>()) return null;
  final app = (tg as JSObject).getProperty<JSAny?>('WebApp'.toJS);
  return app != null && app.isA<JSObject>() ? app as JSObject : null;
}

/// `Telegram.WebApp.initData`, or an empty string outside Telegram.
String telegramInitData() {
  final value = _webApp?.getProperty<JSAny?>('initData'.toJS);
  return value != null && value.isA<JSString>() ? (value as JSString).toDart : '';
}

/// Tells Telegram the app is ready and asks for the full-height view.
void telegramReady() {
  final app = _webApp;
  if (app == null) return;
  try {
    app.callMethod<JSAny?>('ready'.toJS);
    app.callMethod<JSAny?>('expand'.toJS);
  } catch (_) {}
  // Scrolling a page down must scroll the app, not drag the Mini App closed
  // (newer Telegram clients only).
  try {
    if (app.has('disableVerticalSwipes')) {
      app.callMethod<JSAny?>('disableVerticalSwipes'.toJS);
    }
  } catch (_) {}
}
