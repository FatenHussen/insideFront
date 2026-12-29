# INSIDE — ما تحتاجه لوحة التحكم من الباك لإكمال أقسام السايدبار

**التاريخ:** 2026-12-22  
**الجمهور:** صاحبة المشروع وفريق الباك وفريق اللوحة.  
**المصدر:** فحص حي لـ `https://api.insidesy.com/api/v1/admin` بعد النشر، و`inside-backend/docs/DASHBOARD_API.md` (209 مساراً)، وحالة صفحات اللوحة في `inside-dashboard`.  
**البادئة:** `/api/v1/admin`

---

## 1. الجواب المختصر

اللوحة مربوطة الآن بالخادم المنشور عبر وضع HTTP. مسارات D1 على `https://api.insidesy.com` تعيد **401** بلا توكن، أي أنها موجودة. بوابات D2/D3 ما زالت مغلقة وتعيد **404**.

**لإنهاء داشبورد المرحلة الأولى (D1) لا أحتاج مساراً جديداً من الباك.** الصفحات تستهلك المسارات الحالية.

ما يبقى من الباك بعد النشر هو تشغيل وقرارات منتج وبوابات لاحقة، وهو مفصّل في القسم 4.

---

## 2. السايدبار والبوابات

كل عنصر في السايدبار مربوط بمسار في `src/app/navigation.ts`. الصفحات تقرأ المسارات الحية عبر `VITE_API_MODE=http`.

الأقسام ذات البوابة (`social_publications`، `payments`، `investments`) تختفي من السايدبار ما دامت بوابتها مغلقة، حتى للمدير. على الإنتاج اليوم هذه البوابات مغلقة: المسارات تعيد 404، والقسم لا يظهر في `GET /dashboard/capabilities`. إن فُتحت البوابة تظهر الشاشة وتعرض تنبيهاً إن عاد المسار 404.

---

## 3. عقد مشترك تحتاجه كل الأقسام

هذه الشروط تخص كل مسار في هذا الملف. بدونها لا تكتمل أي شاشة حتى لو وُجد المسار.

### 3.1 الاتصال

| البند | المطلوب من الباك |
| --- | --- |
| المصادقة | `Authorization: Bearer <access token>` بعد MFA. لا كوكيز ولا CSRF |
| الغلاف | نجاح: `{ success, data, meta }` · فشل: `{ success: false, error: { code, message, details } }` |
| CORS | `CORS_ALLOWED_ORIGINS` يتضمن أصل اللوحة (`http://localhost:5173` محلياً، `https://admin.insidesy.com` إنتاجاً) |
| الهيدرات المكشوفة | `Content-Disposition`، `Retry-After`، `X-Export-Row-Count`، `X-Export-Truncated`، `X-Request-ID` |
| الملفات المحمية | الصور والمستندات والتصدير تُطلب مع التوكن كـ blob. الرابط لا يصلح داخل `<img src>` |
| multipart | القيم المنطقية تُرسل `1`/`0` |
| المبالغ | تُرسل وتُعاد **كنصوص** (`"1500.00"`). الرقم المجرّد يُرفض بـ 422 في الصفقات والعمولات |
| الترقيم | أربعة أشكال (A/B/C/D). اللوحة توحّدها. كل قائمة تقبل `page` و`per_page` (1–100، والإشعارات حتى 50) |

### 3.2 بناء السايدبار والأزرار

| المسار | الاستخدام في اللوحة |
| --- | --- |
| `GET /dashboard/capabilities` | إظهار/إخفاء عناصر السايدبار، وإظهار الأزرار حسب `sections[].actions` |
| `GET /dashboard/overview` | عدّادات الصفحة الرئيسية |
| `GET /notifications/counters` | شارات السايدبار (طلبات، استفسارات، خدمات، مراجعة…) |
| `GET /auth/me` | الموظف الحالي وصلاحياته |

غياب مفتاح عدّاد يعني «لا صلاحية»، وليس صفراً. اللوحة لا تعرض بطاقة أو شارة لمفتاح غائب.

### 3.3 تشغيل بعد النشر على `api.insidesy.com`

| المطلوب | الحالة بعد الفحص الحي 2026-12-22 |
| --- | --- |
| مسارات D1 | موجودة: القوائم تعيد 401 بلا توكن |
| `POST /auth/login` و`POST /auth/invitations/accept` | موجودان: الجسم الفارغ يعيد 422 |
| الكتالوج العام `/api/v1/public/catalog/regions` | 200 |
| CORS | `Access-Control-Allow-Origin: https://admin.insidesy.com` فقط. التطوير المحلي يمر عبر بروكسي Vite (`/api/v1/admin`) ولا يحتاج فتح localhost |
| بوابات D2/D3 | مغلقة: `/payments` و`/social-publications` و`/investments/projects` و`/organizations/capability-requests` تعيد 404 |
| `php artisan db:seed --force` | ما زال مطلوباً إن لم تُزرع الصلاحيات الجديدة على الإنتاج: `brokerage_reports.export`، `commissions.adjust`، `payments.*` |
| `INSIDE_DASHBOARD_URL` | يجب أن يشير إلى أصل اللوحة الحقيقي حتى تفتح روابط الدعوة `/accept-invitation?token=…` |
| بريد SMTP (`MAIL_*`) | لازم لإرسال دعوات الموظفين |
| حساب موظف تجريبي + MFA | لازم لتجربة الشاشات بعد الدخول. لم يُستخدم أي تخمين لكلمة مرور على الإنتاج |

---

## 4. ما ينقص فعلاً من الباك (وليس من اللوحة)

هذه البنود لا تمنع إنهاء أقسام D1. تمنع اكتمال المالية والاستثمار والمؤشرات اللاحقة، أو تمنع تجربة حية لبعض المسارات.

| # | البند | المرحلة | الحالة على الإنتاج بعد النشر 2026-12-22 | أثره على اللوحة |
| --- | --- | --- | --- | --- |
| 1 | زرع الصلاحيات الجديدة | D1/D2 | لا يمكن التحقق بلا دخول موظف | أزرار التصدير وتعديل العمولة وقسم الدفع تعتمد على وجود الصلاحية في الحساب |
| 2 | `INSIDE_DASHBOARD_URL` + SMTP | D1 | غير ظاهر من الواجهة العامة | دعوة الموظف لا تصل أو تفتح نطاقاً خاطئاً |
| 3 | CORS لـ localhost | تطوير | الإنتاج يسمح بـ `https://admin.insidesy.com` فقط | غير لازم ما دام التطوير يستخدم بروكسي Vite |
| 4 | فتح بوابة `INSIDE_FEATURE_SOCIAL_PUBLICATION` | D2 | `GET /social-publications` يعيد 404 | تبويب النشر في المالية يعرض أن البوابة مغلقة |
| 5 | فتح بوابة `INSIDE_FEATURE_PAYMENTS` | D2 | `GET /payments` و`/payments/settings` و`/account-transactions` تعيد 404 | تبويبات الدفع مغلقة |
| 6 | مشغّل شام كاش أو Paymera | D2 | GAP-012: وثائق رسمية وحساب تجريبي قبل الدفع الحقيقي | المطابقة الحية تنتظر المشغّل |
| 7 | اعتماد قواعد التسعير | D2 | GAP-011 | أسعار التمييز والترويج المدفوع تُدخل من إعدادات الدفع بعد الاعتماد |
| 8 | فتح بوابة `INSIDE_FEATURE_SUBSCRIPTION_CHANGES` | D2 | إلغاء التخفيض المجدول مغلق مع بقية بوابات D2 | زر الإلغاء في الاشتراك |
| 9 | فتح بوابة `INSIDE_FEATURE_INVESTMENTS` | D3 | مسارات الاستثمار والقدرات تعيد 404 | الاستثمار وتوثيق القدرات |
| 10 | فتح `INSIDE_FEATURE_PAID_PROMOTIONS` عند بدء المرحلة | D2/D3 | القائمة الإدارية الحالية تعرض `source=paid` ضمن `/promotions` | لا يلزم طابور إداري منفصل إذا بقي الفلتر على المصدر |
| 11 | مؤشرات الدفع والاستثمار في المقاييس | D2/D3 | تُضاف عند فتح المرحلتين | صفحة المؤشرات مكتملة لـ D1 بالمؤشرات الحالية |
| 12 | حساب موظف تجريبي + MFA | تشغيل | غير متوفر في هذه الجلسة | لا يمكن إكمال التحقق بعد تسجيل الدخول على الإنتاج |

