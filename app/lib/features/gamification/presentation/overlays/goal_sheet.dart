import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../data/gamification_repository.dart';
import '../widgets/gam_ui.dart';

/// V2Goal (GoalSheet.dc.html) — kunlik maqsad. Saqlansa tanlangan
/// daqiqani qaytaradi.
Future<int?> showGoalSheet(BuildContext context) =>
    showAppSheet<int>(context, builder: (_) => const GoalSheet());

class GoalSheet extends StatefulWidget {
  const GoalSheet({super.key});

  @override
  State<GoalSheet> createState() => _GoalSheetState();
}

class _GoalSheetState extends State<GoalSheet> {
  final _repo = GamificationRepository.instance;

  // Har bir tanlov o'z bo'lagini qayta quradi (variantlar / eslatma qatori /
  // saqlash tugmasi) — butun oyna emas.
  late final _picked = ValueNotifier<int>(
    _repo.summary.value.effectiveGoalMinutes,
  );
  late final _reminder = ValueNotifier<bool>(
    _repo.summary.value.reminderEnabled,
  );
  late final _time = ValueNotifier<String>(_repo.summary.value.reminderTime);
  final _saving = ValueNotifier<bool>(false);

  /// Foydalanuvchi biror tanlovni o'zgartirdimi — o'zgartirmagan bo'lsa,
  /// xulosa kechikib yuklanganda qiymatlar serverdagisi bilan almashadi
  /// (aks holda "Saqlash" serverdagi eslatma sozlamasini standart
  /// qiymatlar bilan bosib yozardi).
  bool _touched = false;

  @override
  void initState() {
    super.initState();
    if (!_repo.loaded.value) {
      _repo.summaryListenable.addListener(_seedFromServer);
      _picked.addListener(_markTouched);
      _reminder.addListener(_markTouched);
      _time.addListener(_markTouched);
    }
  }

  bool _seeding = false;

  void _markTouched() {
    if (!_seeding) _touched = true;
  }

  void _seedFromServer() {
    if (_touched || !_repo.loaded.value) return;
    final s = _repo.currentSummary;
    _seeding = true;
    _picked.value = s.effectiveGoalMinutes;
    _reminder.value = s.reminderEnabled;
    _time.value = s.reminderTime;
    _seeding = false;
    _repo.summaryListenable.removeListener(_seedFromServer);
  }

  @override
  void dispose() {
    _repo.summaryListenable.removeListener(_seedFromServer);
    _picked.dispose();
    _reminder.dispose();
    _time.dispose();
    _saving.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    _saving.value = true;
    try {
      await _repo.setGoal(
        _picked.value,
        reminderEnabled: _reminder.value,
        reminderTime: _time.value,
      );
    } catch (e) {
      _saving.value = false;
      if (mounted) gamShowError(context, e);
      return;
    }
    if (mounted) Navigator.of(context).pop(_picked.value);
  }

