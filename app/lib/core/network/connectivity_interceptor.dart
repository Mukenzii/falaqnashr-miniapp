import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';

/// Qurilma tarmoqqa umuman ulanmaganini bildiruvchi belgi.
///
/// `DioException.error` ga qo'yiladi — `ApiException` shu orqali "server bilan
/// bog'lanib bo'lmadi" o'rniga aniqroq "internet yo'q" xabarini beradi.
class OfflineException implements Exception {
  const OfflineException();

  @override
  String toString() => 'OfflineException';
}

/// Qurilma offline bo'lsa — so'rovni tarmoqqa chiqarmasdan darhol rad etadi.
///
/// Bo'lmasa har bir urinish 30 soniyalik timeout'ni kutadi, bekorga socket
/// ochiladi va token refresh oqimi ham qo'zg'aladi. Kesh interceptor'idan
/// KEYIN turadi — shuning uchun keshlangan GET'lar offline'da ham ishlaydi.
class ConnectivityInterceptor extends Interceptor {
  ConnectivityInterceptor(this._connectivity);

  final Connectivity _connectivity;

  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    bool offline = false;
    try {
      offline = await _isOffline();
      // iOS: connectivity_plus `onConnectivityChanged` obunasi bekor qilinganda
      // NWPathMonitor'ni to'xtatadi, keyingi `checkConnectivity` esa yangi
      // monitor yaratib, birinchi path kelmasidan `currentPath`ni o'qiydi —
      // natija soxta `none`. Shu sabab Google/Apple/OTP'ning birinchi urinishi
      // "internet yo'q" bilan yiqilardi. `none`ni darhol ishonmay, monitor
      // path'ni yetkazishi uchun qisqa kutib qayta tekshiramiz.
      for (var i = 0; offline && i < 3; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 200));
        offline = await _isOffline();
      }
    } catch (_) {
      // Holatni aniqlab bo'lmasa — to'sib qo'ymaymiz, odatdagidek yuboramiz.
      offline = false;
    }

    if (offline) {
      // `callFollowingErrorInterceptor` = false (default): AuthInterceptor
      // offline'da token refresh'ga urinmaydi.
      return handler.reject(
        DioException(
          requestOptions: options,
          type: DioExceptionType.connectionError,
          error: const OfflineException(),
        ),
      );
    }

    handler.next(options);
  }

  Future<bool> _isOffline() async {
    final results = await _connectivity.checkConnectivity();
    return results.isEmpty ||
        results.every((r) => r == ConnectivityResult.none);
  }
}
