import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import Table, { type Column } from '../components/ui/Table';
import { api, apiErrorMessage } from '../lib/api';
import { formatDate, formatINR, todayISO } from '../lib/format';

type Side = 'asset' | 'liability' | 'equity';

interface CategoryOption {
  value: string;
  label: string;
  side: Side;
}

type CategoryMap = Record<Side, CategoryOption[]>;

interface LedgerEntry {
  id: number;
  category: string;
  name: string;
  amount: string;
  entry_date: string;
  notes: string | null;
  is_active: boolean;
  created_by: string | null;
}

interface LedgerSummary {
  as_of_date: string;
  categories: { category: string; label: string; side: Side; total: string; count: number }[];
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
}

interface Loan {
  id: number;
  lender: string;
  loan_type: string;
  purpose: string | null;
  principal_amount: string;
  interest_rate: string;
  tenure_months: number;
  emi_amount: string;
  start_date: string;
  notes: string | null;
  status: 'active' | 'closed';
  outstanding_principal: string;
  total_repaid: string;
  total_interest_paid: string;
  created_by: string | null;
}

interface Repayment {
  id: number;
  loan_id: number;
  repayment_date: string;
  amount: string;
  principal_component: string;
  interest_component: string;
  notes: string | null;
}

interface LoanSummary {
  as_of_date: string;
  total_disbursed: string;
  total_outstanding: string;
  total_repaid: string;
  total_interest_paid: string;
  active_count: number;
  closed_count: number;
}

type Tab = Side | 'loans';

const TAB_LABEL: Record<Tab, string> = {
  asset: 'Assets',
  liability: 'Liabilities',
  equity: 'Equity',
  loans: 'Loans',
};

const LOAN_TYPES = [
  { value: 'term_loan', label: 'Term loan' },
  { value: 'working_capital', label: 'Working capital' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'vehicle', label: 'Vehicle' },
  { value: 'other', label: 'Other' },
];

const emptyEntry = {
  category: 'cash_and_bank',
  name: '',
  amount: '',
  entry_date: todayISO(),
  notes: '',
  is_active: true,
};

const emptyLoan = {
  lender: '',
  loan_type: 'term_loan',
  purpose: '',
  principal_amount: '',
  interest_rate: '',
  tenure_months: '',
  emi_amount: '',
  start_date: todayISO(),
  notes: '',
};

const emptyRepayment = {
  repayment_date: todayISO(),
  amount: '',
  principal_component: '',
  interest_component: '',
  notes: '',
};

