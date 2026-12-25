import 'package:equatable/equatable.dart';

import '../../../../core/utils/localized_text.dart';
import 'subscription_plan_model.dart' show parseFormats;

/// Foydalanuvchining obunasi (`GET /subscriptions/me` elementi):
/// `{ id, planId, status, startsAt, expiresAt, createdAt, formats, source,
/// plan: { id, tier, name, periodMonths } }`.
class UserSubscriptionModel extends Equatable {
  final String id;
  final String? planId;
  final String status; // ACTIVE | PENDING | CANCELLED | EXPIRED
  final DateTime? startsAt;
  final DateTime? expiresAt;
  final DateTime? createdAt;

  /// Xarid vaqtidagi qamrov snapshot'i (`AUDIO` / `EBOOK`). Eski backendda
  /// maydon yo'q → bo'sh ro'yxat = cheklov noma'lum (hammasi ruxsat).
  final List<String> formats;

  /// `PAYMENT` | `REWARD` | `PRIZE` | `TRIAL` (eski backendda `null`).
  final String? source;

  /// Embed tarif (`plan`): daraja, nom va oylar — tarif katalogdan
  /// o'chirilgan bo'lsa ham ko'rsatish uchun.
  final String? planTier;
  final LocalizedText? planName;
  final int? planPeriodMonths;

  /// Muddat tugaganda saqlangan kartadan avtomatik uzaytiriladimi (Payme
  /// Subscribe). Server bayroqni ko'pi bilan bitta elementda `true` qiladi.
  final bool autoRenew;

  /// Avtomatik yechiladigan karta (`renewCard.id`). `autoRenew: false` yoki
  /// karta o'chirilgan bo'lsa server `renewCard: null` beradi. Asosiy karta
  /// (`cards[].isDefault`) bilan doim teng emas — yechiladigan karta shu.
  final String? renewCardId;

  /// `renewCard.maskedNumber` (`860006******6311`).
  final String? renewCardMasked;

  /// Yechiladigan kartaning oxirgi 4 raqami.
  String? get renewCardLast4 {
    final d = (renewCardMasked ?? '').replaceAll(RegExp(r'[^0-9]'), '');
    return d.length >= 4 ? d.substring(d.length - 4) : null;
  }

  const UserSubscriptionModel({
    required this.id,
    this.planId,
    required this.status,
    this.startsAt,
    this.expiresAt,
    this.createdAt,
    this.formats = const [],
    this.source,
    this.planTier,
    this.planName,
    this.planPeriodMonths,
    this.autoRenew = false,
    this.renewCardId,
    this.renewCardMasked,
  });

  bool get isActive {
    final s = status.trim().toUpperCase();
    if (s != 'ACTIVE') return false;
    if (expiresAt == null) return true;
    return expiresAt!.toUtc().isAfter(DateTime.now().toUtc());
  }

  /// Haqiqiy to'lov bilan olinganmi (sovg'a/sovrin/sinov emas). Eski
  /// backendda `source` yo'q → to'lov deb hisoblanadi.
  bool get isPaidSource => source == null || source == 'PAYMENT';

  /// Obuna [format]ni (`AUDIO`/`EBOOK`) qamraydimi. `formats` noma'lum bo'lsa
  /// (eski backend) — qamraydi deb hisoblaymiz; haqiqiy javobni server beradi.
  bool coversFormat(String format) =>
      formats.isEmpty || formats.contains(format.toUpperCase());

  factory UserSubscriptionModel.fromJson(Map<String, dynamic> json) {
    DateTime? parseDate(dynamic value) {
      if (value == null) return null;
      if (value is int) {
        return DateTime.fromMillisecondsSinceEpoch(value, isUtc: true);
      }
      return DateTime.tryParse(value.toString());
    }

    String? str(Object? v) {
      final s = v?.toString().trim();
      return s == null || s.isEmpty ? null : s;
    }

    final plan = json['plan'];
    final planMap = plan is Map ? plan : const {};
    final planName = planMap['name'] == null
        ? null
        : LocalizedText.fromJson(planMap['name']);

    return UserSubscriptionModel(
      id: json['id'] as String? ?? '',
      planId: str(json['planId']) ?? str(planMap['id']),
      status: json['status'] as String? ?? '',
      startsAt: parseDate(json['startsAt']),
      expiresAt: parseDate(json['expiresAt']),
      createdAt: parseDate(json['createdAt']),
      formats: parseFormats(json['formats']),
      source: str(json['source'])?.toUpperCase(),
      planTier: str(planMap['tier'])?.toUpperCase(),
      planName: planName == null || planName.isEmpty ? null : planName,
      planPeriodMonths: (planMap['periodMonths'] as num?)?.toInt(),
      autoRenew: json['autoRenew'] == true,
      renewCardId:
          str(json['renewCardId']) ??
          str(json['renewCard'] is Map ? json['renewCard']['id'] : null),
      renewCardMasked: str(
        json['renewCard'] is Map ? json['renewCard']['maskedNumber'] : null,
      ),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'planId': planId,
    'status': status,
    'startsAt': startsAt?.toIso8601String(),
    'expiresAt': expiresAt?.toIso8601String(),
    'createdAt': createdAt?.toIso8601String(),
    'formats': formats,
    if (source != null) 'source': source,
    'autoRenew': autoRenew,
    if (renewCardId != null)
      'renewCard': {'id': renewCardId, 'maskedNumber': renewCardMasked},
    if (planTier != null || planName != null || planPeriodMonths != null)
      'plan': {
        'id': planId,
        'tier': planTier,
        'name': planName?.toJson(),
        'periodMonths': planPeriodMonths,
      },
  };

  @override
  List<Object?> get props => [
    id,
    planId,
    status,
    startsAt,
    expiresAt,
    createdAt,
    formats,
    source,
    planTier,
    planName,
    planPeriodMonths,
    autoRenew,
    renewCardId,
    renewCardMasked,
  ];
}
