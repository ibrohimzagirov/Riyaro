"use client";
import {orderReference} from '@/lib/order-reference';
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { workshopCopy as copy, workshopError } from "@/lib/workshop-copy";
import type { WorkshopOrder } from "./WorkshopTrade";
import { api, ApiError } from "./client-api";
export default function WorkshopPartners({
  locale,
  showTitle=true,
  store = false,
  orders = [],
  permissions = [],
}: {
  locale: Locale;
  showTitle?:boolean;
  store?: boolean;
  orders?: WorkshopOrder[];
  permissions?: string[];
}) {
  const c = (key: string) => copy(locale, key);
  const [partners, setPartners] = useState<any[]>([]),
    [selected, setSelected] = useState<any>(null),
    [directory, setDirectory] = useState<any>(null),
    [form, setForm] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [values, setValues] = useState<Record<string, string>>({
      rate: "",
      start: new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Riyadh",
      }),
      end: "",
      reviewDays: "",
      schedule: "",
      note: "",
    }),
    [workshopId, setWorkshopId] = useState(""),
    [storeBranches, setStoreBranches] = useState<string[]>([]),
    [workshopBranches, setWorkshopBranches] = useState<string[]>([]);
  const key = useRef(crypto.randomUUID()),
    sending = useRef(false);
  const finance = permissions.includes(
    store ? "partnership.finance" : "workshop.finance",
  );
  async function load(signal?: AbortSignal) {
    setLoading(true);
    try {
      const r = await api<{ partnerships: any[] }>(
        "workshop-partners",
        "GET",
        undefined,
        { signal },
      );
      if (!signal?.aborted) setPartners(r.partnerships);
    } catch (e) {
      if (!signal?.aborted) setError(e instanceof ApiError ? e.code : "error");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    const a = new AbortController();
    void load(a.signal);
    return () => a.abort();
  }, []);
  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      setSelected(await api(`workshop-partners/${id}`));
      setForm("");
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      setBusy(false);
    }
  }
  async function start(action: string) {
    setError("");
    key.current = crypto.randomUUID();
    setForm(action);
    setValues({
      rate: "",
      start: new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Riyadh",
      }),
      end: "",
      reviewDays: "",
      schedule: "",
      note: "",
      orderId: orders.find((o) => o.status === "confirmed")?.id ?? "",
      lineId: "",
      quantity: "1",
      base: "",
      amount: "",
      date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }),
      reference: "",
      payoutId: "",
    });
    if (action === "propose" || action === "revise") {
      try {
        const d: any = await api("workshop-partners/directory");
        setDirectory(d);
        if (action === "revise") {
          const p = selected.partnership;
          setWorkshopId(p.workshop_id);
          setValues({
            ...p.terms,
            rate: String(p.terms.rateBps / 100),
            reviewDays: String(p.terms.reviewDays),
            end: p.terms.end ?? "",
          });
          setStoreBranches(p.terms.storeBranches.map((b: any) => b.id));
          setWorkshopBranches(p.terms.workshopBranches.map((b: any) => b.id));
        } else {
          setWorkshopId(d.workshops[0]?.id ?? "");
          setStoreBranches(d.storeBranches.map((b: any) => b.id));
          setWorkshopBranches([]);
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.code : "error");
      }
    }
  }
  const p = selected?.partnership,
    ledger = selected?.ledger;
  const order = orders.find((o) => o.id === values.orderId);
  const lines = order?.quote.items ?? [];
  const set = (field: string, value: string) =>
    setValues((v) => ({
      ...v,
      [field]: value,
      ...(field === "orderId" ? { lineId: "" } : {}),
    }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const input: any = {
        ...values,
        idempotencyKey: key.current,
        expectedVersion: p?.version,
        workshopId,
        storeBranches,
        workshopBranches,
        reviewDays: Number(values.reviewDays),
        quantity: Number(values.quantity),
        lineId: values.lineId || lines[0]?.lineId,
        excludesTaxAndFees: true,
      };
      if (form === "payout")
        input.allocations = [
          { orderId: values.orderId, amount: values.amount },
        ];
      await api(
        form === "propose"
          ? "workshop-partners"
          : `workshop-partners/${p.id}/${form}`,
        "POST",
        input,
      );
      setForm("");
      await load();
      if (p) await open(p.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function exportCsv() {
    if (!ledger) return;
    const esc = (v: unknown) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@\-]/, "'$&")
        .replace(/"/g, '""') +
      '"';
    const fields = [
      "orderId",
      "lineId",
      "partNumber",
      "base",
      "rateBps",
      "expected",
      "payable",
      "adjustment",
      "net",
    ];
    const balances = [
      "orderId",
      "net",
      "reported",
      "received",
      "pending",
      "remaining",
    ];
    const events = ["id", "action", "actorName", "createdAt", "data"];
    const content = [
      ["currency", "SAR"].map(esc).join(","),
      ["calculation_basis", c("rewardBasis")].map(esc).join(","),
      fields.map(esc).join(","),
      ...ledger.lines.map((l: any) => fields.map((f) => esc(l[f])).join(",")),
      "",
      balances.map(esc).join(","),
      ...ledger.balances.map((b: any) =>
        balances.map((f) => esc(b[f])).join(","),
      ),
      "",
      events.map(esc).join(","),
      ...ledger.events.map((e: any) =>
        events
          .map((f) => esc(f === "data" ? JSON.stringify(e.data) : e[f]))
          .join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "nurtech-demo-reconciliation.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  const field = (
    name: string,
    label = name,
    type = "text",
    required = true,
  ) => (
    <label key={name}>
      {c(label)}
      <input
        type={type}
        value={values[name] ?? ""}
        onChange={(e) => set(name, e.target.value)}
        required={required}
        min={type === "number" ? 0 : undefined}
        step={name === "rate" ? "0.01" : undefined}
        maxLength={name === "note" ? 1000 : 500}
      />
    </label>
  );
  return (
    <section>
      {showTitle&&<h2>{c(store ? "storePartners" : "partners")}</h2>}
      <p className="service-cabinet-note">{c("demoFinance")}</p>
      {error && (
        <p className="error-box" role="alert">
          {workshopError(locale, error)}
        </p>
      )}
      {loading && <p role="status">{c("loading")}</p>}
      {!selected ? (
        <>
          <div className="service-cabinet-actions">
            {store && permissions.includes("partnership.manage") && (
              <button
                className="primary-button"
                onClick={() => void start("propose")}
              >
                {c("propose")}
              </button>
            )}
            <button className="text-button" onClick={() => void load()}>
              {c("retry")}
            </button>
          </div>
          <div className="service-cabinet-list">
            {partners.map((row) => (
              <button
                className="service-cabinet-row"
                style={{ textAlign: "start" }}
                key={row.id}
                onClick={() => void open(row.id)}
              >
                <h3>{(store ? row.workshop_name : row.store_name)[locale]}</h3>
                <p>
                  {c(row.status)} · {row.terms.rateBps / 100}% ·{" "}
                  {row.terms.start}
                </p>
              </button>
            ))}
            {!partners.length && !loading && (
              <p className="service-cabinet-empty">{c("noPartners")}</p>
            )}
          </div>
        </>
      ) : (
        <>
          <button
            className="text-button"
            onClick={() => {
              setSelected(null);
              setForm("");
            }}
          >
            {c("back")}
          </button>
          <section className="service-cabinet-panel">
            <h3>
              {c("terms")} · {c(p.status)}
            </h3>
            <p>
              <strong>{p.terms.rateBps / 100}%</strong> · {p.terms.start} —{" "}
              {p.terms.end ?? c("unknown")}
            </p>
            <p>
              {c("scope")}:{" "}
              {p.terms.storeBranches.map((b: any) => b.name).join(", ")} /{" "}
              {p.terms.workshopBranches.map((b: any) => b.name).join(", ")}
            </p>
            <p>
              {c("reviewDays")}: {p.terms.reviewDays} · {p.terms.schedule}
            </p>
            <p>{p.terms.note}</p>
            <div className="service-cabinet-actions">
              {!store &&
                permissions.includes("workshop.partnership") &&
                p.status === "proposed" &&
                ["accept", "decline"].map((a) => (
                  <button
                    className="primary-button"
                    key={a}
                    onClick={() => void start(a)}
                  >
                    {c(a)}
                  </button>
                ))}
              {store &&
                permissions.includes("partnership.manage") &&
                ["revise", "suspend", "end"].map((a) => (
                  <button
                    className="secondary-button"
                    key={a}
                    onClick={() => void start(a)}
                  >
                    {c(a)}
                  </button>
                ))}
            </div>
            <details>
              <summary>{c("history")}</summary>
              {selected.history.map((h: any, i: number) => (
                <p key={i}>
                  {c(h.action === "accepted" ? "accepted" : h.action)} ·{" "}
                  {h.terms.rateBps / 100}% · {h.actorName} ·{" "}
                  {formatDate(h.createdAt, locale)}
                </p>
              ))}
            </details>
          </section>
          {finance && ledger && (
            <section className="service-cabinet-panel">
              <h2>{c("rewards")}</h2>
              <div className="service-cabinet-actions">
                {(store
                  ? ["base", "goods_paid", "payout"]
                  : ["reward_accept", "base_accepted", "payout_received"]
                ).map((a) => (
                  <button
                    className="secondary-button"
                    key={a}
                    onClick={() => void start(a)}
                  >
                    {c(a === "base" ? "baseAction" : a)}
                  </button>
                ))}
                <button className="text-button" onClick={exportCsv}>
                  {c("export")}
                </button>
              </div>
              <p className="service-cabinet-note">{c("rewardBasis")}</p>
              <div className="service-cabinet-list">
                {ledger.lines.map((line: any) => (
                  <article className="service-cabinet-row" key={line.lineId}>
                    <h3>
                      {line.partNumber} · {orderReference(line.orderId)}
                    </h3>
                    {line.state === "needs_reconciliation" && (
                      <p>{c(line.state)}</p>
                    )}
                    {["expected", "payable", "adjustment", "net"].map((k) => (
                      <p key={k}>
                        {c(k)}: <bdi>{formatMoney(line[k], locale)} SAR</bdi>
                      </p>
                    ))}
                  </article>
                ))}
              </div>
              <h3>{c("balances")}</h3>
              {ledger.balances.map((b: any) => (
                <article className="service-cabinet-row" key={b.orderId}>
                  <strong>{orderReference(b.orderId)}</strong>
                  {["reported", "received", "pending", "remaining"].map((k) => (
                    <p key={k}>
                      {c("balance_" + k)}: <bdi>{formatMoney(b[k], locale)} SAR</bdi>
                    </p>
                  ))}
                  {b.reconciliationRequired && (
                    <p className="service-cabinet-note">{c("needs_reconciliation")}</p>
                  )}
                </article>
              ))}
              <h3>{c("payouts")}</h3>
              {ledger.events
                .filter((e: any) =>
                  ["payout", "payout_received"].includes(e.action),
                )
                .map((e: any) => (
                  <article className="service-cabinet-row" key={e.id}>
                    <strong>{c(e.action)}</strong>
                    <p>
                      {e.data.amount ??
                        e.data.allocations
                          ?.map((a: any) => a.amount)
                          .join(" + ")}{" "}
                      SAR · {e.data.reference}
                    </p>
                    <small>
                      {e.actorName} · {formatDate(e.createdAt, locale)}
                    </small>
                  </article>
                ))}
            </section>
          )}
        </>
      )}
      {form && (
        <form onSubmit={submit} className="service-cabinet-panel">
          <h3>{c(form === "base" ? "baseAction" : form)}</h3>
          <div className="service-cabinet-fields">
            {["propose", "revise"].includes(form) ? (
              <>
                {form === "propose" && (
                  <label>
                    {c("title")}
                    <select
                      required
                      value={workshopId}
                      onChange={(e) => {
                        setWorkshopId(e.target.value);
                        setWorkshopBranches([]);
                      }}
                    >
                      <option value="">{c("none")}</option>
                      {directory?.workshops.map((w: any) => (
                        <option value={w.id} key={w.id}>
                          {w.name[locale]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {field("rate", "rate", "number")}
                {field("start", "startDate", "date")}
                {field("end", "endDate", "date", false)}
                {field("reviewDays", "reviewDays", "number")}
                {field("schedule")}
                {field("note", "note", "text", false)}
                <fieldset>
                  <legend>
                    {c("scope")} · {c("storePartners")}
                  </legend>
                  {directory?.storeBranches.map((b: any) => (
                    <label className="service-cabinet-check" key={b.id}>
                      <input
                        type="checkbox"
                        checked={storeBranches.includes(b.id)}
                        onChange={(e) =>
                          setStoreBranches((v) =>
                            e.target.checked
                              ? [...v, b.id]
                              : v.filter((x) => x !== b.id),
                          )
                        }
                      />
                      {b.name}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>
                    {c("scope")} · {c("title")}
                  </legend>
                  {directory?.workshops
                    .find((w: any) => w.id === workshopId)
                    ?.branches.map((b: any) => (
                      <label className="service-cabinet-check" key={b.id}>
                        <input
                          type="checkbox"
                          checked={workshopBranches.includes(b.id)}
                          onChange={(e) =>
                            setWorkshopBranches((v) =>
                              e.target.checked
                                ? [...v, b.id]
                                : v.filter((x) => x !== b.id),
                            )
                          }
                        />
                        {b.name}
                      </label>
                    ))}
                </fieldset>
              </>
            ) : ["accept", "decline", "suspend", "end"].includes(form) ? (
              <p>
                {c(form)} · {p.terms.rateBps / 100}%
              </p>
            ) : (
              <>
                {form !== "payout_received" && (
                  <label>
                    {c("orderId")}
                    <select
                      value={values.orderId ?? ""}
                      onChange={(e) => set("orderId", e.target.value)}
                      required
                    >
                      <option value="">{c("none")}</option>
                      {orders
                        .filter((o) => o.status === "confirmed")
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {orderReference(o.id)} · {o.quote.total} SAR
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {["base", "base_accepted", "goods_paid"].includes(form) && (
                  <label>
                    {c("lineId")}
                    <select
                      value={values.lineId || lines[0]?.lineId || ""}
                      onChange={(e) => set("lineId", e.target.value)}
                      required
                    >
                      {lines.map((l) => (
                        <option key={l.lineId} value={l.lineId}>
                          {l.partNumber}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {form === "base" && (
                  <>
                    {field("base")}
                    {field("note")}
                  </>
                )}
                {form === "goods_paid" && (
                  <>
                    {field("quantity", "quantity", "number")}
                    {field("note")}
                  </>
                )}
                {form === "payout" && (
                  <>
                    {field("amount")}
                    {field("date", "date", "date")}
                    {field("reference")}
                  </>
                )}
                {form === "payout_received" && (
                  <>
                    <label>
                      {c("payout")}
                      <select
                        value={values.payoutId ?? ""}
                        onChange={(e) => set("payoutId", e.target.value)}
                        required
                      >
                        <option value="">{c("none")}</option>
                        {ledger?.events
                          .filter((e: any) => e.action === "payout")
                          .map((e: any) => (
                            <option key={e.id} value={e.id}>
                              {e.data.reference}
                            </option>
                          ))}
                      </select>
                    </label>
                    {field("amount")}
                    {field("note", "note", "text", false)}
                  </>
                )}
              </>
            )}
          </div>
          <div className="service-cabinet-actions">
            <button className="primary-button" disabled={busy}>
              {c("save")}
            </button>
            <button type="button" disabled={busy} onClick={() => setForm("")}>
              {c("cancel")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
