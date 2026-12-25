import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../settings/data/models/app_settings_model.dart';
import '../../../settings/presentation/cubit/settings_cubit.dart';
import '../v2_icons.dart';
import '../widgets/v2_kit.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/ui/app_button.dart';

class _SupportIcons {
  _SupportIcons._();

  static const phone = AppIconData(
    'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  );
  static const mail = AppIconData('M4 6h16v12H4zM4 7l8 6 8-6');
  static const link = AppIconData(
    'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  );
  static const chevronDown = AppIconData('M6 9.5l6 6 6-6');
}

/// "Yordam" (profil menyusi, chek sahifasi). V2 da alohida dizayn yo'q —
/// profil menyusi uslubida (ProfileMenuGroup).
class SupportPage extends StatelessWidget {
  const SupportPage({super.key});

  @override
  Widget build(BuildContext context) {
    // Ilova bo'ylab bitta cubit (MainShell ochilishda yangilaydi): sahifa
    // keshdagini darhol ko'rsatadi va fonda serverdan yangisini oladi.
    final cubit = sl<SettingsCubit>()..load();
    return BlocProvider<SettingsCubit>.value(
      value: cubit,
      child: const _SupportView(),
    );
  }
}

class _SupportView extends StatelessWidget {
  const _SupportView();

  Future<void> _launch(BuildContext context, Uri uri) async {
    var ok = false;
    try {
      ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {}
    if (!ok && context.mounted) {
      AppToast.showError(
        context,
        message: LocaleKeys.profile_link_open_error.tr(),
      );
    }
  }

  /// Ma'lum tarmoqlar uchun avval ilova sxemasini (tg:// / instagram://)
  /// ochishga urinadi — o'rnatilgan bo'lsa ilovada, aks holda web havolada.
  Future<void> _openSocial(BuildContext context, String link) async {
    final webUri = Uri.tryParse(
      link.startsWith('http') ? link : 'https://$link',
    );
    if (webUri == null) return;

    final appUri = _appSchemeFor(webUri);
    if (appUri != null) {
      try {
        if (await canLaunchUrl(appUri)) {
          final ok = await launchUrl(
            appUri,
            mode: LaunchMode.externalApplication,
          );
          if (ok) return;
        }
      } catch (_) {}
    }
    if (!context.mounted) return;
    await _launch(context, webUri);
  }

  Uri? _appSchemeFor(Uri webUri) {
    final host = webUri.host.toLowerCase();
    final username = webUri.pathSegments.isNotEmpty
        ? webUri.pathSegments.first
        : '';
    if (username.isEmpty) return null;
    if (host.contains('t.me') || host.contains('telegram')) {
      return Uri.parse('tg://resolve?domain=$username');
    }
    if (host.contains('instagram')) {
      return Uri.parse('instagram://user?username=$username');
    }
    return null;
  }

  static bool _isTelegram(String l) =>
      l.contains('t.me') || l.contains('telegram');

  static String _socialLabel(SocialLinkModel social) {
    final l = social.link.toLowerCase();
    if (_isTelegram(l)) return LocaleKeys.support_telegram.tr();
    if (l.contains('instagram')) return LocaleKeys.support_instagram.tr();
    if (social.name == 'website') return LocaleKeys.support_website.tr();
    return social.name;
  }

  /// Ko'rinadigan qisqa havola: "https://t.me/falaqnashr" → "t.me/falaqnashr".
  static String _shortLink(String link) => link
      .replaceFirst(RegExp(r'^https?://(www\.)?'), '')
      .replaceFirst(RegExp(r'/$'), '');

  ProfileMenuItem _socialItem(BuildContext context, SocialLinkModel social) {
    final c = context.c;
    final l = social.link.toLowerCase();
    final asset = _isTelegram(l)
        ? 'assets/icons/telegram.svg'
        : (l.contains('instagram') ? 'assets/icons/instagram.svg' : null);
    final isWebsite = social.name == 'website';
    return ProfileMenuItem(
      title: _socialLabel(social),
      subtitle: _shortLink(social.link),
      leading: asset == null
          ? null
          : SvgPicture.asset(asset, width: 40, height: 40),
      icon: asset == null
          ? (isWebsite ? ProfileIcons.globe : _SupportIcons.link)
          : null,
      iconBg: asset == null ? c.primarySoft : Colors.transparent,
      iconFg: c.primary,
      onTap: () => _openSocial(context, social.link),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final side = context.pageHorizontalPadding(0);
    final lang = apiLangFromLocale(context.locale);

    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            ProfilePageHeader(title: LocaleKeys.support_title.tr()),
            Expanded(
              child: BlocBuilder<SettingsCubit, SettingsState>(
                builder: (context, state) {
                  // Faqat backend (yoki uning keshlangan) javobi.
                  final s = state.support ?? const SupportInfoModel();
                  final phones = s.phones;
                  final socials = s.socials;
                  final empty =
                      phones.isEmpty && socials.isEmpty && s.email == null;
                  if (empty) {
                    return _SupportPlaceholder(
                      loading:
                          state.status == FormStatus.loading ||
                          state.status == FormStatus.initial,
                      // So'rov muvaffaqiyatli, lekin serverda kontakt yo'q
                      // (staging `/settings` → `{}`) — internetni ayblamaymiz.
                      failed: state.status == FormStatus.failure,
                      onRetry: () => context.read<SettingsCubit>().load(),
                    );
                  }
                  final hours = s.workingHours.localize(lang).trim();
                  final email = s.email;

                  final contactItems = <ProfileMenuItem>[
                    for (final phone in phones)
                      ProfileMenuItem(
                        title: phone,
                        icon: _SupportIcons.phone,
                        iconBg: c.successSoft,
                        iconFg: c.successStrong,
                        onTap: () => _launch(
                          context,
                          Uri(
                            scheme: 'tel',
                            path: phone.replaceAll(RegExp(r'[\s()-]'), ''),
                          ),
                        ),
                      ),
                    if (email != null)
                      ProfileMenuItem(
                        title: email,
                        subtitle: LocaleKeys.support_email_section.tr(),
                        icon: _SupportIcons.mail,
                        iconBg: c.accentSoft,
                        iconFg: c.accent,
                        onTap: () => _launch(
                          context,
                          Uri(scheme: 'mailto', path: email),
                        ),
                      ),
                  ];

                  return ListView(
                    padding: EdgeInsets.fromLTRB(
                      side.left + 20,
                      12,
                      side.right + 20,
                      24 + MediaQuery.viewPaddingOf(context).bottom,
                    ),
                    children: [
                      Text(
                        LocaleKeys.support_subtitle.tr(),
                        style: TextStyle(
                          fontSize: 15,
                          height: 21 / 15,
                          color: c.inkSoft,
                        ),
                      ),
                      if (hours.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          LocaleKeys.support_working_hours.tr(args: [hours]),
                          style: TextStyle(
                            fontSize: 13,
                            height: 18 / 13,
                            fontWeight: FontWeight.w600,
                            color: c.inkSoft,
                          ),
                        ),
                      ],
                      // Backend bermagan bo'lim (sarlavhasi bilan) ko'rinmaydi.
                      if (contactItems.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        _SectionLabel(LocaleKeys.support_phone_section.tr()),
                        const SizedBox(height: 10),
                        ProfileMenuGroup(items: contactItems),
                      ],
                      if (socials.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        _SectionLabel(LocaleKeys.support_social_section.tr()),
                        const SizedBox(height: 10),
                        ProfileMenuGroup(
                          items: [
                            for (final social in socials)
                              _socialItem(context, social),
                          ],
                        ),
                      ],
                      if (s.faq.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        _SectionLabel(LocaleKeys.support_faq_section.tr()),
                        const SizedBox(height: 10),
                        _FaqCard(items: s.faq, lang: lang),
                      ],
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      header: true,
      child: Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: 13,
          height: 18 / 13,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.52,
          color: context.c.inkSoft,
        ),
      ),
    );
  }
}

class _FaqCard extends StatelessWidget {
  const _FaqCard({required this.items, required this.lang});

  final List<SupportFaqItem> items;
  final String lang;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(color: c.outline),
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: Material(
        type: MaterialType.transparency,
        child: Column(
          children: [
            for (var i = 0; i < items.length; i++)
              _FaqTile(item: items[i], lang: lang, first: i == 0),
          ],
        ),
      ),
    );
  }
}

class _FaqTile extends StatefulWidget {
  const _FaqTile({required this.item, required this.lang, required this.first});

  final SupportFaqItem item;
  final String lang;
  final bool first;

  @override
  State<_FaqTile> createState() => _FaqTileState();
}

class _FaqTileState extends State<_FaqTile> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return DecoratedBox(
      decoration: BoxDecoration(
        border: widget.first ? null : Border(top: BorderSide(color: c.outline)),
      ),
      child: InkWell(
        onTap: () => setState(() => _open = !_open),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      widget.item.question.localize(widget.lang),
                      style: TextStyle(
                        fontSize: 15,
                        height: 20 / 15,
                        fontWeight: FontWeight.w600,
                        color: c.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  AnimatedRotation(
                    turns: _open ? 0.5 : 0,
                    duration: const Duration(milliseconds: 200),
                    child: AppIcon(
                      _SupportIcons.chevronDown,
                      size: 20,
                      color: c.inkMuted,
                    ),
                  ),
                ],
              ),
              AnimatedSize(
                duration: const Duration(milliseconds: 200),
                alignment: Alignment.topCenter,
                child: _open
                    ? Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(
                          widget.item.answer.localize(widget.lang),
                          style: TextStyle(
                            fontSize: 14,
                            height: 20 / 14,
                            color: c.inkSoft,
                          ),
                        ),
                      )
                    : const SizedBox(width: double.infinity),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Ma'lumot hali yo'q: birinchi yuklanish (kesh bo'sh), xato yoki serverda
/// kontaktlar hali kiritilmagan (bo'sh javob).
class _SupportPlaceholder extends StatelessWidget {
  const _SupportPlaceholder({
    required this.loading,
    required this.failed,
    required this.onRetry,
  });

  final bool loading;

  /// `true` — so'rov xato bilan tugadi; `false` — javob keldi, lekin bo'sh.
  final bool failed;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    if (loading) {
      return Center(
        child: SizedBox(
          width: 28,
          height: 28,
          child: CircularProgressIndicator(strokeWidth: 2.6, color: c.primary),
        ),
      );
    }
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image.asset(
              'assets/images/mascots/mascot1.png',
              height: 140,
              fit: BoxFit.contain,
              // Katta PNG ko'rinadigan o'lchamda decode qilinadi.
              cacheHeight: (140 * MediaQuery.devicePixelRatioOf(context))
                  .round(),
            ),
            const SizedBox(height: 20),
            Text(
              LocaleKeys.support_title.tr(),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 20,
                height: 26 / 20,
                fontWeight: FontWeight.w700,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              failed
                  ? LocaleKeys.support_load_failed.tr()
                  : LocaleKeys.support_unavailable.tr(),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 15,
                height: 21 / 15,
                color: c.inkSoft,
              ),
            ),
            const SizedBox(height: 16),
            AppButton.soft(
              label: LocaleKeys.v2home_retry.tr(),
              onPressed: onRetry,
              expand: false,
            ),
          ],
        ),
      ),
    );
  }
}
