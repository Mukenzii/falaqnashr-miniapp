import { DEFAULT_REFERRAL_RULES } from '@modules/social/referral-settings';

/**
 * `referral` — do'stlar va taklif (`docs/v2/v2-api/social.md` §6).
 *
 * **Mukofot miqdori bu yerda yo'q**: `amount`, `inviteeMinMinutes`
 * va `monthlyCap` — `earnRules` dagi `INVITE` qoidasida. Ikkinchi
 * manba bo'lsa, admin ikkalasini qo'lda sinxron tutishga majbur
 * bo'lardi.
 *
 * `sameDeviceBlocks` va `inviteLinkBase` — faqat server
 * (`app-config` ga chiqmaydi).
 */
export const REFERRAL_DEFAULT = {
  inviteeBonusAcorns: DEFAULT_REFERRAL_RULES.inviteeBonusAcorns,
  sameDeviceBlocks: DEFAULT_REFERRAL_RULES.sameDeviceBlocks,
  inviteLinkBase: DEFAULT_REFERRAL_RULES.inviteLinkBase,
  shareText: DEFAULT_REFERRAL_RULES.shareText,
  ctaLabel: DEFAULT_REFERRAL_RULES.ctaLabel,
  bannerTitle: DEFAULT_REFERRAL_RULES.bannerTitle,
  bannerHint: DEFAULT_REFERRAL_RULES.bannerHint,
};
