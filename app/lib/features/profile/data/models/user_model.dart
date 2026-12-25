import 'package:equatable/equatable.dart';

/// Akkauntga bog'langan bitta kirish usuli (super-akkaunt).
/// Backend `GET /users/me` javobidagi `linkedAccounts` massividan keladi.
class LinkedAccount extends Equatable {
  /// PHONE / GOOGLE / APPLE (katta harflarga keltiriladi).
  final String provider;
  final String? email;

  /// PHONE uchun telefon raqami.
  final String? identifier;

  const LinkedAccount({required this.provider, this.email, this.identifier});

  factory LinkedAccount.fromJson(Map<String, dynamic> json) {
    return LinkedAccount(
      provider: (json['provider'] ?? '').toString().toUpperCase(),
      email: json['email'] as String?,
      identifier: json['identifier'] as String?,
    );
  }

  /// Ko'rsatiladigan qiymat: email yoki telefon raqami.
  String? get display {
    if (email != null && email!.trim().isNotEmpty) return email;
    if (identifier != null && identifier!.trim().isNotEmpty) return identifier;
    return null;
  }

  Map<String, dynamic> toJson() => {
    'provider': provider,
    'email': email,
    'identifier': identifier,
  };

  @override
  List<Object?> get props => [provider, email, identifier];
}

class UserModel extends Equatable {
  final String id;
  final String phone;
  final String? email;
  final String fullName;
  final String? avatarUrl;
  final String role;
  final bool isActive;
  final bool isReviewer;
  final String? language;
  final String? authProvider;
  final List<LinkedAccount> linkedAccounts;

  /// Serverda saqlangan profil ramkasi kodi (`app-config.frames[].code`).
  /// Backend hali yubormasa `null` — ilova lokal tanlovni ishlatadi.
  final String? frameCode;

  const UserModel({
    required this.id,
    required this.phone,
    this.email,
    required this.fullName,
    this.avatarUrl,
    required this.role,
    required this.isActive,
    this.isReviewer = false,
    this.language,
    this.authProvider,
    this.linkedAccounts = const [],
    this.frameCode,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    final rawLinked = json['linkedAccounts'];
    return UserModel(
      id: json['id'] as String? ?? '',
      phone: json['phone'] as String? ?? '',
      email: json['email'] as String?,
      fullName: json['fullName'] as String? ?? '',
      avatarUrl: json['avatarUrl'] as String?,
      role: json['role'] as String? ?? 'USER',
      isActive: json['isActive'] as bool? ?? true,
      isReviewer: json['isReviewer'] as bool? ?? false,
      language: json['language'] as String?,
      authProvider: json['authProvider'] as String?,
      frameCode: switch ('${json['frameCode'] ?? json['frameId'] ?? ''}'
          .trim()) {
        '' => null,
        final c => c,
      },
      linkedAccounts: rawLinked is List
          ? rawLinked
                .whereType<Map>()
                .map(
                  (e) => LinkedAccount.fromJson(
                    e.map((k, v) => MapEntry(k.toString(), v)),
                  ),
                )
                .where((e) => e.provider.isNotEmpty)
                .toList()
          : const <LinkedAccount>[],
    );
  }

  /// Backend hali `linkedAccounts` yubormasa — `authProvider` va mavjud
  /// telefon/email'dan sintez qiladi (backend qo'shgach avtomatik o'sha
  /// ma'lumot ishlatiladi). Shu bilan UI hozirdan ham ishlaydi.
  List<LinkedAccount> get resolvedLinkedAccounts {
    if (linkedAccounts.isNotEmpty) return linkedAccounts;
    final list = <LinkedAccount>[];
    if (phone.trim().isNotEmpty) {
      list.add(LinkedAccount(provider: 'PHONE', identifier: phone));
    }
    final p = authProvider?.toUpperCase();
    if (p == 'GOOGLE') {
      list.add(LinkedAccount(provider: 'GOOGLE', email: email));
    } else if (p == 'APPLE') {
      list.add(LinkedAccount(provider: 'APPLE', email: email));
    }
    return list;
  }

  /// Bog'langan providerlar to'plami (Link tugmasini yashirish uchun).
  Set<String> get linkedProviders =>
      resolvedLinkedAccounts.map((e) => e.provider).toSet();

  /// Serverdan kelgan (ehtimol qisman) javobni mavjud user ustiga qo'yadi.
  /// Javobda bo'lmagan/bo'sh maydonlar eskisidan saqlanadi.
  UserModel mergeWith(UserModel updated) {
    return UserModel(
      id: updated.id.isNotEmpty ? updated.id : id,
      phone: updated.phone.isNotEmpty ? updated.phone : phone,
      email: updated.email ?? email,
      fullName: updated.fullName.isNotEmpty ? updated.fullName : fullName,
      avatarUrl: updated.avatarUrl ?? avatarUrl,
      role: updated.role.isNotEmpty ? updated.role : role,
      isActive: updated.isActive,
      isReviewer: updated.isReviewer || isReviewer,
      language: updated.language ?? language,
      authProvider: updated.authProvider ?? authProvider,
      linkedAccounts: updated.linkedAccounts.isNotEmpty
          ? updated.linkedAccounts
          : linkedAccounts,
      frameCode: updated.frameCode ?? frameCode,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'phone': phone,
      'email': email,
      'fullName': fullName,
      'avatarUrl': avatarUrl,
      'role': role,
      'isActive': isActive,
      'isReviewer': isReviewer,
      'language': language,
      'authProvider': authProvider,
      'linkedAccounts': linkedAccounts.map((e) => e.toJson()).toList(),
      'frameCode': frameCode,
    };
  }

  @override
  List<Object?> get props => [
    id,
    phone,
    email,
    fullName,
    avatarUrl,
    role,
    isActive,
    isReviewer,
    language,
    authProvider,
    linkedAccounts,
    frameCode,
  ];
}
