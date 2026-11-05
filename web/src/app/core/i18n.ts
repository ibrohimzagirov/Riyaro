// Язык интерфейса: ru (основной), ar (справа налево), en.
// t('key', { n: 3 }) читает сигнал языка — шаблоны перерисовываются сами при переключении.
// Taiga получает свой язык через TuiLanguageSwitcherService (календарь, «Ничего не найдено»…).
// Новый текст — ключ в RU (обязательно) и в AR/EN; нет перевода — покажется русский.
import { Injectable, effect, inject, signal } from '@angular/core';
import { TuiLanguageSwitcherService } from '@taiga-ui/i18n';

export type Lang = 'ru' | 'ar' | 'en';
export const LANGS: { key: Lang; label: string; short: string }[] = [
  { key: 'ru', label: 'Русский', short: 'RU' },
  { key: 'ar', label: 'العربية', short: 'AR' },
  { key: 'en', label: 'English', short: 'EN' },
];
const TAIGA: Record<Lang, string> = { ru: 'russian', ar: 'arabic', en: 'english' };
const LOCALE: Record<Lang, string> = { ru: 'ru-RU', ar: 'ar-u-nu-latn', en: 'en-GB' };

const RU = {
  'brand': 'Автозапчасти',
  'nav.home': 'Главная', 'nav.main': 'Разделы',
  'me.owner': 'владелец', 'me.member': 'участник',
  'theme.dark': 'Тёмная тема', 'theme.light': 'Светлая тема', 'logout': 'Выйти', 'lang': 'Язык',

  'lg.tagline': 'Войдите через Telegram, чтобы продолжить.',
  'lg.noBot': 'Бот входа не настроен. Попросите у владельца одноразовую ссылку входа.',
  'lg.dev': 'Войти как разработчик', 'lg.failed': 'Не удалось войти', 'lg.server': 'Сервер не отвечает',

  'home.hello': 'Здравствуйте, {name}!',
  'home.lead': 'Проект запущен из шаблона NurTech. Здесь будет ваш первый экран.',
  'home.status': 'Состояние', 'home.api': 'API', 'home.db': 'База данных', 'home.ok': 'работает', 'home.down': 'не отвечает',
  'home.revision': 'Версия', 'home.next': 'Что дальше',
  'home.step1': 'Опишите продукт в AGENTS.md и замените этот экран.',
  'home.step2': 'Добавьте сущность в server/src/entities.ts и сгенерируйте миграцию.',
  'home.step3': 'Запушьте в main — выкладчик привезёт в прод.',
  'home.step0': 'Выберите характер проекта: node scripts/brand.mjs list — цвет, шрифты и форма меняются одной командой.',
  'home.open': 'Открыть',

  'nav.settings': 'Настройки', 'nav.dev': 'Разработка', 'nav.kit': 'Витрина',

  'st.title': 'Настройки', 'st.lead': 'Профиль, внешний вид и язык. Сохраняются на этом устройстве.',
  'st.profile': 'Профиль', 'st.role': 'Роль', 'st.tg': 'Telegram',
  'st.look': 'Внешний вид', 'st.theme': 'Тема', 'st.light': 'Светлая', 'st.dark': 'Тёмная', 'st.system': 'Как в системе',
  'st.lang': 'Язык интерфейса', 'st.session': 'Сеанс', 'st.logoutHint': 'Выход только на этом устройстве.',

  'kit.title': 'Витрина', 'kit.lead': 'Как выглядят кнопки, поля и карточки в бренде проекта. Новый экран собирайте из этих деталей.',
  'kit.brand': 'Бренд', 'kit.change': 'Сменить: node scripts/brand.mjs set <пресет>',
  'kit.palette': 'Цвета', 'kit.accent': 'Акцент', 'kit.bg': 'Фон', 'kit.panel': 'Панель', 'kit.panel2': 'Панель 2',
  'kit.text': 'Текст', 'kit.muted': 'Второстепенный', 'kit.good': 'Успех', 'kit.mid': 'Внимание', 'kit.low': 'Ошибка',
  'kit.type': 'Шрифты', 'kit.h1': 'Заголовок страницы', 'kit.h2': 'Заголовок раздела', 'kit.h3': 'Заголовок карточки',
  'kit.body': 'Основной текст: так читаются описания, подсказки и строки списков. Цифры ровные: 1 280,50 и 12:40.',
  'kit.buttons': 'Кнопки', 'kit.primary': 'Сохранить', 'kit.secondary': 'Отмена', 'kit.flat': 'Подробнее', 'kit.danger': 'Удалить',
  'kit.fields': 'Поля', 'kit.name': 'Имя клиента', 'kit.note': 'Заметка', 'kit.notePh': 'Что важно помнить',
  'kit.check': 'Напомнить за день', 'kit.switch': 'Уведомления в Telegram',
  'kit.marks': 'Метки и статусы', 'kit.new': 'Новая', 'kit.paid': 'Оплачено', 'kit.wait': 'Ждёт ответа', 'kit.late': 'Просрочено',
  'kit.list': 'Список', 'kit.row1': 'Айгуль Сафина', 'kit.row1s': 'Запись на 12 ноября, 15:00',
  'kit.row2': 'Тимур Галиев', 'kit.row2s': 'Счёт выставлен, ждём оплату', 'kit.notice': 'Изменения сохранятся после выкладки.',
  'kit.empty': 'Пустой раздел', 'kit.emptyTitle': 'Здесь пока пусто', 'kit.emptyText': 'Добавьте первую запись, и она появится в списке.', 'kit.add': 'Добавить',
  'kit.loading': 'Загрузка',
  'kit.confirm': 'Подтверждение', 'kit.toast': 'Сообщение', 'kit.toastErr': 'Ошибка',
  'kit.confirmQ': 'Удалить запись?', 'kit.confirmWhy': 'Запись пропадёт из списка. Это действие не отменить.',

  'ui.yes': 'Да', 'ui.cancel': 'Отмена', 'ui.saved': 'Сохранено', 'ui.error': 'Что-то пошло не так',
  'nav.team': 'Команда', 'nav.admin': 'Управление',
  'tm.title': 'Команда', 'tm.lead': 'Кто входит в проект и с какой ролью. Добавленный человек входит через Telegram.',
  'tm.who': 'Telegram ID или @ник', 'tm.name': 'Имя (необязательно)', 'tm.invite': 'Добавить', 'tm.role': 'Роль',
  'tm.role.owner': 'Владелец', 'tm.role.member': 'Участник',
  'tm.invited': 'Добавлен. Пусть войдёт через Telegram на странице входа.',
  'tm.never': 'ещё не входил', 'tm.last': 'входил {date}', 'tm.off': 'доступ отключён', 'tm.fixed': 'владелец из настроек сервера', 'tm.you': 'это вы',
  'tm.disable': 'Отключить', 'tm.enable': 'Вернуть доступ',
  'tm.disableQ': 'Отключить доступ для {name}?', 'tm.disableWhy': 'Человек сразу выйдет из проекта. Вернуть доступ можно здесь же.',
  'tm.emptyTitle': 'В команде пока только вы', 'tm.emptyText': 'Добавьте человека по Telegram ID или @нику.',
  'nav.audit': 'Журнал',
  'au.title': 'Журнал действий', 'au.lead': 'Кто, что и когда сделал в проекте. Записи не правятся и не удаляются.',
  'au.system': 'система', 'au.more': 'Показать ещё', 'au.emptyTitle': 'Пока ничего не происходило', 'au.emptyText': 'Здесь появятся входы, изменения команды и действия модулей проекта.',
  'au.auth.login': 'Вход', 'au.team.invite': 'Добавлен в команду', 'au.team.restore': 'Возвращён в команду',
  'au.team.role': 'Сменена роль', 'au.team.disable': 'Доступ отключён', 'au.team.enable': 'Доступ возвращён',
  'err.server': 'На сервере ошибка. Мы уже получили оповещение.', 'err.validation': 'Проверьте поля формы', 'err.auth': 'Войдите заново',
  'err.forbidden': 'Недостаточно прав', 'err.notFound': 'Не найдено', 'err.conflict': 'Уже существует', 'err.tooLarge': 'Слишком большой файл',
  'err.throttled': 'Слишком много запросов, подождите минуту', 'err.request': 'Запрос не прошёл', 'err.offline': 'Нет связи с сервером',
  'err.team.badInvite': 'Укажите Telegram ID (только цифры) или @ник', 'err.team.badRole': 'Неизвестная роль',
  'err.team.exists': 'Этот человек уже в команде', 'err.team.notFound': 'Нет такого участника',
  'err.team.selfRole': 'Свою роль менять нельзя: попросите другого владельца', 'err.team.selfDisable': 'Себя отключить нельзя',
  'err.team.fixedOwner': 'Этот владелец закреплён в настройках сервера',
  'tm.crm': 'из CRM', 'tm.crmHint': 'Участник проекта в crm.nurtech.dev: роль и доступ меняются там',
  'err.team.fromCrm': 'Этот участник из crm.nurtech.dev: роль и доступ меняются там',
  'au.crm.team.add': 'Добавлен из CRM', 'au.crm.team.update': 'Обновлён из CRM', 'au.crm.team.remove': 'Убран из CRM',
  'st.feedback': 'Отзыв или идея', 'st.feedbackHint': 'Что неудобно, что сломалось, чего не хватает. Команда прочитает.',
  'st.feedbackPh': 'Напишите как есть', 'st.feedbackSend': 'Отправить', 'st.feedbackThanks': 'Спасибо, отправили команде',
  'nf.title': 'Такой страницы нет', 'nf.text': 'Ссылка устарела или в ней опечатка.', 'nf.home': 'На главную',
};
export type I18nKey = keyof typeof RU;

