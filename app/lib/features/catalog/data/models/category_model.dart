import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

class CategoryModel extends Equatable {
  final String id;
  final LocalizedText name;
  final String? iconUrl;
  final int sortOrder;
  final bool isActive;

  /// Janrdagi kitoblar soni (v2 qidiruv: "128 ta"). Backend hali bermaydi
  /// (`GET /categories?withCounts=true` — BACKEND_API §3.22); bo'lmasa null.
  final int? bookCount;

  const CategoryModel({
    required this.id,
    required this.name,
    this.iconUrl,
    this.sortOrder = 0,
    this.isActive = true,
    this.bookCount,
  });

  factory CategoryModel.fromJson(Map<String, dynamic> json) {
    final count = json['bookCount'] ?? json['booksCount'];
    return CategoryModel(
      id: json['id'] as String? ?? '',
      name: LocalizedText.fromJson(json['name']),
      iconUrl: json['iconUrl'] as String?,
      sortOrder: json['sortOrder'] as int? ?? 0,
      isActive: json['isActive'] as bool? ?? true,
      bookCount: count is num ? count.toInt() : null,
    );
  }

  @override
  List<Object?> get props => [
    id,
    name,
    iconUrl,
    sortOrder,
    isActive,
    bookCount,
  ];
}
