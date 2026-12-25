import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

class CollectionModel extends Equatable {
  final String id;
  final LocalizedText name;
  final LocalizedText? description;
  final String? coverUrl;
  final int sortOrder;
  final bool isExclusive;
  final bool isActive;

  const CollectionModel({
    required this.id,
    required this.name,
    this.description,
    this.coverUrl,
    this.sortOrder = 0,
    this.isExclusive = false,
    this.isActive = true,
  });

  factory CollectionModel.fromJson(Map<String, dynamic> json) {
    return CollectionModel(
      id: json['id'] as String? ?? '',
      name: LocalizedText.fromJson(json['name']),
      description:
          json['description'] == null ? null : LocalizedText.fromJson(json['description']),
      coverUrl: json['coverUrl'] as String?,
      sortOrder: json['sortOrder'] as int? ?? 0,
      isExclusive: json['isExclusive'] as bool? ?? false,
      isActive: json['isActive'] as bool? ?? true,
    );
  }

  @override
  List<Object?> get props =>
      [id, name, description, coverUrl, sortOrder, isExclusive, isActive];
}
