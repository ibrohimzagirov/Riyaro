'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleHelp, Database, FileCheck2, FileText, Link2, LockKeyhole, MapPin, Package, ShieldCheck, Store } from 'lucide-react';
import { translate, type Locale } from '@/lib/i18n';
import { formatNumber } from '@/lib/format';
import { api, ApiError, type FieldError } from './client-api';

type Localized = { ar: string; en: string; ru: string };
type Offer = { id: string; partNumber: string; brand: string; name: Localized; category: string; price: string; currency: 'SAR'; quantity: number | null; stockStatus: 'in_stock' | 'out_of_stock' | 'unknown' | 'preorder'; city: string; storeName: Localized; organizationId: string; checkedAt: string; vatIncluded: boolean };
type User = { id: string; name: string; role: 'buyer' | 'owner' | 'staff' | 'operator'; organizationId: string | null };
type StoreDraft = { id: string; organizationId: string; name: string; city: string; publicPhone: string; description: string; status: string; updatedAt: string };
type ImportRun = { id: string; received: number; changed: number; skipped: number; completedAt: string };
type Connector = { id: string; type: string; status: string; realCrmConnected: boolean; publicationEnabled: boolean; lastImportAt: string | null; privateOfferCount: number; privateOffers: Offer[]; sampleRecords: unknown[]; recentRuns?: ImportRun[] };
type Preview = { previewId: string; valid: boolean; total: number; accepted: number; rejected: number; errors: { row: number; field: string; code: string }[]; records: unknown[] };
type Applied = { status: string; received: number; changed: number; skipped: number };
type Props = { user: User | null; locale: Locale; chooseOwner: () => void; money: (n: string) => string; date: (d: string) => string; openRequests: () => void; initialTab?: 'profile' | 'integration'; embedded?: boolean; previewResetKey?: number; onImportChange?: () => void };