**لا أحتاجه لإنهاء الداشبورد:**

- بوابة SMS لرموز التطبيق.
- Firebase / Push. صندوق إشعارات الموظف والعدّادات يعملان بالمسح الدوري، ولا يوجد websocket وهذا يكفي.

---

## 5. خريطة السايدبار: حالة اللوحة مقابل الباك

| # | القسم في السايدبار | المسار | المرحلة | حالة اللوحة | حالة الباك | مسارات يحتاجها القسم |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | المؤشرات | `/kpis` | D1 | مبني جزئياً: `overview` فقط | منشور، 401 بلا توكن | 4 |
| 2 | المراجعة | `/review` | D1 | مبني جزئياً: الطوابير بلا قرار تكرار/بلاغ وبلا إدارة أسباب الرفض | منشور | ضمن 23 مع العقارات |
| 3 | العقارات | `/listings` | D1 | مربوط: قائمة، تفاصيل، إخفاء، مهام، إعدادات | منشور | 10 مسارات إدارة + إعدادات |
| 4 | صندوق الطلبات | `/requests` | D1 | مبني جزئياً: الصندوق يعمل | منشور | 13 |
| 5 | الاستفسارات والصفقات | `/inquiries` | D1 | مربوط: قائمة، صفقة، عمولة، شروط، موافقات، تقرير | منشور | 22 |
| 6 | الخدمات المضافة | `/services` | D1 | مربوط: طابور، تفاصيل، كتالوج | منشور | 12 |
| 7 | المكاتب والباقات | `/offices` | D1 | التبويبات الستة مربوطة | منشور؛ القدرات خلف بوابة D3 | 36 |
| 8 | المالية | `/finance` | D2 | مربوط ويعرض إغلاق البوابة عند 404 | مغلق على الإنتاج | 3 + 8 |
| 9 | الاستثمار | `/investment` | D3 | مربوط ويعرض إغلاق البوابة عند 404 | مغلق على الإنتاج | 28 + 7 قدرات |
| 10 | المحتوى والتواصل | `/content` | D1 | مربوط: لافتات وحملات | منشور | 14 محتوى/حملات + 4 إشعارات |
| 11 | الإعدادات | `/settings` | D1 | مربوط: كتالوج، مصادقة، صرف، مطابقة الطلبات | منشور | 8 + إعدادات الطلبات |
| 12 | الفريق والعملاء | `/team` | D1 | مربوط: موظفون، دعوة، أدوار، عملاء | منشور؛ قبول الدعوة 422 على جسم فارغ | 21 + إعادة إرسال الدعوة |
| 13 | سجل التدقيق | `/audit` | D1 | القائمتان والتصدير | منشور | 4 |

---

## 6. تفصيل كل قسم في السايدبار

لكل قسم: الشاشات المطلوبة، المسارات، الصلاحيات، ما هو جاهز على الباك، وما تحتاجه اللوحة تحديداً.

---

### 6.1 المؤشرات — `/kpis` — D1 — `FR-ADM-10`

**حالة اللوحة:** تعرض عدّادات `GET /dashboard/overview` فقط.  
**حالة الباك:** جاهز.

| الطريقة | المسار | الصلاحية | استخدام الشاشة |
| --- | --- | --- | --- |
| `GET` | `/dashboard/overview` | موظف مصادَق | بطاقات الفريق والعملاء والمكاتب والاشتراكات |
| `GET` | `/metrics?from&to` | `analytics.view` | تقرير الفترة مع المقارنة والأهداف |
| `GET` | `/metrics/export?from&to` | `analytics.export` | تنزيل CSV |

**ما تحتاجه الشاشة من الاستجابة**

- `overview.metrics`: المفاتيح تظهر حسب الصلاحية. لا تُعرض بطاقة لمفتاح غائب.
- `metrics`: `period`، `previous_period`، `targets`، `metrics`، `previous_metrics`.
- مؤشرات D1: الطلبات الحقيقية، الطلبات المرسلة، العقارات المنشورة، نقرات التواصل، الاستفسارات، الصفقات، العمولات المحصّلة لكل عملة، المكاتب الموثّقة، التجارب، الاشتراكات، التحويل من التجربة، متوسط زمن المراجعة، متوسط زمن أول عرض، طلبات الخدمات.
- الأهداف التراكمية: `genuine_requests` (1000) و`subscribed_offices` (50).
- الفترة القصوى 400 يوماً. `from`/`to` تواريخ.

**ما ينقص من الباك لهذا القسم:** مؤشرات الدفع والاستثمار فقط، وهي لمرحلة لاحقة.  
**ما تبنيه اللوحة:** فلاتر الفترة، بطاقات المقارنة، الأهداف، زر التصدير.

---

### 6.2 المراجعة — `/review` — D1 — `FR-ADM-01`

**حالة اللوحة:** طوابير الجديد والمعدّل وتوثيق المكاتب تعمل. البلاغات والتكرار للقراءة فقط. إدارة أسباب الرفض غير موجودة. تنزيل مستند التوثيق غير موصول.  
**حالة الباك:** جاهز.

| الطريقة | المسار | الصلاحية | حالة اللوحة |
| --- | --- | --- | --- |
| `GET` | `/reviews/summary` | `listings.review` | موصول |
| `GET` | `/reviews` | `listings.review` | موصول |
| `GET` | `/reviews/{task}` | `listings.review` | موصول |
| `POST` | `/reviews/{task}/claim` | `listings.review` | موصول |
| `POST` | `/reviews/{task}/release` | `listings.review` | موصول |
| `POST` | `/reviews/{task}/decision` | `listings.review` + approve/reject | موصول |
| `GET` | `/reviews/rejection-reasons` | `listings.review` | موصول للقراءة عند القرار |
| `POST` | `/reviews/rejection-reasons` | `rejection_reasons.manage` | غير مبني |
| `PATCH` | `/reviews/rejection-reasons/{reason}` | `rejection_reasons.manage` | غير مبني |
| `GET` | `/reviews/duplicates` | `listings.review` | قائمة فقط |
| `POST` | `/reviews/duplicates/{candidate}/decision` | `listings.reject` | غير مبني |
| `GET` | `/reviews/reports` | `listing_reports.manage` | قائمة فقط |
| `POST` | `/reviews/reports/{report}/resolve` | `listing_reports.manage` | غير مبني |
| `GET` | `/organizations/verifications` | `organizations.review` | موصول |
| `GET` | `/organizations/verifications/{verification}` | `organizations.review` | موصول |
| `POST` | `/organizations/verifications/{verification}/decision` | `organizations.review` + approve/reject | موصول |
| `GET` | `/organizations/documents/{document}` | `organizations.documents.view` | غير موصول (الملفات تظهر كبيانات وصفية) |
| `GET` | `/organizations/{organization}/logo` | `organizations.view` أو `organizations.review` | موصول |
| `GET` | `/organizations/{organization}/cover` | نفسه | موصول |

