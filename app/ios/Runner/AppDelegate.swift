import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)

    // Qurilmaning qayta o'rnatishdan omon qoladigan identifikatori. Tafsilot:
    // lib/core/services/stable_device_id.dart
    guard let registrar = engineBridge.pluginRegistry.registrar(
      forPlugin: "StableDeviceId"
    ) else { return }
    let channel = FlutterMethodChannel(
      name: "com.devline.falaq_nashr/device_id",
      binaryMessenger: registrar.messenger()
    )
    channel.setMethodCallHandler { call, result in
      if call.method == "getStableDeviceId" {
        result(UIDevice.current.identifierForVendor?.uuidString)
      } else {
        result(FlutterMethodNotImplemented)
      }
    }
  }
}
