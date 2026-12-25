import 'dart:convert';
import 'dart:math';

import 'package:basic_utils/basic_utils.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pointycastle/export.dart';

import 'device_crypto_web_stub.dart'
    if (dart.library.js_interop) 'device_crypto_web.dart';

/// Device-side cryptography for protected content (MOBILE_FLUTTER doc §6/§8):
/// - RSA-2048 keypair, private key never leaves the device (secure storage);
/// - `wrappedKey` unwrap with RSA-OAEP/SHA-256 → DEK;
/// - content decryption with AES-256-CTR.
class DeviceCryptoService {
  static const String _privateKeyStorageKey = 'device_rsa_private_key_pem';
  static const String _publicKeyStorageKey = 'device_rsa_public_key_pem';

  final FlutterSecureStorage _storage;

  /// MUHIM: AuthHiveService bilan AYNAN bir xil config.
  /// Default `FlutterSecureStorage()` Android'da ishonchsiz — keystore
  /// o'zgarishi/yangilanishdan keyin qiymat o'qilmay `null` qaytishi va RSA
  /// kalit qayta yaratilishi mumkin. Kalit almashсa esa barcha offline
  /// yuklamalar (eski kalitга o'ralgan) ochilmay qoladi. `encryptedSharedPreferences`
  /// bilan kalit barqaror saqlanadi (deviceId xuddi shu config'da barqaror turibdi).
  DeviceCryptoService({FlutterSecureStorage? storage})
    : _storage =
          storage ??
          const FlutterSecureStorage(
            aOptions: AndroidOptions(encryptedSharedPreferences: true),
            iOptions: IOSOptions(
              accessibility: KeychainAccessibility.first_unlock,
            ),
          );

  /// Returns the device public key (SPKI PEM), generating and persisting the
  /// RSA-2048 keypair on first call. Generation runs in a background isolate.
  Future<String> ensurePublicKeyPem() async {
    // MUHIM: IKKALA kalit ham tekshiriladi. Ilgari faqat public key qaralardi
    // va "public bor, private yo'q" holatida (secure storage qisman yo'qotgan
    // holat) eski public key qaytarilaverardi — server o'sha kalit bilan DEK'ni
    // o'raydi, `unwrapKey` esa private key topolmay xato beradi va kitob
    // ochilmaydi.
    final existingPub = await _storage.read(key: _publicKeyStorageKey);
    final existingPriv = await _storage.read(key: _privateKeyStorageKey);
    if (existingPub != null &&
        existingPub.isNotEmpty &&
        existingPriv != null &&
        existingPriv.isNotEmpty) {
      return existingPub;
    }
    return _generateAndStoreKeyPair();
  }

  /// Ikkala kalit ham joyidami — kontentni ochish uchun shart.
  Future<bool> hasKeyPair() async {
    final pub = await _storage.read(key: _publicKeyStorageKey);
    final priv = await _storage.read(key: _privateKeyStorageKey);
    return pub != null && pub.isNotEmpty && priv != null && priv.isNotEmpty;
  }

  /// Yangi juftlik yaratib, eskisining o'rniga yozadi.
  ///
  /// Qurilma kaliti serverdagi bilan mos kelmay qolganda (keystore tozalangan,
  /// ilova backup'dan tiklangan) chaqiriladi — shundan keyin qurilmani qayta
  /// ro'yxatdan o'tkazish SHART, aks holda server hali eski public key bilan
  /// o'raydi.
  Future<String> regenerateKeyPair() => _generateAndStoreKeyPair();

  Future<String> _generateAndStoreKeyPair() async {
    // Web build: the browser's own crypto, so the page does not freeze.
    final pems = kIsWeb
        ? await webGenerateKeyPairPems()
        : await compute(_generateKeyPairPems, null);
    await _storage.write(key: _privateKeyStorageKey, value: pems.$1);
    await _storage.write(key: _publicKeyStorageKey, value: pems.$2);
    return pems.$2;
  }

  /// Unwraps a base64 `wrappedKey` with the stored private key
  /// (RSA-OAEP, SHA-256) and returns the raw DEK bytes.
  Future<Uint8List> unwrapKey(String wrappedKeyBase64) async {
    final privatePem = await _storage.read(key: _privateKeyStorageKey);
    if (privatePem == null || privatePem.isEmpty) {
      throw StateError(
        'Qurilma kaliti topilmadi — avval ensurePublicKeyPem chaqiring',
      );
    }
    if (kIsWeb) {
      try {
        return await webUnwrapDek(privatePem, wrappedKeyBase64);
      } catch (_) {
        // A key the browser cannot import: fall back to the Dart path below.
      }
    }
    // RSA-2048 + PEM parsing — alohida isolate'da (UI qotmasin).
    return compute(_unwrapDek, (privatePem, wrappedKeyBase64));
  }

