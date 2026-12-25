import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/highlight_service.dart';
import '../../domain/highlight_category.dart';
import '../v2_icons.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// Reader oynalari uchun umumiy modal sheet: reader "chrome" palitrasi,
/// r24 tepa, rBar/surface fon, tepada 1px chiziq.
Future<T?> showReaderSheet<T>(
  BuildContext context, {
  required ReaderPalette palette,
  required WidgetBuilder builder,
  bool scrollControlled = true,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: scrollControlled,
    useSafeArea: false,
    backgroundColor: Colors.transparent,
    elevation: 0,
    barrierColor: palette.chrome.scrim,
    constraints: const BoxConstraints(maxWidth: 640),
    builder: (ctx) => ReaderChromeTheme(
      palette: palette,
      child: Builder(builder: builder),
    ),
  );
}

/// Sheet qobig'i: fon, burchak, chegara, tutqich va pastki xavfsiz joy.
class ReaderSheetFrame extends StatelessWidget {
  const ReaderSheetFrame({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.fromLTRB(20, 10, 20, 0),
    this.gap = 16,
    this.bottom = 28,
  });

  final Widget child;
  final EdgeInsets padding;

  /// Tutqich va mazmun orasidagi bo'shliq.
  final double gap;

  /// Pastki bo'shliq (dizayn qiymati, xavfsiz joy hisobga olinadi).
  final double bottom;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: Container(
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          border: Border(top: BorderSide(color: c.outline)),
        ),
        padding: padding.copyWith(
          bottom:
              padding.bottom +
              (keyboard > 0 ? 16 : ReaderInsets.bottom(context, bottom)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ReaderGrab(color: c.divider),
            SizedBox(height: gap),
            Flexible(child: child),
          ],
        ),
      ),
    );
  }
}

/// Mavjud iqtibos amallari: turkum, izoh, nusxalash, ulashish, o'chirish.
Future<void> showHighlightActionsSheet(
  BuildContext context, {
  required ReaderHighlight highlight,
  required ReaderPalette palette,
  required void Function(int categoryIndex) onCategory,
  required void Function(String note) onNote,
  required VoidCallback onCopy,
  required VoidCallback onShare,
  required VoidCallback onDelete,
  bool copyAllowed = true,
}) {
  return showReaderSheet<void>(
    context,
    palette: palette,
    builder: (sheetContext) {
      void run(VoidCallback action) {
        Navigator.of(sheetContext).pop();
        action();
      }

      return _HighlightActions(
        highlight: highlight,
        copyAllowed: copyAllowed,
        onCategory: (i) => run(() => onCategory(i)),
        onNote: () async {
          Navigator.of(sheetContext).pop();
          final note = await showHighlightNoteSheet(
            context,
            palette: palette,
            initial: highlight.note ?? '',
          );
          if (note != null) onNote(note);
        },
        onCopy: () => run(onCopy),
        onShare: () => run(onShare),
        onDelete: () => run(onDelete),
      );
    },
  );
}

class _HighlightActions extends StatelessWidget {
  const _HighlightActions({
    required this.highlight,
    required this.copyAllowed,
    required this.onCategory,
    required this.onNote,
    required this.onCopy,
    required this.onShare,
    required this.onDelete,
  });

  final ReaderHighlight highlight;
  final bool copyAllowed;
  final void Function(int) onCategory;
  final VoidCallback onNote;
  final VoidCallback onCopy;
  final VoidCallback onShare;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final cat = HighlightCategory.of(highlight.colorIndex);
    final current = highlight.colorIndex.clamp(
      0,
      HighlightCategory.all.length - 1,
    );
    return ReaderSheetFrame(
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
              decoration: BoxDecoration(
                color: c.surfaceSunken,
                borderRadius: BorderRadius.circular(18),
                border: Border(left: BorderSide(color: cat.color, width: 4)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    highlight.text,
                    maxLines: 6,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Tinos',
                      fontSize: 17,
                      height: 25 / 17,
                      color: c.ink,
                    ),
                  ),
                  if (highlight.hasNote) ...[
                    const SizedBox(height: 10),
                    HighlightNoteBox(note: highlight.note!),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
            Text(
              LocaleKeys.v2reader_category.tr(),
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 13,
                height: 16 / 13,
                fontWeight: FontWeight.w600,
                color: c.inkSoft,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (var i = 0; i < HighlightCategory.all.length; i++)
                  HighlightCategoryPill(
                    category: HighlightCategory.all[i],
                    selected: i == current,
                    onTap: () => onCategory(i),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            _ActionRow(
              icon: ReaderIcons.edit,
              label: highlight.hasNote
                  ? LocaleKeys.v2reader_edit_note.tr()
                  : LocaleKeys.v2reader_add_note.tr(),
              color: c.ink,
              onTap: onNote,
            ),
            _ActionRow(
              icon: ReaderIcons.copyAlt,
              label: LocaleKeys.v2reader_copy_action.tr(),
              color: copyAllowed ? c.ink : c.inkMuted,
              onTap: onCopy,
            ),
            _ActionRow(
              icon: ReaderIcons.shareUp,
              label: LocaleKeys.v2reader_share.tr(),
              color: copyAllowed ? c.ink : c.inkMuted,
              onTap: onShare,
            ),
            _ActionRow(
              icon: AppIcons.trash,
              label: LocaleKeys.v2reader_delete.tr(),
              color: c.errorStrong,
              onTap: onDelete,
            ),
          ],
        ),
      ),
    );
  }
}

