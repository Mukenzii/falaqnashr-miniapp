import '../../../core/ui/app_icon.dart';

/// Reader v2 ikonkalari — `AppIcons`da yo'qlari. Path'lar dizayndan 1:1
/// (V2Reader*, ReaderSettings/Select/Sheets, Bookmarks, V2Quotes,
/// V2ShareQuote, V2RateBook).
class ReaderIcons {
  ReaderIcons._();

  /// V2 sarlavhalaridagi "Orqaga" (V2ReaderBars, V2Quotes).
  static const back = AppIconData('M15 5l-7 7 7 7');
  static const close = AppIconData('M6 6l12 12M18 6 6 18');

  /// V2ReaderFirst: "Varaqlash uchun chapga suring →".
  static const arrowRight = AppIconData('M5 12h14M15 8l4 4-4 4');

  /// "Lenta" rejimida (yuqoriga surish) — arrowRight'ning burilgani.
  static const arrowUp = AppIconData('M12 19V5M8 9l4-4 4 4');

  /// V2ReaderBars: tepa paneldagi to'ldirilgan xatcho'p.
  static const bookmarkBar = AppIconData(
    'M7 4h10v16l-5-3.5L7 20z',
    filled: true,
  );
  static const bookmarkBarOutline = AppIconData('M7 4h10v16l-5-3.5L7 20z');

  // ── Pastki panel (V2ReaderBars) ─────────────────────────────────────────
  static const contents = AppIconData('M4 6h16M4 12h10M4 18h13');
  static const quotes = AppIconData(
    'M5 17c0-4 1.5-7 5-9M14 17c0-4 1.5-7 5-9M5 17h4v-4H5zM14 17h4v-4h-4z',
  );
  static const listen = AppIconData(
    'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  );
  static const textSettings = AppIconData(
    'M3 19 8 5l5 14M4.8 14h6.4M14 19l3.5-9 3.5 9M15.1 16h4.8',
  );

  // ── Aa sozlamalar: qator oralig'i ───────────────────────────────────────
  static const lineDense = AppIconData('M5 8h14M5 11h14M5 14h14M5 17h9');
  static const lineNormal = AppIconData('M5 6.5h14M5 11h14M5 15.5h14M5 20h9');
  static const lineWide = AppIconData('M5 4.5h14M5 10.5h14M5 16.5h9');

  // ── Iqtibos / ulashish ──────────────────────────────────────────────────
  /// V2Quotes, V2ShareQuote, V2RateBook dagi ulashish.
  static const shareUp = AppIconData(
    'M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
  );

  /// V2Quotes "Boshqa amallar" (stroke 1.8).
  static const more = AppIconData('M5 12h.01M12 12h.01M19 12h.01');

  /// ReaderSheets "Ko'proq" (stroke 3).
  static const moreDots = AppIconData('M6 12h.01M12 12h.01M18 12h.01');
  static const edit = AppIconData('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');

  /// Belgilash paneli "Nusxa".
  static const copy = AppIconData('M8 8h11v12H8zM5 16V4h11');

  /// V2ShareQuote "Nusxa".
  static const copyAlt = AppIconData('M9 9h10v11H9zM5 15V4h10');
  static const stories = AppIconData(
    'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  );
  static const save = AppIconData('M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14');

  /// Ochiq kitob (Bookmarks "Joriy joy" — chiziqli, Mundarija joriy bob —
  /// to'ldirilgan).
  static const bookOpen = AppIconData(
    'M3 5.5c3-1 6-.7 9 1.3 3-2 6-2.3 9-1.3V19c-3-1-6-.7-9 1.3-3-2-6-2.3-9-1.3z',
  );
  static const bookOpenFilled = AppIconData(
    'M3 5.5c3-1 6-.7 9 1.3 3-2 6-2.3 9-1.3V19c-3-1-6-.7-9 1.3-3-2-6-2.3-9-1.3z',
    filled: true,
  );

  /// V2RateBook yulduzi (5.9 burchakli — AppIcons.star'dan farqli).
  static const star = AppIconData(
    'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z',
    filled: true,
  );

  // ── Iqtibos turkumlari (ReaderSelect) ───────────────────────────────────
  static const catImportant = AppIconData('M6 21V4h11l-2.2 4L17 12H6');
  static const catIdea = AppIconData(
    'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  );
  static const catQuestion = AppIconData(
    'M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 17.5h.01',
  );
  static const catFavorite = AppIconData(
    'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  );
  static const catMemorize = AppIconData(
    'M4.5 12a7.5 7.5 0 0 1 12.8-5.3M19.5 12a7.5 7.5 0 0 1-12.8 5.3M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4',
  );
}
