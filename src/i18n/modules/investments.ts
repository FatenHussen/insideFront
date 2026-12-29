/** Strings of this section, under `investments.*`. Keep `en` the same shape as `ar` (the compiler checks it). */
export const ar = {
  subtitle: 'المشاريع والفرص ومراجعة الاستثمار',
  bodyAr: 'النص بالعربية',
  bodyEn: 'النص بالإنجليزية',
  tabs: { projects: 'المشاريع', opportunities: 'الفرص', reviews: 'المراجعة', disclaimers: 'إخلاء المسؤولية' },
  cols: { name: 'الاسم', completion: 'الإنجاز', published: 'تاريخ النشر', kind: 'النوع', interests: 'الاهتمامات', subject: 'العنصر' },
};

export const en: typeof ar = {
  subtitle: 'Projects, opportunities, and investment review',
  bodyAr: 'Arabic body',
  bodyEn: 'English body',
  tabs: { projects: 'Projects', opportunities: 'Opportunities', reviews: 'Reviews', disclaimers: 'Disclaimers' },
  cols: { name: 'Name', completion: 'Completion', published: 'Published', kind: 'Kind', interests: 'Interests', subject: 'Subject' },
};

export const errorsAr: Record<string, string> = {};
export const errorsEn: Record<string, string> = {};
