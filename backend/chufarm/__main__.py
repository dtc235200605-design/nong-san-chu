import argparse
import os
import sys
from getpass import getpass

from sqlalchemy import select

from .db import Account, Base, Category, Product, Settings, open_database
from .schemas import RegisterInput
from .security import hash_password

CATALOG = {
    "mi-chu": ("Mì Chũ", [
        ("mi-truyen-thong", "Mì Chũ truyền thống", 25_000, 500, 100, "gói", 30, "Sợi mì gạo khô cho món nước và món xào."),
        ("mi-rau-cu", "Mì Chũ rau củ", 35_000, 500, 100, "gói", 14, "Sợi mì khô nhiều màu dùng cho bữa sáng và món xào."),
        ("mi-gao-lut", "Mì Chũ gạo lứt", 38_000, 500, 100, "gói", 8, "Mì khô từ gạo lứt, hợp với món trộn và món nước."),
        ("mi-ngu-sac", "Mì ngũ sắc", 49_000, 500, 100, "gói", 18, "Mì gạo khô phối năm màu, dùng cho món trộn, món xào hoặc mì nước."),
        ("mi-lau-soi-to", "Mì lẩu sợi to", 36_000, 500, 100, "gói", 20, "Sợi mì gạo dẹt và rộng, dùng để nhúng lẩu hoặc nấu cùng nước dùng."),
    ]),
    "gao": ("Gạo", [
        ("gao-nep", "Gạo nếp", 42_000, 1000, 80, "kg", 22, "Gạo nếp minh họa dùng để đồ xôi và làm bánh."),
        ("gao-te", "Gạo tẻ", 32_000, 1000, 100, "kg", 16, "Gạo tẻ hạt dài cho bữa cơm hoặc cháo."),
        ("gao-bao-thai-hong", "Gạo Bao Thai hồng", 49_000, 1000, 100, "kg", 20, "Giống gạo tẻ gắn với nghề làm mì Chũ ở Lục Ngạn, cũng có thể dùng để nấu cơm."),
        ("gao-lut-huyet-rong", "Gạo lứt huyết rồng", 68_000, 1000, 90, "kg", 12, "Gạo lứt hạt đỏ nâu, có thể dùng để nấu cơm hoặc cháo."),
    ]),
    "nong-san": ("Nông sản", [
        ("vai-say", "Vải thiều sấy", 75_000, 300, 40, "hộp", 15, "Vải sấy dùng làm món ăn nhẹ hoặc quà."),
        ("mat-ong", "Mật ong hoa vải", 95_000, 350, 15, "chai", 12, "Mật ong dùng để pha đồ uống và chế biến món ăn."),
        ("nam-huong", "Nấm hương khô", 62_000, 150, 20, "gói", 10, "Nấm hương khô cho món canh, kho và món xào."),
        ("nhan-say", "Nhãn sấy", 59_000, 250, 30, "gói", 16, "Nhãn sấy nguyên quả còn vỏ. Tách vỏ và hạt trước khi ăn."),
        ("long-nhan", "Long nhãn", 85_000, 200, 20, "hộp", 14, "Cùi nhãn sấy đã tách vỏ và hạt, dùng để nấu chè, pha trà hoặc ăn nhẹ."),
        ("chuoi-say", "Chuối sấy", 39_000, 200, 30, "gói", 20, "Chuối cắt lát sấy giòn, tiện dùng làm món ăn nhẹ."),
        ("tra-hoa-cuc-chi", "Trà hoa cúc chi", 78_000, 50, 3, "hộp", 15, "Nụ cúc chi sấy khô để pha trà, có hương hoa nhẹ."),
        ("vo-buoi-say-deo", "Vỏ bưởi sấy dẻo", 48_000, 150, 25, "gói", 15, "Vỏ bưởi cắt sợi sấy dẻo, dùng làm món nhâm nhi."),
    ]),
}
ORIGINS = {"mi-chu": "Vùng Chũ · Cơ sở làm mì (minh họa)",
           "gao": "Vùng Chũ · Hợp tác xã lúa gạo (minh họa)",
           "nong-san": "Vùng Chũ · Hợp tác xã nông sản (minh họa)"}
SAMPLE_ORIGINS = {
    "mi-ngu-sac": "Nam Dương · Làng nghề mì gạo (minh họa)",
    "gao-bao-thai-hong": "Vùng Lục Ngạn · Gạo địa phương (minh họa)",
    "tra-hoa-cuc-chi": "Vùng Lục Ngạn · Cơ sở làm trà (minh họa)",
    "gao-lut-huyet-rong": "Nguồn cung chưa xác minh (minh họa)",
    "nhan-say": "Cơ sở chế biến · Nguồn cung minh họa",
    "long-nhan": "Cơ sở chế biến · Nguồn cung minh họa",
    "chuoi-say": "Cơ sở chế biến · Nguồn cung minh họa",
    "vo-buoi-say-deo": "Cơ sở chế biến · Nguồn cung minh họa",
}


def seed_categories(db):
    categories = {}
    for category_slug, (name, _) in CATALOG.items():
        category = db.scalar(select(Category).where(Category.slug == category_slug))
        if category is None:
            category = Category(slug=category_slug, name=name)
            db.add(category)
            db.flush()
        categories[category_slug] = category
    return categories


def seed_catalog(db):
    categories = seed_categories(db)
    for category_slug, (_, items) in CATALOG.items():
        category = categories[category_slug]
        for slug, title, price, grams, portion, unit, stock, details in items:
            if db.scalar(select(Product.id).where(Product.slug == slug)) is not None:
                continue
            origin = SAMPLE_ORIGINS.get(slug, ORIGINS[category_slug])
            db.add(Product(slug=slug, name=title, price=price, package_grams=grams, portion_grams=portion,
                           description=details, origin=origin, unit=unit,
                           stock=stock, category_id=category.id, image=f"/images/{slug}.webp"))


def create_account(db, name, email, password, role):
    body = RegisterInput(name=name, email=email, password=password)
    exists = db.scalar(select(Account).where(Account.email == body.email))
    if exists:
        if exists.role != role:
            raise ValueError("Email đã dùng với một vai trò khác.")
        return
    db.add(Account(name=body.name, email=body.email, password_hash=hash_password(body.password), role=role))


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="backslashreplace")
    parser = argparse.ArgumentParser(description="Khởi tạo Chũ Farm.")
    parser.add_argument("command", choices=["init", "seed", "admin"])
    parser.add_argument("--demo", action="store_true", help="Thêm tài khoản minh họa khi chạy thử.")
    args = parser.parse_args()
    settings = Settings.from_env()
    if args.demo and (args.command != "seed" or settings.production):
        parser.error("--demo chỉ dùng với seed trong môi trường phát triển.")
    engine, sessions = open_database(settings)
    Base.metadata.create_all(engine)
    with sessions.begin() as db:
        if args.command == "init":
            seed_categories(db)
        if args.command == "seed":
            seed_catalog(db)
            if args.demo:
                create_account(db, "Khách demo", "khach@chufarm.example", "ChufarmDemo2026!", "customer")
                create_account(db, "Quản trị demo", "admin@chufarm.example", "ChufarmAdminDemo2026!", "admin")
        elif args.command == "admin":
            email = os.getenv("ADMIN_EMAIL") or input("Email quản trị: ")
            password = os.getenv("ADMIN_PASSWORD") or getpass("Mật khẩu quản trị: ")
            create_account(db, "Quản trị Chũ Farm", email, password, "admin")
    engine.dispose()
    print("Đã cập nhật dữ liệu Chũ Farm.")


if __name__ == "__main__":
    main()
