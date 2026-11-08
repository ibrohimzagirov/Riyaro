"use client";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { workshopCopy as copy, workshopError } from "@/lib/workshop-copy";
import { api, ApiError } from "./client-api";
import WorkshopPartners from "./WorkshopPartners";
import WorkshopTrade, { type WorkshopOrder } from "./WorkshopTrade";
import "./Workshop.css";
export default function WorkshopStoreExtension({
  locale,
  permissions,
}: {
  locale: Locale;
  permissions: string[];
}) {
  const [open, setOpen] = useState(""),
    [orders, setOrders] = useState<WorkshopOrder[]>([]),
    [error, setError] = useState("");
  const c = (k: string) => copy(locale, k);
  async function load() {
    try {
      const all: WorkshopOrder[] = [];
      let after: string | null = null;
      do {
        const r: { orders: WorkshopOrder[]; next: string | null } = await api(
          `workshop-trade${after ? "?after=" + encodeURIComponent(after) : ""}`,
        );
        all.push(...r.orders);
        after = r.next;
      } while (after);
      setOrders(all);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "error");
    }
  }
  return (
    <section className="content-width">
      <div className="service-cabinet-actions">
        {(permissions.includes("partnership.manage") ||
          permissions.includes("partnership.finance")) && (
          <button
            className="secondary-button"
            onClick={() => {
              setOpen(open === "partners" ? "" : "partners");
              void load();
            }}
          >
            {c("storePartners")}
          </button>
        )}
        {permissions.includes("seller.orders") && (
          <button
            className="secondary-button"
            onClick={() => {
              setOpen(open === "orders" ? "" : "orders");
              void load();
            }}
          >
            {c("purchases")} · {c("title")}
          </button>
        )}
      </div>
      {open && (
        <div className="service-cabinet-panel">
          {error && (
            <p className="error-box" role="alert">
              {workshopError(locale, error)}
            </p>
          )}
          {open === "partners" ? (
            <WorkshopPartners
              locale={locale}
              store
              permissions={permissions}
              orders={orders}
            />
          ) : (
            <WorkshopTrade
              locale={locale}
              store
              orders={orders}
              onReload={load}
            />
          )}
        </div>
      )}
    </section>
  );
}