export default function Ledger() {
  const [tab, setTab] = useState<Tab>('asset');
  const [categories, setCategories] = useState<CategoryMap>({ asset: [], liability: [], equity: [] });

  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [summary, setSummary] = useState<LedgerSummary | null>(null);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loanSummary, setLoanSummary] = useState<LoanSummary | null>(null);
  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [selectedLoanId, setSelectedLoanId] = useState<number | null>(null);

  const [showEntryForm, setShowEntryForm] = useState(false);
  const [showLoanForm, setShowLoanForm] = useState(false);
  const [showRepayForm, setShowRepayForm] = useState(false);

  const [entryForm, setEntryForm] = useState({ ...emptyEntry });
  const [loanForm, setLoanForm] = useState({ ...emptyLoan });
  const [repayForm, setRepayForm] = useState({ ...emptyRepayment });

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const today = todayISO();

  const loadEntries = async () => {
    try {
      const [entriesRes, summaryRes] = await Promise.all([
        api.get<LedgerEntry[]>('/ledger', { params: { include_inactive: true } }),
        api.get<LedgerSummary>(`/ledger/summary`, { params: { as_of_date: today } }),
      ]);
      setEntries(entriesRes.data);
      setSummary(summaryRes.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const loadLoans = async () => {
    try {
      const [loansRes, summaryRes] = await Promise.all([
        api.get<Loan[]>('/loans'),
        api.get<LoanSummary>(`/loans/summary`, { params: { as_of_date: today } }),
      ]);
      setLoans(loansRes.data);
      setLoanSummary(summaryRes.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  useEffect(() => {
    api
      .get<CategoryMap>('/ledger/categories')
      .then((r) => setCategories(r.data))
      .catch((err) => setError(apiErrorMessage(err)));
    loadEntries();
    loadLoans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switching tabs re-fetches the relevant data. The mount fetch above already
  // covered the first tab, so skip it to avoid a duplicate request.
  const firstTabRender = useRef(true);
  useEffect(() => {
    if (firstTabRender.current) {
      firstTabRender.current = false;
      return;
    }
    if (tab === 'loans') {
      loadLoans();
      setSelectedLoanId(null);
      setRepayments([]);
      setShowRepayForm(false);
      return;
    }
    // The form's category must follow the side being viewed, otherwise a new
    // entry could be filed under the previous tab's category.
    setEntryForm((f) => ({ ...f, category: categories[tab]?.[0]?.value ?? f.category }));
    loadEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const selectedLoan = useMemo(
    () => loans.find((l) => l.id === selectedLoanId) ?? null,
    [loans, selectedLoanId],
  );

  const openLoan = async (loan: Loan) => {
    setSelectedLoanId(loan.id);
    setShowRepayForm(false);
    try {
      const { data } = await api.get<Repayment[]>(`/loans/${loan.id}/repayments`);
      setRepayments(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const resetLoanView = () => {
    setSelectedLoanId(null);
    setRepayments([]);
    setShowRepayForm(false);
  };

  // --- entry form ------------------------------------------------------
  const setEntry = (k: keyof typeof entryForm, v: string | boolean) =>
    setEntryForm((f) => ({ ...f, [k]: v }));

  const onEntrySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post('/ledger', {
        category: entryForm.category,
        name: entryForm.name,
        amount: Number(entryForm.amount || 0),
        entry_date: entryForm.entry_date,
        notes: entryForm.notes || null,
        is_active: entryForm.is_active,
      });
      setEntryForm({ ...emptyEntry, category: entryForm.category });
      setShowEntryForm(false);
      await loadEntries();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const removeEntry = async (id: number) => {
    if (!confirm('Delete this ledger entry?')) return;
    try {
      await api.delete(`/ledger/${id}`);
      await loadEntries();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  const toggleEntry = async (entry: LedgerEntry) => {
    try {
      await api.patch(`/ledger/${entry.id}`, { is_active: !entry.is_active });
      await loadEntries();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  // --- loan form -------------------------------------------------------
  const setLoan = (k: keyof typeof loanForm, v: string) =>
    setLoanForm((f) => ({ ...f, [k]: v }));

  const onLoanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post('/loans', {
        lender: loanForm.lender,
        loan_type: loanForm.loan_type,
        purpose: loanForm.purpose || null,
        principal_amount: Number(loanForm.principal_amount || 0),
        interest_rate: Number(loanForm.interest_rate || 0),
        tenure_months: Number(loanForm.tenure_months || 0),
        emi_amount: Number(loanForm.emi_amount || 0),
        start_date: loanForm.start_date,
        notes: loanForm.notes || null,
      });
      setLoanForm({ ...emptyLoan });
      setShowLoanForm(false);
      await loadLoans();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const removeLoan = async (loan: Loan) => {
    if (!confirm(`Delete the loan from ${loan.lender}? Its repayments go too.`)) return;
    try {
      await api.delete(`/loans/${loan.id}`);
      if (selectedLoanId === loan.id) resetLoanView();
      await loadLoans();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  // --- repayment form --------------------------------------------------
  const setRepay = (k: keyof typeof repayForm, v: string) =>
    setRepayForm((f) => ({ ...f, [k]: v }));

  const onRepaySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLoan) return;
    setError(null);
    setSubmitting(true);
    try {
      const amount = Number(repayForm.amount || 0);
      let principal = Number(repayForm.principal_component || 0);
      let interest = Number(repayForm.interest_component || 0);
      // Leave the split blank to book the whole payment against principal.
      if (principal === 0 && interest === 0) principal = amount;
      await api.post(`/loans/${selectedLoan.id}/repayments`, {
        repayment_date: repayForm.repayment_date,
        amount,
        principal_component: principal,
        interest_component: interest,
        notes: repayForm.notes || null,
      });
      setRepayForm({ ...emptyRepayment });
      setShowRepayForm(false);
      await loadLoans();
      const { data } = await api.get<Repayment[]>(`/loans/${selectedLoan.id}/repayments`);
      setRepayments(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const removeRepayment = async (id: number) => {
    if (!confirm('Delete this repayment? The loan balance will be recalculated.')) return;
    try {
      await api.delete(`/loans/repayments/${id}`);
      if (selectedLoan) {
        const { data } = await api.get<Repayment[]>(`/loans/${selectedLoan.id}/repayments`);
        setRepayments(data);
      }
      await loadLoans();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  };

  // --- columns ---------------------------------------------------------
  const visibleCategories = categories[tab === 'equity' ? 'equity' : (tab as Side)] ?? [];

  const entryColumns: Column<LedgerEntry>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.entry_date) },
    { key: 'name', header: 'Name', render: (r) => <strong>{r.name}</strong> },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => <span className="mono">{formatINR(r.amount)}</span>,
    },
    { key: 'notes', header: 'Notes', render: (r) => r.notes || '—' },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <button
          className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}
          onClick={() => toggleEntry(r)}
          title={r.is_active ? 'Click to archive (excluded from totals)' : 'Click to restore'}
        >
          {r.is_active ? 'Active' : 'Archived'}
        </button>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <button className="icon-btn" onClick={() => removeEntry(r.id)} aria-label="Delete">
          <Trash2 size={15} />
        </button>
      ),
    },
  ];

  const loanColumns: Column<Loan>[] = [
    { key: 'date', header: 'Start', render: (r) => formatDate(r.start_date) },
    { key: 'lender', header: 'Lender', render: (r) => <strong>{r.lender}</strong> },
    {
      key: 'type',
      header: 'Type',
      render: (r) => LOAN_TYPES.find((t) => t.value === r.loan_type)?.label ?? r.loan_type,
    },
    {
      key: 'principal',
      header: 'Principal',
      align: 'right',
      render: (r) => <span className="mono">{formatINR(r.principal_amount)}</span>,
    },
    {
      key: 'rate',
      header: 'Rate',
      align: 'right',
      render: (r) => <span className="mono">{Number(r.interest_rate)}%</span>,
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      align: 'right',
      render: (r) => <strong className="mono">{formatINR(r.outstanding_principal)}</strong>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span className={`badge ${r.status === 'active' ? 'badge-warning' : 'badge-success'}`}>
          {r.status === 'active' ? 'Active' : 'Closed'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <Button size="sm" variant="secondary" onClick={() => openLoan(r)}>
            Repayments
          </Button>
          <button className="icon-btn" onClick={() => removeLoan(r)} aria-label="Delete">
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  const repaymentColumns: Column<Repayment>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.repayment_date) },
    {
      key: 'amount',
      header: 'Payment',
      align: 'right',
      render: (r) => <span className="mono">{formatINR(r.amount)}</span>,
    },
    {
      key: 'principal',
      header: 'Principal',
      align: 'right',
      render: (r) => <span className="mono">{formatINR(r.principal_component)}</span>,
    },
    {
      key: 'interest',
      header: 'Interest',
      align: 'right',
      render: (r) => <span className="mono">{formatINR(r.interest_component)}</span>,
    },
    { key: 'notes', header: 'Notes', render: (r) => r.notes || '—' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <button className="icon-btn" onClick={() => removeRepayment(r.id)} aria-label="Delete">
          <Trash2 size={15} />
        </button>
      ),
    },
  ];

  const sideTotal = (side: Side): string => {
    if (!summary) return '0';
    if (side === 'asset') return summary.total_assets;
    if (side === 'liability') return summary.total_liabilities;
    return summary.total_equity;
  };

  const sideCount = (side: Side): number =>
    summary?.categories
      .filter((c) => c.side === side)
      .reduce((n, c) => n + c.count, 0) ?? 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ledger</h1>
          <p className="page-subtitle">
            Assets, liabilities and equity, plus enterprise loans
          </p>
        </div>
        <div className="page-actions">
          {tab === 'loans' ? (
            <Button
              variant={showLoanForm ? 'secondary' : 'primary'}
              icon={<Plus size={15} />}
              onClick={() => setShowLoanForm((s) => !s)}
            >
              {showLoanForm ? 'Cancel' : 'New Loan'}
            </Button>
          ) : (
            <Button
              variant={showEntryForm ? 'secondary' : 'primary'}
              icon={<Plus size={15} />}
              onClick={() => setShowEntryForm((s) => !s)}
            >
              {showEntryForm ? 'Cancel' : 'New Entry'}
            </Button>
          )}
        </div>
      </div>

      {error && <div className="login-error" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="tabs">
        {(['asset', 'liability', 'equity', 'loans'] as Tab[]).map((t) => (
          <button
            key={t}
            className={`tab${tab === t ? ' tab-active' : ''}`}
            onClick={() => setTab(t)}
          >
            {TAB_LABEL[t]}
            {t !== 'loans' && (
              <span className="mono" style={{ opacity: 0.7 }}>
                {formatINR(sideTotal(t))}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab !== 'loans' && (
        <div className="report-grid" style={{ marginBottom: 20 }}>
          <Card>
            <div className="report-statement-row">
              <span>
                {TAB_LABEL[tab]} total
              </span>
              <span className="mono">{formatINR(sideTotal(tab))}</span>
            </div>
            <div className="report-statement-row">
              <span>Categories</span>
              <span className="mono">{sideCount(tab)}</span>
            </div>
            <div className="report-statement-row is-total">
              <span>Assets less liabilities</span>
              <span className="mono">
                {formatINR(Number(sideTotal('asset')) - Number(sideTotal('liability')))}
              </span>
            </div>
            <p style={{ marginTop: 12, color: 'var(--text-muted)', fontSize: 12.5 }}>
              These totals feed the balance sheet under Reports. Archived entries are
              left out of the figures.
            </p>
          </Card>
        </div>
      )}

      {tab !== 'loans' && (
        <>
          {showEntryForm && (
            <Card title={`New ${TAB_LABEL[tab].toLowerCase()} entry`}>
              <form onSubmit={onEntrySubmit}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
                  <Select
                    label="Category"
                    value={entryForm.category}
                    onChange={(e) => setEntry('category', e.target.value)}
                  >
                    {visibleCategories.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Name"
                    value={entryForm.name}
                    onChange={(e) => setEntry('name', e.target.value)}
                    placeholder="e.g. HDFC Current A/C"
                    required
                  />
                  <Input
                    label="Amount"
                    type="number"
                    step="0.01"
                    value={entryForm.amount}
                    onChange={(e) => setEntry('amount', e.target.value)}
                    required
                  />
                  <Input
                    label="Date"
                    type="date"
                    value={entryForm.entry_date}
                    onChange={(e) => setEntry('entry_date', e.target.value)}
                    required
                  />
                  <Input
                    label="Notes"
                    value={entryForm.notes}
                    onChange={(e) => setEntry('notes', e.target.value)}
                  />
                </div>
                <div style={{ marginTop: 18, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <Button variant="secondary" type="button" onClick={() => setShowEntryForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={submitting}>
                    Save Entry
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <div style={{ marginTop: showEntryForm ? 20 : 0 }}>
            <Card
              title={TAB_LABEL[tab]}
              subtitle={`${entries.filter((e) => visibleCategories.some((c) => c.value === e.category)).length} entries`}
              padded={false}
            >
              <Table
                columns={entryColumns}
                rows={entries.filter((e) =>
                  visibleCategories.some((c) => c.value === e.category),
                )}
                empty={`No ${TAB_LABEL[tab].toLowerCase()} recorded yet.`}
              />
            </Card>
          </div>
        </>
      )}

      {tab === 'loans' && (
        <>
          {showLoanForm && (
            <Card title="New Loan">
              <form onSubmit={onLoanSubmit}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
                  <Input
                    label="Lender"
                    value={loanForm.lender}
                    onChange={(e) => setLoan('lender', e.target.value)}
                    required
                  />
                  <Select
                    label="Loan type"
                    value={loanForm.loan_type}
                    onChange={(e) => setLoan('loan_type', e.target.value)}
                  >
                    {LOAN_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Purpose"
                    value={loanForm.purpose}
                    onChange={(e) => setLoan('purpose', e.target.value)}
                  />
                  <Input
                    label="Principal amount"
                    type="number"
                    step="0.01"
                    value={loanForm.principal_amount}
                    onChange={(e) => setLoan('principal_amount', e.target.value)}
                    required
                  />
                  <Input
                    label="Interest rate (% per year)"
                    type="number"
                    step="0.001"
                    value={loanForm.interest_rate}
                    onChange={(e) => setLoan('interest_rate', e.target.value)}
                  />
                  <Input
                    label="Tenure (months)"
                    type="number"
                    step="1"
                    value={loanForm.tenure_months}
                    onChange={(e) => setLoan('tenure_months', e.target.value)}
                  />
                  <Input
                    label="EMI"
                    type="number"
                    step="0.01"
                    value={loanForm.emi_amount}
                    onChange={(e) => setLoan('emi_amount', e.target.value)}
                  />
                  <Input
                    label="Start date"
                    type="date"
                    value={loanForm.start_date}
                    onChange={(e) => setLoan('start_date', e.target.value)}
                    required
                  />
                  <Input
                    label="Notes"
                    value={loanForm.notes}
                    onChange={(e) => setLoan('notes', e.target.value)}
                  />
                </div>
                <div style={{ marginTop: 18, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <Button variant="secondary" type="button" onClick={() => setShowLoanForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={submitting}>
                    Save Loan
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {loanSummary && (
            <div className="report-grid" style={{ marginBottom: showLoanForm ? 20 : 0 }}>
              <Card title="Loan position">
                <div className="report-statement-row">
                  <span>Total disbursed</span>
                  <span className="mono">{formatINR(loanSummary.total_disbursed)}</span>
                </div>
                <div className="report-statement-row">
                  <span>Total repaid (principal)</span>
                  <span className="mono">{formatINR(loanSummary.total_repaid)}</span>
                </div>
                <div className="report-statement-row">
                  <span>Interest paid</span>
                  <span className="mono">{formatINR(loanSummary.total_interest_paid)}</span>
                </div>
                <div className="report-statement-row is-total">
                  <span>Outstanding</span>
                  <span className="mono">{formatINR(loanSummary.total_outstanding)}</span>
                </div>
                <div className="report-statement-row">
                  <span>Active / closed</span>
                  <span className="mono">
                    {loanSummary.active_count} / {loanSummary.closed_count}
                  </span>
                </div>
              </Card>
            </div>
          )}

          <div style={{ marginTop: loanSummary || showLoanForm ? 20 : 0 }}>
            <Card title="Loans" padded={false}>
              <Table columns={loanColumns} rows={loans} empty="No loans recorded yet." />
            </Card>
          </div>

          {selectedLoan && (
            <div style={{ marginTop: 20 }}>
              <Card
                title={`Repayments — ${selectedLoan.lender}`}
                subtitle={`Outstanding ${formatINR(selectedLoan.outstanding_principal)} · interest ${formatINR(
                  selectedLoan.total_interest_paid,
                )}`}
                actions={
                  <Button
                    size="sm"
                    variant={showRepayForm ? 'secondary' : 'primary'}
                    icon={<Plus size={14} />}
                    onClick={() => setShowRepayForm((s) => !s)}
                  >
                    {showRepayForm ? 'Cancel' : 'Record Repayment'}
                  </Button>
                }
              >
                {showRepayForm && (
                  <form onSubmit={onRepaySubmit} style={{ marginBottom: 20 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
                      <Input
                        label="Date"
                        type="date"
                        value={repayForm.repayment_date}
                        onChange={(e) => setRepay('repayment_date', e.target.value)}
                        required
                      />
                      <Input
                        label="Amount paid"
                        type="number"
                        step="0.01"
                        value={repayForm.amount}
                        onChange={(e) => setRepay('amount', e.target.value)}
                        required
                      />
                      <Input
                        label="Principal part"
                        type="number"
                        step="0.01"
                        value={repayForm.principal_component}
                        onChange={(e) => setRepay('principal_component', e.target.value)}
                        hint="Leave blank to apply all to principal"
                      />
                      <Input
                        label="Interest part"
                        type="number"
                        step="0.01"
                        value={repayForm.interest_component}
                        onChange={(e) => setRepay('interest_component', e.target.value)}
                      />
                    </div>
                    <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                      <Button variant="secondary" type="button" onClick={() => setShowRepayForm(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" loading={submitting}>
                        Save Repayment
                      </Button>
                    </div>
                  </form>
                )}
                <Table
                  columns={repaymentColumns}
                  rows={repayments}
                  empty="No repayments recorded for this loan yet."
                />
              </Card>
            </div>
          )}
        </>
      )}
    </>
  );
}