**قواعد يجب أن تبقى كما هي**

- الحجز 15 دقيقة ويعيد `claim_token`. القرار يرسل نفس التوكن.
- رفض مرشح التكرار (`dismissed`) يتطلب `listings.reject` مثل التأكيد.
- معالجة البلاغ تغلق كل البلاغات المفتوحة على نفس الإعلان.
- قرار التوثيق يعيد شكلاً ثابتاً. 409 `VERIFICATION_PROFILE_CHANGED` إن عدّل المكتب ملفه بعد التقديم.

**ما ينقص من الباك:** لا شيء.  
**ما تبنيه اللوحة:** أزرار قرار التكرار والبلاغ، شاشة أسباب الرفض، تنزيل المستند كـ blob.

---

### 6.3 العقارات — `/listings` — D1 — `FR-LST-04` `FR-LST-06` `FR-LST-10`

**حالة اللوحة:** placeholder.  
**حالة الباك:** جاهز. لا يوجد حذف لإعلان من اللوحة.

| الطريقة | المسار | الصلاحية | الشاشة |
| --- | --- | --- | --- |
| `GET` | `/listings` | `listings.view` | جدول البحث والفلاتر |
| `GET` | `/listings/{listing}` | `listings.view` | التفاصيل والنسخ والصور |
| `GET` | `/listings/{listing}/images/{image}/original` | `listings.originals.view` | الصورة الأصلية بلا علامة مائية (blob) |
| `POST` | `/listings/{listing}/hide` | `listings.manage` | إخفاء إداري بسبب `moderation` |
| `POST` | `/listings/{listing}/unhide` | `listings.manage` | إزالة سبب `moderation` فقط |
| `POST` | `/listings/transfer-to-office` | `listings.manage` | نقل 1–100 إعلان مالك إلى مكتبه |
| `GET` | `/listings/contact-tasks` | `listings.follow_up` | مهام الاتصال بالمالكين |
| `POST` | `/listings/contact-tasks/{task}/resolve` | `listings.follow_up` | إغلاق المهمة بملاحظة |
| `GET` | `/listings/settings` | `listings.view` | إعدادات الإتاحة والتمييز |
| `PUT` | `/listings/settings` | `listings.settings.manage` | تعديل الإعدادات |

**فلاتر القائمة:** `status`، `publisher_type`، `owner_user_id`، `organization_id`، `visibility` (`public`/`hidden`/`archived`)، `reference` (تام)، `search` (جزئي 2–100).

**كائن القائمة `StaffListing`:** `id`، `reference`، `publisher_type`، `owner_user_id`، `organization_id`، `status`، `is_public`، `hidden_reasons[]`، `archived_at`، `archive_reason`، `title`، `price`، معرفات النوع والغرض والمنطقة والحي، `pending_revision_id`، `featured_until`، `published_at`، `availability_due_at`، `updated_at`.

**قواعد الشاشة**

- الإعلان قد يكون مخفياً لأكثر من سبب: `availability`، `subscription`، `moderation`. `unhide` يزيل `moderation` فقط.
- نقل الإعلانات كل-أو-لا-شيء. 409 `OFFICE_NOT_ENTITLED` إن كان المكتب غير موثّق أو موقوفاً.
- رقم هاتف المالك لا يظهر في مهام التواصل. الكشف من صفحة العميل.
- الصورة الأصلية تُسجَّل في سجل الوصول الحساس.

**شارات السايدبار:** `listing_contact_tasks` من `/notifications/counters`.

**ما ينقص من الباك:** لا شيء.

---

### 6.4 صندوق الطلبات — `/requests` — D1 — `FR-ADM-02`

**حالة اللوحة:** الصندوق والتفاصيل والمطابقات والعروض والإغلاق وكشف الرقم مبنية. إعدادات المطابقة غير موجودة. تعليق الواجهة والـ mock ما زالا يقولان إن من لا يملك `view_all` يرى المسند إليه فقط.  
**حالة الباك:** جاهز، مع قرار 2026-12-21.

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/requests` | `requests.view` أو `requests.view_all` |
| `GET` | `/requests/{propertyRequest}` | نفسه + النطاق |
| `GET` | `/requests/{propertyRequest}/matches` | نفسه + النطاق |
| `POST` | `/requests/{propertyRequest}/accept` | `requests.accept` |
| `POST` | `/requests/{propertyRequest}/reject` | `requests.reject` |
| `POST` | `/requests/{propertyRequest}/merge` | `requests.merge` |
| `POST` | `/requests/{propertyRequest}/assign` | `requests.assign` |
| `POST` | `/requests/{propertyRequest}/offers` | `offers.send` |
| `POST` | `/requests/{propertyRequest}/close` | `offers.send` |
| `POST` | `/requests/{propertyRequest}/notes` | عرض + النطاق |
| `POST` | `/requests/{propertyRequest}/seeker-phone/reveal` | `sensitive_data.reveal` + أن يكون الطلب مسنداً إليك أو `view_all` |
| `GET` | `/requests/settings` | `settings.view` |
| `PUT` | `/requests/settings` | `settings.manage` |

**نطاق السجلات الذي يجب أن تلتزم به اللوحة**

| صلاحية الموظف | ما يراه |
| --- | --- |
| `requests.view_all` | كل الطلبات |
| `requests.accept` أو `reject` أو `merge` بلا `view_all` | المسندة إليه + الجديدة غير المسندة (`pending_review` وبدون موظف) |
| غير ذلك | المسندة إليه فقط |

- قبول طلب غير مسند يسنده تلقائياً لمن قبله.
- العروض والإغلاق وكشف الرقم تبقى للموظف المسند إليه أو لصاحب `view_all`.
- خارج النطاق = 404.

**إعدادات المطابقة:** `match_budget_margin_percent` عدد صحيح 0–50 (افتراضي 10).

**ما ينقص من الباك:** لا شيء. المطلوب من الباك هنا أن يبقى النطاق كما في القرار، وأن يعمل `GET /requests` لموظف المتابعة فيعيد غير المسندة.  
**ما تبنيه اللوحة:** تطبيق النطاق الجديد في الواجهة والـ mock، وشاشة إعداد الهامش.

---

### 6.5 الاستفسارات والصفقات — `/inquiries` — D1 — `FR-ADM-03` `FR-ADM-11`

**حالة اللوحة:** placeholder.  
**حالة الباك:** جاهز. تصحيح العمولة وعكس القسط موجودان على الخادم المحلي ويحتاجان `db:seed`.

#### الاستفسارات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/inquiries` | `inquiries.view` أو `view_all` أو `assign` |
| `GET` | `/inquiries/{inquiry}` | نفسه + النطاق |
| `POST` | `/inquiries/{inquiry}/assign` | `inquiries.assign` |
| `POST` | `/inquiries/{inquiry}/stage` | `inquiries.update` + الإسناد أو `view_all` |
| `POST` | `/inquiries/{inquiry}/notes` | نفسه |
| `POST` | `/inquiries/{inquiry}/deal` | `deals.create` + الإسناد أو `view_all` |
| `POST` | `/inquiries/{inquiry}/commission` | `commissions.record` |
| `POST` | `/inquiries/{inquiry}/commission/collect` | `commissions.collect` |
| `POST` | `/inquiries/{inquiry}/commission/adjust` | `commissions.adjust` (محلي، المدير) |
| `POST` | `/inquiries/{inquiry}/commission/collections/{collection}/reverse` | `commissions.adjust` (محلي، المدير) |
| `POST` | `/inquiries/{inquiry}/seeker/reveal` | `sensitive_data.reveal` + الإسناد أو `view_all` |
| `POST` | `/inquiries/{inquiry}/owner/reveal` | نفسه |

