/** Strings of this section, under `organizations.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  verification: 'التوثيق',
  account: 'الحساب',
  address: 'العنوان',
  whatsapp: 'واتساب',
  capabilities: 'القدرات',
  capability: 'القدرة',
  submission: 'رقم التقديم',
  suspend: 'إيقاف المكتب',
  reactivate: 'إعادة تفعيل المكتب',
  approve: 'موافقة',
  reject: 'رفض',
  cols: { name: 'الاسم التجاري' },
  verificationStatus: {
    draft: 'مسودة', pending: 'بانتظار المراجعة', verified: 'موثّق',
    rejected: 'مرفوض', changes_requested: 'طُلبت تعديلات',
  },
  capabilityStatus: { pending: 'معلّق', approved: 'موافق عليه', rejected: 'مرفوض', changes_requested: 'طُلبت تعديلات' },
};

export const en: typeof ar = {
  verification: 'Verification',
  account: 'Account',
  address: 'Address',
  whatsapp: 'WhatsApp',
  capabilities: 'Capabilities',
  capability: 'Capability',
  submission: 'Submission',
  suspend: 'Suspend office',
  reactivate: 'Reactivate office',
  approve: 'Approve',
  reject: 'Reject',
  cols: { name: 'Commercial name' },
  verificationStatus: {
    draft: 'Draft', pending: 'Pending review', verified: 'Verified',
    rejected: 'Rejected', changes_requested: 'Changes requested',
  },
  capabilityStatus: { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', changes_requested: 'Changes requested' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
