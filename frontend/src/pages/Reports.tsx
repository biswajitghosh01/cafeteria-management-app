import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";
import { useEffect, useMemo, useState, useRef } from "react";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { api, apiErrorMessage } from "../lib/api";
import {
  formatDate,
  formatINR,
  formatMoney,
  formatNumber,
  payPeriodForRange,
  resolvePeriod,
  shiftPeriod,
  todayISO,
  type PeriodPreset,
  type PeriodRange,
} from "../lib/format";

interface DownloadDef {
  key: string;
  title: string;
  description: string;
  endpoint: string;
  params: "range" | "period" | "asOf";
  format: "xlsx" | "pdf";
  category: "financial" | "register";
}

interface ProfitLossReport {
  sales_revenue: number | string;
  purchases: number | string;
  gross_profit: number | string;
  commission_expense: number | string;
  compliance_expense: number | string;
  other_sales_expense: number | string;
  fixed_expenses: number | string;
  payroll_expense: number | string;
  interest_expense?: number | string;
  total_expenses: number | string;
  net_profit: number | string;
  start?: string;
  end?: string;
}

interface BalanceSheetForm {
  cash_and_bank: string;
  accounts_receivable: string;
  inventory: string;
  other_current_assets: string;
  property_and_equipment: string;
  accounts_payable: string;
  loans_payable: string;
  gst_payable: string;
  other_liabilities: string;
  owner_capital: string;
  retained_earnings: string;
}

interface BalanceSheetReport extends BalanceSheetForm {
  as_of_date: string;
  total_assets: number | string;
  total_liabilities: number | string;
  total_equity: number | string;
  total_liabilities_and_equity: number | string;
}

interface DerivedBalanceSheet extends BalanceSheetForm {
  as_of_date: string;
  total_assets: number | string;
  total_liabilities: number | string;
  total_equity: number | string;
  total_liabilities_and_equity: number | string;
  balanced: boolean;
  difference: number | string;
  sources: Record<string, string>;
}

type BalanceSheetField = keyof BalanceSheetForm;
type ReportTab = "profit-loss" | "balance-sheet" | "registers";

const PRESETS: { key: PeriodPreset; label: string }[] = [
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "quarterly", label: "Quarterly" },
  { key: "yearly", label: "Yearly" },
  { key: "custom", label: "Custom" },
];

const TABS: { key: ReportTab; label: string; icon: typeof TrendingUp }[] = [
  { key: "profit-loss", label: "Profit & Loss", icon: TrendingUp },
  { key: "balance-sheet", label: "Balance Sheet", icon: Landmark },
  { key: "registers", label: "Registers", icon: FileSpreadsheet },
];

const BALANCE_SHEET_FIELDS: {
  key: BalanceSheetField;
  label: string;
  group: "Assets" | "Liabilities" | "Equity";
}[] = [
  { key: "cash_and_bank", label: "Cash and bank", group: "Assets" },
  { key: "accounts_receivable", label: "Accounts receivable", group: "Assets" },
  { key: "inventory", label: "Inventory", group: "Assets" },
  { key: "other_current_assets", label: "Other current assets", group: "Assets" },
  { key: "property_and_equipment", label: "Property and equipment", group: "Assets" },
  { key: "accounts_payable", label: "Accounts payable", group: "Liabilities" },
  { key: "loans_payable", label: "Loans payable", group: "Liabilities" },
  { key: "gst_payable", label: "GST payable", group: "Liabilities" },
  { key: "other_liabilities", label: "Other liabilities", group: "Liabilities" },
  { key: "owner_capital", label: "Owner capital", group: "Equity" },
  { key: "retained_earnings", label: "Retained earnings", group: "Equity" },
];

const EMPTY_BALANCE_SHEET: BalanceSheetForm = {
  cash_and_bank: "0",
  accounts_receivable: "0",
  inventory: "0",
  other_current_assets: "0",
  property_and_equipment: "0",
  accounts_payable: "0",
  loans_payable: "0",
  gst_payable: "0",
  other_liabilities: "0",
  owner_capital: "0",
  retained_earnings: "0",
};

const balanceSheetFormFromReport = (
  report: BalanceSheetReport,
): BalanceSheetForm => ({
  cash_and_bank: String(report.cash_and_bank),
  accounts_receivable: String(report.accounts_receivable),
  inventory: String(report.inventory),
  other_current_assets: String(report.other_current_assets),
  property_and_equipment: String(report.property_and_equipment),
  accounts_payable: String(report.accounts_payable),
  loans_payable: String(report.loans_payable),
  gst_payable: String(report.gst_payable),
  other_liabilities: String(report.other_liabilities),
  owner_capital: String(report.owner_capital),
  retained_earnings: String(report.retained_earnings),
});

