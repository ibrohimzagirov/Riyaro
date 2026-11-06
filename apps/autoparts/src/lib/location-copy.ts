import type { Locale } from './i18n';
const en = {
  title: 'Branch location', district: 'District (optional)', entrance: 'Entrance, floor or parking (optional)',
  searchTooLong: 'Use a shorter search address, up to 200 characters. The saved branch address can stay unchanged.',
  search: 'Find address on map', searchLabel: 'Branch address to find', searchHint: 'Enter the public branch address. Search runs only when you press Find.', find: 'Find', searching: 'Finding…', noResults: 'No matching address. Try another address or place the marker yourself.', searchFailed: 'Address search is unavailable. Place the marker or enter coordinates below.',
  myLocation: 'Use my location', locating: 'Finding your location…', geoFailed: 'Location is unavailable or permission was denied. You can still find the address or place the marker yourself.', geoHint: 'This is your device’s position. Check the branch address and move the marker to its entrance before confirming.',
  mapHint: 'Click the map or drag the marker to the real entrance. You can also enter coordinates below.', emptyMap: 'No branch marker yet. Choose the exact entrance on the map.', latitude: 'Latitude', longitude: 'Longitude', invalidCoordinates: 'Enter both coordinates: latitude −90 to 90, longitude −180 to 180. Choose the actual branch location; 0,0 is not accepted.',
  confirm: 'I checked that this address and marker show the branch entrance.', draft: 'You can save an unfinished draft. The public location needs an address and a confirmed marker.', confirmed: 'Address and marker confirmed', needsAddress: 'Enter the address and choose a marker to confirm the location.',
  loadingMap: 'Loading map…', mapFailed: 'The map could not load. The address, coordinates and external map remain available.', mapLabel: 'Branch location map', useCenter: 'Place marker at map centre', expand: 'Enlarge map', collapse: 'Reduce map', external: 'Open web map',
  go: 'Directions', choose: 'Choose a navigator', close: 'Close', chooserHint: 'Your device opens the app or its website. Choose the starting point and start your trip there.', webHint: 'If an app does not open, use the web map below.', unavailable: 'Directions are unavailable until this pickup location is confirmed.',
  copy: 'Copy address', copied: 'Address copied', copyFailed: 'Copy the address from the field below.', hours: 'Branch opening hours (optional)', publicPhoneHint: 'This work phone is the public phone of the first branch.',
};
type Copy = typeof en;
const ru: Copy = {
  title: 'Местоположение филиала', district: 'Район (необязательно)', entrance: 'Вход, этаж или парковка (необязательно)',
  searchTooLong: 'Сократите поисковый адрес до 200 символов. Сохраняемый адрес филиала менять не нужно.',
  search: 'Найти адрес на карте', searchLabel: 'Адрес филиала для поиска', searchHint: 'Введите публичный адрес филиала. Поиск выполняется только по кнопке «Найти».', find: 'Найти', searching: 'Ищем…', noResults: 'Адрес не найден. Уточните его или поставьте маркер вручную.', searchFailed: 'Поиск адресов недоступен. Поставьте маркер или введите координаты ниже.',
  myLocation: 'Использовать моё местоположение', locating: 'Определяем местоположение…', geoFailed: 'Не удалось определить местоположение или доступ запрещён. Можно найти адрес или поставить маркер вручную.', geoHint: 'Это положение вашего устройства. Проверьте адрес филиала и переместите маркер к его входу перед подтверждением.',
  mapHint: 'Нажмите на карту или переместите маркер к реальному входу. Можно также ввести координаты ниже.', emptyMap: 'Маркер филиала ещё не задан. Выберите точный вход на карте.', latitude: 'Широта', longitude: 'Долгота', invalidCoordinates: 'Введите обе координаты: широту от −90 до 90, долготу от −180 до 180. Выберите реальную точку филиала; 0,0 не принимается.',
  confirm: 'Я проверил: адрес и маркер указывают на вход в филиал.', draft: 'Можно сохранить незавершённый черновик. Для публичной точки нужны адрес и подтверждённый маркер.', confirmed: 'Адрес и маркер подтверждены', needsAddress: 'Укажите адрес и поставьте маркер, чтобы подтвердить точку.',
  loadingMap: 'Загружаем карту…', mapFailed: 'Карта не загрузилась. Адрес, координаты и внешняя карта остаются доступны.', mapLabel: 'Карта расположения филиала', useCenter: 'Поставить маркер в центре карты', expand: 'Увеличить карту', collapse: 'Уменьшить карту', external: 'Открыть карту в браузере',
  go: 'Поехать', choose: 'Выберите навигатор', close: 'Закрыть', chooserHint: 'Устройство откроет приложение или его сайт. Начальную точку и начало поездки выберите в навигаторе.', webHint: 'Если приложение не открылось, используйте карту в браузере ниже.', unavailable: 'Маршрут появится после подтверждения точки самовывоза.',
  copy: 'Скопировать адрес', copied: 'Адрес скопирован', copyFailed: 'Скопируйте адрес из поля ниже.', hours: 'Часы работы филиала (необязательно)', publicPhoneHint: 'Этот рабочий телефон будет публичным телефоном первого филиала.',
};
const ar: Copy = {
  title: 'موقع الفرع', district: 'الحي (اختياري)', entrance: 'المدخل أو الطابق أو المواقف (اختياري)',
  searchTooLong: 'استخدم عنوان بحث أقصر، بحد أقصى 200 حرف. لا يلزم تغيير عنوان الفرع المحفوظ.',
  search: 'البحث عن العنوان على الخريطة', searchLabel: 'عنوان الفرع للبحث', searchHint: 'أدخل العنوان العام للفرع. يبدأ البحث فقط عند الضغط على «بحث».', find: 'بحث', searching: 'جارٍ البحث…', noResults: 'لم نعثر على العنوان. جرّب عنواناً آخر أو حدّد العلامة يدوياً.', searchFailed: 'البحث عن العناوين غير متاح. حدّد العلامة أو أدخل الإحداثيات أدناه.',
  myLocation: 'استخدام موقعي الحالي', locating: 'جارٍ تحديد موقعك…', geoFailed: 'تعذّر تحديد الموقع أو رُفض الإذن. يمكنك البحث عن العنوان أو تحديد العلامة يدوياً.', geoHint: 'هذا موقع جهازك. راجع عنوان الفرع وانقل العلامة إلى مدخله قبل التأكيد.',
  mapHint: 'اضغط على الخريطة أو اسحب العلامة إلى المدخل الفعلي. يمكنك أيضاً إدخال الإحداثيات أدناه.', emptyMap: 'لم تُحدّد علامة الفرع بعد. اختر المدخل الفعلي على الخريطة.', latitude: 'خط العرض', longitude: 'خط الطول', invalidCoordinates: 'أدخل الإحداثيين: خط العرض من −90 إلى 90 وخط الطول من −180 إلى 180. اختر الموقع الفعلي للفرع؛ لا يُقبل الموقع 0,0.',
  confirm: 'تحقّقت من أن العنوان والعلامة يشيران إلى مدخل الفرع.', draft: 'يمكن حفظ مسودة غير مكتملة. يتطلب نشر الموقع عنواناً وعلامة مؤكدة.', confirmed: 'تم تأكيد العنوان والعلامة', needsAddress: 'أدخل العنوان وحدّد العلامة لتأكيد الموقع.',
  loadingMap: 'جارٍ تحميل الخريطة…', mapFailed: 'تعذّر تحميل الخريطة. يظل العنوان والإحداثيات والخريطة الخارجية متاحين.', mapLabel: 'خريطة موقع الفرع', useCenter: 'وضع العلامة في وسط الخريطة', expand: 'تكبير الخريطة', collapse: 'تصغير الخريطة', external: 'فتح الخريطة في المتصفح',
  go: 'الذهاب', choose: 'اختر تطبيق الملاحة', close: 'إغلاق', chooserHint: 'يفتح جهازك التطبيق أو موقعه. حدّد نقطة البداية وابدأ الرحلة هناك.', webHint: 'إذا لم يُفتح التطبيق، استخدم خريطة المتصفح أدناه.', unavailable: 'تتوفر الاتجاهات بعد تأكيد موقع الاستلام.',
  copy: 'نسخ العنوان', copied: 'تم نسخ العنوان', copyFailed: 'انسخ العنوان من الحقل أدناه.', hours: 'ساعات عمل الفرع (اختياري)', publicPhoneHint: 'سيكون رقم العمل هذا الهاتف العام للفرع الأول.',
};
export const locationCopy = (locale: Locale) => ({en,ru,ar})[locale];