/// Turkum "pill"i (ReaderSheets bo'sh holati): rangli fon, ikonka + nom.
/// Tanlangani — ikonka o'rnida ✓ va ink halqa.
class HighlightCategoryPill extends StatelessWidget {
  const HighlightCategoryPill({
    super.key,
    required this.category,
    this.selected = false,
    this.onTap,
  });

  final HighlightCategory category;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final body = Container(
      padding: const EdgeInsets.fromLTRB(8, 6, 12, 6),
      decoration: BoxDecoration(
        color: category.color,
        borderRadius: BorderRadius.circular(999),
        boxShadow: selected
            ? [
                BoxShadow(color: c.ink, spreadRadius: 4),
                BoxShadow(color: c.surface, spreadRadius: 2),
              ]
            : const [],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppIcon(
            selected ? AppIcons.check : category.icon,
            size: 16,
            strokeWidth: 2,
            color: category.fg,
          ),
          const SizedBox(width: 6),
          Text(
            category.labelKey.tr(),
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 13,
              height: 16 / 13,
              fontWeight: FontWeight.w700,
              color: category.fg,
            ),
          ),
        ],
      ),
    );
    if (onTap == null) return body;
    return Semantics(
      button: true,
      selected: selected,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Padding(padding: const EdgeInsets.all(2), child: body),
      ),
    );
  }
}

/// Iqtibos izohi (V2Quotes): surface fon, r12, ✎ ikonka.
class HighlightNoteBox extends StatelessWidget {
  const HighlightNoteBox({super.key, required this.note});

  final String note;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1.5),
            child: AppIcon(ReaderIcons.edit, size: 16, color: c.inkSoft),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              note,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 14,
                height: 19 / 14,
                color: c.inkSoft,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionRow extends StatelessWidget {
  const _ActionRow({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ReaderTap(
      onTap: onTap,
      radius: 14,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 52),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Row(
            children: [
              AppIcon(icon, size: 22, color: color),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w600,
                    color: color,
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

/// Izoh yozish/tahrirlash. Saqlansa — matn (bo'sh bo'lishi mumkin: izohni
/// o'chirish), bekor qilinsa — null.
Future<String?> showHighlightNoteSheet(
  BuildContext context, {
  required ReaderPalette palette,
  required String initial,
}) {
  return showReaderSheet<String>(
    context,
    palette: palette,
    builder: (_) => _NoteEditor(initial: initial),
  );
}

class _NoteEditor extends StatefulWidget {
  const _NoteEditor({required this.initial});

  final String initial;

  @override
  State<_NoteEditor> createState() => _NoteEditorState();
}

class _NoteEditorState extends State<_NoteEditor> {
  late final TextEditingController _controller = TextEditingController(
    text: widget.initial,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ReaderSheetFrame(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            widget.initial.trim().isEmpty
                ? LocaleKeys.v2reader_add_note.tr()
                : LocaleKeys.v2reader_edit_note.tr(),
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 18,
              height: 24 / 18,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _controller,
            autofocus: true,
            minLines: 3,
            maxLines: 6,
            maxLength: 300,
            textCapitalization: TextCapitalization.sentences,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 15,
              height: 21 / 15,
              color: c.ink,
            ),
            decoration: InputDecoration(
              hintText: LocaleKeys.v2reader_note_hint.tr(),
              hintStyle: TextStyle(fontSize: 15, color: c.inkMuted),
              filled: true,
              fillColor: c.bg,
              counterStyle: TextStyle(fontSize: 12, color: c.inkMuted),
              contentPadding: const EdgeInsets.all(14),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: BorderSide(color: c.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: BorderSide(color: c.primary, width: 1.5),
              ),
            ),
          ),
          const SizedBox(height: 12),
          AppButton(
            label: LocaleKeys.v2reader_save.tr(),
            onPressed: () => Navigator.of(context).pop(_controller.text),
          ),
        ],
      ),
    );
  }
}
