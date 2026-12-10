import asyncio
import logging
import re
from contextlib import asynccontextmanager
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text, update
from sqlalchemy.exc import IntegrityError, OperationalError

from .assistant import ChatInput, EstimateInput, estimate, fold, model, respond, suggestion
from .commerce import change_order, create_order, find_order, order_json
from .db import Account, Base, Category, Order, OrderLine, Product, Review, Settings, iso, open_database
from .schemas import LoginInput, OrderInput, OrderUpdate, ProductInput, RegisterInput, ReviewInput
from .security import RateLimit, check_password, hash_password, token_for, user_id_from


def public_user(account):
    return {"id": account.id, "email": account.email, "name": account.name, "role": account.role}


def product_json(product, rating=0, reviews=0, admin=False):
    data = {
        "id": product.id, "slug": product.slug, "name": product.name, "description": product.description,
        "origin": product.origin, "unit": product.unit, "packageGrams": product.package_grams,
        "portionGrams": product.portion_grams, "price": product.price, "stock": product.stock if admin else product.available,
        "image": product.image, "active": product.active, "categoryId": product.category_id,
        "categorySlug": product.category.slug, "categoryName": product.category.name,
        "rating": round(float(rating or 0), 1), "reviewCount": reviews,
    }
    if admin:
        data.update(reserved=product.reserved, available=product.available)
    return data


def catalog_rows(db, active=True):
    stats = (select(Review.product_id, func.avg(Review.rating).label("rating"), func.count(Review.id).label("reviews"))
             .group_by(Review.product_id).subquery())
    query = select(Product, stats.c.rating, stats.c.reviews).outerjoin(stats, Product.id == stats.c.product_id)
    if active:
        query = query.where(Product.active.is_(True))
    return db.execute(query.order_by(Product.id)).all()


def store_product(db, body, product_id=None):
    data = body.model_dump()
    if not db.get(Category, body.category_id):
        raise HTTPException(422, "Danh mục không tồn tại.")
    try:
        if product_id is None:
            product = Product(**data)
            db.add(product)
            db.flush()
        else:
            product = db.get(Product, product_id)
            if not product:
                raise HTTPException(404, "Không tìm thấy sản phẩm.")
            query = update(Product).where(Product.id == product_id, Product.reserved <= body.stock)
            if body.unit != product.unit or body.package_grams != product.package_grams:
                query = query.where(Product.reserved == 0)
            if db.execute(query.values(**data)).rowcount != 1:
                raise HTTPException(409, "Tồn kho phải đủ cho đơn chờ duyệt. Hãy xử lý đơn giữ hàng trước khi đổi quy cách.")
            db.refresh(product)
        return product_json(product, admin=True)
    except IntegrityError:
        raise HTTPException(409, "Đường dẫn sản phẩm đã được sử dụng.") from None