const copy = {
  en: {
    steps: ['Choose a source', 'Review the records', 'Apply privately'],
    editValues: 'Edit values', doneEditing: 'Finish editing', editNames: 'Edit translated names', quantityUnknown: 'Quantity unknown', sourcePriceHint: 'Example: 49.50', editingHint: 'Edit the ordinary fields here. Changes stay in this sample until you validate and apply them.',
    sourceTitle: 'Start with a sample', sourceText: 'See how your parts, prices and stock will appear before connecting a store system.',
    sourceName: 'Prepared sample data', sourceDescription: 'A small set of test records. No file, password or CRM access is needed.',
    sourceCount: 'Records in this sample', sourceCurrency: 'Supported currency', sourceNumbers: 'Number format', sourceNumbersValue: '49.50 · Latin digits',
    sampleCaption: 'Source records · not yet validated', reviewCaption: 'Record preview · server validation', notChecked: 'Not checked', rowReady: 'Valid', rowNeedsFix: 'Needs a correction',
    dataTitle: 'Part', sourceDate: 'Updated by source', taxTitle: 'VAT', included: 'Included', excluded: 'Not included',
    technical: 'Technical details and data editor', technicalHint: 'Optional: edit the JSON sample to test other values. After any edit, validate the records again. Part numbers stay text, including leading zeros.',
    validate: 'Validate this sample', reviewing: 'Checking records…', reviewTitle: 'Check the data before applying it',
    reviewText: 'The server checks every record. No data is applied at this step.', readyTitle: 'All records passed validation', invalidTitle: 'Some records need a correction',
    readyText: 'Review part numbers, prices, stock and source dates below. You can apply this batch to the private draft in the next step.',
    invalidText: 'Correct the marked values, then validate again. Ordinary fields can be edited in the table; service fields are in technical details. Nothing in this batch has been applied.',
    corrections: 'What to correct', originalValue: 'Source value', correction: 'How to fix it', batch: 'Batch', missing: 'Not provided',
    edit: 'Edit sample data', continue: 'Continue to private application', back: 'Back to sample', backReview: 'Back to review',
    applyTitle: 'Apply to your private store data', applyText: 'Only the validated records will be applied. They stay out of the public catalog and are visible only to the store owner.',
    recordsReady: 'Validated records', applyNote: 'This saves a local test batch. It does not connect a real CRM, enable automatic updates or publish the store.',
    completed: 'Private data is saved', completedText: 'The server completed this batch. Your store and its imported offers remain private.',
    received: 'Received', changed: 'Changed', skipped: 'Skipped', skippedHint: 'Skipped records were already processed or have an older revision. They did not overwrite newer data.',
    another: 'Review another sample', lastSuccess: 'Last completed import', updateMode: 'Update mode', manualMode: 'Manual test batches', noSync: 'Automatic updates are not enabled',
    fixesStock: 'Use at least 1 for available stock, 0 for out of stock, null for unknown stock, and 0 or null for preorders.',
    fields: { records: 'Records', record: 'Record', schemaVersion: 'Data format version', eventId: 'Update identifier', revision: 'Update revision', externalOfferId: 'Offer identifier', warehouseId: 'Warehouse', partNumber: 'Part number', brand: 'Brand', name: 'Part name', 'name.ar': 'Part name in Arabic', 'name.en': 'Part name in English', 'name.ru': 'Part name in Russian', category: 'Category', price: 'Price', currency: 'Currency', vatIncluded: 'VAT included', quantity: 'Quantity', stockStatus: 'Stock status', sourceUpdatedAt: 'Source update time', operation: 'Update operation', organizationId: 'Store ownership', organization_id: 'Store ownership', connectorId: 'Connection ownership', connector_id: 'Connection ownership' },
  },
  ar: {
    steps: ['اختيار المصدر', 'مراجعة السجلات', 'التطبيق الخاص'],
    editValues: 'تعديل القيم', doneEditing: 'إنهاء التعديل', editNames: 'تعديل الأسماء المترجمة', quantityUnknown: 'الكمية غير معروفة', sourcePriceHint: 'مثال: 49.50', editingHint: 'عدّل الحقول الأساسية هنا. تبقى التغييرات في هذا المثال حتى تتحقق منها وتطبقها.',
    sourceTitle: 'ابدأ ببيانات تجريبية', sourceText: 'راجع طريقة عرض القطع والأسعار والمخزون قبل ربط نظام المتجر.',
    sourceName: 'بيانات تجريبية جاهزة', sourceDescription: 'مجموعة صغيرة من السجلات للاختبار. لا تحتاج إلى ملف أو كلمة مرور أو صلاحية وصول إلى CRM.',
    sourceCount: 'عدد السجلات في المثال', sourceCurrency: 'العملة المدعومة', sourceNumbers: 'صيغة الأرقام', sourceNumbersValue: '49.50 · أرقام لاتينية',
    sampleCaption: 'سجلات المصدر · لم يتم التحقق منها بعد', reviewCaption: 'معاينة السجلات · تحقق الخادم', notChecked: 'لم يُتحقق بعد', rowReady: 'صالح', rowNeedsFix: 'يحتاج إلى تصحيح',
    dataTitle: 'القطعة', sourceDate: 'تحديث المصدر', taxTitle: 'ضريبة القيمة المضافة', included: 'مشمولة', excluded: 'غير مشمولة',
    technical: 'التفاصيل التقنية وتحرير البيانات', technicalHint: 'اختياري: عدّل مثال JSON لاختبار قيم أخرى. أعد التحقق بعد كل تعديل. تبقى أرقام القطع نصوصًا، بما فيها الأصفار الأولى.',
    validate: 'التحقق من هذا المثال', reviewing: 'جارٍ التحقق من السجلات…', reviewTitle: 'راجع البيانات قبل تطبيقها',
    reviewText: 'يتحقق الخادم من كل سجل. لا يتم تطبيق البيانات في هذه الخطوة.', readyTitle: 'اجتازت جميع السجلات التحقق', invalidTitle: 'تحتاج بعض السجلات إلى تصحيح',
    readyText: 'راجع أرقام القطع والأسعار والمخزون وتواريخ المصدر أدناه. يمكنك تطبيق هذه الدفعة على المسودة الخاصة في الخطوة التالية.',
    invalidText: 'صحّح القيم المحددة ثم أعد التحقق. يمكنك تعديل الحقول الأساسية في الجدول، والحقول التقنية في التفاصيل. لم يتم تطبيق أي سجل من هذه الدفعة.',
    corrections: 'التصحيحات المطلوبة', originalValue: 'قيمة المصدر', correction: 'طريقة التصحيح', batch: 'الدفعة', missing: 'غير مذكور',
    edit: 'تعديل البيانات التجريبية', continue: 'المتابعة إلى التطبيق الخاص', back: 'العودة إلى المثال', backReview: 'العودة إلى المراجعة',
    applyTitle: 'تطبيق على بيانات متجرك الخاصة', applyText: 'سيتم تطبيق السجلات التي اجتازت التحقق فقط. تبقى خارج الكتالوج العام ولا تظهر إلا لمالك المتجر.',
    recordsReady: 'السجلات التي اجتازت التحقق', applyNote: 'يحفظ هذا الإجراء دفعة اختبار محلية. لا يربط CRM حقيقيًا ولا يفعّل التحديث التلقائي ولا ينشر المتجر.',
    completed: 'تم حفظ البيانات الخاصة', completedText: 'أكمل الخادم معالجة هذه الدفعة. يبقى متجرك وعروضه المستوردة خاصة.',
    received: 'المستلمة', changed: 'المعدّلة', skipped: 'المتجاوزة', skippedHint: 'السجلات المتجاوزة عولجت سابقًا أو تحمل إصدارًا أقدم. لم تستبدل البيانات الأحدث.',
    another: 'مراجعة مثال آخر', lastSuccess: 'آخر استيراد مكتمل', updateMode: 'طريقة التحديث', manualMode: 'دفعات اختبار يدوية', noSync: 'التحديث التلقائي غير مفعّل',
    fixesStock: 'استخدم 1 أو أكثر للمخزون المتاح، و0 لغير المتاح، وnull للمخزون غير المعروف، و0 أو null للطلب المسبق.',
    fields: { records: 'السجلات', record: 'السجل', schemaVersion: 'إصدار صيغة البيانات', eventId: 'معرّف التحديث', revision: 'رقم إصدار التحديث', externalOfferId: 'معرّف العرض', warehouseId: 'المستودع', partNumber: 'رقم القطعة', brand: 'العلامة التجارية', name: 'اسم القطعة', 'name.ar': 'اسم القطعة بالعربية', 'name.en': 'اسم القطعة بالإنجليزية', 'name.ru': 'اسم القطعة بالروسية', category: 'الفئة', price: 'السعر', currency: 'العملة', vatIncluded: 'شمول الضريبة', quantity: 'الكمية', stockStatus: 'حالة المخزون', sourceUpdatedAt: 'وقت تحديث المصدر', operation: 'عملية التحديث', organizationId: 'ملكية المتجر', organization_id: 'ملكية المتجر', connectorId: 'ملكية الربط', connector_id: 'ملكية الربط' },
  },
  ru: {
    steps: ['Выбор источника', 'Проверка записей', 'Применение в черновике'],
    editValues: 'Изменить значения', doneEditing: 'Закончить редактирование', editNames: 'Изменить названия на трёх языках', quantityUnknown: 'Количество неизвестно', sourcePriceHint: 'Например: 49.50', editingHint: 'Основные поля можно изменить здесь. Изменения остаются в примере до проверки и применения.',
    sourceTitle: 'Начните с учебного примера', sourceText: 'Посмотрите, как будут отображаться детали, цены и остатки, прежде чем подключать систему магазина.',
    sourceName: 'Готовые учебные данные', sourceDescription: 'Небольшой набор записей для проверки. Файл, пароль и доступ к CRM не нужны.',
    sourceCount: 'Записей в примере', sourceCurrency: 'Поддерживаемая валюта', sourceNumbers: 'Формат чисел', sourceNumbersValue: '49.50 · латинские цифры',
    sampleCaption: 'Записи источника · ещё не проверены', reviewCaption: 'Предпросмотр записей · серверная проверка', notChecked: 'Не проверено', rowReady: 'Корректно', rowNeedsFix: 'Нужно исправить',
    dataTitle: 'Деталь', sourceDate: 'Обновлено источником', taxTitle: 'НДС', included: 'Включён', excluded: 'Не включён',
    technical: 'Технические детали и редактор данных', technicalHint: 'Необязательно: измените JSON, чтобы проверить другие значения. После изменений нужна повторная проверка. Артикулы остаются текстом, включая начальные нули.',
    validate: 'Проверить этот пример', reviewing: 'Проверяем записи…', reviewTitle: 'Проверьте данные перед применением',
    reviewText: 'Сервер проверяет каждую запись. На этом шаге данные ещё не применяются.', readyTitle: 'Все записи прошли проверку', invalidTitle: 'Некоторые записи нужно исправить',
    readyText: 'Проверьте артикулы, цены, остатки и даты источника ниже. На следующем шаге эту партию можно применить к закрытому черновику.',
    invalidText: 'Исправьте отмеченные значения и проверьте снова. Основные поля доступны в таблице, служебные — в технических деталях. Ни одна запись этой партии ещё не применена.',
    corrections: 'Что исправить', originalValue: 'Значение в источнике', correction: 'Как исправить', batch: 'Партия', missing: 'Не указано',
    edit: 'Изменить учебные данные', continue: 'Перейти к применению', back: 'Вернуться к примеру', backReview: 'Вернуться к проверке',
    applyTitle: 'Примените данные к закрытому черновику', applyText: 'Будут применены только проверенные записи. Они останутся вне публичного каталога и будут видны только владельцу магазина.',
    recordsReady: 'Проверенных записей', applyNote: 'Это сохранение локальной учебной партии. Оно не подключает настоящую CRM, не включает автообновление и не публикует магазин.',
    completed: 'Закрытые данные сохранены', completedText: 'Сервер завершил обработку этой партии. Магазин и импортированные предложения остаются закрытыми.',
    received: 'Получено', changed: 'Изменено', skipped: 'Пропущено', skippedHint: 'Пропущенные записи уже обработаны или имеют более старую версию. Они не перезаписали новые данные.',
    another: 'Проверить другой пример', lastSuccess: 'Последний завершённый импорт', updateMode: 'Режим обновления', manualMode: 'Учебные партии вручную', noSync: 'Автоматическое обновление не включено',
    fixesStock: 'Для «В наличии» укажите от 1, для «Нет в наличии» — 0, для неизвестного остатка — null, для «Под заказ» — 0 или null.',
    fields: { records: 'Записи', record: 'Запись', schemaVersion: 'Версия формата данных', eventId: 'Идентификатор обновления', revision: 'Версия обновления', externalOfferId: 'Идентификатор предложения', warehouseId: 'Склад', partNumber: 'Артикул', brand: 'Бренд', name: 'Название детали', 'name.ar': 'Название детали на арабском', 'name.en': 'Название детали на английском', 'name.ru': 'Название детали на русском', category: 'Категория', price: 'Цена', currency: 'Валюта', vatIncluded: 'НДС включён', quantity: 'Количество', stockStatus: 'Наличие', sourceUpdatedAt: 'Время обновления источника', operation: 'Операция обновления', organizationId: 'Владелец магазина', organization_id: 'Владелец магазина', connectorId: 'Владелец подключения', connector_id: 'Владелец подключения' },
  },
} as const;

