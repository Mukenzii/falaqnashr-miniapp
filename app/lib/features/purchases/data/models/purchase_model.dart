import 'package:equatable/equatable.dart';

/// Bir martalik xarid (MOBILE_FLUTTER doc §7):
/// `{ id, bookId, amount, status, paidAt }`. status: PENDING → PAID.
class PurchaseModel extends Equatable {
  final String id;
  final String bookId;
  final int amount; // UZS
  final String status; // PENDING | PAID
  final DateTime? paidAt;

  const PurchaseModel({
    required this.id,
    required this.bookId,
    this.amount = 0,
    this.status = 'PENDING',
    this.paidAt,
  });

  bool get isPaid => status == 'PAID';

  factory PurchaseModel.fromJson(Map<String, dynamic> json) {
    return PurchaseModel(
      id: json['id'] as String? ?? '',
      bookId: json['bookId'] as String? ?? '',
      amount: (json['amount'] as num?)?.toInt() ?? 0,
      status: json['status'] as String? ?? 'PENDING',
      paidAt: json['paidAt'] == null
          ? null
          : DateTime.tryParse(json['paidAt'] as String)?.toLocal(),
    );
  }

  @override
  List<Object?> get props => [id, bookId, amount, status, paidAt];
}
