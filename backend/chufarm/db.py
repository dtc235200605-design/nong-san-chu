import os
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, String, Text, UniqueConstraint, create_engine, event
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker
from sqlalchemy.pool import StaticPool


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso(value):
    return value.replace(tzinfo=timezone.utc).isoformat()


@dataclass(frozen=True)
class Settings:
    database: URL | str
    secret: str
    origins: tuple[str, ...] = ("http://localhost:5173", "http://127.0.0.1:5173")
    production: bool = False
    shipping: int = 30_000
    free_shipping: int = 350_000
    bank_bin: str = ""
    bank_account: str = ""
    bank_name: str = ""
    demo_qr: bool = False
    ca_file: str = ""
    gemini_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    @property
    def bank_configured(self):
        return len(self.bank_bin) == 6 and self.bank_bin.isascii() and self.bank_bin.isdigit() and (
            3 <= len(self.bank_account) <= 19 and self.bank_account.isascii() and self.bank_account.isdigit()
            and bool(self.bank_name.strip())
        )

    @classmethod
    def from_env(cls):
        load_dotenv(Path(__file__).resolve().parents[1] / ".env")
        env = os.getenv
        production = env("APP_ENV", env("NODE_ENV", "development")) == "production"
        driver = env("DB_DRIVER", "mysql")
        database = env("DATABASE_URL")
        secret = env("JWT_SECRET", "")
        if production and len(secret) < 32:
            raise RuntimeError("Cấu hình JWT_SECRET riêng với tối thiểu 32 ký tự.")
        if driver not in ("mysql", "sqlite"):
            raise RuntimeError("DB_DRIVER phải là mysql hoặc sqlite.")
        if database:
            url = make_url(database)
            if url.drivername == "mysql":
                url = url.set(drivername="mysql+pymysql")
        elif driver == "sqlite":
            local_file = Path(env("DEMO_DB_PATH", str(Path.cwd() / ".data/chufarm.sqlite")))
            local_file.parent.mkdir(parents=True, exist_ok=True)
            url = URL.create("sqlite+pysqlite", database=str(local_file))
        else:
            url = URL.create("mysql+pymysql", username=env("MYSQL_USER", "chufarm"),
                             password=env("MYSQL_PASSWORD", ""), host=env("MYSQL_HOST", "127.0.0.1"),
                             port=int(env("MYSQL_PORT", "3306")), database=env("MYSQL_DATABASE", "chufarm"),
                             query={"charset": "utf8mb4"})
        if url.get_backend_name() not in ("mysql", "sqlite") or (production and url.get_backend_name() != "mysql"):
            raise RuntimeError("Triển khai yêu cầu kết nối MySQL.")
        origins = env("FRONTEND_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173")
        settings = cls(database=url, secret=secret or "chufarm-local-development-only-rotate-me",
                       origins=tuple(item.strip().rstrip("/") for item in origins.split(",") if item.strip()),
                       production=production, shipping=int(env("SHIPPING_FEE", "30000")),
                       free_shipping=int(env("FREE_SHIPPING_MINIMUM", "350000")),
                       bank_bin=env("BANK_BIN", ""), bank_account=env("BANK_ACCOUNT", ""),
                       bank_name=env("BANK_ACCOUNT_NAME", ""), demo_qr=not production and env("DEMO_QR") == "true",
                       ca_file=env("MYSQL_SSL_CA_FILE", ""), gemini_key=env("GEMINI_API_KEY", ""),
                       gemini_model=env("GEMINI_MODEL", "gemini-3.5-flash-lite"))
        if any((settings.bank_bin, settings.bank_account, settings.bank_name)) and not settings.bank_configured:
            raise RuntimeError("Cấu hình QR cần BIN 6 số, số tài khoản và tên người nhận.")
        if min(settings.shipping, settings.free_shipping) < 0:
            raise RuntimeError("Phí giao hàng và ngưỡng miễn phí phải là số không âm.")
        return settings


def open_database(settings):
    url = make_url(settings.database)
    if url.get_backend_name() == "sqlite":
        args = {"check_same_thread": False, "timeout": 10}
        opts = {"poolclass": StaticPool} if url.database in (None, "", ":memory:") else {}
        engine = create_engine(url, connect_args=args, **opts)

        @event.listens_for(engine, "connect")
        def enable_foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
    else:
        args = {"connect_timeout": 3, "read_timeout": 2, "write_timeout": 2}
        if settings.ca_file:
            args["ssl"] = {"ca": settings.ca_file, "check_hostname": True}
        engine = create_engine(url, connect_args=args, pool_pre_ping=True, pool_recycle=1800,
                               pool_timeout=2, isolation_level="READ COMMITTED")
    return engine, sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(190), unique=True)
    password_hash: Mapped[str] = mapped_column(String(180))
    role: Mapped[str] = mapped_column(String(15), default="customer")


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(70), unique=True)
    name: Mapped[str] = mapped_column(String(100))


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("stock >= 0 AND reserved >= 0 AND stock >= reserved", name="valid_stock"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    category: Mapped[Category] = relationship(lazy="joined")
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)
    origin: Mapped[str] = mapped_column(String(160))
    unit: Mapped[str] = mapped_column(String(15))
    package_grams: Mapped[int]
    portion_grams: Mapped[int]
    price: Mapped[int]
    stock: Mapped[int]
    reserved: Mapped[int] = mapped_column(default=0)
    image: Mapped[str] = mapped_column(String(400), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    @property
    def available(self):
        return self.stock - self.reserved


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (UniqueConstraint("user_id", "request_id"), {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"})
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)
    request_id: Mapped[str | None] = mapped_column(String(64))
    request_hash: Mapped[str] = mapped_column(String(64))
    recipient: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(25))
    address: Mapped[str] = mapped_column(String(300))
    note: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(15), default="pending", index=True)
    payment_method: Mapped[str] = mapped_column(String(3))
    payment_status: Mapped[str] = mapped_column(String(10), default="unpaid")
    bank_bin: Mapped[str] = mapped_column(String(6), default="")
    bank_account: Mapped[str] = mapped_column(String(19), default="")
    bank_name: Mapped[str] = mapped_column(String(120), default="")
    subtotal: Mapped[int] = mapped_column(BigInteger)
    shipping_fee: Mapped[int]
    total: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    items: Mapped[list["OrderLine"]] = relationship(lazy="selectin", order_by="OrderLine.product_id")


class OrderLine(Base):
    __tablename__ = "order_items"
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    unit: Mapped[str] = mapped_column(String(15))
    package_grams: Mapped[int]
    price: Mapped[int]
    quantity: Mapped[int]


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (UniqueConstraint("product_id", "user_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author: Mapped[Account] = relationship(lazy="joined")
    rating: Mapped[int]
    comment: Mapped[str] = mapped_column(String(800))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
