"use client";
import {navigationBadgeLabel} from '@/lib/navigation-badges';
import {hasOrderVin,purchaseCopy} from '@/lib/purchase-policy';
import {SavedStores,SaveStoreButton} from './SavedStores';
import {purchaseCopy as partPurchaseCopy} from '@/lib/purchase-copy';
import PublicStoreWorkspace from './PublicStoreWorkspace';
import type {RepeatItem} from './RepeatPurchase';
import {orderReference} from '@/lib/order-reference';
import {workshopFormErrors} from '@/lib/workshop-form';
import WorkspaceNavigation from './WorkspaceNavigation';
import WorkshopWorkspace from "./WorkshopWorkspace";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CalendarDays,
  UsersRound,
  Search,
  ShoppingBag,
  Handshake,
  MessageSquare,
  Settings2,
  Wrench,
  Plus,
  CarFront,
} from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { WorkspaceState } from "@/lib/workspace-types";
import type {
  WorkshopRecord,
  WorkshopKind,
  WorkshopState,
} from "@/lib/workshop-types";
import { workshopCopy as copy, workshopError } from "@/lib/workshop-copy";
import { formatDate, formatMoney } from "@/lib/format";
import { normalizeSearch } from "@/lib/i18n";
import { api, ApiError } from "./client-api";
import OrganizationWorkspace from "./OrganizationWorkspace";
import WorkshopTrade, { type WorkshopOrder } from "./WorkshopTrade";
import WorkshopPartners from "./WorkshopPartners";
import "./Workshop.css";

type Tab =
  | "today"
  | "repair"
  | "clients"
  | "search"
  | "purchases"
  | "partners"
  | "messages"
  | "settings";
type Edit = {
  kind: WorkshopKind;
  id?: string;
  version?: number;
  values: Record<string, any>;
  archived?: boolean;
};
const fields: Record<string, string[]> = {
  customer: ["name", "phone", "note"],
  vehicle: [
    "customerId",
    "description",
    "vin",
    "plate",
    "country",
    "make",
    "model",
    "year",
    "note",
  ],
  visit: [
    "vehicleId",
    "reason",
    "date",
    "mileage",
    "unit",
    "assigneeId",
    "status",
    "waiting",
    "dueDate",
    "note",
  ],
  service: [
    "vehicleId",
    "visitId",
    "date",
    "mileage",
    "unit",
    "work",
    "materials",
    "source",
    "status",
    "orderId",
    "note",
  ],
  need: ["vehicleId", "visitId", "description", "quantity", "status", "note"],
};
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const norm = (s: string) => normalizeSearch(s).replace(/[\s+()\-.]/g, "");

