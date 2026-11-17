"use client";
import RepeatPurchase,{type RepeatItem} from './RepeatPurchase';
import OrderIdentifier from './OrderIdentifier';
import {orderReference} from '@/lib/order-reference';
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { workshopCopy as copy, workshopError } from "@/lib/workshop-copy";
import { api, ApiError } from "./client-api";
export type WorkshopOrder = {
  id: string;
  status: string;
  version: number;
  buyerName: string;
  storeName: Record<Locale, string>;
  branch?: { name: string };
  context: Record<string, any>;
  createdAt: string;
  quote: { items: any[]; total: string };
  events: {
    id: string;
    action: string;
    actorName: string;
    data: Record<string, any>;
    createdAt: string;
  }[];
};
export function WorkshopMessages({
  locale,
  orderId,
  store = false,
}: {
  locale: Locale;
  orderId: string;
  store?: boolean;
}) {
  const c = (key: string) => copy(locale, key);
  const [messages, setMessages] = useState<any[]>([]),
    [draft, setDraft] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const readPosition=useRef('');
  const context = store ? "seller" : "buyer";
  async function load(signal?: AbortSignal) {
    try {
      const r = await api<{ messages: any[] }>(
        `workshop-messages/${orderId}?context=${context}&limit=100`,
        "GET",
        undefined,
        { signal },
      );
      if (!signal?.aborted) setMessages(r.messages);
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof ApiError ? e.code : "error");
    }
  }
  useEffect(() => {
    setMessages([]);
    readPosition.current='';
    setDraft("");
    setError("");
    key.current = crypto.randomUUID();
    const abort = new AbortController();
    void load(abort.signal);
    const timer=setInterval(()=>{if(document.visibilityState==='visible')void load(abort.signal);},15000);
    return () => {abort.abort();clearInterval(timer);};
  }, [orderId, context]);
  useEffect(()=>{
    const messageId=messages.at(-1)?.id;
    if(!messageId||readPosition.current===messageId||document.visibilityState==='hidden')return;
    const controller=new AbortController();
    void api(`workshop-messages/${orderId}/read`,'POST',{context,messageId},{signal:controller.signal}).then(()=>{if(!controller.signal.aborted)readPosition.current=messageId;}).catch(()=>{});
    return()=>controller.abort();
  },[messages,orderId,context]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`workshop-messages/${orderId}`, "POST", {
        context,
        text: draft,
        idempotencyKey: key.current,
      });
      setDraft("");
      key.current = crypto.randomUUID();
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="service-cabinet-panel">
      <h2>{c("messages")}</h2>
      {error && (
        <p role="alert" className="error-box">
          {workshopError(locale, error)}
        </p>
      )}
      <div className="service-cabinet-list">
        {messages.map((m) => (
          <article className="service-cabinet-row" key={m.id}>
            <small>
              {m.senderName} · {formatDate(m.createdAt, locale)}
            </small>
            <p dir="auto">{m.text}</p>
          </article>
        ))}
      </div>
      <form onSubmit={send}>
        <label className="service-cabinet-field">
          {c("message")}
          <textarea
            value={draft}
            maxLength={4000}
            required
            onChange={(e) => {
              setDraft(e.target.value);
              key.current = crypto.randomUUID();
            }}
            dir="auto"
          />
        </label>
        <div className="service-cabinet-actions">
          <button className="primary-button" disabled={busy || !draft.trim()}>
            {c("send")}
          </button>
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={() => void load()}
          >
            {c("retry")}
          </button>
        </div>
      </form>
    </section>
  );
}
export default function WorkshopTrade({
  locale,
  onRepeat,
  orders,
  store = false,
  onReload,
  onSelect,
  selectedId = null,
  messagesOnly = false,
}: {
  locale: Locale;
  onRepeat?:(item:RepeatItem)=>void;
  orders: WorkshopOrder[];
  store?: boolean;
  onReload: () => Promise<void>;
  onSelect?: (id: string | null) => void;
  selectedId?: string | null;
  messagesOnly?: boolean;
}) {
  const c = (key: string) => copy(locale, key);
  const [ownSelected, setOwnSelected] = useState<string | null>(null),
    [action, setAction] = useState(""),
    [lineId, setLineId] = useState(""),
    [quantity, setQuantity] = useState("1"),
    [note, setNote] = useState(""),
    [requestId, setRequestId] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const sending = useRef(false),
    key = useRef(crypto.randomUUID());
  const selected = orders.find((o) => o.id === (selectedId ?? ownSelected));
  const choose = (id: string | null) => {
    setOwnSelected(id);
    onSelect?.(id);
    setAction("");
    setError("");
  };
  const start = (value: string) => {
    setAction(value);
    setLineId(selected?.quote.items[0]?.lineId ?? "");
    setQuantity("1");
    setRequestId(
      selected?.events.find((e) => e.action === "return_request")?.id ?? "",
    );
    setNote("");
    key.current = crypto.randomUUID();
    setError("");
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const actual = ["acceptReturn", "declineReturn"].includes(action)
        ? "return_decision"
        : action;
      await api(`workshop-trade/${selected.id}/${actual}`, "POST", {
        expectedVersion: selected.version,
        idempotencyKey: key.current,
        lineId,
        quantity: Number(quantity),
        note,
        reason: note,
        requestId,
        ...(actual === "return_decision"
          ? { accepted: action === "acceptReturn" }
          : {}),
      });
      setAction("");
      await onReload();
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  if (!selected)
    return (
      <div className="service-cabinet-list">
        {orders.length ? (
          orders.map((o) => (
            <button
              className="service-cabinet-row"
              style={{ textAlign: "start" }}
              onClick={() => choose(o.id)}
              key={o.id}
            >
              <h3>{store ? o.buyerName : o.storeName[locale]}</h3>
              <p>
                {o.context?.description ?? c("none")} · {o.context?.visitReason}
              </p>
              <div className="service-cabinet-meta">
                <span>{c(o.status)}</span>
                <span><bdi>{formatMoney(o.quote.total, locale)} SAR</bdi></span>
                <span>{formatDate(o.createdAt, locale)}</span>
              </div>
            </button>
          ))
        ) : (
          <div className="service-cabinet-empty">{c("empty")}</div>
        )}
      </div>
    );
  const pendingReturn = selected.events.some(
    (e) => e.action === "return_request",
  );
  return (
    <>
      <button className="text-button" onClick={() => choose(null)}>
        {c("back")}
      </button>
      <section className="service-cabinet-panel">
        <h2>{store ? selected.buyerName : selected.storeName[locale]}</h2>
        <p>
          {c("buyer")}: {selected.buyerName}
        </p>
        <p>
          {selected.context?.description} · {selected.context?.visitReason}
        </p>
        <p className="service-cabinet-meta">
          {c(selected.status)} · <bdi>{orderReference(selected.id)}</bdi>
        </p>
        <OrderIdentifier id={selected.id} locale={locale}/>
        {!messagesOnly && (
          <>
            <div className="service-cabinet-list">
              {selected.quote.items.map((line) => (
                <article className="service-cabinet-row" key={line.lineId}>
                  <h3>
                    <bdi>
                      {line.brand} · {line.partNumber}
                    </bdi>
                  </h3>
                  <p>{line.name[locale]}</p>
                  <p>
                    {c("quantity")}: {line.quantity} · {c("price")}:{" "}
                    <bdi>{formatMoney(line.price, locale)} SAR</bdi>
                  </p>
                  <small>
                    {c("received")}:{" "}
                    {selected.events
                      .filter(
                        (e) =>
                          e.action === "receipt" &&
                          e.data.lineId === line.lineId,
                      )
                      .reduce((sum, e) => sum + e.data.quantity, 0)}
                  </small>
                </article>
              ))}
            </div>
            <p>
              <strong>
                {c("total")}: <bdi>{formatMoney(selected.quote.total, locale)} SAR</bdi>
              </strong>
            </p>
            <p className="service-cabinet-note">{c("moneyBasis")}</p>
            <div className="service-cabinet-actions">
              {!store && selected.status === "awaiting_customer" && (
                <button
                  className="primary-button"
                  onClick={() => start("accept")}
                >
                  {c("accept")}
                </button>
              )}
              {!store &&
                ["submitted", "awaiting_customer"].includes(
                  selected.status,
                ) && (
                  <button
                    className="secondary-button"
                    onClick={() => start("cancel")}
                  >
                    {c("cancel")}
                  </button>
                )}
              {selected.status === "confirmed" &&
                (store
                  ? pendingReturn
                    ? ["acceptReturn", "declineReturn", "refund_reported"]
                    : []
                  : [
                      "receipt",
                      "issue",
                      "return_request",
                      ...(pendingReturn ? ["return_handed"] : []),
                    ]
                ).map((a) => (
                  <button
                    className="secondary-button"
                    key={a}
                    onClick={() => start(a)}
                  >
                    {c(a)}
                  </button>
                ))}
            </div>
            {action && (
              <form onSubmit={submit} className="service-cabinet-panel">
                <h3>{c(action)}</h3>
                <div className="service-cabinet-fields">
                  {!["accept", "cancel"].includes(action) && (
                    <>
                      <label>
                        {c("lineId")}
                        <select
                          value={lineId}
                          onChange={(e) => setLineId(e.target.value)}
                        >
                          {selected.quote.items.map((i) => (
                            <option key={i.lineId} value={i.lineId}>
                              {i.partNumber}
                            </option>
                          ))}
                        </select>
                      </label>
                      {["receipt", "issue", "return_request"].includes(
                        action,
                      ) && (
                        <label>
                          {c("quantity")}
                          <input
                            type="number"
                            min="1"
                            max="999"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            required
                          />
                        </label>
                      )}
                      {[
                        "acceptReturn",
                        "declineReturn",
                        "return_handed",
                        "refund_reported",
                      ].includes(action) && (
                        <label>
                          {c("requestId")}
                          <select
                            value={requestId}
                            onChange={(e) => setRequestId(e.target.value)}
                          >
                            {selected.events
                              .filter(
                                (e) =>
                                  e.action === "return_request" &&
                                  e.data.lineId === lineId,
                              )
                              .map((e) => (
                                <option key={e.id} value={e.id}>
                                  {e.data.quantity} · {e.data.note}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  {action !== "accept" && (
                    <label className="wide">
                      {c("note")}
                      <textarea
                        required={!["receipt", "cancel"].includes(action)}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        maxLength={1000}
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
                    onClick={() => setAction("")}
                    disabled={busy}
                  >
                    {c("cancel")}
                  </button>
                </div>
              </form>
            )}
            <details>
              <summary>{c("history")}</summary>
              {selected.events.map((e) => (
                <article className="service-cabinet-row" key={e.id}>
                  <strong>{c(e.action)}</strong>
                  <p>
                    {e.data.quantity ?? ""} · {e.data.note}
                  </p>
                  <small>
                    {e.actorName} · {formatDate(e.createdAt, locale)}
                  </small>
                </article>
              ))}
            </details>
          </>
        )}
      </section>
      {!store&&!messagesOnly&&onRepeat&&<RepeatPurchase locale={locale} items={selected.quote.items} onRepeat={onRepeat}/>}
      <WorkshopMessages
        key={selected.id}
        locale={locale}
        orderId={selected.id}
        store={store}
      />
    </>
  );
}
