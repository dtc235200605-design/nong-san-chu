import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import inspect, select
from sqlalchemy.engine import URL, make_url

from chufarm.__main__ import create_account, seed_catalog
from chufarm.assistant import classify
from chufarm.db import Product, Settings, open_database
from chufarm.main import create_app


class ShopTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scratch = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.scratch.cleanup)
        database = URL.create("sqlite+pysqlite", database=str(Path(cls.scratch.name) / "test.sqlite"))
        override = os.environ.get("TEST_DATABASE_URL")
        if override:
            database = make_url(override)
            if database.get_backend_name() != "mysql" or database.database != "chufarm_test":
                raise ValueError("TEST_DATABASE_URL phải trỏ đến database MySQL riêng tên chufarm_test.")
        settings = Settings(database, "test-secret-chu-farm-only-2026-xxxxxxxx", demo_qr=True)
        if override:
            engine, _ = open_database(settings)
            try:
                if inspect(engine).get_table_names():
                    raise ValueError("Database chufarm_test phải trống trước mỗi lần kiểm thử.")
            finally:
                engine.dispose()
        cls.app = create_app(settings)
        cls.client = TestClient(cls.app)
        cls.client.__enter__()
        cls.addClassCleanup(cls.client.__exit__, None, None, None)
        with cls.app.state.sessions.begin() as db:
            seed_catalog(db)
            create_account(db, "Admin Test", "admin@chufarm.example", "AdminPassword!2026", "admin")
            create_account(db, "Khách Test", "khach@chufarm.example", "CustomerPassword!2026", "customer")
        cls.admin = cls.login("admin@chufarm.example", "AdminPassword!2026")
        cls.customer = cls.login("khach@chufarm.example", "CustomerPassword!2026")

    @classmethod
    def login(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.text)
        return {"Authorization": "Bearer " + response.json()["token"]}

    def product(self, slug="mi-truyen-thong"):
        return self.client.get(f"/api/products/{slug}").json()["product"]

    def order_payload(self, product, quantity, payment="COD"):
        return {"recipient": "Khách thử", "phone": "0900000000", "address": "Địa chỉ thử nghiệm tại Chũ",
                "paymentMethod": payment, "items": [{"productId": product["id"], "quantity": quantity}],
                "requestId": str(uuid4())}

    def inventory(self, product):
        with self.app.state.sessions() as db:
            item = db.get(Product, product["id"])
            return item.stock, item.reserved

    def change(self, order_id, **body):
        return self.client.patch(f"/api/admin/orders/{order_id}", json=body, headers=self.admin)

    def test_admin_role_and_order_owner(self):
        self.assertEqual(self.client.get("/api/admin/summary").status_code, 401)
        self.assertEqual(self.client.get("/api/admin/orders", headers=self.customer).status_code, 403)
        owner = self.client.post("/api/auth/register", json={
            "name": "Người mua khác", "email": "other@chufarm.example", "password": "CustomerPassword2026!",
        })
        self.assertEqual(owner.status_code, 201)
        payload = self.order_payload(self.product(), 1)
        order = self.client.post("/api/orders", headers=self.customer, json=payload).json()["order"]
        denied = self.client.get(f"/api/orders/{order['id']}", headers={"Authorization": "Bearer " + owner.json()["token"]})
        self.assertEqual(denied.status_code, 404)
        self.assertEqual(self.change(order["id"], status="cancelled").status_code, 200)

    def test_reserve_approve_cancel_and_retry(self):
        product = self.product()
        n = product["stock"]
        payload = self.order_payload(product, 7)
        response = self.client.post("/api/orders", headers=self.customer, json=payload)
        self.assertEqual(response.status_code, 201, response.text)
        order = response.json()["order"]
        retry = self.client.post("/api/orders", headers=self.customer, json=payload)
        self.assertEqual(retry.json()["order"]["id"], order["id"])
        self.assertEqual(self.inventory(product), (n, 7))
        self.assertEqual(self.product()["stock"], n - 7)
        too_many = self.client.post("/api/orders", headers=self.customer, json=self.order_payload(product, n))
        self.assertEqual(too_many.status_code, 409)
        for _ in range(2):
            self.assertEqual(self.change(order["id"], status="confirmed").status_code, 200)
            self.assertEqual(self.inventory(product), (n - 7, 0))
        for _ in range(2):
            self.assertEqual(self.change(order["id"], status="cancelled").status_code, 200)
            self.assertEqual(self.inventory(product), (n, 0))

    def test_concurrent_reservations_do_not_oversell(self):
        product = self.product("gao-te")
        count = product["stock"]

        def submit(payload):
            return self.client.post("/api/orders", headers=self.customer, json=payload)

        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(submit, [self.order_payload(product, count), self.order_payload(product, count)]))
        self.assertEqual(sorted(response.status_code for response in responses), [201, 409])
        accepted = next(response.json()["order"] for response in responses if response.status_code == 201)
        self.assertEqual(self.inventory(product), (count, count))
        cancelled = self.client.patch(f"/api/orders/{accepted['id']}/cancel", headers=self.customer)
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(self.inventory(product), (count, 0))

    def test_qr_confirmation_and_order_snapshot(self):
        product = self.product("gao-nep")
        response = self.client.post("/api/orders", headers=self.customer, json=self.order_payload(product, 1, "QR"))
        self.assertEqual(response.status_code, 201)
        order = response.json()["order"]
        self.assertTrue(order["payment"]["demo"])
        self.assertTrue(order["payment"]["imageUrl"].startswith("data:image/svg+xml;base64,"))
        self.assertEqual(self.change(order["id"], status="confirmed").status_code, 409)
        self.assertEqual(self.change(order["id"], paymentStatus="paid").status_code, 200)
        self.assertEqual(self.change(order["id"], status="confirmed").status_code, 200)
        self.assertEqual(self.change(order["id"], status="shipping").status_code, 200)
        self.assertEqual(self.change(order["id"], status="delivered").status_code, 200)
        order_detail = self.client.get(f"/api/orders/{order['id']}", headers=self.customer).json()["order"]
        self.assertEqual(order_detail["items"][0]["packageGrams"], 1000)
        review = self.client.post(f"/api/products/{product['id']}/reviews", headers=self.customer, json={"rating": 5, "comment": "Gạo dùng nấu xôi ngon."})
        self.assertEqual(review.status_code, 201, review.text)

    def test_refunded_qr_cancellation_releases_confirmed_stock(self):
        product = self.product("vai-say")
        order = self.client.post("/api/orders", headers=self.customer, json=self.order_payload(product, 2, "QR")).json()["order"]
        self.assertEqual(self.change(order["id"], status="confirmed", paymentStatus="paid").status_code, 200)
        self.assertEqual(self.inventory(product), (product["stock"] - 2, 0))
        self.assertEqual(self.change(order["id"], status="cancelled").status_code, 409)
        cancelled = self.change(order["id"], status="cancelled", refundConfirmed=True)
        self.assertEqual(cancelled.json()["order"]["paymentStatus"], "refunded")
        self.assertEqual(self.inventory(product), (product["stock"], 0))

    def test_product_management_and_public_search(self):
        category = self.client.get("/api/categories").json()["categories"][0]
        body = {"name": "Mì Chũ thử", "slug": "mi-chu-thu", "description": "Mì chũ dữ liệu kiểm thử.",
                "origin": "Chũ · HTX thử", "categoryId": category["id"], "price": 31_000,
                "stock": 10, "unit": "hộp", "packageGrams": 350, "portionGrams": 85, "active": True}
        created = self.client.post("/api/admin/products", headers=self.admin, json=body)
        self.assertEqual(created.status_code, 201, created.text)
        product = created.json()["product"]
        search = self.client.get("/api/products", params={"q": "mi chu thu"}).json()["products"]
        self.assertEqual(search[0]["origin"], "Chũ · HTX thử")
        edited = self.client.patch(f"/api/admin/products/{product['id']}", headers=self.admin, json={**body, "packageGrams": 400})
        self.assertEqual(edited.json()["product"]["packageGrams"], 400)
        removed = self.client.delete(f"/api/admin/products/{product['id']}", headers=self.admin)
        self.assertEqual(removed.status_code, 200)
        self.assertEqual(self.client.get("/api/products/mi-chu-thu").status_code, 404)

    def test_naive_bayes_dialog_quantities_and_budget(self):
        self.assertEqual(classify("cần bao nhiêu gói cho gia đình 5 người")[0], "estimate")
        self.assertEqual(classify("nguồn gốc gạo ở đâu")[0], "catalog")
        self.assertEqual(classify("mì còn hàng không")[0], "stock")
        context = {}
        times = []
        for message, waiting in [
            ("Tính định lượng mì Chũ", "people"), ("5 người ăn sáng", "days"),
            ("7 ngày", "mealsPerDay"), ("1 bữa mỗi ngày", None),
        ]:
            started = perf_counter()
            response = self.client.post("/api/assistant/chat", json={"message": message, "context": context})
            times.append(perf_counter() - started)
            self.assertEqual(response.status_code, 200, response.text)
            data = response.json()
            context = data["context"]
            self.assertEqual(context["waitingFor"], waiting, data)
        self.assertEqual(data["estimate"]["requiredGrams"], 3500)
        self.assertEqual(data["suggestions"][0]["quantity"], 7)
        self.assertLess(max(times), 3)
        query = self.client.post("/api/assistant/chat", json={"message": "Tư vấn giúp tôi"}).json()
        self.assertEqual(query["context"]["waitingFor"], "purpose")
        query = self.client.post("/api/assistant/chat", json={"message": "Làm quà", "context": query["context"]}).json()
        self.assertEqual(query["context"]["waitingFor"], "budget")
        query = self.client.post("/api/assistant/chat", json={"message": "80k", "context": query["context"]}).json()
        self.assertTrue(query["suggestions"])
        with self.app.state.sessions() as db:
            for row in query["suggestions"]:
                item = db.scalar(select(Product).where(Product.id == row["productId"]))
                self.assertLessEqual(item.price, 80_000)
                self.assertGreaterEqual(item.available, row["quantity"])


if __name__ == "__main__":
    unittest.main()