**دورة المرحلة:** `new` → `contacted` → `viewing` → `negotiation` → `deal` بتسجيل الصفقة فقط. الإغلاق بلا صفقة من أي مرحلة مفتوحة مع `reason`. استخدم `next_stage` و`can_record_deal` من الاستجابة.

**نطاق الرؤية**

| الصلاحية | القائمة والعرض | التصرف |
| --- | --- | --- |
| `inquiries.view_all` | الكل | الكل |
| `inquiries.assign` بلا `view_all` | المسندة إليك + غير المسندة | المسندة إليك فقط |
| `inquiries.view` فقط | المسندة إليك فقط | المسندة إليك فقط |

**حقول إلزامية للشاشة:** `stage`، `next_stage`، `can_record_deal`، `seeker`/`owner` مع `phone_masked`، `assigned_staff`، `deal`، `commission` (مع `collections[]` و`adjustments[]`)، `timeline`.

**المبالغ:** `deal_value` و`amount` نصوص. العملات `SYP` و`USD` فقط. التحصيل كامل أو قسط عبر `amount` الاختياري.

#### التقرير الشهري

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/brokerage-reports/monthly?month=YYYY-MM` | `brokerage_reports.view` |
| `GET` | `/brokerage-reports/monthly/export?month=YYYY-MM` | `brokerage_reports.view` **و** `brokerage_reports.export` |

#### شروط الوساطة

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/brokerage-terms` | `brokerage_terms.view` |
| `POST` | `/brokerage-terms` | `brokerage_terms.manage` |
| `GET` | `/brokerage-terms/{version}` | `brokerage_terms.view` |
| `PATCH` | `/brokerage-terms/{version}` | `brokerage_terms.manage` |
| `DELETE` | `/brokerage-terms/{version}` | `brokerage_terms.manage` |
| `POST` | `/brokerage-terms/{version}/publish` | `brokerage_terms.publish` |
| `GET` | `/brokerage-terms/{version}/consents` | `brokerage_terms.view` |
| `GET` | `/brokerage-terms/consents` | `brokerage_terms.view` |

**شارات السايدبار:** `inquiries_unassigned`، `inquiries_assigned_open`.

**ما ينقص من الباك:** دمج مساري تصحيح العمولة وعكس القسط على البيئة التي ستتصل بها اللوحة، وتشغيل الـ seeder. الإسناد التلقائي اختياري (`INSIDE_BROKERAGE_AUTO_ASSIGN_INQUIRIES`) وليس شرطاً لإكمال الشاشة.

---

### 6.6 الخدمات المضافة — `/services` — D1 — `FR-ADM-08`

هذه الشاشة الظاهرة في الصورة. القسم ظاهر في السايدبار، والصفحة placeholder، والمسارات جاهزة.

**لا يوجد دفع داخل هذا القسم.** المتابعة هاتفية والتحصيل خارج التطبيق. السعر في الكتالوج للعرض فقط.

#### الشاشات المطلوبة

1. طابور الطلبات مع فلاتر الحالة والإسناد ونوع الخدمة.
2. تفاصيل الطلب: البيانات، الجدول الزمني، الملاحظات الداخلية.
3. استلام طلب غير مسند، أو إسناده لموظف.
4. تغيير الحالة حسب `allowed_transitions`.
5. إعادة جدولة موعد طلب حالته `scheduled`.
6. كشف رقم صاحب الطلب بعد إدخال الغرض.
7. كتالوج أنواع الخدمات: إنشاء، تعديل، تعطيل، حذف إن لم يُستخدم.

#### المسارات الـ 12

| الطريقة | المسار | الصلاحية | الشاشة |
| --- | --- | --- | --- |
| `GET` | `/service-requests` | `service_requests.view` أو `view_all` | الطابور |
| `GET` | `/service-requests/{serviceRequest}` | نفسه + النطاق | التفاصيل |
| `POST` | `/service-requests/{serviceRequest}/claim` | عرض + `service_requests.update` | استلام |
| `POST` | `/service-requests/{serviceRequest}/assign` | `service_requests.assign` | إسناد / إعادة إسناد |
| `POST` | `/service-requests/{serviceRequest}/status` | عرض + `service_requests.update` | تغيير الحالة |
| `POST` | `/service-requests/{serviceRequest}/reschedule` | عرض + `service_requests.update` | تغيير الموعد |
| `POST` | `/service-requests/{serviceRequest}/notes` | عرض + `service_requests.update` | ملاحظة داخلية |
| `POST` | `/service-requests/{serviceRequest}/requester-phone/reveal` | عرض + `sensitive_data.reveal` | كشف الرقم |
| `GET` | `/service-types` | `service_catalog.manage` أو عرض الطلبات | الكتالوج |
| `POST` | `/service-types` | `service_catalog.manage` | إنشاء نوع |
| `PATCH` | `/service-types/{serviceType}` | `service_catalog.manage` | تعديل / تعطيل |
| `DELETE` | `/service-types/{serviceType}` | `service_catalog.manage` | حذف إن لم توجد طلبات |

#### نطاق السجلات

| الصلاحية | ما يراه | ما يعمل عليه (حالة، ملاحظة، كشف رقم) |
| --- | --- | --- |
| `service_requests.view_all` | كل الطلبات | كل الطلبات |
| `service_requests.view` | غير المسندة + المسندة إليه | المسندة إليه فقط. غير المسندة تُستلم أولاً |
| غير ذلك | لا شيء | لا شيء |

- طلب خارج الرؤية = 404.
- طلب ظاهر وغير مستلم = 409 `SERVICE_REQUEST_CLAIM_REQUIRED` عند الحالة أو الملاحظة أو كشف الرقم.
- مسار الإسناد لا يطبّق نطاق السجلات: صاحب `service_requests.assign` يسند أي طلب.

#### دورة الحالة

```
new → contacted → scheduled → executed
 │        │           │
 └────────┴───────────┴──► cancelled
```

