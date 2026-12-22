"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { DashboardTab } from "@/components/daily-sales/tabs/DashboardTab";
import { EncoderTab } from "@/components/daily-sales/tabs/EncoderTab";
import { InventoryReportTab } from "@/components/daily-sales/tabs/InventoryReportTab";
import { ReportsTab } from "@/components/daily-sales/tabs/ReportsTab";
import { SalesReportTab } from "@/components/daily-sales/tabs/SalesReportTab";
import { SalesMetricsTab } from "@/components/daily-sales/tabs/SalesMetricsTab";
import { UsersTab } from "@/components/daily-sales/tabs/UsersTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";
import { PageShell } from "@/components/layout/PageShell";

const TAB_ITEMS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "encoder", label: "Encoder" },
  { id: "reports", label: "Reports" },
  { id: "inventory-report", label: "Inventory report" },
  { id: "sales-report", label: "Sales report" },
  { id: "users", label: "Users" },
  { id: "sales-metrics", label: "Sales metrics" },
] as const;

type TabId = (typeof TAB_ITEMS)[number]["id"];
const isTabId = (value: string | null): value is TabId => TAB_ITEMS.some((tab) => tab.id === value);

// The open tab lives in the address (?tab=sales-report), so a tab can be linked to and survives a reload.
// The server render has no address to read and shows the Dashboard; the client then switches if needed.
const tabListeners = new Set<() => void>();
const subscribeTab = (listener: () => void) => {
  tabListeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    tabListeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
};
const readTab = (): TabId => {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return isTabId(tab) ? tab : "dashboard";
};
function writeTab(tab: TabId) {
  const url = new URL(window.location.href);
  if (tab === "dashboard") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(window.history.state, "", url);
  tabListeners.forEach((listener) => listener());
}

// Arc panels default to small muted text; reset it so every tab keeps its own type styles.
const panelClass = "text-foreground! text-base!";

// The page scrolls on the window or on a layout container, depending on the shell.
// Find whichever one actually scrolls, starting from this page's own element.
function findScroller(from: HTMLElement | null): HTMLElement | Window {
  for (let element = from?.parentElement; element; element = element.parentElement) {
    const overflowY = getComputedStyle(element).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) {
      return element;
    }
  }
  return window;
}

export default function DailySalesPage() {
  const activeTab = useSyncExternalStore(subscribeTab, readTab, () => "dashboard" as TabId);
  // Sale line being edited in the Encoder tab; cleared when the user leaves that tab.
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  // The Dashboard stays mounted so its filters, sort and page survive a trip to another tab.
  // This counter tells it to refetch each time the user comes back to it.
  const [dashboardReload, setDashboardReload] = useState(0);
  const [dashboardSearch, setDashboardSearch] = useState("");
  // Links from other pages (/daily-sales?pof=POF-123 or ?q=name) open the Dashboard already searched.
  // Read after mount: the server render has no address.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const search = params.get("pof") ?? params.get("q");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from the address bar
    if (search) setDashboardSearch(search);
  }, []);

  const goToTab = (tab: typeof activeTab, reloadDashboard = true) => {
    if (tab === "dashboard" && activeTab !== "dashboard" && reloadDashboard) {
      setDashboardReload((count) => count + 1);
    }
    writeTab(tab);
  };

  // "Edit all fields" opens the form at the top, then puts the Dashboard back where it was.
  const pageRef = useRef<HTMLDivElement>(null);
  const dashboardScroll = useRef(0);
  const pendingScroll = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (pendingScroll.current === null) return;
    findScroller(pageRef.current).scrollTo({ top: pendingScroll.current });
    pendingScroll.current = null;
  }, [activeTab]);

  return (
    <div ref={pageRef} className="min-w-0">
      <PageShell title="Daily sales" subtitle="Sales activity, totals and reports across encoders.">

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          setEditingSaleId(null);
          goToTab(value as TabId);
        }}
      >
        <TabsList aria-label="Daily sales views">
          {TAB_ITEMS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="dashboard" forceMount className={`${panelClass} data-[state=inactive]:hidden`}>
          <DashboardTab
            reloadToken={dashboardReload}
            searchQuery={dashboardSearch}
            onSearchQueryChange={setDashboardSearch}
            onEditSale={(id) => {
              const scroller = findScroller(pageRef.current);
              dashboardScroll.current = scroller instanceof Window ? scroller.scrollY : scroller.scrollTop;
              pendingScroll.current = 0;
              setEditingSaleId(id);
              goToTab("encoder");
            }}
          />
        </TabsContent>
        <TabsContent value="encoder" className={panelClass}>
          {activeTab === "encoder" && (
            <EncoderTab
              key={editingSaleId ?? "new"}
              editId={editingSaleId}
              onEditDone={(saved) => {
                pendingScroll.current = dashboardScroll.current;
                setEditingSaleId(null);
                // A cancelled edit changed nothing, so the Dashboard is shown as it was, with no refetch.
                goToTab("dashboard", saved);
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="reports" className={panelClass}>
          {activeTab === "reports" && <ReportsTab />}
        </TabsContent>
        <TabsContent value="inventory-report" className={`${panelClass} min-w-0 overflow-hidden`}>
          {activeTab === "inventory-report" && <InventoryReportTab />}
        </TabsContent>
        <TabsContent value="sales-report" className={panelClass}>
          {activeTab === "sales-report" && <SalesReportTab />}
        </TabsContent>
        <TabsContent value="users" className={panelClass}>
          {activeTab === "users" && (
            <UsersTab
              onViewSales={(username) => {
                setDashboardSearch(username);
                goToTab("dashboard");
              }}
            />
          )}
        </TabsContent>
        <TabsContent value="sales-metrics" className={panelClass}>
          {activeTab === "sales-metrics" && <SalesMetricsTab />}
        </TabsContent>
      </Tabs>
      </PageShell>
    </div>
  );
}