export function importFieldLabel(locale: Locale, field: string): string {
  const fields = copy[locale].fields;
  return fields[field as keyof typeof fields] ?? translate(locale, 'field');
}
export function importCorrection(locale: Locale, code: string): string {
  if (code === 'STOCK_QUANTITY_MISMATCH') return copy[locale].fixesStock;
  const known = ['RECORD_LIMIT', 'INVALID_RECORD', 'INVALID_TEXT', 'UNTRUSTED_OWNERSHIP', 'UNSUPPORTED_SCHEMA', 'INVALID_REVISION', 'DUPLICATE_EVENT', 'INVALID_NAME', 'INVALID_CATEGORY', 'INVALID_PRICE', 'UNSUPPORTED_CURRENCY', 'INVALID_TAX', 'INVALID_STOCK', 'INVALID_QUANTITY', 'INVALID_DATE', 'UNSUPPORTED_OPERATION'];
  return translate(locale, known.includes(code) ? code : 'INVALID_RECORD');
}

function Mark() { return <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>; }
function object(value: unknown): Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function sourceField(record: unknown, field: string): unknown { return field.split('.').reduce<unknown>((value, key) => object(value)[key], record); }
function safeText(value: unknown): string | null {
  if (typeof value === 'string') return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').slice(0, 180);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return String(value);
  if (value === null) return 'null';
  return null;
}

