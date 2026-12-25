import 'package:flutter/foundation.dart';

/// Tashqi havoladan (`falaqnashr.uz/book/<id>`) kelgan, hali ochilmagan kitob.
///
/// Nega kerak: GoRouter kirib kelgan havolani stack'ni **almashtirib**
/// ochadi — natijada "orqaga" bosilganda qaytadigan sahifa qolmaydi. Shuning
/// uchun havola marshruti sahifa chizmaydi: u id'ni shu yerga yozib qo'yadi va
/// asosiy ekranga yo'naltiradi, `Application` esa kitobni **push** qiladi.
/// Shunda ikkala holatda ham (ilova yopiq/ochiq) stack bir xil bo'ladi:
/// asosiy ekran → kitob sahifasi → orqaga → asosiy ekran.
class PendingDeepLink {
  PendingDeepLink._();

  /// Ochilishi kutilayotgan kitob id'si. `Application` buni tinglaydi.
  static final ValueNotifier<String?> bookId = ValueNotifier<String?>(null);
}
