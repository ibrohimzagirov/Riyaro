import type {PublicBranch} from '@/lib/public-branch';
import type {Locale} from '@/lib/i18n';
export const branchEntryText={ru:'Филиалы и команда',en:'Branches and team',ar:'الفروع والفريق'};
export const firstBranchText={ru:{title:'Первый филиал',name:'Название филиала',address:'Адрес (необязательно)',pickup:'Есть выдача заказов покупателям',confirm:'Повторите пароль',mismatch:'Пароли должны совпадать.',required:'Укажите название первого филиала.'},en:{title:'First branch',name:'Branch name',address:'Address (optional)',pickup:'Customers can collect orders here',confirm:'Confirm password',mismatch:'Passwords must match.',required:'Enter the first branch name.'},ar:{title:'الفرع الأول',name:'اسم الفرع',address:'العنوان (اختياري)',pickup:'يمكن للعملاء استلام الطلبات هنا',confirm:'تأكيد كلمة المرور',mismatch:'يجب أن تتطابق كلمتا المرور.',required:'أدخل اسم الفرع الأول.'}};
export default function BranchLabel({branch,locale,historical=false}:{branch?:PublicBranch|null;locale:Locale;historical?:boolean}){
 const c={ru:{branch:'Филиал',unknown:'Адрес выдачи нужно уточнить',none:'Самовывоз в этой точке не указан',old:'Филиал при оформлении не был сохранён'},en:{branch:'Branch',unknown:'Confirm the collection address',none:'Collection at this location is not specified',old:'Branch was not recorded when this request was created'},ar:{branch:'الفرع',unknown:'يرجى تأكيد عنوان الاستلام',none:'لم يحدد الاستلام من هذا الموقع',old:'لم يحفظ الفرع عند إنشاء هذا الطلب'}}[locale];
 if(!branch)return historical?<p className="branch-public-label">{c.old}</p>:null;
 return <span className="branch-public-label"><strong>{c.branch}: {branch.name}</strong><span>{branch.pickupAvailable?(branch.address||c.unknown):c.none}</span></span>;
}