def create_app(settings=None):
    settings = settings or Settings.from_env()
    engine, sessions = open_database(settings)
    login_limit, chat_limit = RateLimit(15), RateLimit(40)
    dummy_hash = hash_password("chufarm-unused-password", salt=bytes(16))
    router = APIRouter(prefix="/api")

    @asynccontextmanager
    async def lifespan(app):
        Base.metadata.create_all(engine)
        model()
        async with httpx.AsyncClient() as client:
            app.state.http = client
            yield
        engine.dispose()

    app = FastAPI(title="Chũ Farm", lifespan=lifespan, docs_url=None if settings.production else "/docs",
                  redoc_url=None, openapi_url=None if settings.production else "/openapi.json")
    app.state.sessions = sessions
    app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_methods=["GET", "POST", "PATCH", "DELETE"],
                       allow_headers=["Authorization", "Content-Type"])

    @app.exception_handler(HTTPException)
    async def http_error(_request, exc):
        return JSONResponse({"message": exc.detail}, status_code=exc.status_code, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request, exc):
        fields = ", ".join(str(error["loc"][-1]) for error in exc.errors()[:4])
        return JSONResponse({"message": f"Dữ liệu chưa đúng, kiểm tra mục {fields}."}, status_code=422)

    @app.exception_handler(OperationalError)
    async def temporary_error(_request, exc):
        logging.getLogger(__name__).warning("Lỗi tạm thời khi truy cập cơ sở dữ liệu (%s)", type(exc.orig).__name__)
        return JSONResponse({"message": "Dữ liệu đang bận. Bạn vui lòng thử lại."}, status_code=503)

    def current_user(authorization: str | None = Header(None)):
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(401, "Vui lòng đăng nhập để tiếp tục.")
        user_id = user_id_from(authorization[7:], settings.secret)
        with sessions() as db:
            account = db.get(Account, user_id)
            if account is None:
                raise HTTPException(401, "Tài khoản không còn tồn tại.")
            return account

    def admin_user(user=Depends(current_user)):
        if user.role != "admin":
            raise HTTPException(403, "Bạn cần tài khoản quản trị để truy cập chức năng này.")
        return user

    admin = APIRouter(prefix="/admin", dependencies=[Depends(admin_user)])

    @router.get("/health")
    def health():
        with sessions() as db:
            db.execute(text("SELECT 1"))
        return {"status": "ok"}

    @router.post("/auth/register", status_code=201)
    def register(request: Request, body: RegisterInput):
        login_limit.check(request)
        try:
            with sessions.begin() as db:
                account = Account(name=body.name, email=body.email, password_hash=hash_password(body.password), role="customer")
                db.add(account)
                db.flush()
                return {"token": token_for(account, settings.secret), "user": public_user(account)}
        except IntegrityError:
            raise HTTPException(409, "Email đã được sử dụng.") from None

    @router.post("/auth/login")
    def login(request: Request, body: LoginInput):
        login_limit.check(request)
        with sessions() as db:
            account = db.scalar(select(Account).where(Account.email == body.email))
            valid = check_password(body.password, account.password_hash if account else dummy_hash)
            if not valid or account is None:
                raise HTTPException(401, "Email hoặc mật khẩu chưa đúng.")
            return {"token": token_for(account, settings.secret), "user": public_user(account)}

    @router.get("/auth/me")
    def me(user=Depends(current_user)):
        return {"user": public_user(user)}

    @router.get("/categories")
    def categories():
        with sessions() as db:
            return {"categories": [{"id": entry.id, "slug": entry.slug, "name": entry.name}
                                   for entry in db.scalars(select(Category).order_by(Category.id))]}

    @router.get("/products")
    def products(category: str = Query("", max_length=70), q: str = Query("", max_length=120),
                 sort: Literal["price_asc", "price_desc", ""] = "",
                 min_price: int | None = Query(None, alias="minPrice", ge=0),
                 max_price: int | None = Query(None, alias="maxPrice", ge=0)):
        with sessions() as db:
            needles = fold(q).split()
            result = []
            for item, rating, reviews in catalog_rows(db):
                haystack = fold(f"{item.name} {item.origin} {item.description}")
                if category and item.category.slug != category:
                    continue
                if any(term not in haystack for term in needles):
                    continue
                if (min_price is not None and item.price < min_price) or (max_price is not None and item.price > max_price):
                    continue
                result.append(product_json(item, rating, reviews or 0))
            if sort:
                result.sort(key=lambda item: item["price"], reverse=sort == "price_desc")
            return {"products": result}

    @router.get("/products/{slug}")
    def product_detail(slug: str):
        with sessions() as db:
            item = db.scalar(select(Product).where(Product.slug == slug, Product.active.is_(True)))
            if item is None:
                raise HTTPException(404, "Sản phẩm hiện không bán.")
            reviews = list(db.scalars(select(Review).where(Review.product_id == item.id).order_by(Review.id.desc())))
            average = sum(review.rating for review in reviews) / len(reviews) if reviews else 0
            return {"product": product_json(item, average, len(reviews)),
                    "reviews": [{"id": review.id, "name": review.author.name, "rating": review.rating,
                                 "comment": review.comment, "createdAt": iso(review.created_at)} for review in reviews]}

    @router.post("/products/{product_id}/reviews", status_code=201)
    def add_review(product_id: int, body: ReviewInput, user=Depends(current_user)):
        try:
            with sessions.begin() as db:
                purchase = db.scalar(select(Order.id).join(OrderLine).where(
                    Order.user_id == user.id, Order.status == "delivered", OrderLine.product_id == product_id).limit(1))
                if not purchase:
                    raise HTTPException(403, "Bạn có thể đánh giá sau khi đơn hàng đã giao.")
                db.add(Review(product_id=product_id, user_id=user.id, rating=body.rating, comment=body.comment))
            return {"message": "Đã đăng đánh giá."}
        except IntegrityError:
            raise HTTPException(409, "Bạn đã đánh giá sản phẩm này.") from None

    @router.get("/checkout/options")
    def checkout_options():
        return {"shippingFee": settings.shipping, "freeShippingMinimum": settings.free_shipping,
                "qrAvailable": settings.bank_configured or settings.demo_qr}

    @router.post("/orders", status_code=201)
    def order_submit(body: OrderInput, user=Depends(current_user)):
        return {"order": create_order(sessions, user, body, settings)}

    @router.get("/orders")
    def orders(user=Depends(current_user)):
        with sessions() as db:
            rows = db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.id.desc()))
            return {"orders": [order_json(order, show_payment=False) for order in rows]}

    @router.get("/orders/{order_id}")
    def order_detail(order_id: int, user=Depends(current_user)):
        with sessions() as db:
            return {"order": order_json(find_order(db, order_id, user.id))}

    @router.patch("/orders/{order_id}/cancel")
    def order_cancel(order_id: int, user=Depends(current_user)):
        return {"order": change_order(sessions, order_id, status="cancelled", user_id=user.id)}

    @router.post("/assistant/estimate")
    def assistant_estimate(request: Request, body: EstimateInput):
        chat_limit.check(request)
        with sessions() as db:
            item = db.get(Product, body.product_id)
            if item is None or not item.active:
                raise HTTPException(404, "Sản phẩm hiện không bán.")
            result = estimate(item, body)
            return {"estimate": result, "suggestions": [suggestion(item, result["packageCount"])] if result["available"] else []}

    def classify_catalog(body):
        with sessions() as db:
            rows = list(db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.id)))
            return respond(body, rows)

    @router.post("/assistant/chat")
    async def assistant_chat(request: Request, body: ChatInput):
        chat_limit.check(request)
        try:
            result = await asyncio.wait_for(asyncio.to_thread(classify_catalog, body), timeout=2.0)
        except TimeoutError:
            raise HTTPException(503, "Danh mục đang phản hồi chậm. Bạn vui lòng gửi lại câu hỏi.") from None
        if settings.gemini_key and result["intent"] in {"catalog", "stock", "suggest"} and not result["context"]["waitingFor"]:
            await add_gemini_intro(request.app.state.http, settings, result)
        return result

    @admin.get("/summary")
    def summary():
        with sessions() as db:
            revenue = db.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(
                Order.status == "delivered", Order.payment_status == "paid"))
            orders_count = db.scalar(select(func.count(Order.id)))
            low_stock = db.scalar(select(func.count(Product.id)).where(Product.active.is_(True), Product.stock - Product.reserved < 6))
            counts = select(Order.user_id, func.count(Order.id).label("orders")).group_by(Order.user_id).subquery()
            result = db.execute(select(Account, counts.c.orders).outerjoin(counts, Account.id == counts.c.user_id)
                                .where(Account.role == "customer").order_by(Account.id.desc())).all()
            return {"stats": {"revenue": revenue, "orders": orders_count, "customers": len(result), "lowStock": low_stock},
                    "customers": [{**public_user(account), "orderCount": count or 0} for account, count in result]}

    @admin.get("/products")
    def admin_products():
        with sessions() as db:
            return {"products": [product_json(item, rating, reviews or 0, admin=True)
                                 for item, rating, reviews in catalog_rows(db, active=False)]}

    @admin.post("/products", status_code=201)
    def admin_create_product(body: ProductInput):
        with sessions.begin() as db:
            return {"product": store_product(db, body)}

    @admin.patch("/products/{product_id}")
    def admin_edit_product(product_id: int, body: ProductInput):
        with sessions.begin() as db:
            return {"product": store_product(db, body, product_id)}

    @admin.delete("/products/{product_id}")
    def admin_hide_product(product_id: int):
        with sessions.begin() as db:
            found = db.execute(update(Product).where(Product.id == product_id).values(active=False)).rowcount
            if found != 1:
                raise HTTPException(404, "Không tìm thấy sản phẩm.")
        return {"message": "Đã ngừng bán sản phẩm."}

    @admin.get("/orders")
    def admin_orders():
        with sessions() as db:
            return {"orders": [order_json(order, show_payment=False)
                               for order in db.scalars(select(Order).order_by(Order.id.desc()))]}

    @admin.patch("/orders/{order_id}")
    def admin_change_order(order_id: int, body: OrderUpdate):
        return {"order": change_order(sessions, order_id, body.status, body.payment_status, refund_confirmed=body.refund_confirmed)}

    router.include_router(admin)
    app.include_router(router)
    return app


async def add_gemini_intro(client, settings, result):
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,80}", settings.gemini_model):
        return
    # Gemini chỉ chọn câu dẫn từ danh sách có sẵn. Dữ liệu giá và tồn luôn do backend tạo.
    intros = {"a": "Mình đã tra cứu danh mục Chũ Farm.", "b": "Đây là các lựa chọn mình tìm được."}
    query = f"Chọn câu dẫn tiếng Việt phù hợp với kết quả danh mục sau. Chỉ trả về a hoặc b. {intros}.\n{result['reply']}"
    try:
        response = await asyncio.wait_for(client.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent",
            headers={"x-goog-api-key": settings.gemini_key},
            json={"contents": [{"parts": [{"text": query}]}], "generationConfig": {"maxOutputTokens": 128}},
        ), timeout=0.75)
        response.raise_for_status()
        choice = response.json()["candidates"][0]["content"]["parts"][0]["text"].strip().lower()
        if choice in intros:
            result["reply"] = intros[choice] + "\n" + result["reply"]
            result["mode"] = "gemini"
    except (TimeoutError, httpx.HTTPError, KeyError, TypeError, ValueError, IndexError):
        pass
