import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/bloc/theme/theme_bloc.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/utils/responsive.dart';
import '../widgets/mode_sheet.dart';
import '../widgets/v2_kit.dart';

/// `/mode` marshruti uchun sahifa. Profil v2 da rejim sheet'da tanlanadi
/// ([showModeSheet]) — bu sahifa o'sha tarkibni ko'rsatadi.
class ModePage extends StatelessWidget {
  const ModePage({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final side = context.pageHorizontalPadding(0);
    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            ProfilePageHeader(title: LocaleKeys.v2profile_mode_title.tr()),
            Expanded(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  side.left + 20,
                  16,
                  side.right + 20,
                  0,
                ),
                child: ModeOptionsBody(
                  initial: context.read<ThemeBloc>().state.themeMode,
                  onSave: (mode, ctx) {
                    context.read<ThemeBloc>().add(ThemeModeChanged(mode));
                    Navigator.of(context).maybePop();
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
