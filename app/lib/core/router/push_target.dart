import 'app_routes.dart';

/// Push xabarnoma `data` sidan ilova ichidagi manzil (BACKEND_API §4.7).
///
/// `MainShell` (fon/yopiq holatdan bosilganda) va `Application` (ilova
/// ochiq turganda chiqqan toast bosilganda) bir xil qoidadan foydalanadi.
///
/// Ustuvorlik: kitob id (`refId` va h.k.) → havoladagi `/book/<id>` →
/// `falaq://subscription | rewards | achievements`. Noma'lum — `null`
/// (ilova shunchaki ochiladi).
class PushTarget {
  const PushTarget._({this.bookId, this.route});

  /// Kitob sahifasi ochiladi.
  final String? bookId;

  /// Kitobga bog'liq bo'lmagan manzil: [AppRoutes.subscription],
  /// [AppRoutes.gamRewards] yoki [AppRoutes.achievements] (tab).
  final String? route;

  static PushTarget? fromData(Map<String, dynamic> data) {
    if (data.isEmpty) return null;
    final bookId = _bookId(data);
    if (bookId != null) return PushTarget._(bookId: bookId);
    final route = _route(data);
    if (route != null) return PushTarget._(route: route);
    return null;
  }

  static String? _str(Object? v) {
    final s = v?.toString().trim();
    return (s == null || s.isEmpty) ? null : s;
  }

  static const _linkKeys = ['deep_link', 'deepLink', 'url', 'link', 'route', 'path'];

  static String? _bookId(Map<String, dynamic> data) {
    // `refId` faqat kitob uchun (§4.7). Agar server `refType` yuborsa va u
    // kitob bo'lmasa (BADGE, GIFT…) — id'ni kitob deb ochmaymiz.
    final refType = _str(data['refType'])?.toUpperCase();
    final refIsBook = refType == null || refType == 'BOOK';

    // 1. To'g'ridan-to'g'ri kalitlar.
    if (refIsBook) {
      final ref = _str(data['refId']);
      if (ref != null) return ref;
    }
    for (final key in ['bookId', 'book_id', 'bookID']) {
      final val = _str(data[key]);
      if (val != null) return val;
    }

    // 2. type REMINDER / NEW_BOOK / BOOK / EBOOK + id.
    final type = _str(data['type'])?.toUpperCase();
    if (type == 'REMINDER' ||
        type == 'NEW_BOOK' ||
        type == 'BOOK' ||
        type == 'EBOOK') {
      final id = _str(data['id']);
      if (id != null) return id;
    }

    // 3. Havola: `falaqnashr.uz/book/123`, `/book/123`, `falaq://book/123`.
    for (final key in _linkKeys) {
      final val = data[key]?.toString();
      if (val == null) continue;
      final match = RegExp(r'/book/([^/?#]+)').firstMatch(val);
      if (match != null) return match.group(1);
    }

    // 4. action == 'book' + id.
    if (data['action'] == 'book') {
      final id = _str(data['id']);
      if (id != null) return id;
    }
    return null;
  }

  static String? _route(Map<String, dynamic> data) {
    for (final key in _linkKeys) {
      final val = _str(data[key]);
      if (val == null) continue;
      final uri = Uri.tryParse(val);
      if (uri == null || uri.scheme != 'falaq') continue;
      final segs = [
        if (uri.host.isNotEmpty) uri.host,
        ...uri.pathSegments.where((e) => e.isNotEmpty),
      ];
      if (segs.isEmpty) continue;
      switch (segs.first) {
        case 'subscription':
          return AppRoutes.subscription;
        case 'rewards':
          return AppRoutes.gamRewards;
        case 'achievements':
          return AppRoutes.achievements;
      }
    }
    return null;
  }
}
