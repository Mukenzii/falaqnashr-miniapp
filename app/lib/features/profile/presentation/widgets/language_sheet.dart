import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../injection_container.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../../core/theme/app_palette.dart';
import '../bloc/profile_bloc.dart';
import '../bloc/profile_event.dart';
import 'v2_kit.dart';

/// Ilova qo'llab-quvvatlaydigan tillar. Dizayndagi "Ўзбекча · кирилл"
/// varianti hozircha yo'q: ilovada `uz-Cyrl` tarjimasi mavjud emas.
class AppLanguageOption {
  const AppLanguageOption(this.locale, this.name, this.subKey);

  final Locale locale;

  /// O'z tilidagi nomi (hamma UI tilida bir xil).
  final String name;
  final String subKey;

  static const List<AppLanguageOption> all = [
    AppLanguageOption(
      Locale('uz'),
      "O'zbekcha",
      LocaleKeys.v2profile_lang_uz_sub,
    ),
    AppLanguageOption(
      Locale('ru'),
      'Русский',
      LocaleKeys.v2profile_lang_ru_sub,
    ),
    AppLanguageOption(
      Locale('en'),
      'English',
      LocaleKeys.v2profile_lang_en_sub,
    ),
  ];

  /// Profil menyusidagi izoh: "O'zbekcha (lotin)" / "Русский" / "English".
  static String currentLabel(Locale locale) => switch (locale.languageCode) {
    'ru' => 'Русский',
    'en' => 'English',
    _ => "O'zbekcha (lotin)",
  };
}

/// Tilni qo'llaydi: easy_localization + "aniq tanlangan" bayrog'i +
/// (kirgan bo'lsa) `PATCH /users/me {language}`.
Future<void> applyAppLanguage(BuildContext context, Locale locale) async {
  final profileBloc = context.read<ProfileBloc>();
  await context.setLocale(locale);
  // Yangi backend ba'zi matnlarni faqat `x-lang` tilida qaytaradi (tarif
  // nomi, viloyat, server matnlari) — eski tildagi kesh qolib ketmasin.
  await sl<HttpCache>().clear();
  GamificationRepository.instance.refresh();
  final prefs = await SharedPreferences.getInstance();
  await prefs.setBool('locale_is_explicit', true);
  if (profileBloc.state.user != null) {
    profileBloc.add(ProfileUpdateRequested(language: locale.languageCode));
  }
}

/// V2Language — "Ilova tili" sheet'i. Tanlangan til darhol qo'llanadi.
Future<void> showLanguageSheet(BuildContext context) async {
  final current = context.locale;
  final picked = await showProfileSheet<Locale>(
    context,
    gap: 6,
    builder: (ctx) => LanguageOptionsBody(
      current: current,
      showTitle: true,
      onPick: (locale) => Navigator.of(ctx).pop(locale),
    ),
  );
  if (picked == null || !context.mounted) return;
  if (picked.languageCode == current.languageCode) return;
  await applyAppLanguage(context, picked);
}

/// Tillar ro'yxati — sheet va [LanguagePage] uchun umumiy.
class LanguageOptionsBody extends StatelessWidget {
  const LanguageOptionsBody({
    super.key,
    required this.current,
    required this.onPick,
    this.showTitle = false,
  });

  final Locale current;
  final ValueChanged<Locale> onPick;
  final bool showTitle;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (showTitle) ...[
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: ProfileSheetTitle(
                title: LocaleKeys.v2profile_lang_title.tr(),
                closeTooltip: LocaleKeys.v2profile_close.tr(),
              ),
            ),
            const SizedBox(height: 6),
          ],
          for (final o in AppLanguageOption.all)
            _LanguageRow(
              option: o,
              selected: o.locale.languageCode == current.languageCode,
              onTap: () => onPick(o.locale),
            ),
          const SizedBox(height: 14),
          Text(
            LocaleKeys.v2profile_lang_hint.tr(),
            style: TextStyle(fontSize: 13, height: 18 / 13, color: c.inkSoft),
          ),
        ],
      ),
    );
  }
}

class _LanguageRow extends StatelessWidget {
  const _LanguageRow({
    required this.option,
    required this.selected,
    required this.onTap,
  });

  final AppLanguageOption option;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: option.name,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 60),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: c.outline)),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      option.name,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: selected
                            ? FontWeight.w700
                            : FontWeight.w500,
                        color: c.ink,
                      ),
                    ),
                    Text(
                      option.subKey.tr(),
                      style: TextStyle(
                        fontSize: 13,
                        height: 18 / 13,
                        color: c.inkSoft,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ProfileRadioDot(selected: selected, size: 22, selectedBorder: 7),
            ],
          ),
        ),
      ),
    );
  }
}
