/** Strings of this section, under `team.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'حسابات الموظفين والأدوار والعملاء',
  createStaff: 'موظف جديد',
  inviteHint: 'يُرسل رابط الدعوة إلى البريد. الحساب يبقى «مدعو» حتى يقبل الدعوة.',
  resend: 'إعادة إرسال الدعوة',
  suspend: 'إيقاف الحساب',
  invitation: 'الدعوة',
  mailFailed: 'لم يُرسل البريد',
  builtIn: 'مدمج',
  phone: 'الهاتف',
  tabs: { staff: 'الموظفون', roles: 'الأدوار', customers: 'العملاء' },
  cols: { name: 'الاسم', username: 'اسم المستخدم', email: 'البريد' },
  status: { active: 'نشط', suspended: 'موقوف', invited: 'مدعو' },
};

export const en: typeof ar = {
  subtitle: 'Staff accounts, roles, and customers',
  createStaff: 'New staff member',
  inviteHint: 'An invitation link is emailed. The account stays invited until they accept.',
  resend: 'Resend invitation',
  suspend: 'Suspend account',
  invitation: 'Invitation',
  mailFailed: 'Email was not sent',
  builtIn: 'Built-in',
  phone: 'Phone',
  tabs: { staff: 'Staff', roles: 'Roles', customers: 'Customers' },
  cols: { name: 'Name', username: 'Username', email: 'Email' },
  status: { active: 'Active', suspended: 'Suspended', invited: 'Invited' },
};

export const errorsAr: Record<string, string> = {
  STAFF_INVITATION_NOT_PENDING: 'لا توجد دعوة معلّقة لهذا الحساب.',
};
export const errorsEn: Record<string, string> = {
  STAFF_INVITATION_NOT_PENDING: 'This account has no pending invitation.',
};