| من | إلى المسموح |
| --- | --- |
| `new` | `contacted`، `cancelled` |
| `contacted` | `scheduled`، `cancelled` |
| `scheduled` | `executed`، `cancelled` |
| `executed`، `cancelled` | لا شيء |

اللوحة تعرض الأزرار من `allowed_transitions` في الاستجابة.

#### فلاتر القائمة

`GET /service-requests`

| Query | القيم |
| --- | --- |
| `status` | `new` \| `contacted` \| `scheduled` \| `executed` \| `cancelled` |
| `assigned` | `me` \| `unassigned` \| UUID موظف |
| `service_type_id` | UUID |
| `page`، `per_page` | افتراضي 20، حتى 100 |

الترتيب: الأحدث أولاً. عنصر القائمة = الطلب بلا `timeline` وبلا `notes`. الترقيم شكل A.

#### كائن الطلب الذي تحتاجه الشاشة

```json
{
  "id": "uuid",
  "reference": "SRV-261205-7KQ2MX",
  "status": "contacted",
  "status_label_ar": "تم التواصل",
  "status_label_en": "Contacted",
  "allowed_transitions": ["scheduled", "cancelled"],
  "service_type": { "id": "uuid", "code": "inspection", "name_ar": "كشف ومعاينة", "name_en": "Inspection and viewing" },
  "requester": { "id": "uuid", "display_name": "Ahmad", "phone_masked": "+963*******45" },
  "listing_id": null,
  "region": { "id": "uuid", "name_ar": "دمشق", "name_en": "Damascus" },
  "note": "أفضّل المعاينة صباحاً",
  "preferred_contact_time": "بعد الساعة 5",
  "assigned_staff": { "id": "uuid", "full_name": "Sara" },
  "assigned_at": "…",
  "contacted_at": "…",
  "scheduled_at": null,
  "executed_at": null,
  "cancelled_at": null,
  "cancelled_by": null,
  "cancellation_reason": null,
  "created_at": "…",
  "updated_at": "…",
  "timeline": [],
  "notes": []
}
```

`timeline` و`notes` في التفاصيل ونتائج العمليات فقط.

#### أجسام العمليات

**تغيير الحالة** `POST .../status`

| الحقل | القواعد |
| --- | --- |
| `status` | `contacted` \| `scheduled` \| `executed` \| `cancelled` |
| `scheduled_at` | مطلوب مع `scheduled`، وممنوع مع غيرها. وقت مستقبلي بإزاحة المنطقة |
| `note` | مطلوب مع `cancelled`، 3–2000 (سبب الإلغاء) |

**إعادة الجدولة** `POST .../reschedule` (قرار 2026-12-21)

| الحقل | القواعد |
| --- | --- |
| `scheduled_at` | مطلوب، بعد الآن |
| `reason` | مطلوب، 3–2000 |

الحالة يجب أن تكون `scheduled` وإلا 409 `SERVICE_REQUEST_NOT_SCHEDULED`. يُكتب سطر في الجدول الزمني ويُشعر العميل.

**ملاحظة** `POST .../notes` · `body` مطلوب 2–5000 · 201. مسموحة حتى على طلب منتهٍ.

**كشف الرقم** `POST .../requester-phone/reveal` · `purpose` مطلوب 3–500 · الاستجابة `{ service_request_id, phone }` مع `Cache-Control: no-store`.

**إسناد** `POST .../assign` · `staff_id` لموظف نشط يملك `service_requests.view` أو `view_all`. 422 `SERVICE_REQUEST_INVALID_ASSIGNEE`. 409 `SERVICE_REQUEST_CLOSED`.

**استلام** بلا جسم. 409 `SERVICE_REQUEST_ALREADY_ASSIGNED` إن سبقك موظف. 409 `SERVICE_REQUEST_CLOSED` إن انتهى الطلب.

#### كتالوج الأنواع

كائن `ServiceType`: `id`، `code`، `name_ar`، `name_en`، `description_ar`، `description_en`، `price` (`amount` + `currency` أو `null`) ، `is_active`، `display_order`.

| العملية | قواعد مهمة |
| --- | --- |
| إنشاء | `code` فريد `^[a-z][a-z0-9_]*$`. السعر: المبلغ والعملة معاً أو لا شيء |
| تعديل | `price_amount: null` أو `price_currency: null` يمسح السعر. الإخفاء عن التطبيق: `is_active: false` |
| حذف | 409 `SERVICE_TYPE_IN_USE` إن وُجدت طلبات. عندها عطّل النوع |

القائمة بلا ترقيم، وتشمل غير النشط، ومرتبة بـ `display_order`. الكتالوج المبدئي: `social_media_marketing`، `inspection`، `legal_consultation`، `professional_photography`.

#### أخطاء يعتمد عليها الزر

| الكود | متى يظهر في الواجهة |
| --- | --- |
| 404 | الطلب خارج النطاق |
| 409 `SERVICE_REQUEST_CLAIM_REQUIRED` | اطلب الاستلام أولاً |
| 409 `SERVICE_REQUEST_INVALID_TRANSITION` | الانتقال غير مسموح |
| 409 `SERVICE_REQUEST_NOT_SCHEDULED` | إعادة الجدولة لحالة غير `scheduled` |
| 409 `SERVICE_REQUEST_ALREADY_ASSIGNED` | الاستلام بعد موظف آخر |
| 409 `SERVICE_REQUEST_CLOSED` | الطلب منتهٍ |
| 422 `SERVICE_REQUEST_INVALID_ASSIGNEE` | الموظف غير مؤهل |
| 409 `SERVICE_TYPE_IN_USE` | الحذف ممنوع |

#### قدرات السايدبار والأزرار

من `GET /dashboard/capabilities`، القسم `service_requests`:

| الإجراء | يظهر الزر عندما |
| --- | --- |
| `assign` | `service_requests.assign` |
| `update` | `service_requests.update` |
| `manage_catalog` | `service_catalog.manage` |

كشف الرقم يحتاج أيضاً `sensitive_data.reveal` من قائمة `permissions`.

#### شارات السايدبار

| المفتاح | المعنى |
| --- | --- |
| `service_requests_unassigned` | طلبات `new` غير مسندة |
| `service_requests_assigned_open` | طلبات مفتوحة مسندة إليك |

#### إشعارات الموظف المرتبطة

| النوع | `data` للتنقل |
| --- | --- |
| `service_request.assigned` | `service_request_id`، `reference` |
| `service_request.cancelled_by_customer` | `service_request_id`، `reference` |

#### ما ينقص من الباك لهذا القسم

لا شيء. المسارات الـ 12 موجودة على الخادم المحلي، وموثّقة في `DASHBOARD_API.md` §24، ومغطاة باختبارات. المطلوب فقط:

1. أن تبقى الاستجابات بالشكل أعلاه، خصوصاً `allowed_transitions` و`phone_masked`.
2. حساب تجريبي يملك `service_requests.view` أو `view_all` لفتح القسم.
3. حساب يملك `service_catalog.manage` لتجربة الكتالوج.
4. بيانات طلبات تجريبية إن أردنا شاشة غير فارغة على الخادم الحقيقي.

#### ما تبنيه اللوحة

استبدال `ServicesPage` placeholder بصفحة الطابور والتفاصيل والكتالوج، وربط `api.services` (الملف الحالي فارغ)، وإضافة نصوص `services.*` ورموز الأخطاء.

