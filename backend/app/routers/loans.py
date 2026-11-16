"""Enterprise loans and the repayments made against them.

A loan starts with its outstanding balance equal to the principal. Each
repayment reduces the outstanding principal by its principal component, and
the interest component feeds the profit and loss account as a finance cost.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import AuditLog, Loan, LoanRepayment, LoanStatus, User
from app.schemas import (
    LoanCreate,
    LoanOut,
    LoanRepaymentCreate,
    LoanRepaymentOut,
    LoanSummaryOut,
    LoanUpdate,
)

router = APIRouter(prefix="/loans", tags=["loans"])


def _log(db, user, request, action: str, entity: str, entity_id: str, details: str = "") -> None:
    db.add(AuditLog(
        user_email=user.email,
        action=action,
        entity=entity,
        entity_id=entity_id,
        details=details,
        ip_address=request.client.host if request.client else None,
    ))


def _decorate(loan: Loan, repaid: Decimal, interest: Decimal) -> LoanOut:
    return LoanOut(
        id=loan.id,
        lender=loan.lender,
        loan_type=loan.loan_type,
        purpose=loan.purpose,
        principal_amount=loan.principal_amount,
        interest_rate=loan.interest_rate,
        tenure_months=loan.tenure_months,
        emi_amount=loan.emi_amount,
        start_date=loan.start_date,
        notes=loan.notes,
        status=loan.status,
        outstanding_principal=loan.outstanding_principal,
        created_by=loan.created_by,
        created_at=loan.created_at,
        updated_at=loan.updated_at,
        total_repaid=repaid,
        total_interest_paid=interest,
    )


async def _recalc(db: AsyncSession, loan: Loan) -> tuple[Decimal, Decimal]:
    """Recompute the outstanding balance from the repayment history."""
    total_principal = (await db.execute(
        select(func.coalesce(func.sum(LoanRepayment.principal_component), 0))
        .where(LoanRepayment.loan_id == loan.id)
    )).scalar_one()
    total_interest = (await db.execute(
        select(func.coalesce(func.sum(LoanRepayment.interest_component), 0))
        .where(LoanRepayment.loan_id == loan.id)
    )).scalar_one()

    repaid = Decimal(str(total_principal or 0))
    interest = Decimal(str(total_interest or 0))
    outstanding = loan.principal_amount - repaid
    loan.outstanding_principal = outstanding if outstanding > 0 else Decimal("0.00")
    if loan.outstanding_principal == 0 and loan.status == LoanStatus.active:
        loan.status = LoanStatus.closed
    return repaid, interest


@router.get("/summary", response_model=LoanSummaryOut)
async def loan_summary(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    as_of_date: date = Query(...),
):
    loans = (await db.execute(select(Loan))).scalars().all()

    total_disbursed = Decimal("0.00")
    total_outstanding = Decimal("0.00")
    total_repaid = Decimal("0.00")
    total_interest = Decimal("0.00")
    active = 0
    closed = 0

    for loan in loans:
        # Only count loans that existed on the reporting date.
        if loan.start_date > as_of_date:
            continue
        total_disbursed += Decimal(str(loan.principal_amount))

        # Repayments recorded up to the reporting date.
        repaid = (await db.execute(
            select(func.coalesce(func.sum(LoanRepayment.principal_component), 0))
            .where(
                LoanRepayment.loan_id == loan.id,
                LoanRepayment.repayment_date <= as_of_date,
            )
        )).scalar_one()
        interest = (await db.execute(
            select(func.coalesce(func.sum(LoanRepayment.interest_component), 0))
            .where(
                LoanRepayment.loan_id == loan.id,
                LoanRepayment.repayment_date <= as_of_date,
            )
        )).scalar_one()

        total_repaid += Decimal(str(repaid or 0))
        total_interest += Decimal(str(interest or 0))

        outstanding = Decimal(str(loan.principal_amount)) - Decimal(str(repaid or 0))
        if outstanding > 0:
            total_outstanding += outstanding
            active += 1
        else:
            closed += 1

    return LoanSummaryOut(
        as_of_date=as_of_date,
        total_disbursed=total_disbursed,
        total_outstanding=total_outstanding,
        total_repaid=total_repaid,
        total_interest_paid=total_interest,
        active_count=active,
        closed_count=closed,
    )


@router.get("", response_model=list[LoanOut])
async def list_loans(
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
    status: LoanStatus | None = Query(None),
):
    stmt = select(Loan).order_by(Loan.start_date.desc(), Loan.id.desc())
    if status is not None:
        stmt = stmt.where(Loan.status == status)
    loans = (await db.execute(stmt)).scalars().all()

    out: list[LoanOut] = []
    for loan in loans:
        repaid = (await db.execute(
            select(func.coalesce(func.sum(LoanRepayment.principal_component), 0))
            .where(LoanRepayment.loan_id == loan.id)
        )).scalar_one()
        interest = (await db.execute(
            select(func.coalesce(func.sum(LoanRepayment.interest_component), 0))
            .where(LoanRepayment.loan_id == loan.id)
        )).scalar_one()
        out.append(_decorate(loan, Decimal(str(repaid or 0)), Decimal(str(interest or 0))))
    return out


@router.get("/{loan_id}", response_model=LoanOut)
async def get_loan(
    loan_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    loan = await db.get(Loan, loan_id)
    if loan is None:
        raise HTTPException(404, "Loan not found")
    repaid = (await db.execute(
        select(func.coalesce(func.sum(LoanRepayment.principal_component), 0))
        .where(LoanRepayment.loan_id == loan_id)
    )).scalar_one()
    interest = (await db.execute(
        select(func.coalesce(func.sum(LoanRepayment.interest_component), 0))
        .where(LoanRepayment.loan_id == loan_id)
    )).scalar_one()
    return _decorate(loan, Decimal(str(repaid or 0)), Decimal(str(interest or 0)))


@router.post("", response_model=LoanOut, status_code=201)
async def create_loan(
    request: Request,
    payload: LoanCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    data = payload.model_dump()
    principal = data["principal_amount"]
    loan = Loan(
        **data,
        outstanding_principal=principal,
        created_by=user.email,
    )
    db.add(loan)
    await db.flush()
    _log(db, user, request, "create", "loan", str(loan.id), loan.lender)
    await db.commit()
    await db.refresh(loan)
    return _decorate(loan, Decimal("0.00"), Decimal("0.00"))


@router.patch("/{loan_id}", response_model=LoanOut)
async def update_loan(
    loan_id: int,
    request: Request,
    payload: LoanUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    loan = await db.get(Loan, loan_id)
    if loan is None:
        raise HTTPException(404, "Loan not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(loan, key, value)
    _log(db, user, request, "update", "loan", str(loan_id), loan.lender)
    await db.commit()
    repaid, interest = await _recalc(db, loan)
    await db.commit()
    await db.refresh(loan)
    return _decorate(loan, repaid, interest)


@router.delete("/{loan_id}", status_code=204)
async def delete_loan(
    loan_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    loan = await db.get(Loan, loan_id)
    if loan is None:
        raise HTTPException(404, "Loan not found")
    _log(db, user, request, "delete", "loan", str(loan_id), loan.lender)
    await db.delete(loan)
    await db.commit()


# ---------------------------------------------------------------------------
# Repayments
# ---------------------------------------------------------------------------
@router.get("/{loan_id}/repayments", response_model=list[LoanRepaymentOut])
async def list_repayments(
    loan_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _: Annotated[User, Depends(get_current_user)],
):
    loan = await db.get(Loan, loan_id)
    if loan is None:
        raise HTTPException(404, "Loan not found")
    rows = (await db.execute(
        select(LoanRepayment)
        .where(LoanRepayment.loan_id == loan_id)
        .order_by(LoanRepayment.repayment_date.desc())
    )).scalars().all()
    return rows


@router.post(
    "/{loan_id}/repayments",
    response_model=LoanRepaymentOut,
    status_code=201,
)
async def create_repayment(
    loan_id: int,
    request: Request,
    payload: LoanRepaymentCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    loan = await db.get(Loan, loan_id)
    if loan is None:
        raise HTTPException(404, "Loan not found")

    principal = Decimal(str(payload.principal_component or 0))
    interest = Decimal(str(payload.interest_component or 0))
    # If the split was left blank, treat the whole amount as principal.
    if principal == 0 and interest == 0:
        principal = Decimal(str(payload.amount))

    if principal + interest > Decimal(str(payload.amount)) + Decimal("0.005"):
        raise HTTPException(
            422, "Principal plus interest cannot exceed the repayment amount"
        )
    if principal > loan.outstanding_principal + Decimal("0.005"):
        raise HTTPException(
            422, "Principal repayment cannot exceed the outstanding balance"
        )

    repayment = LoanRepayment(
        loan_id=loan_id,
        repayment_date=payload.repayment_date,
        amount=payload.amount,
        principal_component=principal,
        interest_component=interest,
        notes=payload.notes,
        created_by=user.email,
    )
    db.add(repayment)
    await db.flush()
    _log(db, user, request, "create", "loan_repayment", str(repayment.id),
         f"Loan {loan_id}: {payload.amount}")
    await _recalc(db, loan)
    await db.commit()
    await db.refresh(repayment)
    return repayment


@router.delete("/repayments/{repayment_id}", status_code=204)
async def delete_repayment(
    repayment_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    repayment = await db.get(LoanRepayment, repayment_id)
    if repayment is None:
        raise HTTPException(404, "Repayment not found")
    loan = await db.get(Loan, repayment.loan_id)
    _log(db, user, request, "delete", "loan_repayment", str(repayment_id))
    await db.delete(repayment)
    if loan is not None:
        await _recalc(db, loan)
    await db.commit()