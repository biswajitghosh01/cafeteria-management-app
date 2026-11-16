"""Assets, liabilities and equity tracked as individual ledger entries.

The balance sheet is normally a set of typed-in totals. This router lets the
enterprise keep a list of real items (a bank account, a delivery van, a
supplier bill) and have the balance sheet add them up.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import (
    LEDGER_CATEGORY_SIDE,
    AuditLog,
    LedgerCategory,
    LedgerEntry,
    LedgerSide,
    User,
)
from app.schemas import (
    LedgerCategoryTotal,
    LedgerEntryCreate,
    LedgerEntryOut,
    LedgerEntryUpdate,
    LedgerSummaryOut,
)

router = APIRouter(prefix="/ledger", tags=["ledger"])

LABELS: dict[str, str] = {
    "cash_and_bank": "Cash and bank",
    "accounts_receivable": "Accounts receivable",
    "inventory": "Inventory",
    "other_current_assets": "Other current assets",
    "property_and_equipment": "Property and equipment",
    "accounts_payable": "Accounts payable",
    "gst_payable": "GST payable",
    "other_liabilities": "Other liabilities",
    "owner_capital": "Owner capital",
}

SIDES: dict[str, str] = {c.value: LEDGER_CATEGORY_SIDE[c.value] for c in LedgerCategory}


def _log(db, user, request, action: str, entity_id: str, details: str = "") -> None:
    db.add(AuditLog(
        user_email=user.email,
        action=action,
        entity="ledger_entry",
        entity_id=entity_id,
        details=details,
        ip_address=request.client.host if request.client else None,
    ))


@router.get("/categories")
async def list_categories(_: Annotated[User, Depends(get_current_user)]):
    """The categories a ledger entry can use, grouped by balance-sheet side."""
    groups: dict[str, list[dict[str, str]]] = {"asset": [], "liability": [], "equity": []}
    for category in LedgerCategory:
        side = LEDGER_CATEGORY_SIDE[category.value]
        groups[side].append({
            "value": category.value,
            "label": LABELS[category.value],
            "side": side,
        })
    return groups


@router.get("/summary", response_model=LedgerSummaryOut)
async def ledger_summary(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    as_of_date: date = Query(...),
):
    """Totals per category, considering only entries dated on or before the date."""
    rows = (await db.execute(
        select(
            LedgerEntry.category,
            func.coalesce(func.sum(LedgerEntry.amount), 0),
            func.count(LedgerEntry.id),
        )
        .where(
            LedgerEntry.is_active.is_(True),
            LedgerEntry.entry_date <= as_of_date,
        )
        .group_by(LedgerEntry.category)
    )).all()

    totals: dict[str, Decimal] = {c.value: Decimal("0.00") for c in LedgerCategory}
    counts: dict[str, int] = {c.value: 0 for c in LedgerCategory}
    for category, total, count in rows:
        key = category.value if hasattr(category, "value") else str(category)
        totals[key] = Decimal(str(total or 0))
        counts[key] = int(count or 0)

    categories = [
        LedgerCategoryTotal(
            category=LedgerCategory(key),
            label=LABELS[key],
            side=LedgerSide(SIDES[key]),
            total=totals[key],
            count=counts[key],
        )
        for key in totals
    ]

    total_assets = sum(
        (c.total for c in categories if c.side == LedgerSide.asset), Decimal("0.00")
    )
    total_liabilities = sum(
        (c.total for c in categories if c.side == LedgerSide.liability), Decimal("0.00")
    )
    total_equity = sum(
        (c.total for c in categories if c.side == LedgerSide.equity), Decimal("0.00")
    )

    return LedgerSummaryOut(
        as_of_date=as_of_date,
        categories=categories,
        total_assets=total_assets,
        total_liabilities=total_liabilities,
        total_equity=total_equity,
    )


@router.get("", response_model=list[LedgerEntryOut])
async def list_entries(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    side: LedgerSide | None = Query(None),
    category: LedgerCategory | None = Query(None),
    include_inactive: bool = Query(False),
):
    stmt = select(LedgerEntry).order_by(
        LedgerEntry.entry_date.desc(), LedgerEntry.id.desc()
    )
    if side is not None:
        wanted = [c.value for c in LedgerCategory if LEDGER_CATEGORY_SIDE[c.value] == side.value]
        stmt = stmt.where(LedgerEntry.category.in_(wanted))
    if category is not None:
        stmt = stmt.where(LedgerEntry.category == category)
    if not include_inactive:
        stmt = stmt.where(LedgerEntry.is_active.is_(True))
    return (await db.execute(stmt)).scalars().all()


@router.post("", response_model=LedgerEntryOut, status_code=201)
async def create_entry(
    request: Request,
    payload: LedgerEntryCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    entry = LedgerEntry(**payload.model_dump(), created_by=user.email)
    db.add(entry)
    await db.flush()
    _log(db, user, request, "create", str(entry.id), f"{entry.name}")
    await db.commit()
    await db.refresh(entry)
    return entry


@router.patch("/{entry_id}", response_model=LedgerEntryOut)
async def update_entry(
    entry_id: int,
    request: Request,
    payload: LedgerEntryUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    entry = await db.get(LedgerEntry, entry_id)
    if entry is None:
        raise HTTPException(404, "Ledger entry not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(entry, key, value)
    _log(db, user, request, "update", str(entry_id), entry.name)
    await db.commit()
    await db.refresh(entry)
    return entry


@router.delete("/{entry_id}", status_code=204)
async def delete_entry(
    entry_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    entry = await db.get(LedgerEntry, entry_id)
    if entry is None:
        raise HTTPException(404, "Ledger entry not found")
    _log(db, user, request, "delete", str(entry_id), entry.name)
    await db.delete(entry)
    await db.commit()