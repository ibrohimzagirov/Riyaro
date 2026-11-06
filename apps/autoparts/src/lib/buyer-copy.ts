import { type Locale } from './i18n';
const en = {
  title:'Find the part you need', intro:'Search by part number, brand or name. Add a vehicle to check compatibility.',
  general:'General search', withoutVehicle:'Not linked to a vehicle', allCities:'All cities', cityChanged:'City updated. Your vehicle, search and filters were kept.',
  vehicleChanged:'Search context updated. Your search and filters were kept.', generalHint:'Compare offers without a vehicle. Compatibility is not confirmed.',
  noFitment:'Fitment not checked', chooseVehicleHint:'Choose a vehicle to check compatibility.', searchNav:'Search', vehiclesNav:'My vehicles',
  generalResults:'Parts and store offers', searchForVehicle:'Offers for your selected vehicle', loading:'Finding offers…',
  emptyGeneral:'No offers found', emptyGeneralHint:'Try another part number, category or city.',
  storeEntry:'Store workspace', ordersTab:'Orders', messagesTab:'Messages', checksTab:'Part requests',
  requestPart:'Ask about this part', checkStoresGeneral:'Ask a store for help', checkStoresGeneralHint:'Describe the part to a store you choose. No VIN is sent in general search.',
  requestSent:'Your request was sent to the selected store.', unknownTitle:'Offers that need a compatibility check', unknownHint:'These offers have not been confirmed for your vehicle. Ask the store before ordering.',
  returnGeneral:'Return to general search', saveHint:'Saving does not select this vehicle or change existing requests.',
  searchThisVehicle:'Search for this vehicle', editDetails:'Details and corrections', shortReview:'Review the vehicle below, then save it.',
  sourceHint:'Demo details; this is not proof of compatibility.', vinOptional:'VIN is optional', vehicleContext:'Vehicle',
  savedReady:'Vehicle saved. You can now use it to refine your search.', contactHub:'Your orders and conversations',
  generalCart:'This offer is being added without a vehicle. Compatibility has not been checked.', addVinShort:'Add by VIN'
};
const ru:typeof en = {
  title:'Найдите нужную запчасть', intro:'Ищите по артикулу, бренду или названию. Добавьте машину, чтобы проверить совместимость.',
  general:'Общий поиск', withoutVehicle:'Без привязки к машине', allCities:'Все города', cityChanged:'Город изменён. Машина, запрос и фильтры сохранены.',
  vehicleChanged:'Режим поиска изменён. Запрос и фильтры сохранены.', generalHint:'Сравнивайте предложения без автомобиля. Совместимость не подтверждена.',
  noFitment:'Совместимость не проверена', chooseVehicleHint:'Выберите автомобиль, чтобы проверить совместимость.', searchNav:'Поиск', vehiclesNav:'Мои машины',
  generalResults:'Детали и предложения магазинов', searchForVehicle:'Предложения для выбранной машины', loading:'Ищем предложения…',
  emptyGeneral:'Предложения не найдены', emptyGeneralHint:'Попробуйте другой артикул, категорию или город.',
  storeEntry:'Кабинет магазина', ordersTab:'Заявки', messagesTab:'Сообщения', checksTab:'Запросы подбора',
  requestPart:'Уточнить деталь', checkStoresGeneral:'Помощь с подбором', checkStoresGeneralHint:'Опишите нужную деталь выбранному магазину. В общем поиске VIN не передаётся.',
  requestSent:'Запрос отправлен выбранному магазину.', unknownTitle:'Предложения, требующие проверки', unknownHint:'Совместимость этих предложений с машиной ещё не подтверждена. Уточните её в магазине перед заказом.',
  returnGeneral:'Вернуться к общему поиску', saveHint:'Сохранение не выбирает машину для поиска и не меняет прежние заявки.',
  searchThisVehicle:'Искать для этой машины', editDetails:'Сведения и исправления', shortReview:'Проверьте краткую карточку и сохраните машину.',
  sourceHint:'Учебные сведения не доказывают совместимость деталей.', vinOptional:'VIN необязателен', vehicleContext:'Автомобиль',
  savedReady:'Машина сохранена. Теперь её можно выбрать для уточнения поиска.', contactHub:'Ваши заявки и общение',
  generalCart:'Предложение добавляется без автомобиля. Совместимость не проверена.', addVinShort:'Добавить по VIN'
};
const ar:typeof en = {
  title:'ابحث عن قطعة الغيار المناسبة', intro:'ابحث برقم القطعة أو العلامة التجارية أو الاسم. أضف سيارة للتحقق من التوافق.',
  general:'البحث العام', withoutVehicle:'بدون ربط بسيارة', allCities:'جميع المدن', cityChanged:'تم تغيير المدينة مع الاحتفاظ بالسيارة والبحث والفلاتر.',
  vehicleChanged:'تم تحديث سياق البحث مع الاحتفاظ بنص البحث والفلاتر.', generalHint:'قارن العروض بدون سيارة. لم يتم تأكيد التوافق.',
  noFitment:'لم يتم التحقق من التوافق', chooseVehicleHint:'اختر سيارة للتحقق من التوافق.', searchNav:'البحث', vehiclesNav:'سياراتي',
  generalResults:'القطع وعروض المتاجر', searchForVehicle:'عروض السيارة المختارة', loading:'جارٍ البحث عن العروض…',
  emptyGeneral:'لم يتم العثور على عروض', emptyGeneralHint:'جرّب رقم قطعة أو فئة أو مدينة أخرى.',
  storeEntry:'مساحة عمل المتجر', ordersTab:'الطلبات', messagesTab:'الرسائل', checksTab:'طلبات البحث عن القطع',
  requestPart:'استفسر عن القطعة', checkStoresGeneral:'مساعدة في البحث عن القطع', checkStoresGeneralHint:'صف القطعة المطلوبة لمتجر تختاره. لا تتم مشاركة رقم الهيكل في البحث العام.',
  requestSent:'تم إرسال الطلب إلى المتجر المختار.', unknownTitle:'عروض تحتاج إلى تحقق من التوافق', unknownHint:'لم يتم تأكيد توافق هذه العروض مع سيارتك. اطلب من المتجر التحقق قبل الطلب.',
  returnGeneral:'العودة إلى البحث العام', saveHint:'لا يحدد الحفظ السيارة للبحث ولا يغير الطلبات السابقة.',
  searchThisVehicle:'ابحث عن قطع لهذه السيارة', editDetails:'التفاصيل والتعديلات', shortReview:'راجع ملخص السيارة ثم احفظها.',
  sourceHint:'بيانات تجريبية لا تثبت توافق القطع.', vinOptional:'رقم الهيكل اختياري', vehicleContext:'السيارة',
  savedReady:'تم حفظ السيارة. يمكنك الآن اختيارها لتحديد نتائج البحث.', contactHub:'طلباتك ومحادثاتك',
  generalCart:'تتم إضافة العرض بدون سيارة. لم يتم التحقق من التوافق.', addVinShort:'إضافة برقم الهيكل'
};
export type BuyerCopyKey=keyof typeof en;
export function buyerCopy(locale:Locale,key:BuyerCopyKey):string{return({en,ru,ar})[locale][key];}
