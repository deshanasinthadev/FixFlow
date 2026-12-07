import { useEffect } from "react";
import { AuthProvider, useSession, useAuthLoading } from "./lib/auth";
import { LOGIN_PATH, navigate as go, useRoute, type Route } from "./app/router";
import { AppShell } from "./layouts/AppShell";
import { navGroups } from "./app/navigation";
import { Card, EmptyState, PlannedModule } from "./components/ui";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RepairsPage } from "./pages/RepairsPage";
import { RepairBoardPage } from "./pages/RepairBoardPage";
import { RepairIntakePage } from "./pages/RepairIntakePage";
import { RepairDetailPage } from "./pages/RepairDetailPage";
import { PortalPage } from "./pages/PortalPage";
import { AIAssistantPage } from "./pages/AIAssistantPage";
import { AIDiagnosisPage } from "./pages/AIDiagnosisPage";
import { POSPage } from "./pages/POSPage";
import { SalesPage } from "./pages/SalesPage";
import { AuditPage } from "./pages/AuditPage";
import { BranchesPage } from "./pages/BranchesPage";
import { ClaimsPage } from "./pages/ClaimsPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DevicesPage } from "./pages/DevicesPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { FinancePage } from "./pages/FinancePage";
import { InventoryPage } from "./pages/InventoryPage";
import { InvoicesPage } from "./pages/InvoicesPage";
import { MovementsPage } from "./pages/MovementsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { PaymentsPage } from "./pages/PaymentsPage";
import { PurchaseOrdersPage } from "./pages/PurchaseOrdersPage";
import { ReportsPage } from "./pages/ReportsPage";
import { ReturnsPage } from "./pages/ReturnsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StaffPage } from "./pages/StaffPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { WarrantiesPage } from "./pages/WarrantiesPage";

import { StoreProvider } from "./app/store";

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <Router />
      </StoreProvider>
    </AuthProvider>
  );
}

function Router() {
  const session = useSession();
  const loading = useAuthLoading();
  const route = useRoute();

  // Show loading while auth state is being determined
  if (loading) {
    return (
      <div className="app" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center" }}>
          <div className="spinner" style={{ width: 32, height: 32, margin: "0 auto 16px", borderWidth: 3 }} />
          <p>Loading FixFlow…</p>
        </div>
      </div>
    );
  }

  // Signed-out users always land on the login screen; signed-in users never stay there.
  useEffect(() => {
    const path = window.location.hash.slice(1) || "/dashboard";
    if (!session && path !== LOGIN_PATH) go(LOGIN_PATH);
    if (session && path === LOGIN_PATH) go(session.role === "customer" ? "/portal" : "/dashboard");
  }, [session, route.path]);

  if (!session) return <LoginPage />;
  return <AppShell path={route.path}>{renderPage(route, session.role)}</AppShell>;
}

function renderPage(route: Route, role: string) {
  switch (route.section) {
    case "portal":
      return route.path === "/portal" ? <PortalPage /> : <NotFound path={route.path} />;

    case "dashboard":
      return route.path === "/dashboard" ? <DashboardPage /> : <NotFound path={route.path} />;

    case "repairs":
      if (route.path === "/repairs") return <RepairsPage />;
      if (route.path === "/repairs/new") return <RepairIntakePage />;
      if (route.path === "/repairs/board") return <RepairBoardPage />;
      if (route.id) return <RepairDetailPage repairId={route.id} />;
      return <NotFound path={route.path} />;

    case "ai":
      if (route.path === "/ai/assistant") return <AIAssistantPage />;
      if (route.path === "/ai/diagnosis") return <AIDiagnosisPage />;
      return <NotFound path={route.path} />;

    case "pos":
      return <POSPage />;

    case "sales":
      return <SalesPage />;

    case "inventory":
      return route.path === "/inventory/movements" ? <MovementsPage /> : <InventoryPage />;

    case "purchasing":
      if (route.path === "/purchasing/suppliers") return <SuppliersPage />;
      if (route.path === "/purchasing/orders") return <PurchaseOrdersPage />;
      return <NotFound path={route.path} />;

    case "customers":
      return <CustomersPage />;

    case "devices":
      return <DevicesPage />;

    case "finance":
      return route.path === "/finance/expenses" ? <ExpensesPage /> : <FinancePage />;

    case "invoices":
      return <InvoicesPage />;

    case "payments":
      return <PaymentsPage />;

    case "refunds":
      return <ReturnsPage />;

    case "warranties":
      return route.path === "/warranties/claims" ? <ClaimsPage /> : <WarrantiesPage />;

    case "reports":
      return <ReportsPage />;

    case "notifications":
      return <NotificationsPage />;

    case "branches":
      return <BranchesPage />;

    case "staff":
      return <StaffPage />;

    case "audit":
      return <AuditPage />;

    case "settings":
      return <SettingsPage />;

    default:
      return <PlannedRoute path={route.path} role={role} />;
  }
}

/**
 * Modules that are not built yet say so plainly and show the roadmap phase
 * from the navigation config, rather than rendering an empty screen.
 */
function PlannedRoute({ path, role }: { path: string; role: string }) {
  const items = navGroups(role as never, () => true).flatMap((group) => group.items);
  const entry = items.find((item) => item.path === path) ?? items.find((item) => path.startsWith(`${item.path}/`));

  return (
    <PlannedModule
      title={entry?.label ?? path.replace(/^\//, "").replace(/-/g, " ")}
      phase={entry?.phase ?? 2}
      description={
        entry
          ? "The navigation entry and permissions for this module are wired up; the screen itself is still to be built."
          : "This route is registered but has no screen yet."
      }
    />
  );
}

function NotFound({ path }: { path: string }) {
  return (
    <Card>
      <EmptyState
        icon="alert"
        title="Page not found"
        message={`No screen is registered for ${path}.`}
        action={
          <button type="button" className="btn primary" onClick={() => go("/dashboard")}>
            Back to dashboard
          </button>
        }
      />
    </Card>
  );
}