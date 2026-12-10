import hashlib
import secrets
from collections import Counter
from io import BytesIO

import qrcode
from fastapi import HTTPException
from qrcode.image.svg import SvgPathImage
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from .db import Order, OrderLine, Product, iso

TRANSITIONS = {"pending": {"confirmed", "cancelled"}, "confirmed": {"shipping", "cancelled"},
               "shipping": {"delivered"}, "delivered": set(), "cancelled": set()}


def order_json(order, show_payment=True):
    payment = None
    if show_payment and order.payment_method == "QR":
        image = make_qr_data(order) if order.payment_status == "unpaid" and order.status != "cancelled" else None
        payment = {"imageUrl": image, "bank": order.bank_bin or "Chuyển khoản mô phỏng", "account": order.bank_account,
                   "name": order.bank_name or "Chũ Farm Demo", "reference": order.code, "demo": not order.bank_bin}
    return {
        "id": order.id, "code": order.code, "recipient": order.recipient, "phone": order.phone,
        "address": order.address, "note": order.note, "status": order.status,
        "paymentMethod": order.payment_method, "paymentStatus": order.payment_status, "subtotal": order.subtotal,
        "shippingFee": order.shipping_fee, "total": order.total, "createdAt": iso(order.created_at), "payment": payment,
        "items": [{"productId": item.product_id, "name": item.name, "quantity": item.quantity, "unit": item.unit,
                   "packageGrams": item.package_grams, "price": item.price} for item in order.items],
    }


def make_qr_data(order):
    if not order.bank_bin:
        payload = f"CHU FARM DEMO {order.code} {order.total} VND"
    else:
        def tlv(tag, value):
            return f"{tag}{len(value):02d}{value}"

        receiver = tlv("00", order.bank_bin) + tlv("01", order.bank_account)
        app = tlv("00", "A000000727") + tlv("01", receiver) + tlv("02", "QRIBFTTA")
        payload = (tlv("00", "01") + tlv("01", "12") + tlv("38", app) + tlv("53", "704")
                   + tlv("54", str(order.total)) + tlv("58", "VN") + tlv("62", tlv("08", order.code)) + "6304")
        from binascii import crc_hqx
        payload += f"{crc_hqx(payload.encode('ascii'), 0xffff):04X}"
    qr = qrcode.make(payload, image_factory=SvgPathImage, border=3)
    from base64 import b64encode
    stream = BytesIO()
    qr.save(stream)
    return "data:image/svg+xml;base64," + b64encode(stream.getvalue()).decode("ascii")


def find_order(db, order_id, user_id=None):
    query = select(Order).where(Order.id == order_id)
    if user_id is not None:
        query = query.where(Order.user_id == user_id)
    order = db.scalar(query)
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn hàng.")
    return order


def create_order(sessions, user, body, settings):
    quantities = Counter()
    for item in body.items:
        quantities[item.product_id] += item.quantity
    if max(quantities.values()) > 10_000:
        raise HTTPException(422, "Số lượng mỗi sản phẩm vượt giới hạn.")
    request_hash = hashlib.sha256(body.model_dump_json().encode()).hexdigest()

    def previous_order(db):
        if not body.request_id:
            return None
        order = db.scalar(select(Order).where(Order.user_id == user.id, Order.request_id == body.request_id))
        if order and order.request_hash != request_hash:
            raise HTTPException(409, "Mã đặt hàng đã được dùng với nội dung khác.")
        return order

    try:
        with sessions.begin() as db:
            previous = previous_order(db)
            if previous:
                return order_json(previous)
            if body.payment_method == "QR" and not (settings.bank_configured or settings.demo_qr):
                raise HTTPException(409, "Cửa hàng chưa bật thanh toán QR.")
            order = Order(user_id=user.id, code="CF" + secrets.token_hex(6).upper(),
                          request_id=body.request_id, request_hash=request_hash,
                          recipient=body.recipient, phone=body.phone, address=body.address, note=body.note,
                          payment_method=body.payment_method, subtotal=0, shipping_fee=0, total=0)
            if body.payment_method == "QR":
                order.bank_bin, order.bank_account, order.bank_name = settings.bank_bin, settings.bank_account, settings.bank_name
            db.add(order)
            db.flush()
            for product_id, quantity in sorted(quantities.items()):
                reserved = db.execute(update(Product).where(
                    Product.id == product_id, Product.active.is_(True), Product.stock - Product.reserved >= quantity,
                ).values(reserved=Product.reserved + quantity)).rowcount
                product = db.get(Product, product_id)
                if reserved != 1:
                    label = product.name if product else "Sản phẩm"
                    raise HTTPException(409, f"{label} không còn đủ hàng. Vui lòng cập nhật giỏ.")
                order.items.append(OrderLine(product_id=product_id, quantity=quantity, name=product.name,
                                             unit=product.unit, package_grams=product.package_grams, price=product.price))
                order.subtotal += product.price * quantity
            order.shipping_fee = 0 if order.subtotal >= settings.free_shipping else settings.shipping
            order.total = order.subtotal + order.shipping_fee
            db.flush()
            return order_json(order)
    except IntegrityError:
        with sessions() as db:
            previous = previous_order(db)
            if previous:
                return order_json(previous)
        raise


def change_order(sessions, order_id, status=None, payment=None, user_id=None, refund_confirmed=False):
    with sessions.begin() as db:
        order = find_order(db, order_id, user_id)
        previous = order.status
        next_status = status or previous
        next_payment = payment or order.payment_status
        if next_status == previous and next_payment == order.payment_status:
            return order_json(order)
        if user_id is not None and previous != "pending":
            raise HTTPException(409, "Bạn chỉ có thể hủy đơn chờ duyệt.")
        if next_status != previous and next_status not in TRANSITIONS[previous]:
            raise HTTPException(409, "Đơn hàng không thể chuyển sang trạng thái này.")
        if payment and (order.payment_method != "QR" or next_status == "cancelled"):
            raise HTTPException(409, "Chỉ xác nhận chuyển khoản đối với đơn QR đang xử lý.")
        if next_status == "cancelled" and order.payment_status == "paid":
            if user_id is not None or not refund_confirmed:
                raise HTTPException(409, "Xác nhận đã hoàn tiền trước khi hủy đơn đã thanh toán.")
            next_payment = "refunded"
        if next_status in {"confirmed", "shipping", "delivered"} and order.payment_method == "QR" and next_payment != "paid":
            raise HTTPException(409, "Xác nhận đã nhận chuyển khoản trước khi duyệt đơn QR.")
        if next_status == "delivered" and order.payment_method == "COD":
            next_payment = "paid"
        changed = db.execute(update(Order).where(
            Order.id == order_id, Order.status == previous, Order.payment_status == order.payment_status,
        ).values(status=next_status, payment_status=next_payment)).rowcount
        if changed != 1:
            raise HTTPException(409, "Đơn vừa thay đổi. Tải lại để kiểm tra trạng thái mới.")
        for item in order.items:
            query = update(Product).where(Product.id == item.product_id)
            if previous == "pending" and next_status in {"confirmed", "cancelled"}:
                query = query.where(Product.reserved >= item.quantity)
                values = {"reserved": Product.reserved - item.quantity}
                if next_status == "confirmed":
                    values["stock"] = Product.stock - item.quantity
            elif previous == "confirmed" and next_status == "cancelled":
                values = {"stock": Product.stock + item.quantity}
            else:
                continue
            if db.execute(query.values(**values)).rowcount != 1:
                raise HTTPException(409, "Không thể cập nhật tồn kho cho đơn hàng.")
        db.refresh(order)
        return order_json(order)