export default function WorkshopCabinet({
  locale,
  state,
  onChanged,
  onTeam,
  onPersonal,
  unreadMessages=0,
}: {
  locale: Locale;
  unreadMessages?:number;
  state: WorkspaceState;
  onChanged: () => Promise<void>;
  onTeam: () => void;
  onPersonal: () => void;
}) {
  const c = (key: string) => copy(locale, key),
    scope =
      state.account.id +
      ":" +
      state.active.key +
      ":" +
      state.active.selectedBranchId;
  const purchaseForm=useRef<HTMLFormElement>(null);
  const [storeBranch,setStoreBranch]=useState<string|null>(null);
  const [repeatOffer,setRepeatOffer]=useState<string|null>(null);
  const [fieldErrors,setFieldErrors]=useState<Record<string,'required'|'invalid'>>({});
  const focusInvalid=(name:string)=>requestAnimationFrame(()=>draftForm.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus());
  const [tab, setTab] = useState<Tab>("today"),
    [records, setRecords] = useState<WorkshopRecord[]>([]),
    [members, setMembers] = useState<{ id: string; name: string }[]>([]),
    [orders, setOrders] = useState<WorkshopOrder[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [vehicleTab, setVehicleTab] = useState("overview"),
    [query, setQuery] = useState(""),
    [archive, setArchive] = useState(false),
    [edit, setEdit] = useState<Edit | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [events, setEvents] = useState<any[] | null>(null),
    [vinOpen, setVinOpen] = useState(false),
    [photo, setPhoto] = useState<string | null>(null);
  const [partQuery, setPartQuery] = useState(""),
    [city, setCity] = useState(""),
    [offers, setOffers] = useState<any[]>([]),
    [searching, setSearching] = useState(false),
    [purchase, setPurchase] = useState<any>(null),
    [partQuantity, setPartQuantity] = useState("1"),
    [purchaseVehicle, setPurchaseVehicle] = useState(""),
    [purchaseVisit, setPurchaseVisit] = useState(""),
    [ack, setAck] = useState(false),
    [stockAck, setStockAck] = useState(false);
  const [restoredScope, setRestoredScope] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID()),
    sending = useRef(false),
    draftForm = useRef<HTMLFormElement>(null);
  const canCrm = state.active.permissions.includes("workshop.crm"),
    canPurchase = state.active.permissions.includes("workshop.purchase"),
    canPartner =
      state.active.permissions.includes("workshop.partnership") ||
      state.active.permissions.includes("workshop.finance");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const all: WorkshopRecord[] = [];
        let after: string | null = null;
        let people: { id: string; name: string }[] = [];
        if (canCrm || state.active.permissions.includes("workshop.work"))
          do {
            const r: WorkshopState = await api<WorkshopState>(
              `workshop${after ? "?after=" + encodeURIComponent(after) : ""}`,
              "GET",
              undefined,
              { signal },
            );
            all.push(...r.records);
            people = r.members;
            after = r.next;
          } while (after && !signal?.aborted);
        if (!signal?.aborted) {
          setRecords(all);
          setMembers(people);
        }
        if (canPurchase) {
          const collected: WorkshopOrder[] = [];
          let cursor: string | null = null;
          do {
            const r: { orders: WorkshopOrder[]; next: string | null } =
              await api(
                `workshop-trade${cursor ? "?after=" + encodeURIComponent(cursor) : ""}`,
                "GET",
                undefined,
                { signal },
              );
            collected.push(...r.orders);
            cursor = r.next;
          } while (cursor && !signal?.aborted);
          if (!signal?.aborted) setOrders(collected);
        }
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof ApiError ? e.code : "error");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [scope, canPurchase],
  );
  useEffect(() => {
    const a = new AbortController();
    void load(a.signal);
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("nurtech.workshop." + scope) ?? "null",
      );
      if (
        saved &&
        [
          "today",
          "clients",
          "repair",
          "search",
          "purchases",
          "partners",
          "messages",
          "settings",
        ].includes(saved.tab)
      ) {
        setTab(saved.tab);
        setSelected(saved.selected ?? null);
        setVehicleTab(saved.vehicleTab ?? "overview");
      }
    } catch {}
    setRestoredScope(scope);
    return () => a.abort();
  }, [load, scope]);
  useEffect(() => {
    if (restoredScope !== scope) return;
    try {
      sessionStorage.setItem(
        "nurtech.workshop." + scope,
        JSON.stringify({ tab, selected, vehicleTab }),
      );
    } catch {}
  }, [tab, selected, vehicleTab, scope, restoredScope]);
  const vehicle = records.find(
      (r) => r.kind === "vehicle" && r.id === selected,
    ),
    customer = vehicle && records.find((r) => r.id === vehicle.data.customerId),
    vehicles = records.filter(
      (r) => r.kind === "vehicle" && (archive || !r.archived),
    ),
    customers = records.filter(
      (r) => r.kind === "customer" && (archive || !r.archived),
    );
  const visits = records.filter(
      (r) => r.kind === "visit" && r.data.vehicleId === selected,
    ),
    serviceRecords = records.filter(
      (r) => r.kind === "service" && r.data.vehicleId === selected,
    ),
    needs = records.filter((r) => r.kind === "need" && !r.archived);
  const go = (next: Tab) => {
    setTab(next);
    setError("");
    setNotice("");
    setEdit(null);
    setEvents(null);
    setPhoto(null);
  };
  const openVehicle = (id: string) => {
    setSelected(id);
    setVehicleTab("overview");
    setTab("clients");
    setVinOpen(false);
    setPhoto(null);
    setEvents(null);
    setEdit(null);
  };
  function begin(
    kind: WorkshopKind,
    record?: WorkshopRecord,
    extra: Record<string, unknown> = {},
  ) {
    setFieldErrors({});
    key.current = crypto.randomUUID();
    setError("");
    setNotice("");
    setEvents(null);
    setEdit({
      kind,
      id: record?.id,
      version: record?.version,
      archived: record?.archived,
      values: {
        vehicleId: selected ?? "",
        customerId: customer?.id ?? customers[0]?.id ?? "",
        date: today(),
        unit: "km",
        status:
          kind === "visit"
            ? "open"
            : kind === "service"
              ? "performed"
              : "needed",
        source: "manual",
        quantity: 1,
        assigneeId: state.account.id,
        ...record?.data,
        ...extra,
      },
    });
    requestAnimationFrame(() =>
      draftForm.current?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit || sending.current) return;
    const issues=workshopFormErrors(edit.kind,edit.values,!!edit.id);setFieldErrors(issues);
    if(Object.keys(issues).length){setError("WORKSHOP_INVALID");focusInvalid(Object.keys(issues)[0]);return;}
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const data: Record<string, unknown> = {};
      for (const f of fields[edit.kind]) {
        let value = edit.values[f] ?? "";
        if (["year", "mileage"].includes(f))
          value = value === "" ? null : Number(normalizeSearch(String(value)));
        if (f === "quantity") value = Number(normalizeSearch(String(value)));
        data[f] = value;
      }
      const r = await api<{ record: WorkshopRecord }>(
        edit.id ? `workshop/records/${edit.id}` : "workshop/records",
        edit.id ? "PATCH" : "POST",
        edit.id
          ? {
              data,
              expectedVersion: edit.version,
              reason: edit.values.correction,
              duplicateReason: edit.values.duplicateReason,
              idempotencyKey: key.current,
            }
          : {
              kind: edit.kind,
              data,
              duplicateReason: edit.values.duplicateReason,
              idempotencyKey: key.current,
            },
      );
      setEdit(null);
      setNotice("saved");
      await load();
      if (r.record.kind === "vehicle") openVehicle(r.record.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
      const field=e instanceof ApiError?({WORKSHOP_PHONE:'phone',INVALID_VIN:'vin',WORKSHOP_ASSIGNEE:'assigneeId'} as Record<string,string>)[e.code]:undefined;
      if(field){setFieldErrors({[field]:'invalid'});focusInvalid(field);}
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function archiveRecord(r: WorkshopRecord) {
    begin(r.kind, r);
    setEdit({
      kind: r.kind,
      id: r.id,
      version: r.version,
      archived: r.archived,
      values: { ...r.data, archiveOnly: true, correction: "" },
    });
  }
  async function saveArchive(e: FormEvent) {
    e.preventDefault();
    if (!edit || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await api(`workshop/records/${edit.id}`, "PATCH", {
        expectedVersion: edit.version,
        archived: !edit.archived,
        reason: edit.values.correction,
        idempotencyKey: key.current,
      });
      setEdit(null);
      setNotice("saved");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function history(r: WorkshopRecord) {
    setError("");
    try {
      const data: any = await api(`workshop/records/${r.id}`);
      setEvents(data.events);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    }
  }
  async function attach(file: File) {
    if (!vehicle || busy) return;
    setBusy(true);
    setError("");
    try {
      if (
        file.size > 140000 ||
        !["image/jpeg", "image/png"].includes(file.type)
      )
        throw new ApiError("WORKSHOP_FILE");
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await api("workshop/records", "POST", {
        kind: "file",
        data: {
          vehicleId: vehicle.id,
          name: file.name,
          mime: file.type,
          content,
        },
        idempotencyKey: crypto.randomUUID(),
      });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      setBusy(false);
    }
  }
  async function openPhoto(r: WorkshopRecord) {
    try {
      const data: any = await api(`workshop/records/${r.id}`);
      setPhoto(`data:${data.file.mime};base64,${data.file.content}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    }
  }
  useEffect(() => {
    if (tab !== "search") return;
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      api<any>(
        "fitment/search",
        "POST",
        {
          query: partQuery,
          city: city || null,
          requestedQuantity: Number(normalizeSearch(partQuantity)) || 1,
        },
        { signal: controller.signal },
      )
        .then((r) => {
          if (!controller.signal.aborted)
            setOffers([...r.offers, ...(r.unknownOffers ?? [])]);
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(e instanceof ApiError ? e.code : "error");
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [tab, partQuery, city, partQuantity]);
  function findParts() {
    setPurchaseVehicle(vehicle?.id ?? "");
    setPurchaseVisit("");
    setPurchase(null);
    go("search");
  }
  useEffect(()=>{if(purchase){purchaseForm.current?.focus({preventScroll:true});purchaseForm.current?.scrollIntoView({block:"start"});}},[purchase]);
  function repeatItem(item:RepeatItem){setStoreBranch(item.branchId??null);setRepeatOffer(item.offerId);setPartQuery(item.partNumber);setPartQuantity(String(item.quantity*(item.salePackQuantity??1)));setPurchase(null);go("search");}
  function chooseStorePart(o:any){if(!o.price||o.stockStatus==="out_of_stock"){setError("OFFER_UNAVAILABLE");return;}setError("");if(!hasOrderVin(vehicles.find(r=>r.id===purchaseVehicle)?.data.vin)){setError("ORDER_VIN_REQUIRED");return;}setPurchase({...o,quantity:o.purchaseTerms.salePacks,vehicleId:purchaseVehicle,visitId:purchaseVisit});setAck(false);setStockAck(false);key.current=crypto.randomUUID();}
  async function order(e: FormEvent) {
    e.preventDefault();
    if (!purchase || sending.current) return;
    if(!hasOrderVin(records.find(r=>r.id===purchase.vehicleId)?.data.vin)){setError("ORDER_VIN_REQUIRED");return;}
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await api("workshop-trade", "POST", {
        offerId: purchase.id,
        quantity: purchase.quantity,
        reviewedPrice: purchase.price,
        availabilityAcknowledged: stockAck,
        fitmentAcknowledged: ack,
        vehicleId: purchase.vehicleId || null,
        visitId: purchase.visitId || null,
        idempotencyKey: key.current,
      });
      setPurchase(null);
      await load();
      go("purchases");
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const nav: [Tab, typeof Wrench][] = [
    ["today", CalendarDays],
    ["clients", UsersRound],
    ["repair", Wrench],
    ["purchases", ShoppingBag],
    ["search", Search],
    ["partners", Handshake],
    ["messages", MessageSquare],
    ["settings", Settings2],
  ];
  const visibleVehicles = vehicles.filter((r) => {
    if (!query) return true;
    const owner = customers.find((c) => c.id === r.data.customerId);
    return (
      norm(JSON.stringify([r.data, owner?.data])).includes(norm(query)) ||
      owner?.data.phoneKey?.endsWith(norm(query).replace(/^0/, ""))
    );
  });
  const recordTitle = (r: WorkshopRecord) =>
    r.data.work ?? r.data.reason ?? r.data.description ?? r.data.name;
  const recordCard = (r: WorkshopRecord) => (
    <article className="service-cabinet-row" key={r.id}>
      <h3 dir="auto">{recordTitle(r)}</h3>
      <p>
        {r.data.date} {r.data.mileage === null ? c("unknown") : r.data.mileage}{" "}
        {r.data.mileage != null ? r.data.unit : ""}
      </p>
      {r.data.status && (
        <p>
          {c(r.data.status)} · {r.data.waiting}
        </p>
      )}
      {r.data.materials && <p dir="auto">{r.data.materials}</p>}
      {r.data.source && <small>{c(r.data.source)}</small>}
      <p dir="auto">{r.data.note}</p>
      <small>{formatDate(r.updatedAt, locale)}</small>
      <div className="service-cabinet-actions">
        {(canCrm || r.kind === "service") && (
          <button className="text-button" onClick={() => begin(r.kind, r)}>
            {c("edit")}
          </button>
        )}
        <button className="text-button" onClick={() => void history(r)}>
          {c("history")}
        </button>
      </div>
    </article>
  );
  function selectOptions(f: string): [string, string][] | null {
    if (f === "customerId")
      return customers
        .filter((r) => !r.archived)
        .map((r) => [r.id, r.data.name]);
    if (f === "vehicleId")
      return vehicles
        .filter((r) => !r.archived)
        .map((r) => [r.id, r.data.description]);
    if (f === "visitId")
      return [
        ["", c("none")],
        ...records
          .filter(
            (r) =>
              r.kind === "visit" && r.data.vehicleId === edit?.values.vehicleId,
          )
          .map((r) => [r.id, r.data.reason] as [string, string]),
      ];
    if (f === "assigneeId") return members.map((r) => [r.id, r.name]);
    if (f === "orderId")
      return [
        ["", c("none")],
        ...orders
          .filter((o) => o.context?.vehicleId === edit?.values.vehicleId)
          .map((o) => [o.id, orderReference(o.id)] as [string, string]),
      ];
    if (f === "unit")
      return [
        ["km", "km"],
        ["mi", "mi"],
      ];
    if (f === "source")
      return ["manual", "customer", "external", "nurtech"].map((x) => [
        x,
        c(x),
      ]);
    if (f === "status")
      return (
        edit?.kind === "visit"
          ? ["open", "in_progress", "completed", "cancelled"]
          : edit?.kind === "service"
            ? ["performed", "recommended", "cancelled"]
            : ["needed", "ordered", "received", "cancelled"]
      ).map((x) => [x, c(x)]);
    return null;
  }
  return (
    <div className="content-width service-cabinet-shell">
      <WorkspaceNavigation locale={locale} label={c("title")} busy={busy} items={nav.filter(([id])=>!["purchases","messages"].includes(id)||canPurchase).filter(([id])=>id!=="partners"||canPartner).map(([id,icon])=>({id,label:id==="purchases"?purchaseCopy(locale).history:c(id),icon,active:tab===id,count:id==='messages'?unreadMessages:0,countLabel:navigationBadgeLabel(locale,'messages',unreadMessages),onClick:()=>go(id)}))}/>
      <div className="service-cabinet-main">
        <div className="service-cabinet-heading">
          <div>
            <span className="workspace-kicker">
              <Wrench size={16} /> {c("title")}
            </span>
            <h1>{tab === "today" ? state.active.name : c(tab)}</h1>
          </div>
          <button
            className="text-button"
            disabled={loading || busy}
            onClick={() => void load()}
          >
            {c("retry")}
          </button>
        </div>
        {error && (
          <p role="alert" className="error-box service-cabinet-error">
            {workshopError(locale, error)}
          </p>
        )}
        {notice && (
          <p role="status" className="service-cabinet-success">
            {c(notice)}
          </p>
        )}
        {loading && !records.length && <p role="status">{c("loading")}</p>}
        {tab === "today" && (
          <>
            <label className="service-cabinet-field">
              {c("crmSearch")}
              <input
                className="service-cabinet-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setSelected(null);
                    setTab("clients");
                  }
                }}
              />
            </label>
            <div className="service-cabinet-actions">
              <button
                className="primary-button"
                onClick={() => {
                  setSelected(null);
                  setTab("clients");
                }}
              >
                {c("clients")}
              </button>
              <button className="secondary-button" onClick={findParts}>
                {c("search")}
              </button>
              {canCrm && (
                <button
                  className="secondary-button"
                  onClick={() => begin("customer")}
                >
                  {c("addCustomer")}
                </button>
              )}
            </div>
            <div className="service-cabinet-stats">
              {[
                [
                  "requiredParts",
                  needs.filter((r) => r.data.status === "needed").length,
                ],
                [
                  "answers",
                  orders.filter((o) => o.status === "awaiting_customer").length,
                ],
                [
                  "waitingDelivery",
                  orders.filter(
                    (o) =>
                      o.status === "confirmed" &&
                      o.quote.items.some(
                        (l) =>
                          o.events
                            .filter(
                              (e) =>
                                e.action === "receipt" &&
                                e.data.lineId === l.lineId,
                            )
                            .reduce((s, e) => s + e.data.quantity, 0) <
                          l.quantity,
                      ),
                  ).length,
                ],
                [
                  "problems",
                  orders.filter((o) =>
                    o.events.some((e) => e.action === "issue"),
                  ).length,
                ],
              ].map(([label, count]) => (
                <button
                  key={label}
                  onClick={() =>
                    go(label === "requiredParts" ? "clients" : "purchases")
                  }
                >
                  <strong>{count}</strong>
                  {c(String(label))}
                </button>
              ))}
            </div>
            {canCrm && (
              <details className="service-cabinet-panel">
                <summary>{c("appointments")}</summary>
                <WorkshopWorkspace
                  locale={locale}
                  branchSelected={!!state.active.selectedBranchId}
                  onSearch={(query) => {
                    setPartQuery(query);
                    findParts();
                  }}
                />
              </details>
            )}
            <h2>{c("visits")}</h2>
            <div className="service-cabinet-list">
              {records
                .filter(
                  (r) =>
                    r.kind === "visit" &&
                    !r.archived &&
                    !["completed", "cancelled"].includes(r.data.status),
                )
                .map((r) => (
                  <button
                    className="service-cabinet-row"
                    style={{ textAlign: "start" }}
                    key={r.id}
                    onClick={() => openVehicle(r.data.vehicleId)}
                  >
                    <h3>
                      {
                        records.find((v) => v.id === r.data.vehicleId)?.data
                          .description
                      }
                    </h3>
                    <p>
                      {r.data.reason} · {c(r.data.status)}
                    </p>
                    <small>
                      {members.find((m) => m.id === r.data.assigneeId)?.name ??
                        state.account.name}{" "}
                      · {r.data.dueDate ?? r.data.date} · {r.data.waiting}
                    </small>
                  </button>
                ))}
            </div>
            {!records.length && !loading && (
              <p className="service-cabinet-empty">{c("start")}</p>
            )}
          </>
        )}
        {tab === 'repair'&&<div className="service-cabinet-list">{records.filter(record=>record.kind==='visit'&&!record.archived&&['open','in_progress'].includes(record.data.status)).map(visit=>{const car=vehicles.find(item=>item.id===visit.data.vehicleId);return <button className="service-cabinet-row" key={visit.id} onClick={()=>{openVehicle(visit.data.vehicleId);}}><h3>{car?.data.description??c('none')}</h3><p>{visit.data.reason}</p><small>{c(visit.data.status)} · {visit.data.date}</small></button>;})}{!records.some(record=>record.kind==='visit'&&!record.archived&&['open','in_progress'].includes(record.data.status))&&<p className="service-cabinet-empty">{c('empty')}</p>}</div>}
        {tab === "clients" && !vehicle && (
          <>
            <label className="service-cabinet-field">
              {c("crmSearch")}
              <input value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="service-cabinet-actions">
              {canCrm && (
                <>
                  <button
                    className="primary-button"
                    onClick={() => begin("customer")}
                  >
                    <Plus size={16} />
                    {c("addCustomer")}
                  </button>
                  <button
                    className="secondary-button"
                    disabled={!customers.length}
                    onClick={() => begin("vehicle")}
                  >
                    {c("addVehicle")}
                  </button>
                </>
              )}
              <label className="service-cabinet-check">
                <input
                  type="checkbox"
                  checked={archive}
                  onChange={(e) => setArchive(e.target.checked)}
                />
                {c("showArchive")}
              </label>
            </div>
            <div className="service-cabinet-grid">
              {visibleVehicles.map((r) => (
                <button
                  className="service-cabinet-row"
                  style={{ textAlign: "start" }}
                  key={r.id}
                  onClick={() => openVehicle(r.id)}
                >
                  <CarFront size={22} />
                  <h3 dir="auto">{r.data.description}</h3>
                  <p>
                    <bdi>{r.data.plate || c("unknown")}</bdi> ·{" "}
                    {r.data.vin ? "•••• " + r.data.vin.slice(-4) : c("unknown")}
                  </p>
                  <small>
                    {
                      customers.find((c) => c.id === r.data.customerId)?.data
                        .name
                    }{" "}
                    {r.archived ? c("archived") : ""}
                  </small>
                </button>
              ))}
            </div>
            <h2>{c("customer")}</h2>
            <div className="service-cabinet-list">
              {customers
                .filter(
                  (r) =>
                    !query ||
                    norm(JSON.stringify(r.data)).includes(norm(query)) ||
                    r.data.phoneKey?.endsWith(norm(query).replace(/^0/, "")),
                )
                .map((r) => (
                  <article className="service-cabinet-row" key={r.id}>
                    <h3 dir="auto">{r.data.name}</h3>
                    <bdi>{r.data.phone}</bdi>
                    <p>{r.data.note}</p>
                    <div className="service-cabinet-actions">
                      <button
                        className="text-button"
                        onClick={() =>
                          begin("vehicle", undefined, { customerId: r.id })
                        }
                      >
                        {c("addVehicle")}
                      </button>
                      <button
                        className="text-button"
                        onClick={() => begin("customer", r)}
                      >
                        {c("edit")}
                      </button>
                      <button
                        className="text-button"
                        onClick={() => void history(r)}
                      >
                        {c("history")}
                      </button>
                    </div>
                  </article>
                ))}
            </div>
            {!customers.length && !vehicles.length && !loading && (
              <p className="service-cabinet-empty">{c("start")}</p>
            )}
          </>
        )}
        {tab === "clients" && vehicle && (
          <>
            <button
              className="text-button"
              onClick={() => {
                setSelected(null);
                setEdit(null);
              }}
            >
              {c("back")}
            </button>
            <section className="service-cabinet-panel">
              <h2 dir="auto">
                {vehicle.data.description}{" "}
                {vehicle.archived && <small>{c("archived")}</small>}
              </h2>
              <p>
                {vehicle.data.make} {vehicle.data.model} {vehicle.data.year} ·{" "}
                <bdi>{vehicle.data.plate}</bdi> · {vehicle.data.country}
              </p>
              <p>
                {customer?.data.name} · <bdi>{customer?.data.phone}</bdi>
              </p>
              {vehicle.data.vin && (
                <div className="service-cabinet-actions">
                  <bdi>
                    {vinOpen
                      ? vehicle.data.vin
                      : "•••• " + vehicle.data.vin.slice(-4)}
                  </bdi>
                  <button
                    className="text-button"
                    onClick={() => setVinOpen((v) => !v)}
                  >
                    {c(vinOpen ? "hideVin" : "showVin")}
                  </button>
                  {vinOpen && (
                    <button
                      className="text-button"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(vehicle.data.vin)
                          .catch(() => setError("error"))
                      }
                    >
                      {c("copyVin")}
                    </button>
                  )}
                </div>
              )}
              <div className="service-cabinet-actions">
                {canCrm && !vehicle.archived && (
                  <button
                    className="primary-button"
                    onClick={() => begin("visit")}
                  >
                    {c("addVisit")}
                  </button>
                )}
                {!vehicle.archived && (
                  <button
                    className="secondary-button"
                    onClick={() => begin("service")}
                  >
                    {c("addService")}
                  </button>
                )}
                {canPurchase && (
                  <button className="secondary-button" onClick={findParts}>
                    {c("search")}
                  </button>
                )}
                {canCrm && (
                  <>
                    <button
                      className="text-button"
                      onClick={() => begin("vehicle", vehicle)}
                    >
                      {c("edit")}
                    </button>
                    <button
                      className="text-button"
                      onClick={() => void archiveRecord(vehicle)}
                    >
                      {c(vehicle.archived ? "restore" : "archive")}
                    </button>
                  </>
                )}
              </div>
            </section>
            <div className="service-cabinet-tabs">
              {["overview", "services", "purchases", "notes"]
                .filter((x) => x !== "purchases" || canPurchase)
                .map((x) => (
                  <button
                    key={x}
                    aria-pressed={vehicleTab === x}
                    onClick={() => {
                      setVehicleTab(x);
                      setEvents(null);
                    }}
                  >
                    {c(x)}
                  </button>
                ))}
            </div>
            {vehicleTab === "overview" && (
              <>
                <h2>{c("visits")}</h2>
                <div className="service-cabinet-list">
                  {visits.map(recordCard)}
                </div>
                <h2>{c("requiredParts")}</h2>
                {canCrm && !vehicle.archived && (
                  <button
                    className="secondary-button"
                    onClick={() => begin("need")}
                  >
                    {c("addNeed")}
                  </button>
                )}
                <div className="service-cabinet-list">
                  {needs
                    .filter((r) => r.data.vehicleId === vehicle.id)
                    .map(recordCard)}
                </div>
              </>
            )}
            {vehicleTab === "services" && (
              <div className="service-cabinet-list">
                {serviceRecords.length ? (
                  serviceRecords
                    .sort((a, b) =>
                      String(b.data.date).localeCompare(a.data.date),
                    )
                    .map(recordCard)
                ) : (
                  <p className="service-cabinet-empty">{c("empty")}</p>
                )}
              </div>
            )}
            {vehicleTab === "purchases" && (
              <WorkshopTrade onRepeat={repeatItem}
                locale={locale}
                orders={orders.filter(
                  (o) => o.context?.vehicleId === vehicle.id,
                )}
                onReload={() => load()}
              />
            )}
            {vehicleTab === "notes" && (
              <section className="service-cabinet-panel">
                <p dir="auto">{vehicle.data.note || c("empty")}</p>
                <label className="service-cabinet-field">
                  {c("upload")}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    disabled={busy || vehicle.archived}
                    onChange={(e) => {
                      if (e.target.files?.[0]) void attach(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="service-cabinet-actions">
                  {records
                    .filter(
                      (r) =>
                        r.kind === "file" && r.data.vehicleId === vehicle.id,
                    )
                    .map((r) => (
                      <button
                        className="secondary-button"
                        key={r.id}
                        onClick={() => void openPhoto(r)}
                      >
                        {r.data.name}
                      </button>
                    ))}
                </div>
                {photo && (
                  <img
                    src={photo}
                    alt={c("file")}
                    className="service-cabinet-photo"
                  />
                )}
                <button
                  className="text-button"
                  onClick={() => void history(vehicle)}
                >
                  {c("history")}
                </button>
              </section>
            )}
          </>
        )}
        {tab === "search" && (
          <>
            {canPurchase&&<SavedStores key={state.active.key} locale={locale} onOpen={id=>{setStoreBranch(id);setRepeatOffer(null);}}/>}
            <section className="service-cabinet-panel">
              <div className="service-cabinet-fields">
                <label className="wide">
                  {c("query")}
                  <input
                    value={partQuery}
                    onChange={(e) => setPartQuery(e.target.value)}
                  />
                </label>
                <label>
                  {c("city")}
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  >
                    <option value="">{c("allCities")}</option>
                    {["Riyadh", "Jeddah", "Dammam"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {partPurchaseCopy(locale).quantity}
                  <input
                    value={partQuantity}
                    inputMode="numeric"
                    onChange={(e) => setPartQuantity(e.target.value)}
                  />
                </label>
                <label>
                  {c("vehicle")}
                  <select
                    value={purchaseVehicle}
                    onChange={(e) => {
                      setPurchaseVehicle(e.target.value);
                      if(error==="ORDER_VIN_REQUIRED")setError("");
                      setPurchaseVisit("");
                    }}
                  >
                    <option value="">{c("none")}</option>
                    {vehicles
                      .filter((r) => !r.archived)
                      .map((r) => (
                        <option value={r.id} key={r.id}>
                          {r.data.description}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {c("visit")}
                  <select
                    value={purchaseVisit}
                    onChange={(e) => setPurchaseVisit(e.target.value)}
                  >
                    <option value="">{c("none")}</option>
                    {records
                      .filter(
                        (r) =>
                          r.kind === "visit" &&
                          r.data.vehicleId === purchaseVehicle &&
                          !["completed", "cancelled"].includes(r.data.status),
                      )
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.data.reason}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              {!hasOrderVin(vehicles.find(r=>r.id===purchaseVehicle)?.data.vin)&&<p className="service-cabinet-note">{purchaseCopy(locale).vin}</p>}
              {purchaseVehicle && (
                <p className="service-cabinet-note">{c("fitment")}</p>
              )}
            </section>
            {searching && <p role="status">{c("loading")}</p>}
            <div className="service-cabinet-list">
              {storeBranch&&<PublicStoreWorkspace canSave locale={locale} branchId={storeBranch} offerId={repeatOffer} requestedQuantity={Number(normalizeSearch(partQuantity))||1} onBranch={setStoreBranch} onBack={()=>{setStoreBranch(null);setRepeatOffer(null);}} onChoose={canPurchase?chooseStorePart:undefined}/>}
              {!storeBranch&&offers.map((o) => (
                <article className="service-cabinet-row" key={o.id}>
                  <h3>{o.name[locale]}</h3>
                  <bdi>
                    {o.brand} · {o.partNumber}
                  </bdi>
                  <p>
                    {o.storeName[locale]} · {o.city} · {o.branch?.name}
                  </p>
                  <p>
                    {c("price")}:{" "}
                    {o.price ? <bdi>{formatMoney(o.price, locale)} SAR</bdi> : c("unknown")} ·{" "}
                    {c("packContents")}: {o.salePackQuantity ?? 1} ·{" "}
                    {c("minimumPacks")}: {o.minimumSalePacks ?? 1}
                  </p>
                  <small>
                    {o.checkedAt
                      ? formatDate(o.checkedAt, locale)
                      : c("unknown")}
                  </small>
                  {canPurchase&&o.branchId&&<SaveStoreButton locale={locale} branchId={o.branchId}/>}
                  {canPurchase && (
                    <div className="service-cabinet-actions">
                      <button
                        disabled={!o.price || o.stockStatus === "out_of_stock"}
                        className="secondary-button"
                        onClick={() => {
                          if(!hasOrderVin(vehicles.find(r=>r.id===purchaseVehicle)?.data.vin)){setError("ORDER_VIN_REQUIRED");return;}
                          setPurchase({
                            ...o,
                            quantity: o.purchaseTerms?.salePacks ?? Number(normalizeSearch(partQuantity)),
                            vehicleId: purchaseVehicle,
                            visitId: purchaseVisit,
                          });
                          setAck(false);
                          setStockAck(false);
                          key.current = crypto.randomUUID();
                        }}
                      >
                        {c("selectOffer")}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
            {purchase && (
              <form ref={purchaseForm} tabIndex={-1} style={{scrollMarginBlockStart:110}} className="service-cabinet-panel" onSubmit={order}>
                <h2>{c("submitOrder")}</h2>
                <p>
                  {c("buyer")}: {state.active.name}
                </p>
                <p>
                  {purchase.name[locale]} ·{" "}
                  <bdi>{formatMoney(purchase.price, locale)} SAR</bdi> × {purchase.quantity}
                </p>
                <p>
                  {records.find((r) => r.id === purchase.vehicleId)?.data
                    .description ?? c("none")}{" "}
                  ·{" "}
                  {records.find((r) => r.id === purchase.visitId)?.data.reason}
                </p>
                {purchase.vehicleId && (
                  <label className="service-cabinet-check">
                    <input
                      type="checkbox"
                      required
                      checked={ack}
                      onChange={(e) => setAck(e.target.checked)}
                    />
                    {c("ackFitment")}
                  </label>
                )}
                {["unknown", "preorder"].includes(purchase.stockStatus) && (
                  <label className="service-cabinet-check">
                    <input
                      type="checkbox"
                      required
                      checked={stockAck}
                      onChange={(e) => setStockAck(e.target.checked)}
                    />
                    {c("availability")}
                  </label>
                )}
                <div className="service-cabinet-actions">
                  <button className="primary-button" disabled={busy}>
                    {c("submitOrder")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPurchase(null)}
                  >
                    {c("cancel")}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        {["purchases", "messages"].includes(tab) && canPurchase && (
          <WorkshopTrade onRepeat={repeatItem}
            key={tab}
            locale={locale}
            orders={orders}
            onReload={() => load()}
            messagesOnly={tab === "messages"}
          />
        )}
        {tab === "partners" && canPartner && (
          <WorkshopPartners showTitle={false}
            locale={locale}
            orders={orders}
            permissions={state.active.permissions}
          />
        )}
        {tab === "settings" && (
          <>
            <div className="service-cabinet-actions">
              <button className="primary-button" onClick={onTeam}>
                {c("team")}
              </button>
            </div>
            <OrganizationWorkspace
              locale={locale}
              organizationId={state.active.organizationId!}
              onChanged={onChanged}
              onBrowseParts={() => go("search")}
              onBackToPersonal={onPersonal}
            />
          </>
        )}
        {edit && (
          <form
            ref={draftForm}
            noValidate={!edit.values.archiveOnly}
            onSubmit={edit.values.archiveOnly ? saveArchive : save}
            className="service-cabinet-panel"
            aria-busy={busy}
          >
            <h2>
              {c(
                edit.values.archiveOnly
                  ? edit.archived
                    ? "restore"
                    : "archive"
                  : edit.id
                    ? "edit"
                    : edit.kind,
              )}
            </h2>
            <div className="service-cabinet-fields">
              {!edit.values.archiveOnly &&
                fields[edit.kind].map((f) => {
                  const options = selectOptions(f),
                    textarea = [
                      "note",
                      "work",
                      "materials",
                      "waiting",
                    ].includes(f);
                  const attributes={name:f,'aria-invalid':!!fieldErrors[f],'aria-describedby':fieldErrors[f]?`workshop-field-${f}-error`:undefined};
                  return (
                    <label key={f} className={textarea ? "wide" : ""}>
                      {c(f)}
                      {options ? (
                        <select {...attributes}
                          value={edit.values[f] ?? ""}
                          onChange={(e) =>
                            setEdit({
                              ...edit,
                              values: { ...edit.values, [f]: e.target.value },
                            })
                          }
                        >
                          {![
                            "unit",
                            "source",
                            "status",
                            "visitId",
                            "orderId",
                          ].includes(f) && (
                            <option value="">{c("none")}</option>
                          )}
                          {options.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      ) : textarea ? (
                        <textarea {...attributes}
                          value={edit.values[f] ?? ""}
                          maxLength={f === "note" ? 4000 : f === "work" ? 1000 : 2000}
                          dir="auto"
                          onChange={(e) =>
                            setEdit({
                              ...edit,
                              values: { ...edit.values, [f]: e.target.value },
                            })
                          }
                        />
                      ) : (
                        <input {...attributes}
                          value={edit.values[f] ?? ""}
                          type={
                            ["date", "dueDate"].includes(f)
                              ? "date"
                              : f === "phone"
                                ? "tel"
                                : "text"
                          }
                          inputMode={
                            ["mileage", "year", "quantity"].includes(f)
                              ? "numeric"
                              : undefined
                          }
                          required={[
                            "name",
                            "description",
                            "reason",
                            "date",
                          ].includes(f)}
                          maxLength={["vin", "plate"].includes(f) ? 40 : 500}
                          dir={
                            ["vin", "phone", "plate"].includes(f)
                              ? "ltr"
                              : "auto"
                          }
                          onChange={(e) =>
                            setEdit({
                              ...edit,
                              values: { ...edit.values, [f]: e.target.value },
                            })
                          }
                        />
                      )}
                    {fieldErrors[f]&&<small className="branch-field-error" id={`workshop-field-${f}-error`}>{c(f)}: {c("field_"+fieldErrors[f])}</small>}
                    </label>
                  );
                })}
              {edit.id && (
                <label className="wide">
                  {c("correction")}
                  <textarea
                    name="correction" aria-invalid={!!fieldErrors.correction} aria-describedby={fieldErrors.correction?"workshop-correction-error":undefined}
                    value={edit.values.correction ?? ""}
                    required
                    maxLength={500}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        values: { ...edit.values, correction: e.target.value },
                      })
                    }
                  />
                </label>
              )}
              {fieldErrors.correction&&<p id="workshop-correction-error" className="branch-field-error">{c("correction")}: {c("field_"+fieldErrors.correction)}</p>}
              {!edit.values.archiveOnly &&
                ["customer", "vehicle"].includes(edit.kind) && (
                  <label className="wide">
                    {c("duplicateReason")}
                    <input
                      value={edit.values.duplicateReason ?? ""}
                      maxLength={500}
                      onChange={(e) =>
                        setEdit({
                          ...edit,
                          values: {
                            ...edit.values,
                            duplicateReason: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                )}
            </div>
            {error && (
              <p role="alert" className="error-box">
                {workshopError(locale, error)}
              </p>
            )}
            <div className="service-cabinet-actions">
              <button className="primary-button" disabled={busy}>
                {c("save")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEdit(null)}
              >
                {c("cancel")}
              </button>
            </div>
          </form>
        )}
        {events && (
          <section className="service-cabinet-panel">
            <h2>{c("history")}</h2>
            <button className="text-button" onClick={() => setEvents(null)}>
              {c("back")}
            </button>
            {events.map((e) => (
              <article className="service-cabinet-row" key={e.id}>
                <p>
                  {e.actorName} · {formatDate(e.createdAt, locale)}
                </p>
                <p>{e.reason}</p>
                {e.previous && (
                  <details>
                    <summary>{c("history")}</summary>
                    <dl>
                      {Object.entries(e.previous)
                        .filter(
                          ([k, v]) =>
                            k !== "phoneKey" && v !== null && v !== "",
                        )
                        .map(([k, v]) => (
                          <div key={k}>
                            <dt>{c(k)}</dt>
                            <dd dir="auto">{String(v)}</dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
