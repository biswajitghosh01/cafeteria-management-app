from functools import lru_cache
from pathlib import Path

from pydantic import EmailStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


PLACEHOLDER_MARKERS = ("ChangeThisStrongPassword", "replace-me", "changeme")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Product identity. These are deployment-time settings, not code: the same
    # image can be rebranded for any customer without a rebuild.
    app_name: str = "OpsLedger API"
    company_name: str = "My Company"
    environment: str = "development"
    debug: bool = False

    host: str = "0.0.0.0"
    port: int = 8000

    database_url: str = ""
    secret_key: str = "dev-only-insecure-key-change-me"
    access_token_expire_minutes: int = 60
    algorithm: str = "HS256"

    backend_cors_origins: str = "http://localhost:5173"

    default_admin_email: EmailStr = "admin@example.com"
    default_admin_password: str = "Admin@12345"
    default_counter_email: EmailStr = "counter@example.com"
    default_counter_password: str = "Counter@12345"

    log_dir: str = "./logs"
    log_level: str = "INFO"
    log_max_bytes: int = 10 * 1024 * 1024
    log_backup_count: int = 5

    upload_root: str = "./uploads/documents"

    # -------------------------------------------------------------------------
    # Currency and locale.
    #
    # ISO 4217 code drives number formatting; `currency_symbol` is what appears
    # in generated PDFs and Excel exports. `locale` is a BCP 47 tag used for
    # grouping separators and date formatting. Change these three to retarget
    # the app at another country — no code changes required.
    # -------------------------------------------------------------------------
    currency_code: str = "INR"
    currency_symbol: str = "₹"
    locale: str = "en-IN"

    # -------------------------------------------------------------------------
    # Statutory rates.
    #
    # These drive payroll deductions and sales tax. Defaults reproduce the
    # Indian PF / ESI / GST / TDS regime the app was originally built for.
    # Set a rate to "0" to disable that deduction or tax component entirely,
    # which is how you adapt the app to a jurisdiction without these schemes.
    #
    # Payroll social contributions (decimal fractions of gross or wage ceiling)
    # -------------------------------------------------------------------------
    stat_pf_employee_rate: str = "0.12"
    stat_pf_employer_rate: str = "0.12"
    stat_pf_wage_ceiling: str = "15000"
    stat_esi_employee_rate: str = "0.0075"
    stat_esi_employer_rate: str = "0.0325"
    stat_esi_gross_ceiling: str = "21000"

    # Sales / withholding tax (decimal fractions)
    # -------------------------------------------------------------------------
    stat_withholding_tax_rate: str = "0.001"   # e.g. TDS
    stat_output_tax_rate: str = "0.05"         # e.g. GST on sales (inclusive)
    stat_service_tax_rate: str = "0.18"        # e.g. GST on services (inclusive)

    # -------------------------------------------------------------------------
    # Labels.
    #
    # These name the statutory lines on payslips and reports. They are separate
    # from the rates so a jurisdiction that keeps a contribution but renames it
    # (or runs two schemes side by side) can do so without touching code.
    # -------------------------------------------------------------------------
    label_pf: str = "PF"
    label_esi: str = "ESI"
    label_withholding_tax: str = "TDS"
    label_output_tax: str = "GST"
    label_income_tax: str = "Income Tax"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.backend_cors_origins.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.upload_root)
        p.mkdir(parents=True, exist_ok=True)
        return p

    def _is_placeholder(self) -> bool:
        url = (self.database_url or "").strip()
        if not url:
            return True
        return any(m in url for m in PLACEHOLDER_MARKERS)

    @property
    def resolved_database_url(self) -> str:
        if self._is_placeholder():
            if self.environment == "production":
                raise RuntimeError(
                    "DATABASE_URL is unset or contains a placeholder while "
                    "ENVIRONMENT=production. Set a real postgresql+asyncpg:// URL."
                )
            return "sqlite+aiosqlite:///./opsledger_dev.db"
        return self.database_url.strip()

    @property
    def is_sqlite(self) -> bool:
        return self.resolved_database_url.startswith("sqlite")

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.environment not in {"development", "production", "test"}:
            raise ValueError("ENVIRONMENT must be development, test, or production.")
        if self.environment != "production":
            return self

        if self.debug:
            raise ValueError("DEBUG must be false in production.")
        if len(self.secret_key) < 32 or any(
            marker.lower() in self.secret_key.lower()
            for marker in PLACEHOLDER_MARKERS
        ):
            raise ValueError(
                "Production SECRET_KEY must be a unique random value of at least 32 characters."
            )
        database_url = make_url(self.resolved_database_url)
        if database_url.drivername != "postgresql+asyncpg":
            raise ValueError("Production requires a PostgreSQL DATABASE_URL.")
        if database_url.password is None or len(database_url.password) < 24:
            raise ValueError("Production PostgreSQL passwords must be at least 24 characters.")

        emails = (
            str(self.default_admin_email).lower(),
            str(self.default_counter_email).lower(),
        )
        if any(email.endswith("@example.com") for email in emails):
            raise ValueError("Set real seed account emails in production.")
        if emails[0] == emails[1]:
            raise ValueError("Production administrator and counter emails must differ.")

        passwords = (
            self.default_admin_password,
            self.default_counter_password,
        )
        if any(
            len(password) < 14
            or any(marker.lower() in password.lower() for marker in PLACEHOLDER_MARKERS)
            or password in {"Admin@12345", "Counter@12345"}
            for password in passwords
        ):
            raise ValueError(
                "Production seed passwords must be unique random values of at least 14 characters."
            )
        if passwords[0] == passwords[1]:
            raise ValueError("Production administrator and counter passwords must differ.")
        if "*" in self.cors_origins:
            raise ValueError("Wildcard CORS origins are not allowed in production.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()