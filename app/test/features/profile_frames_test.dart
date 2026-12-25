import 'package:falaq_nashr/core/utils/localized_text.dart';
import 'package:falaq_nashr/features/app_config/domain/app_config.dart';
import 'package:falaq_nashr/features/profile/data/models/user_model.dart';
import 'package:falaq_nashr/features/profile/domain/profile_frames.dart';
import 'package:falaq_nashr/features/profile/presentation/bloc/profile_state.dart';
import 'package:falaq_nashr/features/profile/presentation/widgets/framed_avatar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Prod `app-config.frames` (2026-11-27) ko'rinishi.
const _frames = [
  {
    'code': 'FRAME_GOLD',
    'name': {'uz': 'Oltin ramka', 'ru': 'Золотая рамка', 'en': 'Golden frame'},
    'color': '#FBC539',
    'imageUrl': null,
    'isActive': true,
    'sortOrder': 1,
    'unlockType': 'LEVEL',
    'unlockLevel': 3,
  },
  {
    'code': 'FRAME_TOP10',
    'name': {'uz': '«Top 10» ramkasi'},
    'color': '#4D7DDD',
    'isActive': true,
    'sortOrder': 2,
    'unlockType': 'PRIZE',
  },
  {
    'code': 'FRAME_OFF',
    'name': {'uz': "O'chirilgan"},
    'color': '#000000',
    'isActive': false,
    'sortOrder': 0,
  },
  {
    'code': 'NO_LOOK',
    'name': {'uz': 'Rangsiz'},
    'isActive': true,
  },
];

AppConfig _config() => AppConfig.fromJson({'frames': _frames});

void main() {
  group('ProfileFrame.fromConfig', () {
    test('faol, chiziladigan ramkalar sortOrder bo\'yicha', () {
      final list = ProfileFrame.fromConfig(_config());
      expect(list.map((f) => f.code), ['FRAME_GOLD', 'FRAME_TOP10']);
      expect(list.first.color, const Color(0xFFFBC539));
      expect(list.first.unlock, FrameUnlock.level);
      expect(list.first.unlockLevel, 3);
      expect(list.last.unlock, FrameUnlock.prize);
    });

    test('ochilish: daraja va sovrin inventari', () {
      final gold = ProfileFrame.byCode(_config(), 'FRAME_GOLD')!;
      final top = ProfileFrame.byCode(_config(), 'FRAME_TOP10')!;
      expect(gold.unlockedFor(level: 2), isFalse);
      expect(gold.unlockedFor(level: 3), isTrue);
      expect(top.unlockedFor(level: 5), isFalse);
      expect(top.unlockedFor(level: 1, owned: {'FRAME_TOP10'}), isTrue);
    });

    test('hex rang', () {
      expect(parseHexColor('#4D7DDD'), const Color(0xFF4D7DDD));
      expect(parseHexColor('80FFFFFF'), const Color(0x80FFFFFF));
      expect(parseHexColor('red'), isNull);
      expect(parseHexColor(null), isNull);
    });
  });

  group('ProfileState.frameCode', () {
    const user = UserModel(
      id: '1',
      phone: '',
      fullName: 'A',
      role: 'USER',
      isActive: true,
      frameCode: 'FRAME_TOP10',
    );

    test('lokal tanlov serverdan ustun, "" — ramkasiz', () {
      expect(const ProfileState(user: user).frameCode, 'FRAME_TOP10');
      expect(
        const ProfileState(user: user, selectedFrame: 'FRAME_GOLD').frameCode,
        'FRAME_GOLD',
      );
      expect(
        const ProfileState(user: user, selectedFrame: '').frameCode,
        isNull,
      );
    });

    test('UserModel frameCode/frameId o\'qiladi va saqlanadi', () {
      final a = UserModel.fromJson({'id': '1', 'frameId': 'FRAME_GOLD'});
      expect(a.frameCode, 'FRAME_GOLD');
      expect(UserModel.fromJson(a.toJson()).frameCode, 'FRAME_GOLD');
      expect(
        UserModel.fromJson({'id': '1', 'frameCode': ''}).frameCode,
        isNull,
      );
    });
  });

  group('FramedAvatar', () {
    Widget host(ProfileFrame? frame, double size) => MaterialApp(
      home: Scaffold(
        body: Center(
          child: FramedAvatar(
            size: size,
            frame: frame,
            child: const ColoredBox(
              key: ValueKey('avatar'),
              color: Color(0xFF3A69CC),
            ),
          ),
        ),
      ),
    );

    testWidgets('ramkasiz — faqat avatar, joylashuv o\'zgarmaydi', (t) async {
      await t.pumpWidget(host(null, 72));
      expect(t.getSize(find.byType(FramedAvatar)), const Size(72, 72));
      expect(find.byType(DecoratedBox), findsNothing);
    });

    testWidgets('rangli ramka avatar tashqarisida halqa chizadi', (t) async {
      final gold = ProfileFrame.byCode(_config(), 'FRAME_GOLD')!;
      await t.pumpWidget(host(gold, 72));
      // Joy egallamaydi.
      expect(t.getSize(find.byType(FramedAvatar)), const Size(72, 72));
      expect(
        t.getSize(find.byKey(const ValueKey('avatar'))),
        const Size(72, 72),
      );
      final ring = t.widget<Container>(
        find.descendant(
          of: find.byType(FramedAvatar),
          matching: find.byType(Container),
        ),
      );
      final deco = ring.decoration! as BoxDecoration;
      expect((deco.border! as Border).top.color, const Color(0xFFFBC539));
      final stroke = FramedAvatar.ringStroke(72);
      final gap = FramedAvatar.ringGap(72);
      expect(
        t.getSize(
          find.descendant(
            of: find.byType(FramedAvatar),
            matching: find.byType(Container),
          ),
        ),
        Size.square(72 + 2 * (stroke + gap)),
      );
    });

    testWidgets('rasmli ramka: avatar rasmning 78% markazida', (t) async {
      const frame = ProfileFrame(
        code: 'IMG',
        name: LocalizedText(<String, String>{}),
        imageUrl: 'https://example.invalid/frame.png',
      );
      await t.pumpWidget(host(frame, 78));
      final avatarRect = t.getRect(find.byKey(const ValueKey('avatar')));
      final overlay = t.getRect(
        find.descendant(
          of: find.byType(FramedAvatar),
          matching: find.byType(IgnorePointer),
        ),
      );
      expect(overlay.center, avatarRect.center);
      expect(overlay.width, closeTo(78 / ProfileFrame.avatarRatio, .01));
    });
  });
}
