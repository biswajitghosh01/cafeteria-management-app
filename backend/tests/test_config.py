import unittest

from pydantic import ValidationError

from app.config import Settings


class ProductionSettingsTests(unittest.TestCase):
    def production_settings(
        self,
        *,
        debug: bool = False,
        database_url: str = f"postgresql+asyncpg://user:{'p' * 32}@db:5432/opsledger",
        secret_key: str = "s" * 64,
        default_admin_email: str = "admin@cafeteria.com",
        default_admin_password: str = "ProductionAdmin!012345",
        default_counter_email: str = "counter@cafeteria.com",
        default_counter_password: str = "ProductionCounter!987654",
        backend_cors_origins: str = "http://localhost:8080",
    ) -> Settings:
        return Settings(
            _env_file=None,
            environment="production",
            debug=debug,
            database_url=database_url,
            secret_key=secret_key,
            default_admin_email=default_admin_email,
            default_admin_password=default_admin_password,
            default_counter_email=default_counter_email,
            default_counter_password=default_counter_password,
            backend_cors_origins=backend_cors_origins,
        )

    def test_accepts_secure_production_settings(self) -> None:
        settings = self.production_settings()
        self.assertEqual(settings.environment, "production")

    def test_rejects_debug_sqlite_weak_passwords_and_wildcard_cors(self) -> None:
        invalid_settings = (
            ("debug", lambda: self.production_settings(debug=True)),
            (
                "sqlite",
                lambda: self.production_settings(
                    database_url="sqlite+aiosqlite:///./opsledger.db"
                ),
            ),
            (
                "weak database password",
                lambda: self.production_settings(
                    database_url="postgresql+asyncpg://user:pass@db:5432/opsledger"
                ),
            ),
            ("weak secret", lambda: self.production_settings(secret_key="short")),
            (
                "weak password",
                lambda: self.production_settings(
                    default_admin_password="Admin@12345"
                ),
            ),
            (
                "example email",
                lambda: self.production_settings(
                    default_admin_email="admin@example.com"
                ),
            ),
            (
                "duplicate seed passwords",
                lambda: self.production_settings(
                    default_counter_password="ProductionAdmin!012345"
                ),
            ),
            (
                "wildcard CORS",
                lambda: self.production_settings(backend_cors_origins="*"),
            ),
        )
        for scenario, create_settings in invalid_settings:
            with self.subTest(scenario=scenario):
                with self.assertRaises(ValidationError):
                    create_settings()

    def test_development_can_keep_sqlite_defaults(self) -> None:
        settings = Settings(_env_file=None, environment="development")
        self.assertTrue(settings.is_sqlite)


if __name__ == "__main__":
    unittest.main()
