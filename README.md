# بيتي – جرد الشقة الذكي

تطبيق ويب (PWA) لجرد المنتجات في الشقة: الأماكن، الصلاحية، الأسعار، الباركود.
ملفات ثابتة (HTML + JS)، مفيش خطوة build. البيانات بتتزامن على **Supabase** بين كل أجهزتك.

## محتوى الفولدر
| ملف | وظيفته |
|---|---|
| `index.html` | التطبيق كله |
| `config.js` | **هنا بتحط بيانات Supabase** (URL + anon key) |
| `sync.js` | كود المزامنة وتسجيل الدخول |
| `vendor/supabase.js` | مكتبة Supabase (متضمّنة، مفيش CDN) |
| `supabase/schema.sql` | الجداول والأمان – بتشغّله مرة واحدة في Supabase |
| `sw.js`, `manifest.webmanifest`, `icons/` | التثبيت على الموبايل والعمل بدون نت |
| `vercel.json`, `.nojekyll`, `.gitignore` | إعدادات النشر |

## الخطوات (بالترتيب)

### 1) Supabase
1. supabase.com ← New project.
2. من القائمة: **SQL Editor** ← New query ← الصق محتوى `supabase/schema.sql` كله ← **Run**.
3. **Authentication ← Providers ← Email**: سيب Email مفعّل. (لو عايز تدخل على طول من غير إيميل تأكيد، اقفل «Confirm email».)
4. **Project Settings ← API**: انسخ
   - `Project URL`
   - `anon public` key  (المفتاح العام فقط – **ممنوع** تحط `service_role` في أي ملف)
5. افتح `config.js` وحطهم:
   ```js
   window.BAYTI_CONFIG = {
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: 'eyJ...'
   };
   ```
   المفتاح العام آمن إنه يتحط في الكود طالما الجداول عليها RLS (وده بيتعمل في `schema.sql`).

### 2) GitHub
```bash
git init
git add .
git commit -m "bayti"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```
(أو من الموقع: New repository ← Upload files ← اسحب **كل** محتويات الفولدر، ومعاها `.nojekyll`.)

### 3) Vercel
vercel.com ← Add New ← Project ← اختار الريبو ← Framework Preset: `Other` ← سيب Build Command و Output Directory فاضيين ← Deploy.
أي `git push` بعد كده بيتنشر لوحده.

### 4) Supabase ← إعداد الدومين (مهم لو فعّلت إيميل التأكيد)
**Authentication ← URL Configuration**: حط رابط موقعك على Vercel في `Site URL`.

### 5) الاستخدام
افتح الموقع ← أيقونة السحابة ☁️ فوق ← **إنشاء حساب** ← بعدها سجّل دخول بنفس الحساب على أي جهاز تاني وهتلاقي نفس البيانات.
- لو عندك بيانات على الجهاز قبل تسجيل الدخول، بتتدمج مع الحساب وبتترفع.
- نقطة الأيقونة: 🟢 متزامن · 🟡 جاري · 🔴 خطأ.
- بتشتغل من غير نت، والتغييرات بتترفع أول ما النت يرجع.
- قبل أول تسجيل دخول اعمل **نسخة احتياطية** من زرار التحميل (JSON) للأمان.

## ملاحظات
- آخر تعديل هو اللي يكسب. لو اتنين عدّلوا نفس الصنف في نفس اللحظة هيفضل الأحدث.
- لو عدّلت أصناف بدون نت ثم فتحت التطبيق تاني، نسخة الجهاز هي الأولى (الأصناف اللي مسحتها أوفلاين ممكن ترجع).
- الصور بتتخزن داخل بيانات الصنف. لو الصور كتير وكبيرة استخدم «ضغط الصور المحفوظة» من قائمة النسخ الاحتياطي.
- لو غيّرت `index.html` أو `sync.js` غيّر رقم النسخة `V` في `sw.js` عشان الموبايل يحدّث.

## بديل: GitHub Pages
Settings ← Pages ← Source: `Deploy from a branch` ← `main` / `(root)`.
