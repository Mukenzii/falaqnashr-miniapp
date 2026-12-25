/** Device platform (context for push and encryption). */
export enum DevicePlatform {
  ANDROID = 'ANDROID',
  IOS = 'IOS',
  /**
   * Telegram Mini App (browser/WebView). It has no FCM token, so no push is
   * sent; `publicKey` is an RSA-OAEP key generated with WebCrypto. It counts
   * toward the device limit like any other device.
   */
  TELEGRAM = 'TELEGRAM',
}