const DOWNLOADS: DownloadDef[] = [
  {
    key: "profit-loss-xlsx",
    title: "Profit & Loss Statement",
    description: "Revenue, costs, and net profit with detailed breakdown",
    endpoint: "/reports/profit-loss.xlsx",
    params: "range",
    format: "xlsx",
    category: "financial",
  },
  {
    key: "profit-loss-pdf",
    title: "Profit & Loss Statement",
    description: "Print-ready statement for the selected period",
    endpoint: "/reports/profit-loss.pdf",
    params: "range",
    format: "pdf",
    category: "financial",
  },
  {
    key: "balance-sheet-xlsx",
    title: "Balance Sheet",
    description: "Assets, liabilities, and equity as of selected date",
    endpoint: "/reports/balance-sheet.xlsx",
    params: "asOf",
    format: "xlsx",
    category: "financial",
  },
  {
    key: "balance-sheet-pdf",
    title: "Balance Sheet",
    description: "Print-ready balance sheet snapshot",
    endpoint: "/reports/balance-sheet.pdf",
    params: "asOf",
    format: "pdf",
    category: "financial",
  },
  {
    key: "sales-xlsx",
    title: "Sales Register",
    description: "All sales transactions with TDS, GST, and charges",
    endpoint: "/reports/sales.xlsx",
    params: "range",
    format: "xlsx",
    category: "register",
  },
  {
    key: "sales-pdf",
    title: "Sales Register",
    description: "Print-ready sales transaction log",
    endpoint: "/reports/sales.pdf",
    params: "range",
    format: "pdf",
    category: "register",
  },
  {
    key: "purchases-xlsx",
    title: "Purchases Register",
    description: "Vendor bills with input GST",
    endpoint: "/reports/purchases.xlsx",
    params: "range",
    format: "xlsx",
    category: "register",
  },
  {
    key: "purchases-pdf",
    title: "Purchases Register",
    description: "Print-ready purchase log",
    endpoint: "/reports/purchases.pdf",
    params: "range",
    format: "pdf",
    category: "register",
  },
  {
    key: "expenses-xlsx",
    title: "Fixed Expenses",
    description: "Rent, utilities, and other operational expenses",
    endpoint: "/reports/expenses.xlsx",
    params: "range",
    format: "xlsx",
    category: "register",
  },
  {
    key: "expenses-pdf",
    title: "Fixed Expenses",
    description: "Print-ready expense statement",
    endpoint: "/reports/expenses.pdf",
    params: "range",
    format: "pdf",
    category: "register",
  },
  {
    key: "salary-xlsx",
    title: "Salary Register",
    description: "Payroll with PF, ESI, tax, and net pay per employee",
    endpoint: "/reports/salary.xlsx",
    params: "period",
    format: "xlsx",
    category: "register",
  },
  {
    key: "salary-pdf",
    title: "Salary Register",
    description: "Print-ready payroll statement",
    endpoint: "/reports/salary.pdf",
    params: "period",
    format: "pdf",
    category: "register",
  },
];

const RANGE_REPORTS = DOWNLOADS.filter((d) => d.params !== "asOf");
const REGISTER_GROUPS = [
  { title: "Sales register", keys: ["sales-xlsx", "sales-pdf"] },
  { title: "Purchases register", keys: ["purchases-xlsx", "purchases-pdf"] },
  { title: "Fixed expenses", keys: ["expenses-xlsx", "expenses-pdf"] },
  { title: "Salary register", keys: ["salary-xlsx", "salary-pdf"] },
];

