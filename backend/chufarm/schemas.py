import re
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator, model_validator

from .assistant import ApiModel


class LoginInput(ApiModel):
    email: str = Field(min_length=3, max_length=190, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def lower_email(cls, value):
        return value.lower()


class RegisterInput(LoginInput):
    name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=10, max_length=128)


class ProductInput(ApiModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=1, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(min_length=5, max_length=2000)
    origin: str = Field(min_length=3, max_length=160)
    category_id: int = Field(gt=0)
    price: int = Field(ge=1, le=100_000_000)
    stock: int = Field(ge=0, le=1_000_000)
    unit: Literal["kg", "gói", "hộp", "chai", "túi"]
    package_grams: int = Field(ge=1, le=100_000)
    portion_grams: int = Field(ge=1, le=1000)
    image: str = Field(default="", max_length=400)
    active: bool = True

    @model_validator(mode="after")
    def validate_kilogram(self):
        if self.unit == "kg" and self.package_grams != 1000:
            raise ValueError("Một đơn vị kg phải bằng 1.000 gram.")
        return self

    @field_validator("image")
    @classmethod
    def valid_image(cls, value):
        if not value:
            return value
        parsed = urlsplit(value)
        if re.fullmatch(r"/images/[\w/-]+\.(webp|png|jpg|jpeg|avif)", value) or (
            parsed.scheme == "https" and parsed.hostname and parsed.username is None and parsed.password is None
        ):
            return value
        raise ValueError("Dùng ảnh trong /images/ hoặc đường dẫn HTTPS.")


class OrderItemInput(ApiModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=10_000)


class OrderInput(ApiModel):
    recipient: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25, pattern=r"^\+?[0-9 .()-]+$")
    address: str = Field(min_length=8, max_length=300)
    note: str = Field(default="", max_length=500)
    payment_method: Literal["COD", "QR"]
    items: list[OrderItemInput] = Field(min_length=1, max_length=60)
    request_id: str | None = Field(default=None, min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class OrderUpdate(ApiModel):
    status: Literal["pending", "confirmed", "shipping", "delivered", "cancelled"] | None = None
    payment_status: Literal["paid"] | None = None
    refund_confirmed: bool = False


class ReviewInput(ApiModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=800)