  /// Eslatma vaqtini tanlash (soat tanlagich, 24 soatlik).
  Future<void> _pickTime() async {
    final parts = _time.value.split(':');
    final initial = TimeOfDay(
      hour: int.tryParse(parts.first) ?? 21,
      minute: parts.length > 1 ? int.tryParse(parts[1]) ?? 0 : 0,
    );
    final picked = await showTimePicker(
      context: context,
      initialTime: initial,
      helpText: LocaleKeys.v2gam_reminder_time.tr(),
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true),
        child: child!,
      ),
    );
    if (picked == null || !mounted) return;
    final hh = picked.hour.toString().padLeft(2, '0');
    final mm = picked.minute.toString().padLeft(2, '0');
    _time.value = '$hh:$mm';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final config = _repo.config.value;
    final options = config.goalOptions;
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Sheet oralig'i 18 (showAppSheet: grab ostida 16).
          const SizedBox(height: 2),
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: Container(
                  width: 64,
                  height: 64,
                  color: c.accentSoft,
                  child: Image.asset(
                    GamAssets.mascotAvatar,
                    cacheWidth: gamCacheWidth(
                      context,
                      64,
                      GamAssets.mascotAvatarWidth,
                    ),
                    fit: BoxFit.cover,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      LocaleKeys.v2gam_goal_title.tr(),
                      style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      LocaleKeys.v2gam_goal_subtitle.tr(),
                      style: gs(14, lh: 20, c: c.inkSoft),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Semantics(
            label: LocaleKeys.v2gam_goal_title.tr(),
            child: ValueListenableBuilder<int>(
              valueListenable: _picked,
              builder: (context, picked, _) => Column(
                children: [
                  for (var r = 0; r < options.length; r += 2) ...[
                    if (r > 0) const SizedBox(height: 10),
                    IntrinsicHeight(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Expanded(child: _option(options[r], picked)),
                          const SizedBox(width: 10),
                          Expanded(
                            child: r + 1 < options.length
                                ? _option(options[r + 1], picked)
                                : const SizedBox(),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
          ListenableBuilder(
            listenable: Listenable.merge([_reminder, _time]),
            builder: (context, _) => _reminderRow(context),
          ),
          const SizedBox(height: 18),
          ValueListenableBuilder<bool>(
            valueListenable: _saving,
            builder: (context, saving, _) => AppButton(
              label: LocaleKeys.v2gam_save.tr(),
              loading: saving,
              onPressed: _save,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            LocaleKeys.v2gam_goal_footnote.tr(),
            textAlign: TextAlign.center,
            style: gs(12, lh: 16, c: c.inkSoft),
          ),
        ],
      ),
    );
  }

  /// "Eslatma" qatori: almashtirgich + vaqt.
  Widget _reminderRow(BuildContext context) {
    final c = context.c;
    final reminder = _reminder.value;
    final time = _time.value;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _reminder.value = !_reminder.value,
      child: Container(
        constraints: const BoxConstraints(minHeight: 60),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: c.surfaceSunken,
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: c.accentSoft,
                borderRadius: BorderRadius.circular(12),
              ),
              child: AppIcon(AppIcons.bell, size: 22, color: c.accent),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    LocaleKeys.v2gam_reminder.tr(),
                    style: gs(15, lh: 20, w: FontWeight.w600, c: c.ink),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    reminder
                        ? LocaleKeys.v2gam_reminder_hint.tr(
                            namedArgs: {'time': time},
                          )
                        : LocaleKeys.v2gam_reminder_off.tr(),
                    style: gs(13, lh: 18, c: c.inkSoft),
                  ),
                ],
              ),
            ),
            if (reminder) ...[
              const SizedBox(width: 8),
              Semantics(
                button: true,
                label: LocaleKeys.v2gam_reminder_time.tr(),
                child: GestureDetector(
                  onTap: _pickTime,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 36),
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: c.surface,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: c.border),
                    ),
                    child: Text(
                      time,
                      style: gs(15, lh: 20, w: FontWeight.w700, c: c.primary),
                    ),
                  ),
                ),
              ),
            ],
            const SizedBox(width: 14),
            GamSwitch(value: reminder, onChanged: (v) => _reminder.value = v),
          ],
        ),
      ),
    );
  }

  Widget _option(int minutes, int picked) {
    final c = context.c;
    final info = _repo.config.value.goalOptionInfo(minutes);
    final selected = minutes == picked;
    return Semantics(
      selected: selected,
      inMutuallyExclusiveGroup: true,
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => _picked.value = minutes,
        child: AnimatedContainer(
          // Tanlov darhol almashadi (eski element so'nib "yonmasin").
          duration: Duration.zero,
          constraints: const BoxConstraints(minHeight: 104),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: selected ? c.primarySoft : c.surfaceSunken,
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          foregroundDecoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.lg),
            border: Border.all(
              color: selected ? c.primary : c.border,
              width: selected ? 2 : 1,
            ),
          ),
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      Text(
                        '$minutes',
                        style: gs(26, lh: 30, w: FontWeight.w800, c: c.ink),
                      ),
                      const SizedBox(width: 4),
                      Text(
                        LocaleKeys.v2gam_goal_min_unit.tr(),
                        style: gs(14, w: FontWeight.w600, c: c.inkSoft),
                      ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  if (info != null) ...[
                    Text(
                      info.name.of(context),
                      style: gs(15, lh: 20, w: FontWeight.w700, c: c.ink),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      info.description.of(context),
                      style: gs(12, lh: 16, c: c.inkSoft),
                    ),
                  ],
                ],
              ),
              if (selected)
                Positioned(
                  right: -2,
                  top: -2,
                  child: Container(
                    width: 24,
                    height: 24,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: c.primaryStrong,
                      shape: BoxShape.circle,
                    ),
                    child: AppIcon(
                      AppIcons.check,
                      size: 14,
                      strokeWidth: 3,
                      color: c.onPrimary,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
