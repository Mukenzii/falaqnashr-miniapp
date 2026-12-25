import '../../../catalog/data/models/book_model.dart';

/// Lightweight view model used by the home/market cards. It can be backed by a
/// local asset (legacy mock) or a network cover URL (catalog API).
class BookModel {
  final String id;
  final String title;
  final String author;
  final String imageAsset; // lokal asset yoki '' (network bo'lsa)
  final String? coverUrl; // backenddan keladigan muqova URL
  final double? price;
  final double? rating;
  final String? accessType; // FREE | SUBSCRIPTION | PURCHASE

  const BookModel({
    required this.id,
    required this.title,
    required this.author,
    this.imageAsset = '',
    this.coverUrl,
    this.price,
    this.rating,
    this.accessType,
  });

  /// Source for [BookCover]: prefers the network URL, falls back to the asset.
  String get imageSource =>
      (coverUrl != null && coverUrl!.isNotEmpty) ? coverUrl! : imageAsset;

  bool get isFree => accessType == AccessType.free || accessType == null;
  bool get isSubscription => accessType == AccessType.subscription;
  bool get isPurchase => accessType == AccessType.purchase;

  /// Maps a catalog API book into the card view model for [lang].
  factory BookModel.fromCatalog(CatalogBookModel book, String lang) {
    return BookModel(
      id: book.id,
      title: book.title.localize(lang),
      author: book.authorNames(lang),
      coverUrl: book.coverUrl,
      price: book.price?.toDouble(),
      rating: book.avgRating > 0 ? book.avgRating : null,
      accessType: book.accessType,
    );
  }
}
