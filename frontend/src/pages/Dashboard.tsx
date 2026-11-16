import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  Building2,
  IndianRupee,
  Landmark,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import StatTile from "../components/ui/StatTile";
import { api, apiErrorMessage } from "../lib/api";
import {
  endOfMonthISO,
  firstOfMonthISO,
  formatDate,
  formatINR,
  formatMonth,
  startOfMonthISO,
  todayISO,
} from "../lib/format";

interface Summary {
  period_start: string;
  period_end: string;
  total_transaction_value: string;
  total_tds: string;
  total_gst_payable: string;
  total_commission: string;
  total_compliance: string;
  total_other: string;
  total_charges: string;
  total_net_payable: string;
  total_purchases: string;
  total_fixed_expenses: string;
  total_salary_paid: string;
  net_position: string;
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  operating_position: string;
}

interface ProfitLoss {
  start: string;
  end: string;
  sales_revenue: string;
  purchases: string;
  gross_profit: string;
  total_expenses: string;
  interest_expense?: string;
  net_profit: string;
}

const PL_ROWS: { key: keyof ProfitLoss; label: string; strong?: boolean }[] = [
  { key: "sales_revenue", label: "Sales revenue" },
  { key: "purchases", label: "Purchases" },
  { key: "gross_profit", label: "Gross profit", strong: true },
  { key: "total_expenses", label: "Total expenses" },
  { key: "net_profit", label: "Net profit / (loss)", strong: true },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const [start, setStart] = useState(firstOfMonthISO());
  const [end, setEnd] = useState(todayISO());
  const [data, setData] = useState<Summary | null>(null);
  const [monthlyPl, setMonthlyPl] = useState<ProfitLoss | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [plLoading, setPlLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<Summary>("/reports/dashboard", {
        params: { start, end },
      });
      setData(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // The monthly P&L card covers the whole calendar month that contains the
  // period end date, so it stays meaningful whatever range was picked.
  const monthStart = startOfMonthISO(end);
  const monthEnd = endOfMonthISO(end);

  const loadMonthlyPl = async () => {
    if (!end) return;
    setPlLoading(true);
    try {
      const { data } = await api.get<ProfitLoss>("/reports/profit-loss", {
        params: { start: monthStart, end: monthEnd },
      });
      setMonthlyPl(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setPlLoading(false);
    }
  };

  const applyRange = async () => {
    await load();
    await loadMonthlyPl();
  };

  useEffect(() => {
    load();
    loadMonthlyPl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const netPosition = Number(data?.net_position ?? 0);
  const positive = netPosition >= 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            {data
              ? `${formatDate(data.period_start)} – ${formatDate(data.period_end)}`
              : "Loading…"}
          </p>
        </div>
        <div className="page-actions">
          <input
            type="date"
            className="input"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <span style={{ color: "var(--text-muted)" }}>→</span>
          <input
            type="date"
            className="input"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
          <Button onClick={applyRange} loading={loading || plLoading}>
            Apply
          </Button>
        </div>
      </div>

      {error && (
        <div className="login-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="grid-stats">
        <StatTile
          label="Transaction Value"
          value={formatINR(data?.total_transaction_value ?? 0)}
          icon={<TrendingUp size={18} />}
        />
        <StatTile
          label="TDS (0.1%)"
          value={formatINR(data?.total_tds ?? 0)}
          icon={<ArrowDownRight size={18} />}
          tone="warning"
        />
        <StatTile
          label="GST Payable (5%)"
          value={formatINR(data?.total_gst_payable ?? 0)}
          tone="warning"
        />
        <StatTile
          label="Commission"
          value={formatINR(data?.total_commission ?? 0)}
          icon={<IndianRupee size={18} />}
        />
        <StatTile
          label="Compliance"
          value={formatINR(data?.total_compliance ?? 0)}
        />
        <StatTile
          label="Other Deductions"
          value={formatINR(data?.total_other ?? 0)}
        />
        <StatTile
          label="Total Charges"
          value={formatINR(data?.total_charges ?? 0)}
          tone="danger"
          icon={<Receipt size={18} />}
        />
        <StatTile
          label="Purchases"
          value={formatINR(data?.total_purchases ?? 0)}
          icon={<Receipt size={18} />}
        />
        <StatTile
          label="Fixed Expenses"
          value={formatINR(data?.total_fixed_expenses ?? 0)}
          tone="danger"
        />
        <StatTile
          label="Salary Paid"
          value={formatINR(data?.total_salary_paid ?? 0)}
          tone="danger"
        />
      </div>

      <div className="grid-3">
        <Card
          title="Monthly Profit and Loss"
          subtitle={`Full month ${formatMonth(end)} · ${formatDate(
            monthStart,
          )} – ${formatDate(monthEnd)}`}
          actions={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate("/reports")}
            >
              Open Reports
            </Button>
          }
        >
          {plLoading && !monthlyPl ? (
            <p style={{ color: "var(--text-muted)", margin: 0 }}>Loading…</p>
          ) : !monthlyPl ? (
            <div className="table-empty">
              No profit and loss for {formatMonth(end)} yet.
            </div>
          ) : (
            <>
              <div
                className="mono"
                style={{
                  fontSize: 30,
                  fontWeight: 700,
                  marginBottom: 14,
                  color:
                    Number(monthlyPl.net_profit) >= 0
                      ? "var(--color-success)"
                      : "var(--color-danger)",
                }}
              >
                {formatINR(monthlyPl.net_profit)}
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    marginLeft: 8,
                    color: "var(--text-muted)",
                  }}
                >
                  net profit
                </span>
              </div>
              {PL_ROWS.map((row) => (
                <div
                  key={row.key}
                  className={`report-statement-row${
                    row.strong ? " is-subtotal" : ""
                  }`}
                >
                  <span>{row.label}</span>
                  <span className="mono">{formatINR(monthlyPl[row.key] ?? 0)}</span>
                </div>
              ))}
            </>
          )}
        </Card>

        <Card
          title="Net Position"
          subtitle={`Assets less liabilities as of ${formatDate(end)}`}
        >
          <div
            className="mono"
            style={{
              fontSize: 32,
              fontWeight: 700,
              color: positive ? "var(--color-success)" : "var(--color-danger)",
            }}
          >
            {formatINR(data?.net_position ?? 0)}
          </div>
          <div className="report-statement-row" style={{ marginTop: 14 }}>
            <span>
              <Building2 size={13} style={{ verticalAlign: -2, marginRight: 6 }} />
              Total assets
            </span>
            <span className="mono">{formatINR(data?.total_assets ?? 0)}</span>
          </div>
          <div className="report-statement-row">
            <span>
              <Landmark size={13} style={{ verticalAlign: -2, marginRight: 6 }} />
              Total liabilities
            </span>
            <span className="mono">{formatINR(data?.total_liabilities ?? 0)}</span>
          </div>
          <div className="report-statement-row">
            <span>
              <Wallet size={13} style={{ verticalAlign: -2, marginRight: 6 }} />
              Owner capital plus retained earnings
            </span>
            <span className="mono">{formatINR(data?.total_equity ?? 0)}</span>
          </div>
          <div className="report-statement-row is-subtotal">
            <span>Operating position for this range</span>
            <span className="mono">
              {formatINR(data?.operating_position ?? 0)}
            </span>
          </div>
          <p
            style={{ color: "var(--text-muted)", fontSize: 12.5, marginTop: 10 }}
          >
            Assets and liabilities come from the Ledger, loans and recorded GST.
            The operating position is net receivable less purchases, fixed
            expenses and salary paid for the selected range.
          </p>
        </Card>

        <Card title="Sales Composition" subtitle="Current period">
          <CompositionBars data={data} />
        </Card>
      </div>
    </>
  );
}

function CompositionBars({ data }: { data: Summary | null }) {
  if (!data) return <div className="table-empty">No data.</div>;

  const rows = [
    {
      label: "Commission",
      value: Number(data.total_commission),
      color: "#1e3a5f",
    },
    {
      label: "Compliance",
      value: Number(data.total_compliance),
      color: "#2563eb",
    },
    { label: "Other", value: Number(data.total_other), color: "#7c3aed" },
    { label: "TDS", value: Number(data.total_tds), color: "#d97706" },
    { label: "GST", value: Number(data.total_gst_payable), color: "#0891b2" },
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {rows.map((r) => (
        <div key={r.label}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 6,
              fontSize: 12.5,
            }}
          >
            <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
            <span className="mono" style={{ color: "var(--text-strong)" }}>
              {formatINR(r.value)}
            </span>
          </div>
          <div
            style={{
              height: 8,
              background: "var(--bg-muted)",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${(r.value / max) * 100}%`,
                height: "100%",
                background: r.color,
                transition: "width .4s ease",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
