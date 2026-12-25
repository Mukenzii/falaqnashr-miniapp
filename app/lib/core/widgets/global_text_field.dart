import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';

class GlobalTextField extends StatefulWidget {
  final String? label;
  final String hintText;
  final String? prefixText;
  final Widget? prefixIcon;
  final TextEditingController? controller;
  final TextInputType keyboardType;
  final List<TextInputFormatter>? inputFormatters;
  final String? errorText;
  final ValueChanged<String>? onChanged;

  const GlobalTextField({
    super.key,
    this.label,
    required this.hintText,
    this.prefixText,
    this.prefixIcon,
    this.controller,
    this.keyboardType = TextInputType.text,
    this.inputFormatters,
    this.errorText,
    this.onChanged,
  });

  @override
  State<GlobalTextField> createState() => _GlobalTextFieldState();
}

class _GlobalTextFieldState extends State<GlobalTextField> {
  final FocusNode _focusNode = FocusNode();
  bool _isFocused = false;

  @override
  void initState() {
    super.initState();
    _focusNode.addListener(() {
      setState(() {
        _isFocused = _focusNode.hasFocus;
      });
    });
  }

  @override
  void dispose() {
    _focusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasError = widget.errorText != null && widget.errorText!.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.label != null) ...[
          Text(
            widget.label!,
            style: AppTypography.bodyRegular.copyWith(
              color: hasError
                  ? AppColors.red
                  : (isDark ? AppColors.grey : AppColors.darkGrey),
              fontSize: 14.sp,
            ),
          ),
          SizedBox(height: 8.h),
        ],
        Container(
          height: 56.h,
          decoration: BoxDecoration(
            color: isDark ? AppColors.darkInputSurface : AppColors.lightGreyAlpha,
            borderRadius: BorderRadius.circular(12.r),
            border: Border.all(
              color: hasError
                  ? AppColors.red
                  : (_isFocused ? AppColors.primary : Colors.transparent),
              width: 1.w,
            ),
          ),
          alignment: Alignment.center,
          padding: EdgeInsets.symmetric(horizontal: 16.w),
          child: Row(
            children: [
              if (widget.prefixIcon != null) ...[
                widget.prefixIcon!,
                SizedBox(width: 8.w),
              ],
              if (widget.prefixText != null) ...[
                Text(
                  widget.prefixText!,
                  style: AppTypography.bodyRegular.copyWith(
                    color: isDark ? Colors.white : AppColors.darkGrey,
                    fontSize: 16.sp,
                  ),
                ),
                SizedBox(width: 8.w),
              ],
              Expanded(
                child: TextFormField(
                  controller: widget.controller,
                  keyboardType: widget.keyboardType,
                  inputFormatters: widget.inputFormatters,
                  focusNode: _focusNode,
                  onChanged: widget.onChanged,
                  style: AppTypography.bodyRegular.copyWith(
                    color: isDark ? Colors.white : AppColors.darkGrey,
                    fontSize: 16.sp,
                  ),
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    hintText: widget.hintText,
                    hintStyle: AppTypography.bodyRegular.copyWith(
                      color: AppColors.grey,
                      fontSize: 16.sp,
                    ),
                    contentPadding: EdgeInsets.zero,
                    isDense: true,
                  ),
                ),
              ),
            ],
          ),
        ),
        if (hasError) ...[
          SizedBox(height: 6.h),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 4.w),
            child: Text(
              widget.errorText!,
              style: AppTypography.bodyRegular.copyWith(
                color: AppColors.red,
                fontSize: 12.sp,
              ),
            ),
          ),
        ],
      ],
    );
  }
}