const AR: Partial<Record<I18nKey, string>> = {
  'nav.home': 'الرئيسية', 'nav.main': 'الأقسام',
  'me.owner': 'المالك', 'me.member': 'عضو',
  'theme.dark': 'الوضع الداكن', 'theme.light': 'الوضع الفاتح', 'logout': 'تسجيل الخروج', 'lang': 'اللغة',
  'lg.tagline': 'سجّل الدخول عبر تيليجرام للمتابعة.',
  'lg.noBot': 'بوت الدخول غير مُعدّ. اطلب من المالك رابط دخول لمرة واحدة.',
  'lg.dev': 'الدخول كمطوّر', 'lg.failed': 'تعذّر تسجيل الدخول', 'lg.server': 'الخادم لا يستجيب',
  'home.hello': 'مرحبًا، {name}!',
  'home.lead': 'تم إطلاق المشروع من قالب NurTech. ستكون شاشتك الأولى هنا.',
  'home.status': 'الحالة', 'home.api': 'الواجهة البرمجية', 'home.db': 'قاعدة البيانات', 'home.ok': 'تعمل', 'home.down': 'لا تستجيب',
  'home.revision': 'الإصدار', 'home.next': 'الخطوات التالية',
  'home.step1': 'صِف المنتج في AGENTS.md واستبدل هذه الشاشة.',
  'home.step2': 'أضف كيانًا في server/src/entities.ts وأنشئ ترحيلًا.',
  'home.step3': 'ادفع إلى main — وسيتولى النشر الباقي.',
  'home.step0': 'اختر طابع المشروع: node scripts/brand.mjs list — اللون والخطوط والشكل بأمر واحد.',
  'home.open': 'فتح',
  'nav.settings': 'الإعدادات', 'nav.dev': 'التطوير', 'nav.kit': 'المعرض',
  'st.title': 'الإعدادات', 'st.lead': 'الملف الشخصي والمظهر واللغة. تُحفظ على هذا الجهاز.',
  'st.profile': 'الملف الشخصي', 'st.role': 'الدور', 'st.tg': 'تيليجرام',
  'st.look': 'المظهر', 'st.theme': 'السمة', 'st.light': 'فاتح', 'st.dark': 'داكن', 'st.system': 'حسب النظام',
  'st.lang': 'لغة الواجهة', 'st.session': 'الجلسة', 'st.logoutHint': 'الخروج من هذا الجهاز فقط.',
  'kit.title': 'المعرض', 'kit.lead': 'شكل الأزرار والحقول والبطاقات بهوية المشروع. ابنِ الشاشات الجديدة من هذه العناصر.',
  'kit.brand': 'الهوية', 'kit.change': 'للتغيير: node scripts/brand.mjs set <preset>',
  'kit.palette': 'الألوان', 'kit.accent': 'اللون الرئيسي', 'kit.bg': 'الخلفية', 'kit.panel': 'لوحة', 'kit.panel2': 'لوحة 2',
  'kit.text': 'النص', 'kit.muted': 'ثانوي', 'kit.good': 'نجاح', 'kit.mid': 'تنبيه', 'kit.low': 'خطأ',
  'kit.type': 'الخطوط', 'kit.h1': 'عنوان الصفحة', 'kit.h2': 'عنوان القسم', 'kit.h3': 'عنوان البطاقة',
  'kit.body': 'النص الأساسي: هكذا تُقرأ الأوصاف والتلميحات وسطور القوائم. الأرقام متساوية: 1 280,50.',
  'kit.buttons': 'الأزرار', 'kit.primary': 'حفظ', 'kit.secondary': 'إلغاء', 'kit.flat': 'المزيد', 'kit.danger': 'حذف',
  'kit.fields': 'الحقول', 'kit.name': 'اسم العميل', 'kit.note': 'ملاحظة', 'kit.notePh': 'ما يجب تذكره',
  'kit.check': 'ذكّرني قبل يوم', 'kit.switch': 'إشعارات تيليجرام',
  'kit.marks': 'الوسوم والحالات', 'kit.new': 'جديد', 'kit.paid': 'مدفوع', 'kit.wait': 'بانتظار الرد', 'kit.late': 'متأخر',
  'kit.list': 'قائمة', 'kit.row1': 'نورة العتيبي', 'kit.row1s': 'موعد 12 نوفمبر، 15:00',
  'kit.row2': 'خالد الحربي', 'kit.row2s': 'صدرت الفاتورة، بانتظار الدفع', 'kit.notice': 'ستُحفظ التغييرات بعد النشر.',
  'kit.empty': 'قسم فارغ', 'kit.emptyTitle': 'لا يوجد شيء بعد', 'kit.emptyText': 'أضف أول سجل وسيظهر في القائمة.', 'kit.add': 'إضافة',
  'kit.loading': 'جارٍ التحميل',
  'kit.confirm': 'تأكيد', 'kit.toast': 'رسالة', 'kit.toastErr': 'خطأ',
  'kit.confirmQ': 'حذف السجل؟', 'kit.confirmWhy': 'سيختفي السجل من القائمة. لا يمكن التراجع.',
  'ui.yes': 'نعم', 'ui.cancel': 'إلغاء', 'ui.saved': 'تم الحفظ', 'ui.error': 'حدث خطأ ما',
  'nav.team': 'الفريق', 'nav.admin': 'الإدارة',
  'tm.title': 'الفريق', 'tm.lead': 'من يعمل في المشروع وبأي دور. يدخل العضو المضاف عبر تيليجرام.',
  'tm.who': 'معرّف تيليجرام أو @اسم المستخدم', 'tm.name': 'الاسم (اختياري)', 'tm.invite': 'إضافة', 'tm.role': 'الدور',
  'tm.role.owner': 'المالك', 'tm.role.member': 'عضو',
  'tm.invited': 'تمت الإضافة. ليدخل عبر تيليجرام من صفحة الدخول.',
  'tm.never': 'لم يدخل بعد', 'tm.last': 'دخل {date}', 'tm.off': 'الدخول معطّل', 'tm.fixed': 'مالك من إعدادات الخادم', 'tm.you': 'أنت',
  'tm.disable': 'تعطيل', 'tm.enable': 'إعادة الدخول',
  'tm.disableQ': 'تعطيل دخول {name}؟', 'tm.disableWhy': 'سيخرج من المشروع فورًا. يمكن إعادة الدخول من هنا.',
  'tm.emptyTitle': 'أنت وحدك في الفريق الآن', 'tm.emptyText': 'أضف شخصًا بمعرّف تيليجرام أو اسم المستخدم.',
  'nav.audit': 'السجل',
  'au.title': 'سجل الإجراءات', 'au.lead': 'من فعل ماذا ومتى في المشروع. لا تُعدَّل السجلات ولا تُحذف.',
  'au.system': 'النظام', 'au.more': 'عرض المزيد', 'au.emptyTitle': 'لم يحدث شيء بعد', 'au.emptyText': 'ستظهر هنا عمليات الدخول وتغييرات الفريق وإجراءات وحدات المشروع.',
  'au.auth.login': 'دخول', 'au.team.invite': 'أُضيف إلى الفريق', 'au.team.restore': 'أُعيد إلى الفريق',
  'au.team.role': 'تغيّر الدور', 'au.team.disable': 'عُطّل الدخول', 'au.team.enable': 'أُعيد الدخول',
  'err.server': 'خطأ في الخادم. وصلنا تنبيه بذلك.', 'err.validation': 'تحقق من حقول النموذج', 'err.auth': 'سجّل الدخول مرة أخرى',
  'err.forbidden': 'صلاحيات غير كافية', 'err.notFound': 'غير موجود', 'err.conflict': 'موجود بالفعل', 'err.tooLarge': 'الملف كبير جدًا',
  'err.throttled': 'طلبات كثيرة، انتظر دقيقة', 'err.request': 'لم ينجح الطلب', 'err.offline': 'لا اتصال بالخادم',
  'err.team.badInvite': 'أدخل معرّف تيليجرام (أرقام فقط) أو @اسم المستخدم', 'err.team.badRole': 'دور غير معروف',
  'err.team.exists': 'هذا الشخص في الفريق بالفعل', 'err.team.notFound': 'لا يوجد عضو بهذا المعرّف',
  'err.team.selfRole': 'لا يمكنك تغيير دورك: اطلب ذلك من مالك آخر', 'err.team.selfDisable': 'لا يمكنك تعطيل نفسك',
  'err.team.fixedOwner': 'هذا المالك مثبّت في إعدادات الخادم',
  'tm.crm': 'من CRM', 'tm.crmHint': 'عضو في المشروع على crm.nurtech.dev: الدور والدخول يُغيَّران هناك',
  'err.team.fromCrm': 'هذا العضو من crm.nurtech.dev: الدور والدخول يُغيَّران هناك',
  'au.crm.team.add': 'أُضيف من CRM', 'au.crm.team.update': 'حُدّث من CRM', 'au.crm.team.remove': 'أُزيل من CRM',
  'st.feedback': 'ملاحظة أو فكرة', 'st.feedbackHint': 'ما غير المريح، ما الذي تعطّل، ما الذي ينقص. سيقرأ الفريق.',
  'st.feedbackPh': 'اكتب كما هو', 'st.feedbackSend': 'إرسال', 'st.feedbackThanks': 'شكرًا، أرسلناها إلى الفريق',
  'nf.title': 'هذه الصفحة غير موجودة', 'nf.text': 'الرابط قديم أو فيه خطأ.', 'nf.home': 'إلى الرئيسية',
};