---

### 6.7 المكاتب والباقات — `/offices` — D1 — `FR-ADM-05` `FR-ADM-06` `FR-ADM-07`

**حالة اللوحة:** الصفحة تفتح والتبويبات الستة فارغة.  
**حالة الباك:** جاهز. توثيق القدرات خلف بوابة D3. إلغاء التخفيض المجدول خلف بوابة D2.

#### تبويب المكاتب

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/organizations` | `organizations.view` |
| `GET` | `/organizations/{organization}` | `organizations.view` |
| `POST` | `/organizations/{organization}/suspend` | `organizations.manage` |
| `POST` | `/organizations/{organization}/reactivate` | `organizations.manage` |
| `GET` | `/organizations/{organization}/logo` | `organizations.view` أو `organizations.review` |
| `GET` | `/organizations/{organization}/cover` | نفسه |
| `GET` | `/organizations/documents/{document}` | `organizations.documents.view` |

طابور التوثيق نفسه يُخدم من قسم المراجعة (§6.2).

#### تبويب الباقات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/packages` | `packages.view` |
| `GET` | `/packages/{package}` | `packages.view` |
| `POST` | `/packages` | `packages.manage` |
| `PATCH` | `/packages/{package}` | `packages.manage` |
| `POST` | `/packages/{package}/versions` | `packages.manage` |
| `PATCH` | `/packages/versions/{version}` | `packages.manage` |
| `POST` | `/packages/versions/{version}/publish` | `packages.manage` |

النسخة: `draft` ثم `published` ثم `retired`. تعديل المسودة فقط. 409 `PACKAGE_VERSION_NOT_DRAFT`.

#### تبويب الاشتراكات

| الطريقة | المسار | الصلاحية | البوابة |
| --- | --- | --- | --- |
| `GET` | `/subscriptions` | `subscriptions.view` | — |
| `GET` | `/subscriptions/{subscription}` | `subscriptions.view` | — |
| `POST` | `/subscriptions/manual-activation` | `subscriptions.activate_manually` | — |
| `DELETE` | `/subscriptions/{subscription}/scheduled-change` | `subscriptions.activate_manually` | `subscription_changes` |

التفعيل اليدوي: `organization_id`، `package_version_id`، `duration_days`، `reason`. 409 `ACTIVE_SUBSCRIPTION_EXISTS`.

#### تبويب الخصومات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/discounts` | `discounts.view` |
| `GET` | `/discounts/{discount}` | `discounts.view` |
| `POST` | `/discounts` | `discounts.create` |
| `POST` | `/discounts/{discount}/revoke` | `discounts.create` |

#### تبويب الترويج اليدوي

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/promotions` | `promotions.view` |
| `GET` | `/promotions/{promotion}` | `promotions.view` |
| `POST` | `/promotions` | `promotions.activate_manually` |
| `POST` | `/promotions/{promotion}/cancel` | `promotions.activate_manually` |

`placement`: `home` \| `search`. الهدف مكتب موثّق ونشط.

#### تبويب توثيق القدرات (يظهر مع بوابة الاستثمار)

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/organizations/capability-requests` | `organizations.capabilities.review` |
| `GET` | `/organizations/capability-requests/{capabilityRequest}` | نفسه |
| `POST` | `/organizations/capability-requests/{capabilityRequest}/decision` | نفسه |
| `GET` | `/organizations/capability-documents/{capabilityDocument}` | نفسه |
| `GET` | `/organizations/document-requirements` | نفسه |
| `POST` | `/organizations/document-requirements` | `organizations.manage` |
| `PATCH` | `/organizations/document-requirements/{requirement}` | `organizations.manage` |

قراءة المتطلبات تحتاج صلاحية المراجعة، وتعديلها يحتاج `organizations.manage`. موظف يملك الإدارة فقط لا يرى القائمة.

**ما ينقص من الباك:** فتح البوابتين عند مرحلتهما. مسارات D1 جاهزة.

---

### 6.8 المالية — `/finance` — D2 — `FR-OFC-08` `FR-ADM-13`

**حالة اللوحة:** placeholder. القسم يظهر فقط إن أعادت `capabilities` أحد القسمين `social_publications` أو `payments`.  
**حالة الباك:** المسارات مبنية على الخادم المحلي ومغلقة افتراضياً.

#### النشر على السوشال — بوابة `INSIDE_FEATURE_SOCIAL_PUBLICATION`

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/social-publications` | `social_publications.manage` |
| `POST` | `/social-publications/{publication}/schedule` | نفسه |
| `POST` | `/social-publications/{publication}/publish` | نفسه |

الجدولة: `scheduled_for` في المستقبل، و`note` اختيارية. النشر: `post_url` يبدأ بـ `https://`. يمكن النشر من `new` مباشرة. 409 `SOCIAL_PUBLICATION_INVALID_TRANSITION` إن كان الطلب منشوراً أو ملغى.

#### الدفعات — بوابة `INSIDE_FEATURE_PAYMENTS`

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/payments` | `payments.view` |
| `GET` | `/payments/export` | `payments.export` |
| `GET` | `/payments/{payment}` | `payments.view` |
| `POST` | `/payments/{payment}/reconcile` | `payments.reconcile` |
| `POST` | `/payments/{payment}/fulfil` | `payments.reconcile` |
| `GET` | `/account-transactions` | `payments.view` |
| `GET` | `/payments/settings` | `payments.view` |
| `PUT` | `/payments/settings` | `payments.manage` |

تفاصيل الدفعة تتضمن `receipt` و`gateway_events` و`account_transactions`.  
المطابقة تعيد 503 `PAYMENT_GATEWAY_UNAVAILABLE` ما دام المشغّل غير متاح.  
إعدادات الدفع تضبط `featuring_options` (مدة وسعر التمييز). وسائل الدفع للقراءة فقط من `.env`.

**ما أحتاجه من الباك لإكمال هذا القسم**

1. فتح البوابتين على بيئة التجربة.
2. الإبقاء على المسارات الـ 11 كما هي موثّقة.
3. مشغّل بوابة دفع قبل تجربة المطابقة الحية.
4. دمج وحدة الدفع على البيئة المنشورة.
5. مسار إدارة للظهور المروّج المدفوع إن أردنا شاشة له داخل المالية أو المكاتب. اليوم لا يوجد.

---

### 6.9 الاستثمار — `/investment` — D3 — `FR-ADM-14` `FR-INV-01`

**حالة اللوحة:** placeholder.  
**حالة الباك:** 28 مساراً مبنية ومغلقة خلف `INSIDE_FEATURE_INVESTMENTS`. نفس البوابة تغلق توثيق القدرات.

لا يوجد دفع أو محفظة في هذا القسم. أي حقل دفع يُرفض بـ 422.

| المجموعة | المسارات | الصلاحية |
| --- | --- | --- |
| المشاريع | قائمة، عرض، إنشاء/تعديل باسم INSIDE، رفع/عرض/حذف وسائط، تعديل وحدة، نشر، تحديث إنجاز | `investments.view` للقراءة، `investments.publish_inside` للكتابة |
| الفرص | قائمة، عرض، إنشاء/تعديل باسم INSIDE، رفع/عرض/حذف ملف، نشر | نفسه |
| المراجعة | قائمة، عرض، حجز، تحرير، قرار | `investments.review` |
| الاهتمام | قائمة، تصدير CSV، كشف رقم | `investment_interests.export` (+ `sensitive_data.reveal` للكشف) |
| إخلاء المسؤولية | قائمة النسخ، نشر نسخة | `investment_disclaimer.manage` |

**قواعد الشاشة**

- الحجز 15 دقيقة مع `claim_token` مثل مراجعة الإعلانات.
- ملفات الوسائط محمية وتُحمَّل كـ blob. الحد 10240 KB. الصور تُعاد ترميزها JPEG.
- تصدير الاهتمام يتطلب `opportunity_id` و`purpose`، ويعيد الأرقام كاملة، بحد 10000 صف.
- دورة الحالة: `draft` → `pending_review` → `published` \| `rejected` \| `changes_requested`. مشروع INSIDE يُنشر من المسودة مباشرة.

**شارات:** `investment_reviews_pending`، `capability_requests_pending` بعد فتح البوابة.

**ما أحتاجه من الباك:** فتح البوابة على بيئة التجربة، وإبقاء المسارات كما في §28 و§30. لا مسار جديد لإكمال شاشات الاستثمار الحالية.

---

### 6.10 المحتوى والتواصل — `/content` — D1 — `FR-ADM-09` `FR-ADM-15`

**حالة اللوحة:** placeholder. جرس الإشعارات في الترويسة غير موصول.  
**حالة الباك:** جاهز.

#### البانرات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/banners` | `content.view` |
| `GET` | `/banners/{banner}` | `content.view` |
| `GET` | `/banners/{banner}/image` | `content.view` (blob) |
| `POST` | `/banners` | `content.manage` · multipart مع `image` |
| `PATCH` | `/banners/{banner}` | `content.manage` · JSON بلا صورة |
| `POST` | `/banners/{banner}/image` | `content.manage` · استبدال الصورة |
| `DELETE` | `/banners/{banner}` | `content.manage` · حذف نهائي |

