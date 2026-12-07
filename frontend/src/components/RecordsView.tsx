import { formatMoney, titleCase } from "../lib/format";
import { useMemo, useState, type ReactNode } from "react";
import { scopeFor, inBranchScope, type DataScope } from "../domain/permissions";
import {
  Badge,
  Card,
  DataTable,
  Pagination,
  SearchInput,
  Stat,
  useDebounced,
  usePaged,
  type Column,
} from "./ui";
import { PageHeader } from "../layouts/AppShell";
import { useSession } from "../app/store";

/** Branch/technician/customer scoping shared by every records screen. */
export function useDataScope(): DataScope {
  const session = useSession();
  return scopeFor(session);
}

export function inScope<T extends Record<string, any>>(
  rows: T[],
  scope: DataScope,
  options: { customerField?: string; technicianField?: string } = {},
): T[] {
  const customerField = options.customerField ?? "customerId";
  const technicianField = options.technicianField ?? "technicianId";
  return rows.filter((row) => {
    const branchId = row.branchId ?? row.homeBranchId ?? row.audience?.branchId;
    if (branchId && !inBranchScope(scope, branchId)) return false;
    if (scope.customerId) {
      const value = row[customerField];
      if (value !== undefined && value !== scope.customerId) return false;
    }
    if (scope.technicianId) {
      const value = row[technicianField];
      if (value !== undefined && value !== scope.technicianId) return false;
    }
    return true;
  });
}

export type RecordColumn<T> = Column<T>;
export type RecordStat = { label: string; value: ReactNode; hint?: string; tone?: "blue" | "purple" | "cyan" | "pink" | "amber" | "slate"; icon?: any };

/**
 * Standard module screen: page header, optional stat cards, search box and a
 * paginated data table — the shared layout for every data module.
 */
export function RecordsView<T>({
  title,
  subtitle,
  stats,
  columns,
  rows,
  rowKey,
  search,
  searchPlaceholder = "Search…",
  filters,
  actions,
  emptyMessage = "No records match the current filters.",
  badges,
}: {
  title: string;
  subtitle: string;
  stats?: RecordStat[];
  columns: RecordColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  search?: (row: T, term: string) => boolean;
  searchPlaceholder?: string;
  filters?: ReactNode;
  actions?: ReactNode;
  emptyMessage?: string;
  badges?: { label: string; tone?: string }[];
}) {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term);
  const filtered = useMemo(() => {
    if (!search || !debounced.trim()) return rows;
    const needle = debounced.trim().toLowerCase();
    return rows.filter((row) => search(row, needle));
  }, [rows, search, debounced]);
  const paged = usePaged(filtered, 25);

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      {stats && stats.length > 0 && (
        <div className="kpi-grid" style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, 4)}, 1fr)` }}>
          {stats.map((stat) => (
            <Stat key={stat.label} label={stat.label} value={stat.value} hint={stat.hint} tone={stat.tone} icon={stat.icon} />
          ))}
        </div>
      )}
      {badges && badges.length > 0 && (
        <div className="role-scope">
          {badges.map((badge) => (
            <Badge key={badge.label} tone={badge.tone ?? "slate"}>
              {badge.label}
            </Badge>
          ))}
        </div>
      )}
      <Card className="filter-card">
        {search !== undefined && (
          <SearchInput value={term} onChange={setTerm} placeholder={searchPlaceholder} />
        )}
        {filters}
      </Card>
      <Card className="table-card">
        <DataTable columns={columns} rows={paged.rows} rowKey={rowKey} empty={emptyMessage} />
        <Pagination page={paged.page} pageSize={paged.pageSize} total={paged.total} onPage={paged.setPage} />
      </Card>
    </>
  );
}

export { Badge, Card };


export function money(centsValue: number, symbol: string): string {
  return formatMoney(centsValue, symbol);
}

const STATUS_TONE: Record<string, string> = {
  active: "in-stock",
  expired: "low-stock",
  void: "slate",
  received: "in-stock",
  partial: "low-stock",
  sent: "in-stock",
  draft: "slate",
  cancelled: "slate",
  approved: "in-stock",
  rejected: "low-stock",
  pending: "low-stock",
  processed: "in-stock",
  requested: "low-stock",
  submitted: "low-stock",
  under_inspection: "low-stock",
  in_progress: "in-stock",
  resolved: "in-stock",
  closed: "slate",
  paid: "in-stock",
  issued: "in-stock",
  partially_paid: "low-stock",
  overdue: "low-stock",
  open: "in-stock",
};

export function statusBadge(status: string): ReactNode {
  return <Badge tone={STATUS_TONE[status] ?? "slate"}>{titleCase(status.replace(/_/g, " "))}</Badge>;
}
