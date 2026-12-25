import 'dart:math';
import 'dart:typed_data';

import 'package:falaq_nashr/core/services/device_crypto_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('aesCtrCipherAt: offsetdan ochish to\'liq ochish bilan bir xil', () {
    final rnd = Random(7);
    final key = Uint8List.fromList(List.generate(32, (_) => rnd.nextInt(256)));
    final data = Uint8List.fromList(
      List.generate(200000, (_) => rnd.nextInt(256)),
    );
    // Oxirgi baytlari 0xff — hisoblagich qo'shishda carry zanjirini sinaydi.
    for (final iv in [
      '000102030405060708090a0b0c0d0e0f',
      '00000000000000000000000000ffffff',
      'ffffffffffffffffffffffffffffff00',
    ]) {
      final full = DeviceCryptoService.aesCtrDecrypt(
        data: data,
        key: key,
        ivHex: iv,
      );
      for (final offset in [0, 1, 15, 16, 17, 4095, 4096, 65537, 199999]) {
        final cipher = DeviceCryptoService.aesCtrCipherAt(
          key: key,
          ivHex: iv,
          offset: offset,
        );
        // Tarmoqdagidek — turli o'lchamli bo'laklarda.
        final out = BytesBuilder();
        var pos = offset;
        while (pos < data.length) {
          final n = min(1 + rnd.nextInt(5000), data.length - pos);
          out.add(cipher.process(Uint8List.sublistView(data, pos, pos + n)));
          pos += n;
        }
        expect(out.toBytes(), full.sublist(offset), reason: 'iv=$iv off=$offset');
      }
    }
  });
}