الصورة: jpg/png/webp حتى 4096 KB. المواضع: `home_top`، `home_middle`، `search_top`. الحالة محسوبة: `inactive` / `scheduled` / `live` / `expired`.

#### الحملات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/campaigns` | `campaigns.view` |
| `GET` | `/campaigns/{campaign}` | `campaigns.view` |
| `POST` | `/campaigns` | `campaigns.manage` |
| `PATCH` | `/campaigns/{campaign}` | `campaigns.manage` |
| `POST` | `/campaigns/preview` | `campaigns.manage` |
| `POST` | `/campaigns/{campaign}/send` | `campaigns.send` |
| `POST` | `/campaigns/{campaign}/cancel` | `campaigns.manage` |

المعاينة تعيد `recipients_count`. الإرسال الفوري أو مع `scheduled_at`. التعديل والإرسال للمسودة فقط.

#### صندوق إشعارات الموظف (الترويسة، لكل موظف)

| الطريقة | المسار |
| --- | --- |
| `GET` | `/notifications` |
| `GET` | `/notifications/counters` |
| `POST` | `/notifications/{notification}/read` |
| `POST` | `/notifications/read-all` |

**ما ينقص من الباك:** لا شيء لشاشات D1. وصول Push للعملاء لا يمنع بناء صندوق الموظف.

---

### 6.11 الإعدادات — `/settings` — D1 — `FR-ADM-04`

**حالة اللوحة:** placeholder.  
**حالة الباك:** جاهز. الكتالوج وأسعار الصرف بشكل حقول ثابت.

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/catalog/{resource}` | `catalog.view` |
| `POST` | `/catalog/{resource}` | `catalog.manage` |
| `PATCH` | `/catalog/{resource}/{id}` | `catalog.manage` |
| `PUT` | `/catalog/property-types/{propertyType}/attributes` | `catalog.manage` |
| `GET` | `/settings/authentication` | `settings.view` |
| `PATCH` | `/settings/authentication` | `settings.manage` |
| `GET` | `/settings/exchange-rates` | `exchange_rates.view` |
| `POST` | `/settings/exchange-rates` | `exchange_rates.manage` |
| `GET` | `/requests/settings` | `settings.view` |
| `PUT` | `/requests/settings` | `settings.manage` |

`resource`: `regions`، `neighborhoods`، `property-types`، `property-purposes`، `attributes`، `attribute-options`.  
لا حذف في الكتالوج: `is_active: false`. أسعار الصرف إضافية فقط؛ التصحيح بسعر جديد بتاريخ سريان لاحق. `rate` نص عشري.

إعدادات الطلبات تخص هامش المطابقة ويمكن وضعها هنا أو داخل صندوق الطلبات.

**ما ينقص من الباك:** لا شيء. فلاتر البحث على الكتالوج وأسعار الصرف غير موجودة، واللوحة تستطيع العمل بدونها.

---

### 6.12 الفريق والعملاء — `/team` — D1 — `FR-ADM-12` `FR-ADM-15`

**حالة اللوحة:** placeholder. صفحة قبول الدعوة غير موجودة.  
**حالة الباك:** جاهز. الدعوة وإعادة الإرسال على الخادم المحلي.

#### الموظفون

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/staff` | `staff.view` |
| `POST` | `/staff` | `staff.create` |
| `GET` | `/staff/{staff}` | `staff.view` |
| `PATCH` | `/staff/{staff}` | `staff.update` |
| `POST` | `/staff/{staff}/suspend` | `staff.suspend` |
| `POST` | `/staff/{staff}/reactivate` | `staff.reactivate` |
| `PUT` | `/staff/{staff}/roles` | `staff.roles.assign` |
| `POST` | `/staff/{staff}/sessions/revoke` | `staff.sessions.revoke` |
| `POST` | `/staff/{staff}/mfa/reset` | `staff.mfa.reset` |
| `POST` | `/staff/{staff}/invitation/resend` | `staff.create` |

الإنشاء بدعوة: الاسم والبريد بلا كلمة مرور. الحالة `invited`. الرابط `{INSIDE_DASHBOARD_URL}/accept-invitation?token=…` صالح 72 ساعة.  
قبول الدعوة مسار عام: `POST /auth/invitations/accept` مع `token` وكلمة المرور.

#### الأدوار والصلاحيات

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/permissions` | `permissions.view` |
| `GET` | `/roles` | `roles.view` |
| `POST` | `/roles` | `roles.manage` |
| `GET` | `/roles/{role}` | `roles.view` |
| `PATCH` | `/roles/{role}` | `roles.manage` |
| `DELETE` | `/roles/{role}` | `roles.manage` |
| `PUT` | `/roles/{role}/permissions` | `roles.manage` + `permissions.assign` |

تعيين الأدوار أو الصلاحيات ينهي جلسات المتأثرين. الأدوار المدمجة لا تُحذف ولا يُعاد تسميتها.

#### العملاء

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/customers` | `customers.view` |
| `GET` | `/customers/{customer}` | `customers.view` |
| `POST` | `/customers/{customer}/suspend` | `customers.suspend` |
| `POST` | `/customers/{customer}/reactivate` | `customers.reactivate` |
| `POST` | `/customers/{customer}/phone/reveal` | `customers.view` + `sensitive_data.reveal` |

الهاتف مقنّع دائماً. البحث برقم الهاتف يطابق الرقم كاملاً فقط.

