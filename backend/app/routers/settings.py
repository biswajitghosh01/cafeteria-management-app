from typing import Annotated

from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.config import settings
from app.models import User
from app.statutory import statutory

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/server")
async def server_settings(_: Annotated[User, Depends(get_current_user)]):
    return {
        "app_name": settings.app_name,
        "environment": settings.environment,
        "database": "sqlite" if settings.is_sqlite else "postgresql",
    }


@router.get("/branding")
async def branding_settings(_: Annotated[User, Depends(get_current_user)]):
    """Runtime branding, currency and statutory configuration.

    The frontend reads this to format money and to show the correct statutory
    labels. Values come from environment settings, so a deployment retargets
    the whole app (currency, tax labels, deduction names) by editing `.env`.
    """
    return {
        "company_name": settings.company_name,
        "currency_code": statutory.currency_code,
        "currency_symbol": statutory.currency_symbol,
        "locale": statutory.locale,
        "statutory": {
            "pf_label": statutory.label_pf,
            "esi_label": statutory.label_esi,
            "withholding_tax_label": statutory.label_withholding_tax,
            "output_tax_label": statutory.label_output_tax,
            "income_tax_label": statutory.label_income_tax,
            "pf_employee_rate": str(statutory.pf_employee_rate),
            "pf_employer_rate": str(statutory.pf_employer_rate),
            "esi_employee_rate": str(statutory.esi_employee_rate),
            "esi_employer_rate": str(statutory.esi_employer_rate),
            "withholding_tax_rate": str(statutory.withholding_tax_rate),
            "output_tax_rate": str(statutory.output_tax_rate),
            "service_tax_rate": str(statutory.service_tax_rate),
        },
    }
