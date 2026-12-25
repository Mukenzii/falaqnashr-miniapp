import 'dart:io';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import 'bloc/profile_state.dart';

/// Hech qanday avatar yo'q bo'lganda ko'rsatiladigan asset.
const String kDefaultAvatarAsset = 'assets/images/profile_avatar1.png';

/// Avatar rasmini BITTA joyda hal qiladi.
///
/// Ilgari Profil va "Profilni tahrirlash" sahifalari buni har biri o'zicha,
/// teskari tartibda hisoblardi (biri serverdagi rasmni, ikkinchisi tanlangan
/// mascot'ni ustun ko'rardi) — shu sababli internet yo'q paytda avatar
/// saqlanmay qolsa, ikki sahifa ikki xil rasm ko'rsatib qolardi.
///
/// Tartib: hali yuklanmagan lokal rasm → tanlangan mascot → serverdagi
/// avatar → default asset.
///
/// [includePending] faqat tahrirlash sahifasi uchun: u yerda foydalanuvchi
/// galereyadan tanlagan, hali serverga yuklanmagan rasm ko'rinishi kerak.
ImageProvider resolveAvatarImage(
  ProfileState state, {
  bool includePending = false,
}) {
  if (includePending) {
    final pending = state.pendingImagePath;
    if (pending != null) {
      return kIsWeb ? NetworkImage(pending) : FileImage(File(pending));
    }
  }

  final mascot = state.selectedMascot;
  // v2 katalogidagi aks ettirilgan avatar kaliti `...png#flip` ko'rinishida
  // saqlanadi; ImageProvider uchun faqat asset yo'li kerak.
  if (mascot != null) return AssetImage(mascot.split('#').first);

  final url = state.user?.avatarUrl;
  if (url != null && url.isNotEmpty) return CachedNetworkImageProvider(url);

  return const AssetImage(kDefaultAvatarAsset);
}
