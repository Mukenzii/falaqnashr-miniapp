package com.devline.falaq_nashr

import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import com.ryanheise.audioservice.AudioServiceActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// audio_service: media tugmalari (lock-screen/notification) to'g'ri ishlashi uchun
// FlutterActivity o'rniga AudioServiceActivity dan meros olamiz.
class MainActivity : AudioServiceActivity() {

    // Qurilmaning qayta o'rnatishdan omon qoladigan identifikatori. Tafsilot:
    // lib/core/services/stable_device_id.dart
    private val deviceIdChannel = "com.devline.falaq_nashr/device_id"

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        // Audiokitob ovozi ekran yozuvchilarga (tizimnikiga ham) berilmaydi.
        // Manifestdagi allowAudioPlaybackCapture="false" faqat oddiy ilovalarni
        // to'sadi (ALLOW_CAPTURE_BY_SYSTEM); bu esa ilova bo'yicha BY_NONE.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                (getSystemService(AUDIO_SERVICE) as AudioManager)
                    .setAllowedCapturePolicy(AudioAttributes.ALLOW_CAPTURE_BY_NONE)
            } catch (e: Exception) {
                // Ba'zi proshivkalarda yo'q — manifest bayrog'i baribir ishlaydi.
            }
        }

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            deviceIdChannel,
        ).setMethodCallHandler { call, result ->
            if (call.method == "getStableDeviceId") {
                val id = try {
                    Settings.Secure.getString(
                        contentResolver,
                        Settings.Secure.ANDROID_ID,
                    )
                } catch (e: Exception) {
                    null
                }
                result.success(id)
            } else {
                result.notImplemented()
            }
        }
    }
}
