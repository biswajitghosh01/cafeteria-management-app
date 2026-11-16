import { useEffect, useState } from 'react';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import { branding } from '../config/branding.config';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';

interface ServerSettings { app_name: string; environment: string; database: string }

interface BrandingSettings {
  company_name: string;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  statutory: {
    pf_label: string;
    esi_label: string;
    withholding_tax_label: string;
    output_tax_label: string;
    income_tax_label: string;
    pf_employee_rate: string;
    pf_employer_rate: string;
    esi_employee_rate: string;
    esi_employer_rate: string;
    withholding_tax_rate: string;
    output_tax_rate: string;
    service_tax_rate: string;
  };
}

const pct = (rate: string): string => {
  const n = Number(rate);
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
};

export default function Settings() {
  const [srv, setSrv] = useState<ServerSettings | null>(null);
  const [brand, setBrand] = useState<BrandingSettings | null>(null);

  useEffect(() => {
    api.get<ServerSettings>('/settings/server').then(({ data }) => setSrv(data)).catch(() => {});
    api.get<BrandingSettings>('/settings/branding').then(({ data }) => setBrand(data)).catch(() => {});
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Branding is embedded at build time</p>
        </div>
      </div>
      <Card title="Company Branding" subtitle="From VITE_* environment variables" padded>
        <div className="kv"><span>Company Name</span><code>{branding.companyName}</code></div>
        <div className="kv"><span>Company ID</span><code>{branding.companyId}</code></div>
        <div className="kv"><span>Title Modifier</span><code>{branding.titleModifier}</code></div>
        <div className="kv"><span>GSTIN</span><code>{branding.gstin || '—'}</code></div>
        <div className="kv"><span>PAN</span><code>{branding.pan || '—'}</code></div>
        <div className="kv"><span>Contact Email</span><code>{branding.contactEmail || '—'}</code></div>
        <div className="kv"><span>Contact Phone</span><code>{branding.contactPhone || '—'}</code></div>
      </Card>

      <div style={{ marginTop: 20 }}>
        <Card title="Currency & Locale" subtitle="From CURRENCY_* / LOCALE environment variables" padded>
          {brand ? (
            <>
              <div className="kv"><span>Currency</span><code>{brand.currency_code} ({brand.currency_symbol})</code></div>
              <div className="kv"><span>Locale</span><code>{brand.locale}</code></div>
              <div className="kv"><span>Sample amount</span><code>{formatMoney(1234567.5)}</code></div>
            </>
          ) : <div className="table-empty">Loading…</div>}
        </Card>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Statutory Configuration" subtitle="Rates and labels from STAT_* / LABEL_* environment variables" padded>
          {brand ? (
            <>
              <div className="kv">
                <span>{brand.statutory.pf_label} (Employee / Employer)</span>
                <code>{pct(brand.statutory.pf_employee_rate)} / {pct(brand.statutory.pf_employer_rate)}</code>
              </div>
              <div className="kv">
                <span>{brand.statutory.esi_label} (Employee / Employer)</span>
                <code>{pct(brand.statutory.esi_employee_rate)} / {pct(brand.statutory.esi_employer_rate)}</code>
              </div>
              <div className="kv">
                <span>{brand.statutory.withholding_tax_label} rate</span>
                <code>{pct(brand.statutory.withholding_tax_rate)}</code>
              </div>
              <div className="kv">
                <span>{brand.statutory.output_tax_label} rate</span>
                <code>{pct(brand.statutory.output_tax_rate)}</code>
              </div>
              <div className="kv">
                <span>Service {brand.statutory.output_tax_label} rate</span>
                <code>{pct(brand.statutory.service_tax_rate)}</code>
              </div>
              <div className="kv"><span>Income Tax label</span><code>{brand.statutory.income_tax_label}</code></div>
            </>
          ) : <div className="table-empty">Loading…</div>}
        </Card>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Server" subtitle="From /api/settings/server" padded>
          {srv ? (
            <>
              <div className="kv"><span>App Name</span><code>{srv.app_name}</code></div>
              <div className="kv"><span>Environment</span>
                <Badge tone={srv.environment === 'production' ? 'success' : 'warning'}>
                  {srv.environment}
                </Badge>
              </div>
              <div className="kv"><span>Database</span>
                <Badge tone={srv.database === 'sqlite' ? 'warning' : 'success'}>
                  {srv.database}
                </Badge>
              </div>
            </>
          ) : <div className="table-empty">Loading…</div>}
        </Card>
      </div>
    </>
  );
}