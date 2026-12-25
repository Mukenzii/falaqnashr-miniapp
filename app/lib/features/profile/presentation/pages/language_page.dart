import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/utils/responsive.dart';
import '../widgets/language_sheet.dart';
import '../widgets/v2_kit.dart';

/// `/language` marshruti uchun sahifa. Profil v2 da til sheet'da tanlanadi
/// ([showLanguageSheet]) — bu sahifa o'sha tarkibni ko'rsatadi.
class LanguagePage extends StatelessWidget {
  const LanguagePage({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final side = context.pageHorizontalPadding(0);
    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            ProfilePageHeader(title: LocaleKeys.v2profile_lang_title.tr()),
            Expanded(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  side.left + 20,
                  12,
                  side.right + 20,
                  0,
                ),
                child: LanguageOptionsBody(
                  current: context.locale,
                  onPick: (locale) => applyAppLanguage(context, locale),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