const EN: Partial<Record<I18nKey, string>> = {
  'nav.home': 'Home', 'nav.main': 'Sections',
  'me.owner': 'owner', 'me.member': 'member',
  'theme.dark': 'Dark theme', 'theme.light': 'Light theme', 'logout': 'Log out', 'lang': 'Language',
  'lg.tagline': 'Sign in with Telegram to continue.',
  'lg.noBot': 'Login bot is not configured. Ask the owner for a one-time login link.',
  'lg.dev': 'Sign in as developer', 'lg.failed': 'Sign-in failed', 'lg.server': 'Server is not responding',
  'home.hello': 'Hello, {name}!',
  'home.lead': 'The project was started from the NurTech template. Your first screen goes here.',
  'home.status': 'Status', 'home.api': 'API', 'home.db': 'Database', 'home.ok': 'up', 'home.down': 'down',
  'home.revision': 'Version', 'home.next': 'Next steps',
  'home.step1': 'Describe the product in AGENTS.md and replace this screen.',
  'home.step2': 'Add an entity to server/src/entities.ts and generate a migration.',
  'home.step3': 'Push to main — the shipper deploys it to prod.',
  'home.step0': 'Pick the project character: node scripts/brand.mjs list — colour, fonts and shape change with one command.',
  'home.open': 'Open',
  'nav.settings': 'Settings', 'nav.dev': 'Development', 'nav.kit': 'Showcase',
  'st.title': 'Settings', 'st.lead': 'Profile, appearance and language. Saved on this device.',
  'st.profile': 'Profile', 'st.role': 'Role', 'st.tg': 'Telegram',
  'st.look': 'Appearance', 'st.theme': 'Theme', 'st.light': 'Light', 'st.dark': 'Dark', 'st.system': 'System',
  'st.lang': 'Interface language', 'st.session': 'Session', 'st.logoutHint': 'Signs out on this device only.',
  'kit.title': 'Showcase', 'kit.lead': 'How buttons, fields and cards look in this project\'s brand. Build new screens from these parts.',
  'kit.brand': 'Brand', 'kit.change': 'Change: node scripts/brand.mjs set <preset>',
  'kit.palette': 'Colours', 'kit.accent': 'Accent', 'kit.bg': 'Background', 'kit.panel': 'Panel', 'kit.panel2': 'Panel 2',
  'kit.text': 'Text', 'kit.muted': 'Secondary', 'kit.good': 'Success', 'kit.mid': 'Warning', 'kit.low': 'Error',
  'kit.type': 'Type', 'kit.h1': 'Page title', 'kit.h2': 'Section title', 'kit.h3': 'Card title',
  'kit.body': 'Body text: descriptions, hints and list rows read like this. Figures line up: 1,280.50.',
  'kit.buttons': 'Buttons', 'kit.primary': 'Save', 'kit.secondary': 'Cancel', 'kit.flat': 'Details', 'kit.danger': 'Delete',
  'kit.fields': 'Fields', 'kit.name': 'Client name', 'kit.note': 'Note', 'kit.notePh': 'What to remember',
  'kit.check': 'Remind a day before', 'kit.switch': 'Telegram notifications',
  'kit.marks': 'Tags and statuses', 'kit.new': 'New', 'kit.paid': 'Paid', 'kit.wait': 'Awaiting reply', 'kit.late': 'Overdue',
  'kit.list': 'List', 'kit.row1': 'Emma Clarke', 'kit.row1s': 'Booked for 12 November, 15:00',
  'kit.row2': 'Omar Haddad', 'kit.row2s': 'Invoice sent, awaiting payment', 'kit.notice': 'Changes apply after the next deploy.',
  'kit.empty': 'Empty section', 'kit.emptyTitle': 'Nothing here yet', 'kit.emptyText': 'Add the first record and it will show up in the list.', 'kit.add': 'Add',
  'kit.loading': 'Loading',
  'kit.confirm': 'Confirm', 'kit.toast': 'Message', 'kit.toastErr': 'Error',
  'kit.confirmQ': 'Delete the record?', 'kit.confirmWhy': 'It disappears from the list. This cannot be undone.',
  'ui.yes': 'Yes', 'ui.cancel': 'Cancel', 'ui.saved': 'Saved', 'ui.error': 'Something went wrong',
  'nav.team': 'Team', 'nav.admin': 'Admin',
  'tm.title': 'Team', 'tm.lead': 'Who is in the project and with which role. People you add sign in with Telegram.',
  'tm.who': 'Telegram ID or @username', 'tm.name': 'Name (optional)', 'tm.invite': 'Add', 'tm.role': 'Role',
  'tm.role.owner': 'Owner', 'tm.role.member': 'Member',
  'tm.invited': 'Added. Ask them to sign in with Telegram on the login page.',
  'tm.never': 'never signed in', 'tm.last': 'signed in {date}', 'tm.off': 'access off', 'tm.fixed': 'owner from server settings', 'tm.you': 'you',
  'tm.disable': 'Turn off', 'tm.enable': 'Restore access',
  'tm.disableQ': 'Turn off access for {name}?', 'tm.disableWhy': 'They are signed out right away. You can restore access here.',
  'tm.emptyTitle': 'It is just you so far', 'tm.emptyText': 'Add someone by Telegram ID or @username.',
  'nav.audit': 'Activity',
  'au.title': 'Activity log', 'au.lead': 'Who did what and when in the project. Entries are never edited or deleted.',
  'au.system': 'system', 'au.more': 'Show more', 'au.emptyTitle': 'Nothing has happened yet', 'au.emptyText': 'Sign-ins, team changes and module actions will show up here.',
  'au.auth.login': 'Signed in', 'au.team.invite': 'Added to the team', 'au.team.restore': 'Returned to the team',
  'au.team.role': 'Role changed', 'au.team.disable': 'Access turned off', 'au.team.enable': 'Access restored',
  'err.server': 'Server error. We have already been alerted.', 'err.validation': 'Check the form fields', 'err.auth': 'Please sign in again',
  'err.forbidden': 'Not enough permissions', 'err.notFound': 'Not found', 'err.conflict': 'Already exists', 'err.tooLarge': 'File is too large',
  'err.throttled': 'Too many requests, wait a minute', 'err.request': 'Request failed', 'err.offline': 'No connection to the server',
  'err.team.badInvite': 'Enter a Telegram ID (digits only) or @username', 'err.team.badRole': 'Unknown role',
  'err.team.exists': 'This person is already on the team', 'err.team.notFound': 'No such member',
  'err.team.selfRole': 'You cannot change your own role: ask another owner', 'err.team.selfDisable': 'You cannot turn yourself off',
  'err.team.fixedOwner': 'This owner is fixed in the server settings',
  'tm.crm': 'from CRM', 'tm.crmHint': 'Project member in crm.nurtech.dev: role and access are changed there',
  'err.team.fromCrm': 'This member comes from crm.nurtech.dev: role and access are changed there',
  'au.crm.team.add': 'Added from CRM', 'au.crm.team.update': 'Updated from CRM', 'au.crm.team.remove': 'Removed from CRM',
  'st.feedback': 'Feedback or idea', 'st.feedbackHint': 'What is inconvenient, broken or missing. The team will read it.',
  'st.feedbackPh': 'Write it as it is', 'st.feedbackSend': 'Send', 'st.feedbackThanks': 'Thanks, sent to the team',
  'nf.title': 'Page not found', 'nf.text': 'The link is outdated or has a typo.', 'nf.home': 'Go home',
};

