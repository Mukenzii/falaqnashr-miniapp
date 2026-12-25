/// `GET /app-config` natijasi: yangi hujjat yoki `304 Not Modified`.
class AppConfigFetch {
  const AppConfigFetch.notModified()
      : notModified = true,
        data = null,
        etag = null;

  const AppConfigFetch.fresh({required this.data, this.etag})
      : notModified = false;

  final bool notModified;
  final Map<String, dynamic>? data;
  final String? etag;
}

abstract class AppConfigRemoteDataSource {
  /// [etag] berilsa `If-None-Match` yuboriladi — o'zgarmagan bo'lsa server
  /// `304` qaytaradi (tana yo'q, trafik deyarli nol).
  Future<AppConfigFetch> fetch({String? etag});
}