  /// AES-256-CTR: [key] raw 32 bytes, [ivHex] 16-byte hex IV.
  /// CTR is symmetric — the same op encrypts/decrypts. Streams via 64k chunks.
  static Uint8List aesCtrDecrypt({
    required Uint8List data,
    required Uint8List key,
    required String ivHex,
  }) {
    final iv = _hexToBytes(ivHex);
    final ctr = CTRStreamCipher(AESEngine())
      ..init(false, ParametersWithIV(KeyParameter(key), iv));
    return ctr.process(data);
  }

  /// AES-256-CTR shifri, fayl ichidagi [offset]-baytdan boshlab ochishga tayyor
  /// holda (HTTP Range bilan stream qilish uchun). CTR'da har 16 baytli blok
  /// `IV + blok_raqami` bilan ochiladi — shuning uchun hisoblagichni
  /// `offset ~/ 16` ga suramiz, blok ichidagi qoldiqni esa bo'sh aylantirib
  /// o'tkazib yuboramiz.
  static StreamCipher aesCtrCipherAt({
    required Uint8List key,
    required String ivHex,
    required int offset,
  }) {
    final counter = _hexToBytes(ivHex);
    // 128-bitli big-endian qo'shish (Node `aes-256-ctr` bilan bir xil).
    var carry = offset ~/ 16;
    for (var i = counter.length - 1; i >= 0 && carry > 0; i--) {
      final sum = counter[i] + (carry & 0xff);
      counter[i] = sum & 0xff;
      carry = (carry >> 8) + (sum >> 8);
    }
    final ctr = CTRStreamCipher(AESEngine())
      ..init(false, ParametersWithIV(KeyParameter(key), counter));
    final remainder = offset % 16;
    if (remainder > 0) ctr.process(Uint8List(remainder));
    return ctr;
  }

  /// Decrypts content fetched with the preview `key` (base64 DEK).
  static Uint8List decryptWithBase64Key({
    required Uint8List data,
    required String keyBase64,
    required String ivHex,
  }) {
    return aesCtrDecrypt(
      data: data,
      key: base64Decode(keyBase64),
      ivHex: ivHex,
    );
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  static Uint8List _hexToBytes(String hex) {
    final result = Uint8List(hex.length ~/ 2);
    for (var i = 0; i < result.length; i++) {
      result[i] = int.parse(hex.substring(i * 2, i * 2 + 2), radix: 16);
    }
    return result;
  }

  static Uint8List _processBlocks(
    AsymmetricBlockCipher engine,
    Uint8List input,
  ) {
    final output = <int>[];
    final inSize = engine.inputBlockSize;
    for (var offset = 0; offset < input.length; offset += inSize) {
      final end = min(offset + inSize, input.length);
      output.addAll(engine.process(input.sublist(offset, end)));
    }
    return Uint8List.fromList(output);
  }
}

/// Isolate entry: RSA-OAEP(SHA-256) bilan DEK'ni ochadi.
Uint8List _unwrapDek((String, String) args) {
  final privateKey = CryptoUtils.rsaPrivateKeyFromPem(args.$1);
  final engine = OAEPEncoding.withSHA256(RSAEngine())
    ..init(false, PrivateKeyParameter<RSAPrivateKey>(privateKey));
  return DeviceCryptoService._processBlocks(engine, base64Decode(args.$2));
}

/// Isolate entry: generates an RSA-2048 keypair, returns (privatePem, publicPem).
(String, String) _generateKeyPairPems(void _) {
  final secureRandom = FortunaRandom();
  final seedSource = Random.secure();
  final seed = Uint8List.fromList(
    List<int>.generate(32, (_) => seedSource.nextInt(256)),
  );
  secureRandom.seed(KeyParameter(seed));

  final generator = RSAKeyGenerator()
    ..init(
      ParametersWithRandom(
        RSAKeyGeneratorParameters(BigInt.parse('65537'), 2048, 64),
        secureRandom,
      ),
    );

  final pair = generator.generateKeyPair();

  return (
    CryptoUtils.encodeRSAPrivateKeyToPem(pair.privateKey),
    CryptoUtils.encodeRSAPublicKeyToPem(pair.publicKey),
  );
}
