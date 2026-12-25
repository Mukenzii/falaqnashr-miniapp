import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:falaq_nashr/core/network/dio_client.dart';
import 'package:falaq_nashr/core/storage/auth_hive_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Faqat token o'qish/yozish — xotirada.
class _FakeAuth extends Fake implements AuthHiveService {
  String? access;
  String? refresh;
  int clearCalls = 0;
  _FakeAuth({this.access, this.refresh});
  @override
  String? getAccessToken() => access;
  @override
  String? getRefreshToken() => refresh;
  @override
  Future<void> saveAccessToken(String token) async => access = token;
  @override
  Future<void> saveRefreshToken(String token) async => refresh = token;
  @override
  Future<void> clearAuthData() async {
    clearCalls++;
    access = null;
    refresh = null;
  }
}

/// `exp` berilgan (imzosiz) JWT — interceptor faqat payload'ni o'qiydi.
String _jwt({required int expInSeconds}) {
  final exp = DateTime.now().millisecondsSinceEpoch ~/ 1000 + expInSeconds;
  String b64(Object o) =>
      base64Url.encode(utf8.encode(jsonEncode(o))).replaceAll('=', '');
  return '${b64({'alg': 'none'})}.${b64({'sub': 'u1', 'exp': exp})}.sig';
}

