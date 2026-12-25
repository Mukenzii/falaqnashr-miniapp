import 'package:connectivity_plus/connectivity_plus.dart';

abstract class NetworkInfo {
  Future<bool> get isConnected;
}

class NetworkInfoImpl implements NetworkInfo {
  final Connectivity connectivity;

  NetworkInfoImpl(this.connectivity);

  @override
  Future<bool> get isConnected async {
    // iOS'da qayta yaratilgan NWPathMonitor birinchi o'qishda soxta `none`
    // beradi (ConnectivityInterceptor'dagi izohga qarang) — qisqa qayta urinish.
    for (var i = 0; i < 3; i++) {
      final result = await connectivity.checkConnectivity();
      if (!result.contains(ConnectivityResult.none)) return true;
      await Future<void>.delayed(const Duration(milliseconds: 200));
    }
    final result = await connectivity.checkConnectivity();
    return !result.contains(ConnectivityResult.none);
  }
}
