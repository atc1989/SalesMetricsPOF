"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { DashboardTab } from "@/components/daily-sales/tabs/DashboardTab";
import { EncoderTab } from "@/components/daily-sales/tabs/EncoderTab";
import { InventoryReportTab } from "@/components/daily-sales/tabs/InventoryReportTab";
import { ReportsTab } from "@/components/daily-sales/tabs/ReportsTab";
import { SalesReportTab } from "@/components/daily-sales/tabs/SalesReportTab";
import { SalesMetricsTab } from "@/components/daily-sales/tabs/SalesMetricsTab";
import { UsersTab } from "@/components/daily-sales/tabs/UsersTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TAB_ITEMS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "encoder", label: "Encoder" },
  { id: "reports", label: "Reports" },
  { id: "inventory-report", label: "Inventory Report" },
  { id: "sales-report", label: "Sales Report" },
  { id: "users", label: "Users" },
  { id: "sales-metrics", label: "Sales Metrics" },
] as const;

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
  const [activeTab, setActiveTab] = useState<(typeof TAB_ITEMS)[number]["id"]>("dashboard");
  // Sale line being edited in the Encoder tab; cleared when the user leaves that tab.
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  // The Dashboard stays mounted so its filters, sort and page survive a trip to another tab.
  // This counter tells it to refetch each time the user comes back to it.
  const [dashboardReload, setDashboardReload] = useState(0);

  const goToTab = (tab: typeof activeTab, reloadDashboard = true) => {
    if (tab === "dashboard" && activeTab !== "dashboard" && reloadDashboard) {
      setDashboardReload((count) => count + 1);
    }
    setActiveTab(tab);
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
    <div ref={pageRef} className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Daily Sales</h1>
        <p className="text-sm text-muted-foreground">
          Daily sales activity, totals, and reports across encoders.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          setEditingSaleId(null);
          goToTab(value as typeof activeTab);
        }}
      >
        <TabsList className="flex flex-wrap">
          {TAB_ITEMS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="dashboard" forceMount className="mt-6 data-[state=inactive]:hidden">
          <DashboardTab
            reloadToken={dashboardReload}
            onEditSale={(id) => {
              const scroller = findScroller(pageRef.current);
              dashboardScroll.current = scroller instanceof Window ? scroller.scrollY : scroller.scrollTop;
              pendingScroll.current = 0;
              setEditingSaleId(id);
              goToTab("encoder");
            }}
          />
        </TabsContent>
        <TabsContent value="encoder" className="mt-6">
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
        <TabsContent value="reports" className="mt-6">
          {activeTab === "reports" && <ReportsTab />}
        </TabsContent>
        <TabsContent value="inventory-report" className="mt-6 min-w-0 overflow-hidden">
          {activeTab === "inventory-report" && <InventoryReportTab />}
        </TabsContent>
        <TabsContent value="sales-report" className="mt-6">
          {activeTab === "sales-report" && <SalesReportTab />}
        </TabsContent>
        <TabsContent value="users" className="mt-6">
          {activeTab === "users" && <UsersTab />}
        </TabsContent>
        <TabsContent value="sales-metrics" className="mt-6">
          {activeTab === "sales-metrics" && <SalesMetricsTab />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