/// Server tomonidagi tekshiruv: JWT `exp` o'tganmi.
bool _jwtExpired(String token) {
  try {
    final payload = base64Url.decode(base64Url.normalize(token.split('.')[1]));
    final exp = (jsonDecode(utf8.decode(payload)) as Map)['exp'] as int;
    return DateTime.now().millisecondsSinceEpoch ~/ 1000 >= exp;
  } catch (_) {
    return true;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  // flutter_test barcha HTTP so'rovlarni 400 bilan bloklaydi — lokal test
  // serverimizga ulanish uchun real HttpClient'ni qaytaramiz.
  HttpOverrides.global = null;
  SharedPreferences.setMockInitialValues({});

  late HttpServer server;
  // Har test o'zi sozlaydi: refresh javobi va himoyalangan endpoint xatti-harakati.
  late int refreshStatus; // 0 → ulanish uziladi (tarmoq xatosi)
  late bool rejectAllTokens; // server hamma tokenni rad etadi (bekor qilingan)
  String? revokedToken; // faqat shu token rad etiladi (refreshdan keyin yangisi o'tadi)
  late bool sessionReplaced; // 401 + code: SESSION_REPLACED
  var refreshCalls = 0;

  setUp(() async {
    refreshCalls = 0;
    refreshStatus = 200;
    rejectAllTokens = false;
    revokedToken = null;
    sessionReplaced = false;
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((req) async {
      // So'rov tanasini o'qib qo'yamiz — aks holda dart HttpServer 400 beradi.
      await utf8.decoder.bind(req).join();
      req.response.headers.contentType = ContentType.json;
      if (req.uri.path == '/api/v1/auth/refresh') {
        refreshCalls++;
        if (refreshStatus == 0) {
          // Ulanishni uzamiz — mijozda "connection error" (tarmoq uzilishi).
          final socket = await req.response.detachSocket();
          socket.destroy();
          return;
        }
        req.response.statusCode = refreshStatus;
        if (refreshStatus == 200) {
          req.response.write(
            jsonEncode({
              'data': {
                'accessToken': _jwt(expInSeconds: 900),
                'refreshToken': 'rt-new',
              },
            }),
          );
        }
        await req.response.close();
        return;
      }
      // Himoyalangan endpoint: muddati o'tgan (yoki bekor qilingan) token → 401.
      final auth = req.headers.value('authorization') ?? '';
      final bearer = auth.replaceFirst('Bearer ', '');
      final ok = !sessionReplaced &&
          !rejectAllTokens &&
          bearer != revokedToken &&
          !_jwtExpired(bearer);
      req.response.statusCode = ok ? 200 : 401;
      req.response.write(
        jsonEncode(
          ok
              ? {
                  'data': {'ok': ok},
                }
              : {
                  'success': false,
                  'statusCode': 401,
                  if (sessionReplaced) 'code': 'SESSION_REPLACED',
                  'message': 'x',
                },
        ),
      );
      await req.response.close();
    });
  });
  tearDown(() => server.close(force: true));

  Dio client(_FakeAuth auth, {int timeoutMs = 400}) {
    final dio = Dio(
      BaseOptions(
        baseUrl: 'http://127.0.0.1:${server.port}',
        connectTimeout: Duration(milliseconds: timeoutMs),
        receiveTimeout: Duration(milliseconds: timeoutMs),
      ),
    );
    dio.interceptors.add(AuthInterceptor(dio, auth));
    return dio;
  }

  // Muddati o'tgan token — mijoz uni o'zi sezib (proaktiv) refresh qiladi.
  String expiredToken() => _jwt(expInSeconds: -60);

  test('refresh 401 → sessiya tozalanadi (haqiqiy tugagan sessiya)', () async {
    refreshStatus = 401;
    final auth = _FakeAuth(access: expiredToken(), refresh: 'rt-old');
    await expectLater(
      client(auth).get('/api/v1/licenses/me'),
      throwsA(isA<DioException>()),
    );
    expect(auth.clearCalls, 1);
    expect(auth.access, isNull);
  });

  test(
    'refresh tarmoq xatosi → sessiya SAQLANADI (ilgari logout bo\'lardi)',
    () async {
      refreshStatus = 0;
      final auth = _FakeAuth(access: expiredToken(), refresh: 'rt-old');
      await expectLater(
        client(auth).get('/api/v1/licenses/me'),
        throwsA(isA<DioException>()),
      );
      expect(auth.clearCalls, 0);
      expect(auth.refresh, 'rt-old');
      expect(refreshCalls, greaterThanOrEqualTo(1));
    },
  );

  test('refresh 503 → sessiya SAQLANADI', () async {
    refreshStatus = 503;
    final auth = _FakeAuth(access: expiredToken(), refresh: 'rt-old');
    await expectLater(
      client(auth).get('/api/v1/licenses/me'),
      throwsA(isA<DioException>()),
    );
    expect(auth.clearCalls, 0);
  });

  test('refresh 200 → yangi token bilan so\'rov muvaffaqiyatli', () async {
    final auth = _FakeAuth(access: expiredToken(), refresh: 'rt-old');
    final res = await client(auth).get('/api/v1/licenses/me');
    expect(res.statusCode, 200);
    expect(auth.refresh, 'rt-new');
    expect(auth.clearCalls, 0);
  });

  test('token hali yaroqli, server 401 berdi, refresh 401 → logout', () async {
    refreshStatus = 401;
    rejectAllTokens = true;
    final auth = _FakeAuth(access: _jwt(expInSeconds: 900), refresh: 'rt');
    await expectLater(
      client(auth).get('/api/v1/licenses/me'),
      throwsA(isA<DioException>()),
    );
    expect(auth.clearCalls, 1);
  });

  test('parallel muddati tugagan sorovlar → bitta refresh (single-flight)', () async {
    final auth = _FakeAuth(access: expiredToken(), refresh: 'rt-old');
    final dio = client(auth);
    final res = await Future.wait(
      List.generate(5, (_) => dio.get('/api/v1/licenses/me')),
    );
    expect(res.every((r) => r.statusCode == 200), isTrue);
    expect(refreshCalls, 1);
    expect(auth.refresh, 'rt-new');
  });

  test('parallel 401 (token bekor qilingan) → bitta refresh, hammasi qayta yuboriladi', () async {
    final stale = _jwt(expInSeconds: 800); // serverdagi yangi token (900) dan farqli
    revokedToken = stale;
    final auth = _FakeAuth(access: stale, refresh: 'rt-old');
    final dio = client(auth);
    final res = await Future.wait(
      List.generate(5, (_) => dio.get('/api/v1/licenses/me')),
    );
    expect(res.every((r) => r.statusCode == 200), isTrue);
    expect(refreshCalls, 1);
    expect(auth.refresh, 'rt-new'); // yangi refresh token saqlandi
    expect(auth.clearCalls, 0);
  });

  test('SESSION_REPLACED → refreshsiz darhol logout', () async {
    sessionReplaced = true;
    final auth = _FakeAuth(access: _jwt(expInSeconds: 900), refresh: 'rt');
    await expectLater(
      client(auth).get('/api/v1/licenses/me'),
      throwsA(isA<DioException>()),
    );
    expect(refreshCalls, 0);
    expect(auth.clearCalls, 1);
  });
}
