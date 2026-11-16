"""Statutory rates and money formatting, sourced from configuration.

This module is the single place the rest of the backend reads payroll
deduction rates, sales-tax rates and statutory labels from. Everything here is
driven by environment settings (see ``config.py`` and ``.env.example``), so the
same codebase can run under different tax regimes without code changes.

Defaults reproduce the Indian PF / ESI / GST / TDS regime the app was originally
built for. To target another jurisdiction, override the ``STAT_*`` and ``LABEL_*``
environment variables; set a rate to ``0`` to disable that component.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from app.config import settings


def _dec(value: object, default: str = "0") -> Decimal:
    """Parse a setting into a Decimal, falling back to ``default`` on error."""
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return Decimal(default)


@dataclass(frozen=True)
class StatutoryConfig:
    """Immutable snapshot of every statutory rate and label in one place."""

    # Payroll social contributions
    pf_employee_rate: Decimal
    pf_employer_rate: Decimal
    pf_wage_ceiling: Decimal
    esi_employee_rate: Decimal
    esi_employer_rate: Decimal
    esi_gross_ceiling: Decimal

    # Sales / withholding tax
    withholding_tax_rate: Decimal
    output_tax_rate: Decimal
    service_tax_rate: Decimal

    # Labels
    label_pf: str
    label_esi: str
    label_withholding_tax: str
    label_output_tax: str
    label_income_tax: str

    # Currency
    currency_code: str
    currency_symbol: str
    locale: str

    @property
    def pf_employee_label(self) -> str:
        return f"{self.label_pf} (Employee)"

    @property
    def pf_employer_label(self) -> str:
        return f"{self.label_pf} (Employer)"

    @property
    def esi_employee_label(self) -> str:
        return f"{self.label_esi} (Employee)"

    @property
    def esi_employer_label(self) -> str:
        return f"{self.label_esi} (Employer)"

    @property
    def withholding_tax_label(self) -> str:
        return self.label_withholding_tax

    @property
    def income_tax_label(self) -> str:
        return self.label_income_tax


def _build() -> StatutoryConfig:
    return StatutoryConfig(
        pf_employee_rate=_dec(settings.stat_pf_employee_rate),
        pf_employer_rate=_dec(settings.stat_pf_employer_rate),
        pf_wage_ceiling=_dec(settings.stat_pf_wage_ceiling),
        esi_employee_rate=_dec(settings.stat_esi_employee_rate),
        esi_employer_rate=_dec(settings.stat_esi_employer_rate),
        esi_gross_ceiling=_dec(settings.stat_esi_gross_ceiling),
        withholding_tax_rate=_dec(settings.stat_withholding_tax_rate),
        output_tax_rate=_dec(settings.stat_output_tax_rate),
        service_tax_rate=_dec(settings.stat_service_tax_rate),
        label_pf=settings.label_pf,
        label_esi=settings.label_esi,
        label_withholding_tax=settings.label_withholding_tax,
        label_output_tax=settings.label_output_tax,
        label_income_tax=settings.label_income_tax,
        currency_code=settings.currency_code,
        currency_symbol=settings.currency_symbol,
        locale=settings.locale,
    )


statutory = _build()


def format_money(value: object) -> str:
    """Format an amount using the configured currency symbol and 2 decimals."""
    try:
        n = Decimal(str(value or 0))
    except (InvalidOperation, ValueError, TypeError):
        n = Decimal("0")
    return f"{statutory.currency_symbol}{n:,.2f}"