import {branchErrorMessage} from './branch-error-copy';
import type {Locale} from './i18n';
const ru = {
 general:'Без привязки к машине. Совместимость не проверена.', generalShort:'Без автомобиля · совместимость не проверена',
 selections:'Запросы подбора', buyerHint:'Здесь ответы выбранных магазинов на ваши запросы. Предложение детали ещё не означает создание заказа.',
 sellerHint:'Отвечайте на запросы вашего магазина: предложите точную деталь, уточните сведения или сообщите об отсутствии предложения.',
 generalShare:'Магазин получит описание запроса. Автомобиль и VIN не передаются.',
 proposal:'Предложение магазина', review:'Посмотреть предложение', accept:'Выбрать и создать заявку', acceptHint:'Будет создана одна заявка на выбранную деталь. Магазин отдельно подтвердит наличие, получение и условия. Оплата и резерв здесь не выполняются.',
 validUntil:'Предложение действует до', validity:'Срок действия предложения', hours24:'24 часа', hours48:'48 часов', days7:'7 дней',
 quantity:'Количество', order:'Открыть связанную заявку', converted:'Создана связанная заявка', noVehicle:'Автомобиль не указан',
 requestVin:'Уточнить VIN в переписке', includeVin:'VIN передаётся только магазину этой заявки.', proposalExpired:'Срок предложения истёк. Запросите новые условия у магазина.',
 selectionConflict:'Предложение изменилось. Обновите запрос и проверьте новые условия.', stockAck:'Наличие нужно уточнить. Отправляю запрос без обещания наличия.',
 issues:'Вопросы и проблемы заказа', issueCreate:'Сообщить о проблеме', issueHint:'Обращение сохраняется в истории. Оно не отменяет заказ и не возвращает деньги автоматически.',
 reason:'Причина', wrong_part:'Деталь не подходит', damage:'Повреждение', cancellation:'Запрос отмены', return_request:'Запрос возврата', other:'Другой вопрос',
 comment:'Комментарий', send:'Отправить обращение', reply:'Добавить сообщение', sendReply:'Отправить сообщение', issueItems:'Позиции и количество', issueChoose:'Выберите позицию', open:'Нужен ответ магазина', waiting_customer:'Магазин ждёт ваши сведения', resolved:'Обращение решено', rejected:'Магазин отклонил обращение', emptyIssues:'Обращений по этой заявке пока нет.',
 saved:'Сохранено', close:'Закрыть', failure:'Не удалось выполнить действие. Попробуйте обновить данные.', retry:'Обновить', stock:'Наличие', terms:'Условия', stage:'Исполнение заказа',
 awaiting_preparation:'Ожидает подготовки', preparing:'Готовится', ready:'Готово к выдаче', completed:'Передано покупателю', issueInvalid:'Выберите позицию, допустимое количество и напишите комментарий.',
 noAuto:'Статус исполнения не является подтверждением оплаты или резерва.', noPermission:'Нет доступа. Возможно, права изменились.', conflict:'Данные изменились. Обновите и проверьте актуальную версию.'
};
const en:Record<keyof typeof ru,string> = {
 general:'No vehicle selected. Fitment has not been checked.', generalShort:'No vehicle · fitment not checked',
 selections:'Part selection requests', buyerHint:'Responses from the stores you selected. A suggested part does not create an order by itself.',
 sellerHint:'Respond to your store’s requests: propose an exact part, ask for details or report no offer.',
 generalShare:'This store receives the request description. No vehicle or VIN is shared.',
 proposal:'Store proposal', review:'Review proposal', accept:'Choose and create request', acceptHint:'One request will be created for this part. The store must separately confirm availability, collection and terms. No payment or reservation happens here.',
 validUntil:'Valid until', validity:'Proposal validity', hours24:'24 hours', hours48:'48 hours', days7:'7 days',
 quantity:'Quantity', order:'Open linked request', converted:'Linked request created', noVehicle:'No vehicle provided',
 requestVin:'Ask for VIN in messages', includeVin:'The VIN is shared only with this request’s store.', proposalExpired:'This proposal has expired. Ask the store for updated terms.',
 selectionConflict:'The proposal changed. Refresh and review its latest terms.', stockAck:'Availability needs confirmation. I am requesting without a stock guarantee.',
 issues:'Order questions and issues', issueCreate:'Report an issue', issueHint:'The issue stays in the history. It does not automatically cancel the order or refund money.',
 reason:'Reason', wrong_part:'Part does not fit', damage:'Damage', cancellation:'Cancellation request', return_request:'Return request', other:'Other question',
 comment:'Comment', send:'Send issue', reply:'Add a message', sendReply:'Send message', issueItems:'Items and quantities', issueChoose:'Choose an item', open:'Store response needed', waiting_customer:'Store needs your details', resolved:'Issue resolved', rejected:'Issue declined by store', emptyIssues:'No issues for this request yet.',
 saved:'Saved', close:'Close', failure:'Could not complete this action. Try refreshing the data.', retry:'Refresh', stock:'Availability', terms:'Terms', stage:'Order fulfillment',
 awaiting_preparation:'Awaiting preparation', preparing:'Preparing', ready:'Ready for collection', completed:'Handed to buyer', issueInvalid:'Choose an item, a valid quantity and enter a comment.',
 noAuto:'Fulfillment status does not confirm payment or reservation.', noPermission:'Access unavailable. Permissions may have changed.', conflict:'The data changed. Refresh and review the current version.'
};
const ar:Record<keyof typeof ru,string> = {
 general:'لم تُحدد سيارة. لم يتم التحقق من التوافق.', generalShort:'بدون سيارة · التوافق غير مؤكد',
 selections:'طلبات اختيار القطع', buyerHint:'ردود المتاجر التي اخترتها. اقتراح قطعة لا ينشئ طلب شراء تلقائيًا.',
 sellerHint:'تعامل مع طلبات متجرك: اقترح قطعة محددة أو اطلب معلومات أو أخبر المشتري بعدم وجود عرض.',
 generalShare:'يتلقى هذا المتجر وصف الطلب. لن تُرسل سيارة أو رقم هيكل.',
 proposal:'عرض المتجر', review:'مراجعة العرض', accept:'اختيار وإنشاء طلب', acceptHint:'سيُنشأ طلب واحد لهذه القطعة. يؤكد المتجر التوفر والاستلام والشروط بشكل منفصل. لا يتم الدفع أو الحجز هنا.',
 validUntil:'العرض صالح حتى', validity:'مدة صلاحية العرض', hours24:'24 ساعة', hours48:'48 ساعة', days7:'7 أيام',
 quantity:'الكمية', order:'فتح الطلب المرتبط', converted:'تم إنشاء طلب مرتبط', noVehicle:'لم تُحدد سيارة',
 requestVin:'طلب رقم الهيكل في المحادثة', includeVin:'يُرسل رقم الهيكل إلى متجر هذا الطلب فقط.', proposalExpired:'انتهت صلاحية العرض. اطلب شروطًا محدثة من المتجر.',
 selectionConflict:'تغير العرض. حدّث الطلب وراجع الشروط الجديدة.', stockAck:'يلزم تأكيد التوفر. أرسل الطلب دون ضمان وجود مخزون.',
 issues:'أسئلة ومشكلات الطلب', issueCreate:'الإبلاغ عن مشكلة', issueHint:'يُحفظ البلاغ في السجل. لا يلغي الطلب ولا يعيد المال تلقائيًا.',
 reason:'السبب', wrong_part:'القطعة لا تناسب السيارة', damage:'تلف', cancellation:'طلب إلغاء', return_request:'طلب إرجاع', other:'سؤال آخر',
 comment:'التعليق', send:'إرسال البلاغ', reply:'إضافة رسالة', sendReply:'إرسال الرسالة', issueItems:'القطع والكميات', issueChoose:'اختر قطعة', open:'بانتظار رد المتجر', waiting_customer:'المتجر ينتظر معلوماتك', resolved:'تم حل البلاغ', rejected:'رفض المتجر البلاغ', emptyIssues:'لا توجد بلاغات لهذا الطلب بعد.',
 saved:'تم الحفظ', close:'إغلاق', failure:'تعذر إتمام الإجراء. حاول تحديث البيانات.', retry:'تحديث', stock:'التوفر', terms:'الشروط', stage:'تنفيذ الطلب',
 awaiting_preparation:'بانتظار التجهيز', preparing:'قيد التجهيز', ready:'جاهز للاستلام', completed:'تم التسليم للمشتري', issueInvalid:'اختر قطعة وكمية صحيحة واكتب تعليقًا.',
 noAuto:'حالة التنفيذ ليست تأكيدًا للدفع أو حجز المخزون.', noPermission:'الوصول غير متاح. ربما تغيرت الصلاحيات.', conflict:'تغيرت البيانات. حدّث الصفحة وراجع النسخة الحالية.'
};
export type CommerceKey=keyof typeof ru;
export function commerceCopy(locale:Locale,key:CommerceKey){return ({ru,en,ar})[locale][key];}
export function commerceError(locale:Locale,code:string){
 const branchMessage=branchErrorMessage(locale,code);if(branchMessage)return branchMessage;
 if(code.includes('EXPIRED'))return commerceCopy(locale,'proposalExpired');
 if(code.includes('CONFLICT')||code.includes('CHANGED'))return commerceCopy(locale,'conflict');
 if(code==='FORBIDDEN'||code==='AUTH_REQUIRED')return commerceCopy(locale,'noPermission');
 if(code.includes('INVALID')||code.includes('ISSUE_QUANTITY'))return commerceCopy(locale,'issueInvalid');
 return commerceCopy(locale,'failure');
}
