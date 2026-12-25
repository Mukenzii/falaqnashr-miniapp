import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:easy_localization/easy_localization.dart';

import '../../../core/network/form_status.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/toast_helper.dart';
import '../../../injection_container.dart';
import '../../../core/localization/locale_keys.g.dart';
import '../data/models/library_models.dart';
import '../domain/usecases/library_usecases.dart';

/// Xatcho'plar oynasi (bottom sheet) — reader (EBOOK) va listen (AUDIO) uchun.
/// Joriy joyni saqlash (ixtiyoriy izoh), ro'yxat, o'chirish va sakrash.
Future<void> showBookmarksSheet(
  BuildContext context, {
  required String bookId,
  required String format, // 'EBOOK' | 'AUDIO'
  required int currentPosition,
  required void Function(BookmarkModel bookmark) onJump,
  int? currentChapterIndex,
  bool canAdd = true,
}) {
  final isDark = Theme.of(context).brightness == Brightness.dark;
  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    backgroundColor: isDark ? const Color(0xFF1D1E24) : Colors.white,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
    ),
    builder: (_) => _BookmarksSheet(
      bookId: bookId,
      format: format,
      currentPosition: currentPosition,
      currentChapterIndex: currentChapterIndex,
      onJump: onJump,
      canAdd: canAdd,
    ),
  );
}

class _BookmarksSheet extends StatefulWidget {
  final String bookId;
  final String format;
  final int currentPosition;

  /// AUDIO: joriy bobning backend `order`i — xatcho'p shu bobga bog'lanadi.
  final int? currentChapterIndex;
  final void Function(BookmarkModel bookmark) onJump;

  /// `false` — joriy joy hali ma'lum emas (pleyer bu kitobni yuklamoqda,
  /// pozitsiya OLDINGI kitobniki) — saqlash tugmasi o'chiq.
  final bool canAdd;

  const _BookmarksSheet({
    required this.bookId,
    required this.format,
    required this.currentPosition,
    required this.onJump,
    this.currentChapterIndex,
    this.canAdd = true,
  });

  @override
  State<_BookmarksSheet> createState() => _BookmarksSheetState();
}