**ما أحتاجه من الباك:** ضبط `INSIDE_DASHBOARD_URL` على أصل اللوحة الحقيقي، وتشغيل SMTP حتى تصل الدعوة، وإبقاء قواعد الهرمية كما هي. مسار القبول نفسه منشور.

---

### 6.13 سجل التدقيق — `/audit` — D1 — `FR-ADM-12`

**حالة اللوحة:** القائمتان تعملان، والتصدير موصول لمن يملك `audit.export`.  
**حالة الباك:** منشور. السجلات للقراءة فقط.

| الطريقة | المسار | الصلاحية |
| --- | --- | --- |
| `GET` | `/audit-logs` | `audit.view` |
| `GET` | `/audit-logs/export` | `audit.view` + `audit.export` |
| `GET` | `/sensitive-access-logs` | `audit.view` |
| `GET` | `/sensitive-access-logs/export` | `audit.view` + `audit.export` |

التصدير CSV مع BOM، حد 10000 صف، وهيدرات `X-Export-Row-Count` و`X-Export-Truncated`. الترقيم شكل B.

**ما ينقص من الباك:** لا شيء.

---

## 7. عناصر خارج السايدبار لكنها لازمة لإكمال اللوحة

| العنصر | المسار | حالة اللوحة | حالة الباك على الإنتاج |
| --- | --- | --- | --- |
| تسجيل الدخول وMFA | `/auth/login`، `/auth/mfa/*`، `/auth/me`، `/auth/logout` | مبني، ووضع HTTP يخفي حسابات التجربة | منشور: الدخول بجسم فارغ يعيد 422 |
| تغيير كلمة المرور | `POST /auth/password/change` | الحوار موصول | جاهز. بعد النجاح تُحذف كل التوكنات |
| قبول دعوة موظف | `POST /auth/invitations/accept` | `/accept-invitation` موصول | منشور: الجسم الفارغ يعيد 422 |
| جرس الإشعارات | `/notifications*` | موصول | جاهز |
| شارات السايدبار | `/notifications/counters` | موصول | جاهز |

---

## 8. صلاحيات يجب أن يملكها حساب التجربة لكل قسم

| القسم | صلاحية تفتح القائمة | صلاحيات الأزرار |
| --- | --- | --- |
| الخدمات | `service_requests.view` أو `view_all` | `update`، `assign`، `service_catalog.manage`، `sensitive_data.reveal` |
| العقارات | `listings.view` | `listings.manage`، `listings.originals.view`، `listings.follow_up`، `listings.settings.manage` |
| الاستفسارات | `inquiries.view` أو `view_all` أو `assign` | `update`، `assign`، `deals.create`، `commissions.*`، `brokerage_reports.view`، `brokerage_reports.export` |
| المكاتب | `organizations.view` | `organizations.manage`، `organizations.documents.view` |
| الباقات | `packages.view` أو `subscriptions.view` | `packages.manage`، `subscriptions.activate_manually` |
| المحتوى | `content.view` أو `campaigns.view` | `content.manage`، `campaigns.manage`، `campaigns.send` |
| الإعدادات | `catalog.view` أو `exchange_rates.view` أو `settings.view` | `catalog.manage`، `exchange_rates.manage`، `settings.manage` |
| الفريق | `staff.view` أو `roles.view` أو `customers.view` | صلاحيات الإنشاء والإيقاف والأدوار والكشف |
| المالية | تظهر بعد فتح البوابة | `social_publications.manage`، `payments.view` وما يتبعها |
| الاستثمار | تظهر بعد فتح البوابة مع `investments.view` | مراجعة، نشر، تصدير الاهتمام، إخلاء المسؤولية |

صلاحية الإجراء وحدها لا تُظهر القسم. مثال: `brokerage_reports.view` بلا صلاحية عرض الاستفسارات لا يفتح السايدبار.

---

## 9. ترتيب مقترح للعمل

1. **الخدمات المضافة** — الشاشة الظاهرة الآن، 12 مساراً جاهزاً، قواعد نطاق واضحة.
2. **الاستفسارات والصفقات وشروط الوساطة** — أكبر قسم D1 غير المبني.
3. **العقارات** ثم إكمال قرارات المراجعة والبلاغات.
4. **المكاتب والباقات** — ملء التبويبات الستة.
5. **المحتوى والإعدادات والفريق** مع جرس الإشعارات وقبول الدعوة.
6. **إكمال المؤشرات والتدقيق وصندوق الطلبات** (التصدير، الفلاتر، الإعدادات، نطاق المتابعة).
7. **المالية والاستثمار** بعد فتح البوابات على بيئة التجربة.

---

## 10. قائمة تحقق للباك قبل تسليم كل قسم للوحة

- [ ] المسارات في هذا الملف موجودة على البيئة التي ستتصل بها اللوحة (محلي أو منشور).
- [ ] `GET /dashboard/capabilities` يعيد القسم والإجراءات للحساب التجريبي.
- [ ] `GET /notifications/counters` يعيد مفاتيح القسم.
- [ ] حساب بلا صلاحية العرض يحصل على 403، والسجل خارج النطاق يحصل على 404.
- [ ] الملفات المحمية تُرفض بلا توكن، وتعمل مع Bearer.
- [ ] التصدير يعيد CSV مع هيدرات الاسم وعدد الصفوف.
- [ ] البوابات المغلقة تعيد 404 وتُسقط القسم من `capabilities`.
- [ ] بعد أي تغيير بوابة أو صلاحية: `php artisan config:cache` و`php artisan db:seed --force`.

---

## 11. الخلاصة لفريق الباك

مسارات D1 منشورة على `https://api.insidesy.com`. لا ترسلوا واجهات جديدة لـ D1.

المطلوب منكم بعد النشر:

1. الإبقاء على العقد الحالي كما في `DASHBOARD_API.md`.
2. `php artisan db:seed --force` حتى تظهر `brokerage_reports.export` و`commissions.adjust` و`payments.*`.
3. ضبط `INSIDE_DASHBOARD_URL` وتشغيل SMTP لدعوات الموظفين.
4. اختياري: `INSIDE_BROKERAGE_AUTO_ASSIGN_INQUIRIES=true` إن أردتم الإسناد التلقائي.
5. حساب موظف تجريبي مع MFA لتجربة اللوحة على الإنتاج.
6. فتح بوابات D2/D3 عند بدء كل مرحلة (`SOCIAL_PUBLICATION`، `PAYMENTS`، `SUBSCRIPTION_CHANGES`، `INVESTMENTS`، وعند الحاجة `PAID_PROMOTIONS`).
7. GAP-011: اعتماد التسعير ثم إدخال الأسعار من إعدادات الدفع.
8. GAP-012: وثائق شام كاش أو Paymera وحساب تجريبي قبل المطابقة الحية.
9. CORS لـ localhost فقط إذا أردتم أن يستدعي المتصفح أصل الـ API مباشرة. التطوير الحالي يمر عبر بروكسي Vite ويكفيه أصل `https://admin.insidesy.com`.

المرجع التفصيلي لكل حقل وخطأ يبقى `inside-backend/docs/DASHBOARD_API.md`. هذا الملف يحدد ماذا تحتاج كل شاشة سايدبار، وما هو جاهز، وما الذي ما زال على الباك.
