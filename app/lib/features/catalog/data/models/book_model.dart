import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';
import 'author_model.dart';
import 'category_model.dart';
import 'collection_model.dart';
import 'edition_model.dart';

/// Access model for a book (MOBILE_FLUTTER doc §5).
/// `FREE` → bepul · `SUBSCRIPTION` → obuna bilan · `PURCHASE` → sotib olish.
class AccessType {
  AccessType._();
  static const String free = 'FREE';
  static const String subscription = 'SUBSCRIPTION';
  static const String purchase = 'PURCHASE';
}

class CatalogBookModel extends Equatable {
  final String id;

  /// Backend generatsiya qiladigan chiroyli identifikator ("odam-bolish-qiyin").
  /// Ulashish havolasida id o'rniga shu ishlatiladi; backend `/books/:idOrSlug`
  /// da ikkalasini ham qabul qiladi. Eski javoblarda bo'lmasligi mumkin.
  final String? slug;

  final LocalizedText title;
  final LocalizedText? description;
  final String? coverUrl;
  final String accessType; // FREE | SUBSCRIPTION | PURCHASE
  final int? price; // UZS, whole sums. null unless PURCHASE.
  final int? publishedYear;
  final String? isbn;
  final int sortOrder;
  final String? status; // PUBLISHED | DRAFT | PROCESSING
  final double avgRating;
  final int reviewCount;
  final List<AuthorModel> authors; // mualliflar massivi (bo'sh ham bo'lishi mumkin)
  final List<CategoryModel> categories;
  final List<CollectionModel> collections;
  final List<EditionModel> editions;
  final bool isSaved;

  const CatalogBookModel({
    required this.id,
    this.slug,
    required this.title,
    this.description,
    this.coverUrl,
    this.accessType = AccessType.free,
    this.price,
    this.publishedYear,
    this.isbn,
    this.sortOrder = 0,
    this.status,
    this.avgRating = 0,
    this.reviewCount = 0,
    this.authors = const [],
    this.categories = const [],
    this.collections = const [],
    this.editions = const [],
    this.isSaved = false,
  });

  bool get isFree => accessType == AccessType.free;
  bool get isSubscription => accessType == AccessType.subscription;
  bool get isPurchase => accessType == AccessType.purchase;

  /// Mavjud (o'qish/tinglash mumkin) format — "Tez orada" nashri hisobga
  /// olinmaydi.
  bool get hasAudio => editions.any((e) => e.isAudio && !e.isComingSoon);
  bool get hasEbook => editions.any((e) => e.isEbook && !e.isComingSoon);

  /// Birinchi muallif (muqova/bio kartasi uchun) yoki null.
  AuthorModel? get primaryAuthor => authors.isNotEmpty ? authors.first : null;

  /// Mualliflar ismlari vergul bilan birlashtirilgan (bo'sh bo'lsa '').
  String authorNames(String lang) =>
      authors.map((a) => a.name.localize(lang)).join(', ');

  /// Namuna formatlari `editions[].hasPreview` dan; server maydonni
  /// yubormasa — `null` (ilova so'rov bilan tekshiradi).
  ({bool ebook, bool audio})? get previewFlags {
    if (!editions.any((e) => e.hasPreview != null)) return null;
    bool has(bool Function(EditionModel) f) =>
        editions.any((e) => f(e) && !e.isComingSoon && e.hasPreview == true);
    return (ebook: has((e) => e.isEbook), audio: has((e) => e.isAudio));
  }

  EditionModel? get audioEdition {
    for (final e in editions) {
      if (e.isAudio) return e;
    }
    return null;
  }

  EditionModel? get ebookEdition {
    for (final e in editions) {
      if (e.isEbook) return e;
    }
    return null;
  }

  factory CatalogBookModel.fromJson(Map<String, dynamic> json) {
    List<T> parseList<T>(dynamic raw, T Function(Map<String, dynamic>) fromItem) {
      if (raw is List) {
        return raw.whereType<Map<String, dynamic>>().map(fromItem).toList();
      }
      return const [];
    }

    // `avgRating` arrives as a string ("4.80") or sometimes a number / null.
    double parseRating(dynamic raw) {
      if (raw is num) return raw.toDouble();
      if (raw is String) return double.tryParse(raw) ?? 0;
      return 0;
    }

    // COMING_SOON nashr `editions[]` ga kirmaydi — server uni
    // `comingSoonFormats: ["AUDIO"]` bilan bildiradi (BACKEND_API §3.17).
    // Kitob sahifasidagi "Tez orada" tanlagichi nashr yozuviga tayanadi,
    // shuning uchun shu formatlar uchun bo'sh "Tez orada" nashri yasaladi.
    final editions = [...parseList(json['editions'], EditionModel.fromJson)];
    final soon = json['comingSoonFormats'];
    if (soon is List) {
      for (final f in soon.whereType<String>()) {
        final format = f.toUpperCase();
        if (editions.any((e) => e.format == format)) continue;
        editions.add(EditionModel(id: '', format: format, status: 'COMING_SOON'));
      }
    }

    return CatalogBookModel(
      id: json['id'] as String? ?? '',
      slug: (json['slug'] as String?)?.trim().isEmpty ?? true
          ? null
          : (json['slug'] as String).trim(),
      title: LocalizedText.fromJson(json['title']),
      description:
          json['description'] == null ? null : LocalizedText.fromJson(json['description']),
      coverUrl: json['coverUrl'] as String?,
      accessType: json['accessType'] as String? ?? AccessType.free,
      price: (json['price'] as num?)?.toInt(),
      publishedYear: (json['publishedYear'] as num?)?.toInt(),
      isbn: json['isbn'] as String?,
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
      status: json['status'] as String?,
      avgRating: parseRating(json['avgRating']),
      reviewCount: (json['reviewCount'] as num?)?.toInt() ?? 0,
      authors: parseList(json['authors'], AuthorModel.fromJson),
      categories: parseList(json['categories'], CategoryModel.fromJson),
      collections: parseList(json['collections'], CollectionModel.fromJson),
      editions: editions,
      isSaved: json['isSaved'] as bool? ?? false,
    );
  }

  @override
  List<Object?> get props => [
        id,
        slug,
        title,
        description,
        coverUrl,
        accessType,
        price,
        publishedYear,
        isbn,
        sortOrder,
        status,
        avgRating,
        reviewCount,
        authors,
        categories,
        collections,
        editions,
        isSaved,
      ];
}