class _BookmarksSheetState extends State<_BookmarksSheet> {
  final TextEditingController _noteController = TextEditingController();
  FormStatus _status = FormStatus.initial;
  List<BookmarkModel> _items = [];
  bool _saving = false;
  final Set<String> _deleting = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _status = FormStatus.loading);
    final res = await sl<GetBookmarksUseCase>()(widget.bookId);
    if (!mounted) return;
    res.fold(
      (_) => setState(() => _status = FormStatus.failure),
      (list) => setState(() {
        // Faqat shu format (eski yozuvlarda format bo'sh bo'lishi mumkin).
        _items = list
            .where((b) => b.format.isEmpty || b.format == widget.format)
            .toList();
        _status = FormStatus.success;
      }),
    );
  }

  Future<void> _add() async {
    if (_saving || !widget.canAdd) return;
    setState(() => _saving = true);
    final res = await sl<CreateBookmarkUseCase>()(
      widget.bookId,
      format: widget.format,
      position: widget.currentPosition,
      note: _noteController.text,
      chapterIndex: widget.currentChapterIndex,
    );
    if (!mounted) return;
    setState(() => _saving = false);
    res.fold((f) => AppToast.showError(context, message: f.message), (bm) {
      _noteController.clear();
      FocusScope.of(context).unfocus();
      AppToast.showSuccess(context, message: LocaleKeys.bookmark_added.tr());
      setState(() => _items = [bm, ..._items]);
    });
  }

  Future<void> _delete(BookmarkModel bm) async {
    // Takroriy bosish — ikkinchi DELETE 404 xato toast'ini chiqarardi.
    if (!_deleting.add(bm.id)) return;
    final res = await sl<DeleteBookmarkUseCase>()(bm.id);
    _deleting.remove(bm.id);
    if (!mounted) return;
    res.fold((f) => AppToast.showError(context, message: f.message), (_) {
      AppToast.showInfo(context, message: LocaleKeys.bookmark_deleted.tr());
      setState(() => _items.removeWhere((e) => e.id == bm.id));
    });
  }

  String _positionLabel(int position, int? chapterIndex) {
    if (widget.format == 'AUDIO') {
      final time = _formatDuration(position);
      final ch = chapterIndex;
      // Bob raqami — backend `order` (0 dan), ekranda +1 (BACKEND_API §3.18).
      return ch == null
          ? time
          : LocaleKeys.v2book_chapter_at.tr(args: ['${ch + 1}', time]);
    }
    return 'bookmark.page'.tr(args: ['$position']);
  }

  String _formatDuration(int seconds) {
    final h = seconds ~/ 3600;
    final m = (seconds % 3600) ~/ 60;
    final s = seconds % 60;
    final mm = m.toString().padLeft(2, '0');
    final ss = s.toString().padLeft(2, '0');
    return h > 0 ? '$h:$mm:$ss' : '$mm:$ss';
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F1115);
    final viewInsets = MediaQuery.viewInsetsOf(context).bottom;

    return Padding(
      padding: EdgeInsets.only(bottom: viewInsets),
      child: SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(16.w, 12.h, 16.w, 16.h),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Handle
              Center(
                child: Container(
                  width: 40.w,
                  height: 4.h,
                  decoration: BoxDecoration(
                    color: AppColors.grey.withValues(alpha: 0.4),
                    borderRadius: BorderRadius.circular(2.r),
                  ),
                ),
              ),
              SizedBox(height: 16.h),
              Text(
                LocaleKeys.bookmark_title.tr(),
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 18.sp,
                  fontWeight: FontWeight.w700,
                  color: textPrimary,
                ),
              ),
              SizedBox(height: 12.h),

              // ── Joriy joyni saqlash (izoh bilan) ──────────────────────────
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _noteController,
                      style: TextStyle(fontSize: 14.sp, color: textPrimary),
                      decoration: InputDecoration(
                        hintText: LocaleKeys.bookmark_note_hint.tr(),
                        hintStyle: TextStyle(
                          fontSize: 14.sp,
                          color: AppColors.grey,
                        ),
                        isDense: true,
                        filled: true,
                        fillColor: isDark
                            ? AppColors.darkInputSurface
                            : const Color(0xFFF2F3F5),
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12.w,
                          vertical: 12.h,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(8.r),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ),
                  SizedBox(width: 8.w),
                  SizedBox(
                    height: 44.h,
                    child: ElevatedButton(
                      onPressed: (_saving || !widget.canAdd) ? null : _add,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: Colors.white,
                        elevation: 0,
                        padding: EdgeInsets.symmetric(horizontal: 16.w),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8.r),
                        ),
                      ),
                      child: _saving
                          ? SizedBox(
                              width: 18.w,
                              height: 18.w,
                              child: const CircularProgressIndicator(
                                strokeWidth: 2,
                                valueColor: AlwaysStoppedAnimation<Color>(
                                  Colors.white,
                                ),
                              ),
                            )
                          : Text(
                              LocaleKeys.bookmark_add.tr(),
                              style: TextStyle(
                                fontSize: 13.sp,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                    ),
                  ),
                ],
              ),
              SizedBox(height: 8.h),
              Text(
                _positionLabel(widget.currentPosition, widget.currentChapterIndex),
                style: TextStyle(fontSize: 12.sp, color: AppColors.grey),
              ),
              SizedBox(height: 12.h),
              Divider(
                color: isDark
                    ? const Color(0xFF2D2E33)
                    : const Color(0xFFE5E7EB),
              ),

              // ── Ro'yxat ───────────────────────────────────────────────────
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: 320.h),
                child: _buildList(isDark, textPrimary),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildList(bool isDark, Color textPrimary) {
    if (_status == FormStatus.loading || _status == FormStatus.initial) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: 32.h),
        child: const Center(child: CircularProgressIndicator()),
      );
    }
    // Yuklab bo'lmadi — ilgari "Hali xatcho'p yo'q" ko'rinardi (aldamchi),
    // qayta urinish yo'q edi.
    if (_status == FormStatus.failure) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: 24.h),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                LocaleKeys.errors_something_went_wrong.tr(),
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 14.sp, color: AppColors.grey),
              ),
              SizedBox(height: 8.h),
              TextButton(
                onPressed: _load,
                child: Text(LocaleKeys.v2reader_retry.tr()),
              ),
            ],
          ),
        ),
      );
    }
    if (_items.isEmpty) {
      return Padding(
        padding: EdgeInsets.symmetric(vertical: 32.h),
        child: Center(
          child: Text(
            LocaleKeys.bookmark_empty.tr(),
            style: TextStyle(fontSize: 14.sp, color: AppColors.grey),
          ),
        ),
      );
    }

    return ListView.separated(
      shrinkWrap: true,
      itemCount: _items.length,
      separatorBuilder: (_, _) => SizedBox(height: 8.h),
      itemBuilder: (context, index) {
        final bm = _items[index];
        return InkWell(
          onTap: () {
            Navigator.of(context).pop();
            widget.onJump(bm);
          },
          borderRadius: BorderRadius.circular(8.r),
          child: Padding(
            padding: EdgeInsets.symmetric(vertical: 8.h, horizontal: 4.w),
            child: Row(
              children: [
                Icon(
                  Icons.bookmark_rounded,
                  color: AppColors.primary,
                  size: 22.w,
                ),
                SizedBox(width: 12.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _positionLabel(bm.position, bm.chapterIndex),
                        style: TextStyle(
                          fontSize: 14.sp,
                          fontWeight: FontWeight.w600,
                          color: textPrimary,
                        ),
                      ),
                      if ((bm.note ?? '').isNotEmpty) ...[
                        SizedBox(height: 2.h),
                        Text(
                          bm.note!,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13.sp,
                            color: AppColors.grey,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                IconButton(
                  icon: Icon(
                    Icons.delete_outline_rounded,
                    color: AppColors.grey,
                    size: 22.w,
                  ),
                  onPressed: () => _delete(bm),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