export default function StoreWorkspace({ user, locale, chooseOwner, money, date, openRequests, initialTab = 'profile', embedded = false, previewResetKey = 0, onImportChange }: Props) {
  const t = (key: string) => translate(locale, key);
  const c = copy[locale];
  const [tab, setTab] = useState<'profile' | 'integration'>(initialTab);
  const [draft, setDraft] = useState<StoreDraft | null>(null);
  const [connector, setConnector] = useState<Connector | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const editedRows = useRef(new Set<number>());
  const [applied, setApplied] = useState<Applied | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const canView = Boolean(user && (user.role === 'owner' || user.role === 'staff'));
  const isOwner = user?.role === 'owner';
  const sourceRecords = useMemo<unknown[]>(() => {
    try { const parsed: unknown = JSON.parse(source); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }, [source]);
  useEffect(() => {
    let active = true;
    setDraft(null); setConnector(null); setError(''); setSuccess(''); setPreview(null); setSource(''); setFieldErrors([]); setStep(1); setApplied(null); setTechnicalOpen(false); setEditing(previewResetKey > 0); editedRows.current.clear();
    if (!canView) return;
    setLoading(true);
    const tasks: Promise<unknown>[] = [api<{ store: StoreDraft }>('store').then(r => { if (active) setDraft(r.store); })];
    if (isOwner) tasks.push(api<{ connector: Connector }>('connector').then(r => { if (active) { setConnector(r.connector); setSource(JSON.stringify(r.connector.sampleRecords, null, 2)); } }));
    Promise.all(tasks).catch(e => { if (active) setError(e instanceof ApiError ? e.code : 'connectionError'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id, user?.organizationId, canView, isOwner, previewResetKey]);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  useEffect(() => { if ((step > 1 || previewResetKey > 0) && tab === 'integration' && !loading) stepHeading.current?.focus(); }, [step, tab, loading, previewResetKey]);

  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!draft || !isOwner || busy) return;
    setBusy('save'); setError(''); setSuccess(''); setFieldErrors([]);
    try { const r = await api<{ store: StoreDraft }>('store', 'PATCH', { name: draft.name, city: draft.city, publicPhone: draft.publicPhone, description: draft.description }); setDraft(r.store); setSuccess('savedDraft'); }
    catch (e) { setError(e instanceof ApiError ? e.code : 'connectionError'); if (e instanceof ApiError) setFieldErrors(e.fields); }
    finally { setBusy(''); }
  };
  const updateSource = (value: string) => { editedRows.current.clear(); setEditing(false); setSource(value); setPreview(null); setApplied(null); setSuccess(''); setError(''); setStep(1); };
  const validate = async () => {
    if (busy || !isOwner) return;
    setBusy('preview'); setError(''); setSuccess(''); setPreview(null); setApplied(null);
    try {
      let records: unknown;
      try { records = JSON.parse(source); } catch { setTechnicalOpen(true); throw new ApiError('invalidJson'); }
      const result = await api<Preview>('connector/preview', 'POST', { records });
      setPreview(result); setStep(2); setTechnicalOpen(false); onImportChange?.();
    } catch (e) { setError(e instanceof ApiError ? e.code : 'connectionError'); }
    finally { setBusy(''); }
  };
  const apply = async () => {
    if (!preview?.valid || busy || !isOwner || applied) return;
    setBusy('apply'); setError(''); setSuccess('');
    try {
      const result = await api<Applied>('connector/apply', 'POST', { previewId: preview.previewId });
      setApplied(result); editedRows.current.clear(); setSuccess(result.status === 'already_applied' ? 'importRepeated' : 'importSaved');
      const refreshed = await api<{ connector: Connector }>('connector'); setConnector(refreshed.connector); onImportChange?.();
    } catch (e) { setError(e instanceof ApiError ? e.code : 'connectionError'); }
    finally { setBusy(''); }
  };
  const number = (value: number) => formatNumber(value, locale);
  const ForwardIcon = locale === 'ar' ? ArrowLeft : ArrowRight;
  const BackIcon = locale === 'ar' ? ArrowRight : ArrowLeft;
  const fieldLabel = (field: string) => importFieldLabel(locale, field);
  const correction = (code: string) => importCorrection(locale, code);
  const edit = () => { setStep(1); setEditing(true); setTechnicalOpen(false); setError(''); };
  const digits = (value: string) => value.replace(/[٠-٩]/g, char => String(char.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, char => String(char.charCodeAt(0) - 0x6f0)).replace(/٫/g, '.');
  const changeRecord = (index: number, fields: Record<string, unknown>) => {
    if (busy || !isOwner) return;
    const records = [...sourceRecords];
    const current = object(records[index]);
    const next: Record<string, unknown> = { ...current, ...fields };
    // A changed local sample is a new event. Never reuse an already-applied event with a different payload.
    if (!editedRows.current.has(index)) {
      next.eventId = `local-edit-${crypto.randomUUID()}`;
      if (Number.isSafeInteger(current.revision) && Number(current.revision) < 2147483647) next.revision = Number(current.revision) + 1;
      editedRows.current.add(index);
    }
    records[index] = next; setSource(JSON.stringify(records, null, 2)); setPreview(null); setApplied(null); setSuccess(''); setError('');
  };
  const normalizePrice = (index: number, value: unknown) => {
    if (typeof value !== 'string') return;
    const match = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(digits(value).trim());
    if (match) {
      const normalized = `${BigInt(match[1])}.${(match[2] || '').padEnd(2, '0')}`;
      if (normalized !== value) changeRecord(index, { price: normalized });
    }
  };
  const rawValue = (issue: Preview['errors'][number]) => {
    // Only known record fields are displayed; arbitrary input keys and nested objects stay in the optional editor.
    if (issue.row < 1 || !(issue.field in c.fields) || ['organizationId', 'organization_id', 'connectorId', 'connector_id'].includes(issue.field)) return null;
    return safeText(sourceField(sourceRecords[issue.row - 1], issue.field));
  };
  const recordTable = (validated: boolean) => <div className="import-table-wrap" role="region" aria-label={validated ? c.reviewCaption : c.sampleCaption} tabIndex={0}>
    <table className="import-table"><caption>{validated ? c.reviewCaption : c.sampleCaption}</caption><thead><tr><th scope="col">{c.dataTitle}</th><th scope="col">{fieldLabel('price')}</th><th scope="col">{t('availability')}</th><th scope="col">{c.sourceDate}</th><th scope="col">{t('status')}</th></tr></thead><tbody>
      {sourceRecords.slice(0, 100).map((raw, index) => {
        const record = object(raw); const names = object(record.name); const editable = editing && !validated;
        const hasIssue = Boolean(preview?.errors.some(issue => issue.row === index + 1 || issue.row === 0));
        const price = typeof record.price === 'string' && /^(0|[1-9]\d{0,7})\.\d{2}$/.test(record.price) ? money(record.price) : safeText(record.price);
        const sourceDate = typeof record.sourceUpdatedAt === 'string' && Number.isFinite(Date.parse(record.sourceUpdatedAt)) ? date(record.sourceUpdatedAt) : safeText(record.sourceUpdatedAt);
        const stock = typeof record.stockStatus === 'string' && ['in_stock', 'out_of_stock', 'unknown', 'preorder'].includes(record.stockStatus) ? t(record.stockStatus) : c.missing;
        const fieldInput = (field: string) => safeText(record[field]) ?? '';
        return <tr key={index}><th scope="row">
          {editable ? <><label className="field-label">{fieldLabel('partNumber')}<input dir="ltr" disabled={Boolean(busy)} value={fieldInput('partNumber')} onChange={event => changeRecord(index, { partNumber: event.target.value })} /></label><label className="field-label">{fieldLabel('brand')}<input dir="auto" disabled={Boolean(busy)} value={fieldInput('brand')} onChange={event => changeRecord(index, { brand: event.target.value })} /></label><details className="import-row-names"><summary>{c.editNames}</summary>{(['ar', 'en', 'ru'] as const).map(language => <label className="field-label" key={language}>{fieldLabel(`name.${language}`)}<input dir={language === 'ar' ? 'rtl' : 'ltr'} disabled={Boolean(busy)} value={safeText(names[language]) ?? ''} onChange={event => changeRecord(index, { name: { ...names, [language]: event.target.value } })} /></label>)}</details></> : <><span className="import-table-name" dir="auto">{safeText(names[locale]) || safeText(names.en) || c.missing}</span><small><bdi dir="ltr">{safeText(record.partNumber) || c.missing}</bdi> · <bdi>{safeText(record.brand) || c.missing}</bdi></small></>}
        </th><td>
          {editable ? <label className="field-label">{fieldLabel('price')} · <bdi>SAR</bdi><input type="text" inputMode="decimal" dir="ltr" disabled={Boolean(busy)} value={fieldInput('price')} onChange={event => changeRecord(index, { price: digits(event.target.value) })} onBlur={() => normalizePrice(index, record.price)} /><small>{c.sourcePriceHint}</small></label> : <strong><bdi dir="ltr">{price || c.missing} {safeText(record.currency) || ''}</bdi></strong>}
          <small>{c.taxTitle}: {typeof record.vatIncluded === 'boolean' ? record.vatIncluded ? c.included : c.excluded : c.missing}</small>
        </td><td>
          {editable ? <><label className="field-label">{fieldLabel('stockStatus')}<select disabled={Boolean(busy)} value={typeof record.stockStatus === 'string' ? record.stockStatus : ''} onChange={event => { const value = event.target.value; changeRecord(index, { stockStatus: value, quantity: value === 'unknown' ? null : value === 'in_stock' ? Math.max(1, Number(record.quantity) || 1) : 0 }); }}><option value="" disabled>{c.missing}</option>{['in_stock', 'out_of_stock', 'unknown', 'preorder'].map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label><label className="field-label">{fieldLabel('quantity')}<input type="text" inputMode="numeric" dir="ltr" disabled={Boolean(busy) || record.quantity === null} value={record.quantity === null ? '' : fieldInput('quantity')} onChange={event => { const value = digits(event.target.value); changeRecord(index, { quantity: /^\d+$/.test(value) ? Number(value) : value }); }} /></label><label className="check-label"><input type="checkbox" disabled={Boolean(busy)} checked={record.quantity === null} onChange={event => changeRecord(index, { quantity: event.target.checked ? null : 0, stockStatus: event.target.checked ? record.stockStatus === 'preorder' ? 'preorder' : 'unknown' : record.stockStatus === 'unknown' ? 'out_of_stock' : record.stockStatus })} />{c.quantityUnknown}</label></> : <>{stock}<small>{fieldLabel('quantity')}: <bdi>{record.quantity === null || record.quantity === undefined ? c.missing : safeText(record.quantity) || c.missing}</bdi></small></>}
        </td><td><bdi>{sourceDate || c.missing}</bdi></td><td><span className={`import-row-status ${validated ? hasIssue ? 'invalid' : 'valid' : ''}`}>{validated ? hasIssue ? <CircleHelp size={16} /> : <CheckCircle2 size={16} /> : <FileText size={16} />}{validated ? hasIssue ? c.rowNeedsFix : c.rowReady : c.notChecked}</span></td></tr>;
      })}
    </tbody></table>
  </div>;

  if (!canView) return <section className="store-intro content-width"><div className="store-intro-copy"><span className="eyebrow dark"><Store size={16} />{t('forStores')}</span><h1>{t('storeIntro').split('\n').map((s, i) => <span key={i}>{s}</span>)}</h1><p>{t('storeIntroText')}</p><button className="primary-button" onClick={chooseOwner}><Store size={18} />{t('chooseOwner')}</button><span className="intro-demo"><LockKeyhole size={14} />{t('privateHint')}</span></div><div className="onboarding-steps">{[1, 2, 3].map(n => <div key={n}><span className="step-number">0{n}</span><div><h3>{t(['', 'stepOne', 'stepTwo', 'stepThree'][n])}</h3><p>{t(['', 'stepOneText', 'stepTwoText', 'stepThreeText'][n])}</p></div></div>)}</div></section>;

  return <section className={embedded ? "workspace store-embedded" : "workspace content-width"}>
    {!embedded && <><div className="section-heading"><div><div className="eyebrow dark">{t(user!.role)}</div><h1>{t('workspace')}</h1><p>{t('workspaceText')}</p></div><span className="private-badge"><LockKeyhole size={14} />{t('privateDraft')}</span></div>
    <div className="workspace-tabs"><button onClick={openRequests}><FileText size={18} />{t('incomingRequests')}</button><button className={tab === 'profile' ? 'selected' : ''} onClick={() => { setTab('profile'); setError(''); setSuccess(''); }}><Store size={18} />{t('storeProfile')}</button>{isOwner && <button className={tab === 'integration' ? 'selected' : ''} onClick={() => { setTab('integration'); setError(''); setSuccess(''); }}><Link2 size={18} />{t('integration')}</button>}</div></>}
    {loading && <div className="loading-state"><span className="spinner" />{t('loading')}</div>}
    {error && <div className="error-box" role="alert">{t(error)}</div>}
    {success && <div className="success-box" role="status"><CheckCircle2 size={18} />{t(success)}</div>}
    {tab === 'profile' && draft && <div className="workspace-grid"><form className="surface store-form" onSubmit={save}><div className="panel-heading">{!embedded&&<h2>{t('storeProfile')}</h2>}<span className="tag">{t('privateDraft')}</span></div>{fieldErrors.length > 0 && <ul className="field-errors" role="alert">{fieldErrors.map((issue, i) => <li key={i}><b>{t(issue.field)}</b>: {t(issue.code)}</li>)}</ul>}{!isOwner && <div className="notice"><LockKeyhole size={17} />{t('readOnly')}</div>}<fieldset disabled={!isOwner || Boolean(busy)}><label className="field-label">{t('name')}<input required minLength={2} maxLength={120} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} dir="auto" /></label><div className="form-row"><label className="field-label">{t('city')}<select value={draft.city} onChange={e => setDraft({ ...draft, city: e.target.value })}>{['Riyadh', 'Jeddah', 'Dammam'].map(city => <option key={city} value={city}>{t(city)}</option>)}</select></label><label className="field-label">{t('publicPhone')}<input type="tel" dir="ltr" placeholder="+966 5X XXX XXXX" value={draft.publicPhone} onChange={e => setDraft({ ...draft, publicPhone: e.target.value })} /></label></div><label className="field-label">{t('description')}<textarea rows={5} maxLength={1200} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} dir="auto" /></label>{isOwner && <button type="submit" className="primary-button">{busy === 'save' ? <span className="spinner small" /> : <Check size={17} />} {t(busy === 'save' ? 'saving' : 'saveDraft')}</button>}</fieldset></form><aside className="draft-preview"><div className="draft-cover"><Mark /></div><div className="draft-preview-inner"><span className="private-badge"><LockKeyhole size={13} />{t('privateDraft')}</span><h3>{draft.name}</h3><p className="preview-city"><MapPin size={15} />{t(draft.city)}</p><p className="draft-description">{draft.description}</p>{draft.publicPhone && <p><bdi>{draft.publicPhone}</bdi></p>}<div className="preview-note"><ShieldCheck size={21} /><p>{t('privateHint')}</p></div></div></aside></div>}
    {tab === 'integration' && isOwner && connector && <div className="integration-workspace">
      <div className="connection-overview"><div className="connection-icon"><Database size={26} /></div><div><span className="eyebrow dark">{t('testSource')}</span><h2>{t('notConnected')}</h2><p>{t('testOnly')}</p></div><span className="private-badge"><LockKeyhole size={14} />{t('privateImport')}</span></div>
      <div className="import-wizard">
        <ol className="import-steps" aria-label={t('integration')}>{c.steps.map((label, index) => <li key={label} className={step === index + 1 ? 'active' : step > index + 1 ? 'complete' : ''} aria-current={step === index + 1 ? 'step' : undefined}><span className="step-number" aria-hidden="true">{step > index + 1 ? <Check size={17} /> : index + 1}</span><span>{label}</span></li>)}</ol>
        <div className="surface import-step-panel" aria-busy={Boolean(busy)}>
          <div className="import-step-heading"><span className="eyebrow dark">{c.steps[step - 1]}</span><h2 ref={stepHeading} tabIndex={-1}>{step === 1 ? c.sourceTitle : step === 2 ? c.reviewTitle : applied ? c.completed : c.applyTitle}</h2><p>{step === 1 ? c.sourceText : step === 2 ? c.reviewText : applied ? c.completedText : c.applyText}</p></div>
          {step === 1 && <>
            <div className="import-source-card"><Database size={26} /><div><h3>{c.sourceName}</h3><p>{c.sourceDescription}</p></div><span className="tag">{t('testSource')}</span></div>
            <dl className="import-source-facts"><div><dt>{c.sourceCount}</dt><dd>{number(sourceRecords.length)}</dd></div><div><dt>{c.sourceCurrency}</dt><dd><bdi>SAR</bdi></dd></div><div><dt>{c.sourceNumbers}</dt><dd>{c.sourceNumbersValue}</dd></div></dl>
            <div className="import-edit-controls"><button type="button" className="text-button" disabled={Boolean(busy)} onClick={() => setEditing(!editing)}><FileText size={17} />{editing ? c.doneEditing : c.editValues}</button>{editing && <p className="muted">{c.editingHint}</p>}</div>
            {recordTable(false)}
          </>}
          {step === 2 && preview && <>
            <p className="seller-import-id">{c.batch}: <bdi dir="ltr">{preview.previewId}</bdi></p>
            <div className={`import-check-summary ${preview.valid ? 'valid' : 'invalid'}`} role="status">{preview.valid ? <CheckCircle2 size={25} /> : <CircleHelp size={25} />}<div><h3>{preview.valid ? c.readyTitle : c.invalidTitle}</h3><p>{preview.valid ? c.readyText : c.invalidText}</p></div></div>
            <div className="import-counts"><div><b>{number(preview.accepted)}</b><span>{t('validRows')}</span></div><div><b>{number(preview.rejected)}</b><span>{t('invalidRows')}</span></div></div>
            {recordTable(true)}
            {preview.errors.length > 0 && <section className="import-issues" aria-label={c.corrections}><h3>{c.corrections}</h3><ul>{preview.errors.map((issue, index) => <li className="import-issue" key={`${issue.row}-${issue.field}-${index}`}><div><strong>{issue.row > 0 ? `${t('row')} ${number(issue.row)}` : c.batch} · {fieldLabel(issue.field)}</strong><p>{correction(issue.code)}</p></div>{rawValue(issue) !== null && <div className="import-issue-value"><span>{c.originalValue}</span><code dir="auto">{rawValue(issue) || c.missing}</code></div>}</li>)}</ul></section>}
          </>}
          {step === 3 && preview && <>
            {applied ? <div className="import-complete" role="status"><CheckCircle2 size={30} /><div className="import-counts"><div><b>{number(applied.received)}</b><span>{c.received}</span></div><div><b>{number(applied.changed)}</b><span>{c.changed}</span></div><div><b>{number(applied.skipped)}</b><span>{c.skipped}</span></div></div>{applied.skipped > 0 && <p>{c.skippedHint}</p>}</div> : <div className="import-check-summary valid"><FileCheck2 size={28} /><div><h3>{number(preview.accepted)} · {c.recordsReady}</h3><p>{t('privateOffersHint')}</p></div></div>}
            <div className="import-review-note"><LockKeyhole size={20} /><p>{c.applyNote}</p></div>
          </>}
          {step === 1 && <details className="import-technical" open={technicalOpen} onToggle={event => setTechnicalOpen(event.currentTarget.open)}><summary>{c.technical}</summary><p>{c.technicalHint}</p><div className="panel-heading"><label className="field-label" htmlFor="import-records">{t('sampleData')}</label><button type="button" className="text-button" disabled={Boolean(busy)} onClick={() => updateSource(JSON.stringify(connector.sampleRecords, null, 2))}>{t('restoreSample')}</button></div><textarea id="import-records" className="code-editor" spellCheck={false} dir="ltr" value={source} disabled={Boolean(busy)} onChange={event => updateSource(event.target.value)} /></details>}
          <div className="import-actions">
            {step === 1 && <button className="primary-button" disabled={Boolean(busy)} onClick={() => void validate()}>{busy === 'preview' ? <span className="spinner small" /> : <FileCheck2 size={18} />}{busy === 'preview' ? c.reviewing : c.validate}</button>}
            {step === 2 && <><button className="text-button" disabled={Boolean(busy)} onClick={edit}><BackIcon size={17} />{preview?.valid ? c.back : c.edit}</button>{preview?.valid && <button className="primary-button" disabled={Boolean(busy)} onClick={() => setStep(3)}>{c.continue}<ForwardIcon size={18} /></button>}</>}
            {step === 3 && !applied && <><button className="text-button" disabled={Boolean(busy)} onClick={() => setStep(2)}><BackIcon size={17} />{c.backReview}</button><button className="primary-button" disabled={Boolean(busy) || !preview?.valid} onClick={() => void apply()}>{busy === 'apply' ? <span className="spinner small" /> : <LockKeyhole size={18} />}{t(busy === 'apply' ? 'applying' : 'applyImport')}</button></>}
            {step === 3 && applied && <button className="primary-button" disabled={Boolean(busy)} onClick={() => { setStep(1); setPreview(null); setApplied(null); setSuccess(''); }}>{c.another}<ForwardIcon size={18} /></button>}
          </div>
        </div>
      </div>
      <div className="surface"><div className="panel-heading"><h3>{t('connection')}</h3><Link2 size={18} /></div><dl className="connection-facts"><div><dt>{t('status')}</dt><dd>{t('notConnected')}</dd></div><div><dt>{c.updateMode}</dt><dd>{c.manualMode}</dd></div><div><dt>{c.lastSuccess}</dt><dd>{connector.lastImportAt ? date(connector.lastImportAt) : t('never')}</dd></div><div><dt>{t('privateOffers')}</dt><dd>{number(connector.privateOfferCount)}</dd></div></dl><p className="muted">{c.noSync}</p></div>
      <div className="surface private-imports"><div className="panel-heading"><h3>{t('privateOffers')}</h3><span className="tag">{number(connector.privateOfferCount)}</span></div><p className="muted">{t('privateOffersHint')}</p>{!connector.privateOffers.length ? <p className="no-private">{t('noPrivateOffers')}</p> : <div className="private-offer-list">{connector.privateOffers.map(offer => <div key={offer.id}><Package size={22} /><div><b>{offer.name[locale] || offer.name.en}</b><small><bdi dir="ltr">{offer.partNumber}</bdi> · <bdi>{offer.brand}</bdi></small></div><span className="private-offer-stock">{t(offer.stockStatus)} · {offer.quantity === null ? '—' : number(offer.quantity)}</span><strong><bdi>{money(offer.price)}</bdi> {t('currency')}</strong></div>)}</div>}</div>
    </div>}
  </section>;
}
