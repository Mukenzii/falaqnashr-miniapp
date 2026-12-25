import 'dart:collection';
import 'dart:typed_data';

/// Deshifrlangan E-KITOB baytlarining kichik xotira (RAM) keshi — sessiya
/// davomida shu kitob qayta ochilganda (reader → orqaga → reader, tinglash ↔
/// o'qish) fayl qayta yuklanmaydi va qayta deshifrlanmaydi.
///
/// Diskka HECH NARSA yozilmaydi (doc §8 — ochiq baytlar faqat xotirada).
/// Kalit fayl versiyasini aniq ifodalaydi:
/// * online — `/content` javobidagi fayl yo'li (signed query'siz) + IV:
///   `/content` har safar CHAQIRILADI (kirish huquqi tekshiruvi saqlanadi),
///   faqat undan keyingi yuklash + deshifrlash o'tkazib yuboriladi;
/// * offline — lokal fayl yo'li + hajmi + o'zgargan vaqti + IV.
///
/// Faqat EBOOK uchun (audio boblari yuzlab MB — ular stream qilinadi).
class DecryptedContentCache {
  DecryptedContentCache._();
  static final DecryptedContentCache instance = DecryptedContentCache._();

  static const int _maxEntries = 3;
  static const int _maxBytes = 64 * 1024 * 1024;

  final LinkedHashMap<String, Uint8List> _entries =
      LinkedHashMap<String, Uint8List>();

  /// Online/preview kalit. [url]ning faqat yo'li olinadi (imzo har safar
  /// boshqa bo'ladi), IV fayl qayta shifrlanganda o'zgaradi.
  static String onlineKey(
    String bookId,
    String format,
    String url,
    String iv, {
    String kind = 'full',
    int chapterIndex = 0,
  }) {
    final uri = Uri.tryParse(url);
    final path = uri == null ? url : '${uri.host}${uri.path}';
    return '$kind|$bookId|$format|$chapterIndex|$path|$iv';
  }

  Uint8List? get(String key) {
    final hit = _entries.remove(key);
    if (hit != null) _entries[key] = hit; // LRU: oxirga o'tkazamiz
    return hit;
  }

  void put(String key, Uint8List bytes) {
    if (bytes.lengthInBytes > _maxBytes) return;
    _entries.remove(key);
    _entries[key] = bytes;
    var total = 0;
    for (final b in _entries.values) {
      total += b.lengthInBytes;
    }
    while (_entries.length > _maxEntries || total > _maxBytes) {
      final oldest = _entries.keys.first;
      total -= _entries.remove(oldest)!.lengthInBytes;
    }
  }

  /// Masalan logout'da yoki xotira tanqisligida.
  void clear() => _entries.clear();
}
