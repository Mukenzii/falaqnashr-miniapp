import 'dart:io' as io;

import 'package:flutter/foundation.dart' show kIsWeb;

/// Platform checks that are safe on the web (the Telegram Mini App build),
/// where `dart:io`'s `Platform` throws.
bool get platIsIOS => !kIsWeb && io.Platform.isIOS;
bool get platIsAndroid => !kIsWeb && io.Platform.isAndroid;
