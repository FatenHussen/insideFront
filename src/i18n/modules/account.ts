/** Strings of this section, under `account.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  changePassword: 'تغيير كلمة المرور',
  changeHint: 'بعد الحفظ تُنهى كل الجلسات ويجب تسجيل الدخول من جديد.',
  currentPassword: 'كلمة المرور الحالية',
  newPassword: 'كلمة المرور الجديدة',
  confirmPassword: 'تأكيد كلمة المرور',
  inviteTitle: 'قبول دعوة الموظف',
  inviteHint: 'اختر كلمة مرور لا تقل عن 12 حرفاً. بعدها تسجّل الدخول وتفعّل المصادقة الثنائية.',
  inviteMissing: 'رابط الدعوة ناقص. افتح الرابط الذي وصلك في البريد.',
  inviteDone: 'تم قبول الدعوة. سجّل الدخول باسم {{username}} ثم فعّل المصادقة الثنائية.',
  acceptInvite: 'قبول الدعوة',
  goLogin: 'الذهاب لتسجيل الدخول',
};

export const en: typeof ar = {
  changePassword: 'Change password',
  changeHint: 'Saving ends every session; you will sign in again.',
  currentPassword: 'Current password',
  newPassword: 'New password',
  confirmPassword: 'Confirm password',
  inviteTitle: 'Accept staff invitation',
  inviteHint: 'Choose a password of at least 12 characters. Then sign in and enroll MFA.',
  inviteMissing: 'The invitation link is incomplete. Open the link from the email.',
  inviteDone: 'Invitation accepted. Sign in as {{username}}, then enroll MFA.',
  acceptInvite: 'Accept invitation',
  goLogin: 'Go to sign in',
};

export const errorsAr: Record<string, string> = {
  STAFF_INVITATION_INVALID: 'رابط الدعوة غير صالح.',
  STAFF_INVITATION_EXPIRED: 'انتهت صلاحية رابط الدعوة.',
};
export const errorsEn: Record<string, string> = {
  STAFF_INVITATION_INVALID: 'This invitation link is not valid.',
  STAFF_INVITATION_EXPIRED: 'This invitation link has expired.',
};