const DICTS: Record<Lang, Partial<Record<I18nKey, string>>> = { ru: RU, ar: AR, en: EN };

@Injectable({ providedIn: 'root' })
export class I18n {
  private taiga = inject(TuiLanguageSwitcherService);
  readonly lang = signal<Lang>(this.initial());

  constructor() {
    effect(() => {
      const l = this.lang();
      try { localStorage.setItem('lang', l); } catch { /* приватный режим */ }
      document.documentElement.lang = l;
      document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
      if (this.taiga.language !== TAIGA[l]) this.taiga.setLanguage(TAIGA[l]);
    });
  }

  private initial(): Lang {
    let saved: string | null = null;
    try { saved = localStorage.getItem('lang'); } catch { /* ignore */ }
    if (saved === 'ru' || saved === 'ar' || saved === 'en') return saved;
    const nav = (navigator.language || 'ru').slice(0, 2);
    return nav === 'ar' ? 'ar' : nav === 'en' ? 'en' : 'ru';
  }

  readonly t = (key: I18nKey, params?: Record<string, string | number>): string => {
    let s = DICTS[this.lang()][key] ?? RU[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.replace(`{${k}}`, String(v));
    return s;
  };

  readonly has = (key: string): key is I18nKey => key in RU;

  locale() { return LOCALE[this.lang()]; }

  readonly date = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string =>
    iso ? new Date(iso).toLocaleDateString(this.locale(), opts) : '';
}
