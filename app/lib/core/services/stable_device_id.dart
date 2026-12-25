import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Qurilmaning **qayta o'rnatishdan omon qoladigan** identifikatori.
///
/// Ilgari `deviceId` har ishga tushishda SharedPreferences'dan o'qilardi va u
/// yerda bo'lmasa tasodifiy UUID yaratilardi. Ilova o'chirib qayta o'rnatilsa
/// (yoki "Clear data" bosilsa) SharedPreferences bo'shab qolardi va yangi UUID
/// paydo bo'lardi. Har bir yangi UUID backendda **alohida qurilma yozuvi**
/// yaratadi (`POST /devices` `userId+deviceId` bo'yicha upsert qiladi), eski
/// yozuvlar esa hech qachon o'chirilmaydi. Natijada bitta telefon uchun o'nlab
/// yozuv to'planib, obuna tugashi kabi push'lar shuncha marta yuborilardi.
///
/// Shu sababli endi ID platformadan olinadi:
/// * Android — `Settings.Secure.ANDROID_ID`: ilova o'chirilsa ham saqlanadi,
///   faqat zavod sozlamalariga qaytarishda o'zgaradi.
/// * iOS — `identifierForVendor`: bir ishlab chiquvchining ilovalari uchun
///   barqaror.
///
/// Platforma ID bermasa (emulyator chekkasi, eski OS, xato) chaqiruvchi tomon
/// avvalgidek tasodifiy UUID'ga qaytadi — registratsiya baribir ishlaydi.
class StableDeviceId {
  const StableDeviceId._();

  static const MethodChannel _channel = MethodChannel(
    'com.devline.falaq_nashr/device_id',
  );

  /// Platformaning barqaror ID'si yoki `null` (olinmasa).
  static Future<String?> fetch() async {
    if (kIsWeb) return null;
    try {
      final id = await _channel.invokeMethod<String>('getStableDeviceId');
      final trimmed = id?.trim();
      if (trimmed == null || trimmed.isEmpty) return null;
      // Ba'zi buzuq Android qurilmalarida ANDROID_ID hamma uchun bir xil
      // ("9774d56d682e549c") qaytadi — bunday ID bilan turli foydalanuvchilar
      // bitta qurilmaga qo'shilib ketadi, shuning uchun rad etamiz.
      if (trimmed == '9774d56d682e549c') return null;
      return trimmed;
    } catch (e) {
      debugPrint('StableDeviceId olinmadi: $e');
      return null;
    }
  }
}
