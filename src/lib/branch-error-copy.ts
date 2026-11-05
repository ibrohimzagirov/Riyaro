import type {Locale} from './i18n';
const ru={
 BRANCH_REQUIRED:'Сначала выберите конкретный филиал в переключателе сверху.',
 BRANCH_CHANGED:'Выбран другой филиал. Откройте раздел заново и проверьте сведения перед сохранением.',
 BRANCH_CLOSED:'Этот филиал больше не принимает новые операции. Выберите действующий филиал.',
 BRANCH_NOT_FOUND:'Запись недоступна в выбранном филиале. Проверьте выбранный филиал и права доступа.',
 BRANCH_ACCESS_REVOKED:'Доступ к этому филиалу закрыт. Выберите другой доступный филиал.',
};
type Key=keyof typeof ru;
const en:Record<Key,string>={
 BRANCH_REQUIRED:'Choose a specific branch in the selector above first.',
 BRANCH_CHANGED:'The selected branch changed. Reopen this section and review the details before saving.',
 BRANCH_CLOSED:'This branch no longer accepts new operations. Choose an active branch.',
 BRANCH_NOT_FOUND:'This record is not available in the selected branch. Check the branch and your access rights.',
 BRANCH_ACCESS_REVOKED:'Your access to this branch was removed. Choose another available branch.',
};
const ar:Record<Key,string>={
 BRANCH_REQUIRED:'اختر فرعًا محددًا من قائمة الفروع في الأعلى أولًا.',
 BRANCH_CHANGED:'تغير الفرع المحدد. افتح القسم مجددًا وراجع البيانات قبل الحفظ.',
 BRANCH_CLOSED:'هذا الفرع لا يقبل عمليات جديدة. اختر فرعًا نشطًا.',
 BRANCH_NOT_FOUND:'هذا السجل غير متاح في الفرع المحدد. تحقق من الفرع وصلاحيات الوصول.',
 BRANCH_ACCESS_REVOKED:'أُلغيت صلاحية وصولك إلى هذا الفرع. اختر فرعًا آخر متاحًا.',
};
export function branchErrorMessage(locale:Locale,code:string):string|null{
 const key=code.toUpperCase();return Object.hasOwn(ru,key)?({ru,en,ar})[locale][key as Key]:null;
}