export default function Reports() {
  const [tab, setTab] = useState<ReportTab>("profit-loss");
  const [preset, setPreset] = useState<PeriodPreset>("monthly");
  const [customRange, setCustomRange] = useState<PeriodRange>({
    start: resolvePeriod("monthly").start,
    end: todayISO(),
  });
  const [range, setRange] = useState<PeriodRange>(() =>
    resolvePeriod("monthly"),
  );

  const [asOfDate, setAsOfDate] = useState(todayISO());
  const [derivedBalance, setDerivedBalance] =
    useState<DerivedBalanceSheet | null>(null);
  const [derivedLoading, setDerivedLoading] = useState(true);
  const [balanceSheet, setBalanceSheet] =
    useState<BalanceSheetForm>(EMPTY_BALANCE_SHEET);
  const [balanceSheetExists, setBalanceSheetExists] = useState(false);
  const [balanceSheetLoading, setBalanceSheetLoading] = useState(true);
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [previousPL, setPreviousPL] = useState<ProfitLossReport | null>(null);
  const [plAutoLoading, setPlAutoLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState<string | null>(null);

  const menuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const rangeLabel = `${formatDate(range.start)} – ${formatDate(range.end)}`;
  const payPeriod = useMemo(() => payPeriodForRange(range), [range]);

  const applyPreset = (next: PeriodPreset) => {
    setPreset(next);
    setProfitLoss(null);
    setPreviousPL(null);
    if (next === "custom") {
      setCustomRange(range);
      return;
    }
    setRange(resolvePeriod(next));
  };

  const applyCustom = () => {
    if (!customRange.start || !customRange.end) {
      setError("Choose both a start and an end date.");
      return;
    }
    if (customRange.start > customRange.end) {
      setError("The start date must be on or before the end date.");
      return;
    }
    setError(null);
    setRange(customRange);
    setProfitLoss(null);
    setPreviousPL(null);
  };

  const stepPeriod = (by: 1 | -1) => {
    setProfitLoss(null);
    setPreviousPL(null);
    if (preset === "custom") {
      const nextStart = new Date(`${range.start}T00:00:00`);
      const nextEnd = new Date(`${range.end}T00:00:00`);
      nextStart.setDate(nextStart.getDate() + by);
      nextEnd.setDate(nextEnd.getDate() + by);
      const toISO = (d: Date) => d.toISOString().slice(0, 10);
      const next = { start: toISO(nextStart), end: toISO(nextEnd) };
      setRange(next);
      setCustomRange(next);
      return;
    }
    setRange(shiftPeriod(preset, range, by));
  };

  const jumpToCurrent = () => {
    const now = new Date();
    const nextRange =
      preset === "custom" ? resolvePeriod("monthly", now) : resolvePeriod(preset, now);
    setRange(nextRange);
    setCustomRange(nextRange);
    setProfitLoss(null);
    setPreviousPL(null);
  };

  useEffect(() => {
    let active = true;
    if (!asOfDate) {
      setDerivedLoading(false);
      setDerivedBalance(null);
      return () => {
        active = false;
      };
    }
    setError(null);
    setDerivedLoading(true);
    api
      .get<DerivedBalanceSheet>("/reports/balance-sheet/derived", {
        params: { as_of_date: asOfDate },
      })
      .then(({ data }) => {
        if (active) setDerivedBalance(data);
      })
      .catch((err: unknown) => {
        if (active) setError(apiErrorMessage(err));
      })
      .finally(() => {
        if (active) setDerivedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [asOfDate]);

  // The saved snapshot loads alongside the derived figures, so the export
  // buttons have something to offer as soon as the tab is opened.
  useEffect(() => {
    if (!asOfDate) return;
    let active = true;
    setBalanceSheetLoading(true);
    api
      .get<BalanceSheetReport | null>("/reports/balance-sheet", {
        params: { as_of_date: asOfDate },
      })
      .then(({ data }) => {
        if (!active) return;
        setBalanceSheet(
          data ? balanceSheetFormFromReport(data) : EMPTY_BALANCE_SHEET,
        );
        setBalanceSheetExists(data !== null);
      })
      .catch((err: unknown) => {
        if (active) setError(apiErrorMessage(err));
      })
      .finally(() => {
        if (active) setBalanceSheetLoading(false);
      });
    return () => {
      active = false;
    };
  }, [asOfDate]);

  // Auto-load the P&L when the period changes and the user is on that tab, so
  // the hero figures are populated without an extra click.
  useEffect(() => {
    if (tab !== "profit-loss") return;
    let active = true;
    setPlAutoLoading(true);
    setError(null);

    const previousRange =
      preset === "custom" || !preset
        ? null
        : shiftPeriod(preset, range, -1);

    Promise.all([
      api.get<ProfitLossReport>("/reports/profit-loss", {
        params: { start: range.start, end: range.end },
      }),
      previousRange
        ? api
            .get<ProfitLossReport>("/reports/profit-loss", {
              params: { start: previousRange.start, end: previousRange.end },
            })
            .catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([current, previous]) => {
        if (!active) return;
        setProfitLoss(current.data);
        setPreviousPL(previous?.data ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(apiErrorMessage(err));
      })
      .finally(() => {
        if (active) setPlAutoLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.start, range.end, tab, preset]);

  // Close export menus on outside click or Escape.
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onClick = (event: MouseEvent) => {
      const node = menuRefs.current[exportMenuOpen];
      if (node && !node.contains(event.target as Node)) setExportMenuOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenuOpen(null);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);

  const download = async (def: DownloadDef) => {
    setBusy(def.key);
    setExportMenuOpen(null);
    setError(null);
    setSuccess(null);
    try {
      const params =
        def.params === "range"
          ? { start: range.start, end: range.end }
          : def.params === "period"
            ? { pay_period: payPeriod }
            : { as_of_date: asOfDate };

      const res = await api.get(def.endpoint, {
        params,
        responseType: "blob",
      });

      const disposition = res.headers["content-disposition"] as
        | string
        | undefined;
      const match = disposition?.match(/filename="?([^"]+)"?/);
      const filename = match?.[1] ?? `${def.key}.${def.format}`;

      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setSuccess(`${def.title} downloaded.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveBalanceSheet = async () => {
    setBusy("balance-sheet-save");
    setError(null);
    setSuccess(null);
    try {
      await api.put("/reports/balance-sheet", {
        as_of_date: asOfDate,
        ...balanceSheet,
      });
      setBalanceSheetExists(true);
      setSuccess(`Balance sheet saved for ${formatDate(asOfDate)}.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const netProfit = Number(profitLoss?.net_profit ?? 0);
  const previousNetProfit = Number(previousPL?.net_profit ?? 0);
  const profitDelta =
    previousPL && previousNetProfit !== 0
      ? ((netProfit - previousNetProfit) / Math.abs(previousNetProfit)) * 100
      : null;

  const revenue = Number(profitLoss?.sales_revenue ?? 0);
  const expenses = Number(profitLoss?.total_expenses ?? 0);
  const grossProfit = Number(profitLoss?.gross_profit ?? 0);
  const marginPct = revenue > 0 ? (grossProfit / revenue) * 100 : null;
  const expenseRatio = revenue > 0 ? (expenses / revenue) * 100 : null;

  const costSplit = useMemo(() => {
    if (!profitLoss) return [];
    return [
      { label: "Purchases", value: Number(profitLoss.purchases) },
      { label: "Commission", value: Number(profitLoss.commission_expense) },
      { label: "Compliance", value: Number(profitLoss.compliance_expense) },
      { label: "Other sales charges", value: Number(profitLoss.other_sales_expense) },
      { label: "Fixed expenses", value: Number(profitLoss.fixed_expenses) },
      { label: "Payroll", value: Number(profitLoss.payroll_expense) },
      { label: "Loan interest", value: Number(profitLoss.interest_expense ?? 0) },
    ]
      .filter((row) => row.value !== 0)
      .sort((a, b) => b.value - a.value);
  }, [profitLoss]);

  const maxCost = costSplit.reduce((max, row) => Math.max(max, row.value), 0) || 1;

  const insights = useMemo(() => {
    if (!profitLoss) return [];
    const list: {
      tone: "good" | "warn" | "bad" | "info";
      title: string;
      body: string;
    }[] = [];

    if (profitDelta !== null) {
      const up = profitDelta >= 0;
      list.push({
        tone: up ? "good" : "bad",
        title: `Net profit ${up ? "up" : "down"} ${Math.abs(profitDelta).toFixed(1)}% on the previous period`,
        body: previousPL
          ? `${formatINR(netProfit)} this period against ${formatINR(previousNetProfit)} in the preceding period of equal length.`
          : "",
      });
    }

    if (expenseRatio !== null) {
      if (expenseRatio > 90) {
        list.push({
          tone: "bad",
          title: `Costs consume ${expenseRatio.toFixed(1)}% of revenue`,
          body: `Every ${formatMoney(100)} of sales leaves under ${formatMoney(
            100 - expenseRatio,
          )} before tax. Review purchases, payroll and fixed costs against revenue.`,
        });
      } else if (expenseRatio > 70) {
        list.push({
          tone: "warn",
          title: `Costs consume ${expenseRatio.toFixed(1)}% of revenue`,
          body: "Margins are thin. A small fall in revenue would push the period into a loss.",
        });
      } else {
        list.push({
          tone: "good",
          title: `Costs consume ${expenseRatio.toFixed(1)}% of revenue`,
          body: "A healthy share of revenue is retained after operating costs.",
        });
      }
    }

    const largest = costSplit[0];
    if (largest && largest.value > 0) {
      const share = expenses > 0 ? (largest.value / expenses) * 100 : 0;
      list.push({
        tone: "info",
        title: `${largest.label} is the largest cost at ${share.toFixed(0)}% of spend`,
        body: `${formatINR(largest.value)} of ${formatINR(expenses)} total costs. Trimming this line has the biggest effect on profit.`,
      });
    }

    if (grossProfit <= 0 && revenue > 0) {
      list.push({
        tone: "bad",
        title: "Purchases exceed sales revenue",
        body: "Gross profit is negative for this period. Purchases are treated as a period cost, so a single large buy can swing the result.",
      });
    }

    if (revenue === 0 && expenses > 0) {
      list.push({
        tone: "warn",
        title: "Costs recorded with no sales in the period",
        body: `${formatINR(expenses)} of costs against no revenue. Check whether the period is correct or whether sales are missing.`,
      });
    }

    if (list.length === 0) {
      list.push({
        tone: "info",
        title: "No comparative data yet",
        body: "Insights appear once there is a previous period of equal length to compare against.",
      });
    }

    return list;
  }, [profitLoss, profitDelta, previousPL, netProfit, previousNetProfit, expenseRatio, costSplit, expenses, revenue, grossProfit]);

  const assetsTotal = BALANCE_SHEET_FIELDS.filter(
    (field) => field.group === "Assets",
  ).reduce((total, field) => total + Number(balanceSheet[field.key] || 0), 0);
  const liabilitiesTotal = BALANCE_SHEET_FIELDS.filter(
    (field) => field.group === "Liabilities",
  ).reduce((total, field) => total + Number(balanceSheet[field.key] || 0), 0);
  const equityTotal = BALANCE_SHEET_FIELDS.filter(
    (field) => field.group === "Equity",
  ).reduce((total, field) => total + Number(balanceSheet[field.key] || 0), 0);
  const balanceDifference = assetsTotal - liabilitiesTotal - equityTotal;
  const balanceAmountsValid = BALANCE_SHEET_FIELDS.every((field) => {
    const value = balanceSheet[field.key].trim();
    return (
      value !== "" &&
      Number.isFinite(Number(value)) &&
      (field.key === "retained_earnings" || Number(value) >= 0)
    );
  });
  const balanceSheetBalanced =
    balanceAmountsValid && Math.abs(balanceDifference) < 0.005;

  const derivedTotals = useMemo(() => {
    if (!derivedBalance) {
      return { assets: 0, liabilities: 0, equity: 0, difference: 0 };
    }
    const value = (key: BalanceSheetField) =>
      Number(derivedBalance[key] ?? 0) || 0;
    return {
      assets:
        value("cash_and_bank") +
        value("accounts_receivable") +
        value("inventory") +
        value("other_current_assets") +
        value("property_and_equipment"),
      liabilities:
        value("accounts_payable") +
        value("loans_payable") +
        value("gst_payable") +
        value("other_liabilities"),
      equity: value("owner_capital") + value("retained_earnings"),
      difference: Number(derivedBalance.difference ?? 0) || 0,
    };
  }, [derivedBalance]);

  const plLoading = plAutoLoading && !profitLoss;

  return (
    <main className="reports-page">
      <header className="reports-heading">
        <div className="reports-heading-copy">
          <div className="reports-eyebrow">
            <TrendingUp size={14} />
            <span>Financial workspace</span>
          </div>
          <h1 className="page-title">Reports &amp; insights</h1>
          <p className="page-subtitle">
            Understand performance, check your balance sheet, and export reports.
          </p>
        </div>
        <div className="reports-heading-actions">
          <ExportMenu
            open={exportMenuOpen === "financial"}
            onToggle={() =>
              setExportMenuOpen((k) => (k === "financial" ? null : "financial"))
            }
            registerRef={(node) => {
              menuRefs.current.financial = node;
            }}
            label="Financial statements"
            items={DOWNLOADS.filter((d) => d.category === "financial")}
            busy={busy}
            onDownload={download}
          />
          <ExportMenu
            open={exportMenuOpen === "register"}
            onToggle={() =>
              setExportMenuOpen((k) => (k === "register" ? null : "register"))
            }
            registerRef={(node) => {
              menuRefs.current.register = node;
            }}
            label="Registers"
            items={DOWNLOADS.filter((d) => d.category === "register")}
            busy={busy}
            onDownload={download}
          />
        </div>
      </header>

      {(error || success) && (
        <div
          className={error ? "login-error" : undefined}
          style={
            error
              ? { marginBottom: 16 }
              : {
                  marginBottom: 16,
                  padding: 12,
                  color: "var(--color-success-strong)",
                  background: "var(--color-success-soft)",
                  borderRadius: "var(--radius-sm)",
                  fontSize: 13,
                }
          }
          role={error ? "alert" : "status"}
        >
          {error ?? success}
        </div>
      )}

      <div className="report-toolbar-sticky">
        <div className="report-toolbar">
          <div className="report-toolbar-group">
            <span className="report-toolbar-label">Preset</span>
            <div className="segmented">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  className={preset === p.key ? "segmented-active" : ""}
                  onClick={() => applyPreset(p.key)}
                  aria-pressed={preset === p.key}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="report-toolbar-group">
            <span className="report-toolbar-label">Period</span>
            <div className="report-range">
              <button
                className="icon-btn"
                onClick={() => stepPeriod(-1)}
                title="Previous period"
                aria-label="Previous period"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="report-range-display">
                <CalendarDays size={15} />
                <span className="mono">{rangeLabel}</span>
                {preset !== "custom" && (
                  <small>
                    {preset.charAt(0).toUpperCase() + preset.slice(1)}
                  </small>
                )}
              </span>
              <button
                className="icon-btn"
                onClick={() => stepPeriod(1)}
                title="Next period"
                aria-label="Next period"
              >
                <ChevronRight size={16} />
              </button>
              <Button size="sm" variant="ghost" onClick={jumpToCurrent}>
                Today
              </Button>
            </div>
          </div>

          {preset === "custom" && (
            <div className="report-toolbar-group">
              <span className="report-toolbar-label">Custom range</span>
              <div className="report-range">
                <input
                  type="date"
                  className="input"
                  value={customRange.start}
                  max={customRange.end || undefined}
                  onChange={(e) =>
                    setCustomRange((c) => ({ ...c, start: e.target.value }))
                  }
                />
                <span style={{ color: "var(--text-muted)" }}>→</span>
                <input
                  type="date"
                  className="input"
                  value={customRange.end}
                  min={customRange.start || undefined}
                  onChange={(e) =>
                    setCustomRange((c) => ({ ...c, end: e.target.value }))
                  }
                />
                <Button size="sm" onClick={applyCustom}>
                  Apply
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            className={`tab${tab === key ? " tab-active" : ""}`}
            onClick={() => setTab(key)}
            role="tab"
            aria-selected={tab === key}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === "profit-loss" && (
        <div className="tab-panel" role="tabpanel">
          {plLoading ? (
            <div className="report-empty">
              <strong>Loading statement…</strong>
              Calculating profit and loss for {rangeLabel}.
            </div>
          ) : !profitLoss ? (
            <div className="report-empty">
              <strong>No data for this period</strong>
              Pick another period or record transactions to see a statement.
            </div>
          ) : (
            <>
              <div className="report-hero">
                <div
                  className={`report-hero-item is-lead ${
                    netProfit >= 0 ? "is-positive" : "is-negative"
                  }`}
                >
                  <label>Net profit / (loss)</label>
                  <strong className="mono">{formatINR(profitLoss.net_profit)}</strong>
                  <div className="report-hero-foot">
                    <DeltaBadge
                      value={profitDelta}
                      suffix="%"
                      invert={false}
                      precision={1}
                    />
                    <span className="report-hero-note">
                      vs previous period
                    </span>
                  </div>
                </div>

                <div className="report-hero-item">
                  <label>Sales revenue</label>
                  <strong className="mono">
                    {formatINR(profitLoss.sales_revenue)}
                  </strong>
                  <div className="report-hero-foot">
                    <span className="report-hero-note">
                      excluding output GST
                    </span>
                  </div>
                </div>

                <div className="report-hero-item">
                  <label>Total costs</label>
                  <strong className="mono">
                    {formatINR(profitLoss.total_expenses)}
                  </strong>
                  <div className="report-hero-foot">
                    {expenseRatio !== null && (
                      <span className="report-hero-note">
                        {expenseRatio.toFixed(1)}% of revenue
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="report-grid-2" style={{ marginBottom: 22 }}>
                <Card
                  title="Revenue vs costs"
                  subtitle="Composition for the selected period"
                >
                  <div className="chart-card">
                    <div className="chart-legend">
                      <span>
                        <i
                          className="chart-swatch"
                          style={{ background: "var(--brand-500)" }}
                        />
                        Revenue {formatINR(revenue)}
                      </span>
                      <span>
                        <i
                          className="chart-swatch"
                          style={{ background: "var(--color-danger)" }}
                        />
                        Costs {formatINR(expenses)}
                      </span>
                      <span>
                        <i
                          className="chart-swatch"
                          style={{
                            background:
                              netProfit >= 0
                                ? "var(--color-success)"
                                : "var(--color-danger)",
                          }}
                        />
                        Net {formatINR(netProfit)}
                      </span>
                    </div>
                    <StackedBar
                      segments={[
                        {
                          label: "Costs",
                          value: expenses,
                          color: "var(--color-danger)",
                        },
                        {
                          label: "Retained",
                          value: Math.max(netProfit, 0),
                          color: "var(--color-success)",
                        },
                      ]}
                      total={Math.max(revenue, expenses, 1)}
                    />
                    <div className="chart-axis-note">
                      <span>Gross margin {marginPct !== null ? `${marginPct.toFixed(1)}%` : "—"}</span>
                      <span>{formatNumber(profitLoss ? 1 : 0)} statement lines</span>
                    </div>
                  </div>
                </Card>

                <Card
                  title="Where the money goes"
                  subtitle="Costs ranked by size"
                >
                  {costSplit.length === 0 ? (
                    <div className="chart-empty">No costs recorded this period.</div>
                  ) : (
                    <div className="bars">
                      {costSplit.map((row, index) => (
                        <div className="bars-row" key={row.label}>
                          <div className="bars-label">
                            <span>{row.label}</span>
                          </div>
                          <span className="bars-value">
                            {formatINR(row.value)}
                          </span>
                          <div className="bars-track">
                            <div
                              className="bars-fill"
                              style={{
                                width: `${(row.value / maxCost) * 100}%`,
                                background: BAR_COLORS[index % BAR_COLORS.length],
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <div className="report-grid-2">
                <Card
                  title="What this means"
                  subtitle="Automatic observations from this period"
                >
                  <div className="insights">
                    {insights.map((insight, index) => (
                      <div
                        className={`insight ${insight.tone}`}
                        key={`${insight.title}-${index}`}
                      >
                        <span className="insight-icon">
                          {insight.tone === "good" ? (
                            <CheckCircle2 size={14} />
                          ) : insight.tone === "bad" ? (
                            <AlertCircle size={14} />
                          ) : insight.tone === "warn" ? (
                            <AlertCircle size={14} />
                          ) : (
                            <Info size={14} />
                          )}
                        </span>
                        <div>
                          <strong>{insight.title}</strong>
                          <p>{insight.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card
                  title="Statement detail"
                  subtitle={`For ${rangeLabel}`}
                  actions={
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => download(DOWNLOADS[0])}
                      loading={busy === "profit-loss-xlsx"}
                    >
                      <Download size={14} /> Export
                    </Button>
                  }
                >
                  <StatementRow label="Sales revenue (excluding output GST)" value={profitLoss.sales_revenue} bar={revenue} max={revenue} />
                  <StatementRow label="Purchases (excluding input GST)" value={profitLoss.purchases} bar={Number(profitLoss.purchases)} max={revenue} tone="muted" />
                  <StatementRow label="Gross profit" value={profitLoss.gross_profit} variant="subtotal" />
                  <StatementRow label="Commission expense" value={profitLoss.commission_expense} tone="muted" />
                  <StatementRow label="Compliance expense" value={profitLoss.compliance_expense} tone="muted" />
                  <StatementRow label="Other sales expense" value={profitLoss.other_sales_expense} tone="muted" />
                  <StatementRow label="Fixed expenses" value={profitLoss.fixed_expenses} tone="muted" />
                  <StatementRow label="Payroll (gross + employer PF/ESI)" value={profitLoss.payroll_expense} tone="muted" />
                  <StatementRow label="Loan interest (finance cost)" value={profitLoss.interest_expense ?? 0} tone="muted" />
                  <StatementRow label="Total operating costs" value={profitLoss.total_expenses} variant="subtotal" />
                  <StatementRow label="Net profit / (loss)" value={profitLoss.net_profit} variant="total" positive={netProfit >= 0} />
                  <p className="report-note" style={{ marginTop: 14 }}>
                    Purchases are treated as a period cost because inventory and
                    cost of goods sold are not tracked. Payroll includes recorded
                    gross pay plus employer PF/ESI by pay month, whether paid or
                    unpaid.
                  </p>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "balance-sheet" && (
        <div className="tab-panel" role="tabpanel">
          <Card
            title="Balance Sheet"
            subtitle={`Derived from your records as of ${formatDate(asOfDate)}`}
            actions={
              <label className="field" style={{ margin: 0, minWidth: 170 }}>
                <span className="field-label">As of date</span>
                <input
                  type="date"
                  className="input"
                  value={asOfDate}
                  onChange={(event) => {
                    setAsOfDate(event.target.value);
                    setBalanceSheetExists(false);
                    setBalanceSheet(EMPTY_BALANCE_SHEET);
                    setSuccess(null);
                  }}
                />
              </label>
            }
          >
            <p className="report-note" style={{ marginTop: 0 }}>
              Every figure is calculated from your records: ledger entries for
              cash, receivables and equipment, open loans net of repayments,
              GST on recorded sales and purchases, and retained earnings from
              cumulative profit. Nothing here is typed in by hand.
            </p>

            {derivedLoading ? (
              <div className="report-empty">
                <strong>Calculating…</strong>
                Deriving the balance sheet from your records.
              </div>
            ) : !derivedBalance ? (
              <div className="report-empty">
                <strong>No balance sheet yet</strong>
                Pick an as-of date to calculate it.
              </div>
            ) : (
              <>
                <div className="report-hero" style={{ marginTop: 6 }}>
                  <div className="report-hero-item is-lead">
                    <label>Total assets</label>
                    <strong className="mono">
                      {formatINR(derivedTotals.assets)}
                    </strong>
                    <div className="report-hero-foot">
                      <span className="report-hero-note">
                        what the business owns
                      </span>
                    </div>
                  </div>
                  <div className="report-hero-item">
                    <label>Total liabilities</label>
                    <strong className="mono">
                      {formatINR(derivedTotals.liabilities)}
                    </strong>
                    <div className="report-hero-foot">
                      <span className="report-hero-note">what it owes</span>
                    </div>
                  </div>
                  <div className="report-hero-item">
                    <label>Total equity</label>
                    <strong className="mono">
                      {formatINR(derivedTotals.equity)}
                    </strong>
                    <div className="report-hero-foot">
                      <span className="report-hero-note">
                        capital + retained earnings
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={`report-validate ${
                    derivedBalance.balanced ? "is-ok" : "is-bad"
                  }`}
                  role="status"
                >
                  {derivedBalance.balanced ? (
                    <>
                      <CheckCircle2 size={16} /> The balance sheet balances.
                    </>
                  ) : (
                    <>
                      <AlertCircle size={16} />
                      {derivedTotals.difference > 0
                        ? `Assets exceed liabilities plus equity by ${formatINR(
                            derivedTotals.difference,
                          )}. Record the matching entry on the liabilities or equity side, for example owner capital in the Ledger.`
                        : `Liabilities plus equity exceed assets by ${formatINR(
                            Math.abs(derivedTotals.difference),
                          )}. Record the matching entry on the assets side, for example cash and bank in the Ledger.`}
                    </>
                  )}
                </div>

                <div className="report-grid-2" style={{ marginTop: 20 }}>
                  <div>
                    {(["Assets", "Liabilities", "Equity"] as const).map((group) => {
                      const fields = BALANCE_SHEET_FIELDS.filter(
                        (field) => field.group === group,
                      );
                      const groupTotal = fields.reduce(
                        (total, field) =>
                          total + (Number(derivedBalance[field.key] ?? 0) || 0),
                        0,
                      );
                      return (
                        <div className="account-group" key={group}>
                          <div className="account-group-head">
                            <h3>{group}</h3>
                            <span className="mono">{formatINR(groupTotal)}</span>
                          </div>
                          {fields.map((field) => (
                            <div className="account-row" key={field.key}>
                              <span className="account-row-label">
                                {field.label}
                              </span>
                              <span className="account-row-source">
                                {derivedBalance.sources?.[field.key] ?? "—"}
                              </span>
                              <span className="account-row-value">
                                {formatINR(derivedBalance[field.key] ?? 0)}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <Card
                      title="Exports"
                      subtitle="Snapshot as of the selected date"
                    >
                      <div className="insights">
                        <div className="insight info">
                          <span className="insight-icon">
                            <Info size={14} />
                          </span>
                          <div>
                            <strong>Downloads use the manual snapshot</strong>
                            <p>
                              Save a snapshot below to enable PDF and Excel
                              exports. Derived figures update live from your
                              records.
                            </p>
                          </div>
                        </div>
                      </div>
                      <div
                        className="report-download-actions"
                        style={{ marginTop: 16 }}
                      >
                        {DOWNLOADS.filter((def) => def.params === "asOf").map(
                          (def) => (
                            <Button
                              key={def.key}
                              variant="secondary"
                              size="sm"
                              icon={
                                def.format === "xlsx" ? (
                                  <FileSpreadsheet size={14} />
                                ) : (
                                  <FileText size={14} />
                                )
                              }
                              loading={busy === def.key}
                              disabled={!balanceSheetExists}
                              onClick={() => download(def)}
                            >
                              {def.format.toUpperCase()}
                            </Button>
                          ),
                        )}
                      </div>
                      {!balanceSheetExists && (
                        <p className="report-note">
                          The buttons above are disabled until a snapshot is
                          saved.
                        </p>
                      )}
                    </Card>

                    <Card
                      title="Manual snapshot"
                      subtitle="Enter figures by hand if you prefer"
                    >
                      <p className="report-note" style={{ marginTop: 0 }}>
                        Each save stores a dated snapshot, and assets must equal
                        liabilities plus equity.
                      </p>
                      {balanceSheetLoading ? (
                        <div className="chart-empty">Loading snapshot…</div>
                      ) : (
                        <>
                          <div className="report-field-grid">
                            {BALANCE_SHEET_FIELDS.map((field) => (
                              <label className="field" key={field.key}>
                                <span className="field-label">
                                  {field.label}
                                </span>
                                <input
                                  type="number"
                                  min={
                                    field.key === "retained_earnings"
                                      ? undefined
                                      : "0"
                                  }
                                  step="0.01"
                                  className="input"
                                  value={balanceSheet[field.key]}
                                  onChange={(event) => {
                                    setBalanceSheet((current) => ({
                                      ...current,
                                      [field.key]: event.target.value,
                                    }));
                                    setBalanceSheetExists(false);
                                    setSuccess(null);
                                  }}
                                />
                              </label>
                            ))}
                          </div>

                          <div className="report-total-bar">
                            <div className="total">
                              <span>Total assets</span>
                              <strong className="mono">
                                {formatINR(assetsTotal)}
                              </strong>
                            </div>
                            <div className="total">
                              <span>Total liabilities</span>
                              <strong className="mono">
                                {formatINR(liabilitiesTotal)}
                              </strong>
                            </div>
                            <div className="total">
                              <span>Total equity</span>
                              <strong className="mono">
                                {formatINR(equityTotal)}
                              </strong>
                            </div>
                            <div className="total">
                              <span>Liabilities + equity</span>
                              <strong className="mono">
                                {formatINR(liabilitiesTotal + equityTotal)}
                              </strong>
                            </div>
                          </div>

                          <div
                            className={`report-validate ${
                              balanceSheetBalanced ? "is-ok" : "is-bad"
                            }`}
                            role="status"
                          >
                            {!balanceAmountsValid ? (
                              <>
                                <AlertCircle size={16} /> Enter a valid amount
                                for each balance.
                              </>
                            ) : balanceSheetBalanced ? (
                              <>
                                <CheckCircle2 size={16} /> The balance sheet
                                balances.
                              </>
                            ) : (
                              <>
                                <AlertCircle size={16} /> Out of balance by{" "}
                                {formatINR(Math.abs(balanceDifference))}. Adjust
                                the figures before saving.
                              </>
                            )}
                          </div>

                          <div
                            className="report-download-actions"
                            style={{ marginTop: 14 }}
                          >
                            <Button
                              loading={busy === "balance-sheet-save"}
                              disabled={!balanceSheetBalanced}
                              onClick={saveBalanceSheet}
                            >
                              {balanceSheetExists
                                ? "Update snapshot"
                                : "Save snapshot"}
                            </Button>
                          </div>
                        </>
                      )}
                    </Card>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {tab === "registers" && (
        <div className="tab-panel" role="tabpanel">
          <div className="registers-intro">
            <div>
              <span className="report-toolbar-label">Ready to export</span>
              <p>
                Choose Excel for analysis or PDF for sharing. Reports cover{" "}
                <strong>{rangeLabel}</strong>
                {", with salary grouped by pay period "}
                <strong className="mono">{payPeriod}</strong>.
              </p>
            </div>
            <FileSpreadsheet size={22} />
          </div>
          <h2 className="report-section-title">Your registers</h2>
          <div className="report-grid">
            {REGISTER_GROUPS.map((group) => (
              <DownloadCard
                key={group.title}
                title={group.title}
                defs={group.keys
                  .map((key) => RANGE_REPORTS.find((def) => def.key === key))
                  .filter((def): def is DownloadDef => Boolean(def))}
                busy={busy}
                onDownload={download}
              />
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

const BAR_COLORS = [
  "var(--brand-500)",
  "var(--brand-400)",
  "var(--brand-300)",
  "#0891b2",
  "#7c3aed",
  "#d97706",
  "#64748b",
];

function DeltaBadge({
  value,
  suffix = "%",
  invert = false,
  precision = 1,
}: {
  value: number | null;
  suffix?: string;
  invert?: boolean;
  precision?: number;
}) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="report-hero-note">no comparison</span>;
  }
  const flat = Math.abs(value) < 0.05;
  const up = value > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`delta ${flat ? "is-flat" : up ? "up" : "down"}${
        invert ? " is-inverted" : ""
      }`}
    >
      <Icon size={12} />
      {flat ? "flat" : `${Math.abs(value).toFixed(precision)}${suffix}`}
    </span>
  );
}

function StackedBar({
  segments,
  total,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
}) {
  const safeTotal = total > 0 ? total : 1;
  return (
    <div
      style={{
        display: "flex",
        height: 34,
        borderRadius: 999,
        overflow: "hidden",
        background: "var(--slate-100)",
      }}
      role="img"
      aria-label={segments
        .map(
          (s) =>
            `${s.label}: ${formatINR(s.value)} (${(
              (s.value / safeTotal) *
              100
            ).toFixed(1)}%)`,
        )
        .join(", ")}
    >
      {segments.map((segment) => {
        const pct = (Math.max(segment.value, 0) / safeTotal) * 100;
        if (pct <= 0) return null;
        return (
          <div
            key={segment.label}
            style={{
              width: `${pct}%`,
              background: segment.color,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: 11.5,
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              transition: "width 360ms var(--ease)",
            }}
            title={`${segment.label}: ${formatINR(segment.value)}`}
          >
            {pct > 12 ? `${pct.toFixed(0)}%` : ""}
          </div>
        );
      })}
    </div>
  );
}

function StatementRow({
  label,
  value,
  variant,
  tone,
  positive,
  bar,
  max,
}: {
  label: string;
  value: number | string;
  variant?: "subtotal" | "total";
  tone?: "muted";
  positive?: boolean;
  bar?: number;
  max?: number;
}) {
  const numeric = Number(value);
  const pct = bar !== undefined && max ? Math.min((bar / max) * 100, 100) : null;
  return (
    <>
      <div
        className={`report-statement-row${variant ? ` is-${variant}` : ""}${
          tone ? " is-offset" : ""
        }`}
      >
        <span>{label}</span>
        <span
          className="mono"
          style={
            variant === "total" && positive !== undefined
              ? {
                  color: positive
                    ? "var(--color-success-strong)"
                    : "var(--color-danger-strong)",
                }
              : undefined
          }
        >
          {formatINR(numeric)}
        </span>
      </div>
      {pct !== null && pct > 0 && variant !== "total" && (
        <div className="report-bar">
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
    </>
  );
}

function ExportMenu({
  open,
  onToggle,
  registerRef,
  label,
  items,
  busy,
  onDownload,
}: {
  open: boolean;
  onToggle: () => void;
  registerRef: (node: HTMLDivElement | null) => void;
  label: string;
  items: DownloadDef[];
  busy: string | null;
  onDownload: (def: DownloadDef) => void;
}) {
  return (
    <div className="menu" ref={registerRef}>
      <Button
        variant="secondary"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        icon={<Download size={15} />}
      >
        {label}
      </Button>
      {open && (
        <div className="menu-panel" role="menu">
          {["xlsx", "pdf"].map((format) => (
            <div key={format}>
              {format === "pdf" && <div className="menu-sep" />}
              <div className="menu-label">
                {format === "xlsx" ? "Spreadsheets" : "PDF documents"}
              </div>
              {items
                .filter((item) => item.format === format)
                .map((def) => (
                  <button
                    key={def.key}
                    className="menu-item"
                    role="menuitem"
                    disabled={busy === def.key}
                    onClick={() => onDownload(def)}
                  >
                    {def.format === "xlsx" ? (
                      <FileSpreadsheet size={15} />
                    ) : (
                      <FileText size={15} />
                    )}
                    <span className="menu-item-text">
                      {def.title}
                      <small>{def.description}</small>
                    </span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DownloadCard({
  title,
  defs,
  busy,
  onDownload,
}: {
  title: string;
  defs: DownloadDef[];
  busy: string | null;
  onDownload: (def: DownloadDef) => void;
}) {
  const description =
    defs.find((def) => def.format === "xlsx")?.description ??
    defs[0]?.description;
  return (
    <Card padded>
      <div className="report-download-card">
        <div className="report-download-head">
          <div>
            <FileSpreadsheet size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="report-download-title">{title}</span>
            <p className="report-download-desc">{description}</p>
          </div>
        </div>
        <div className="report-download-actions">
          {defs.map((def) => (
            <Button
              key={def.key}
              size="sm"
              variant="secondary"
              icon={
                <span className={`register-format-icon is-${def.format}`}>
                  {def.format === "xlsx" ? (
                    <FileSpreadsheet size={14} />
                  ) : (
                    <FileText size={14} />
                  )}
                </span>
              }
              loading={busy === def.key}
              onClick={() => onDownload(def)}
            >
              {def.format.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  );
}