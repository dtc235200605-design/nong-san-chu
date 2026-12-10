import re
import unicodedata
from functools import lru_cache
from typing import Annotated, Literal

from pyvi import ViTokenizer
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline

Intent = Literal["estimate", "suggest", "catalog", "stock", "other"]
TRAINING = {
    "estimate": [
        "cần mua bao nhiêu gói mì", "nhà có 5 người ăn mì 7 ngày", "tính lượng gạo cho bữa cơm",
        "tính định lượng", "tính số gói cần mua", "ước tính khẩu phần", "mua bao nhiêu cho 4 người",
        "mấy kg gạo cho một tuần", "mỗi bữa dùng bao nhiêu gram", "tôi muốn tính lượng mua",
        "nhà tôi có 3 người muốn ăn sáng mỗi ngày", "chia khẩu phần cho 6 người",
        "tính số hộp cần cho hai bữa mỗi ngày", "3 người ăn sáng 5 ngày hết mấy gói",
        "đong bao nhiêu gạo", "nhà 4 người dùng mỗi sáng trong 3 ngày",
    ],
    "suggest": [
        "tư vấn giúp tôi", "gợi ý đặc sản phù hợp", "mua gì dưới 150 nghìn",
        "nên chọn loại nào", "gợi ý món quà quê", "ngân sách 200k mua được gì",
        "muốn mua đặc sản biếu", "loại nào hợp để ăn sáng", "tìm quà theo ngân sách",
        "tôi muốn được tư vấn sản phẩm", "có lựa chọn nào thay thế", "đề xuất gạo nấu cháo",
        "chọn gì cho gia đình", "sản phẩm nào phù hợp để làm quà", "gợi ý món ăn vặt",
        "giới thiệu món ngon theo mức tiền", "tôi muốn mua mì cho bữa sáng",
    ],
    "catalog": [
        "gạo này giá bao nhiêu", "mì Chũ có các loại nào", "gói này nặng bao nhiêu",
        "nguồn gốc ở xã nào", "giá của mật ong", "thông tin sản phẩm", "cho xem danh mục",
        "có những sản phẩm gì", "quy cách đóng gói", "mì gạo lứt sản xuất ở đâu",
        "hộp có bao nhiêu gram", "liệt kê các loại gạo", "xuất xứ sản phẩm", "một gói bao nhiêu tiền",
        "gạo tẻ", "mì Chũ truyền thống", "có bán vải sấy không",
    ],
    "stock": [
        "còn hàng không", "còn mấy gói mì", "kiểm tra tồn kho", "mì này đã hết hàng chưa",
        "mặt hàng nào đang còn", "bao giờ có hàng trở lại", "hiện còn bao nhiêu trong kho",
        "gạo nếp có sẵn không", "còn thể đặt bao nhiêu gói", "hết hàng chưa",
        "xem số lượng còn tồn", "hộp vải sấy còn không",
    ],
    "other": [
        "xin chào", "cảm ơn bạn", "chào buổi sáng", "bạn là ai", "tạm biệt", "hôm nay thời tiết thế nào",
        "kể chuyện vui", "tạm biệt nhé", "chơi game gì", "tôi chưa có câu hỏi", "bạn có thể làm gì",
        "mấy giờ rồi", "giải bài tập giúp tôi", "tôi cần hỗ trợ đăng nhập", "đơn hàng đi đâu rồi",
    ],
}
ALIASES = {
    "mi-chu": ("mi chu", "mi gao", "bun kho", "mi"),
    "gao": ("gao", "gao nep", "gao te", "com"),
    "nong-san": ("nong san", "dac san", "vai say", "mat ong", "nam huong"),
}
PURPOSES = {
    "ăn sáng": ("an sang", "bua sang", "moi sang"),
    "nấu cơm": ("nau com", "bua com", "com hang ngay"),
    "nấu cháo": ("nau chao", "chao"),
    "làm quà": ("lam qua", "qua bieu", "bieu", "tang"),
    "ăn vặt": ("an vat", "an nhe"),
    "dùng hằng ngày": ("hang ngay", "thuong ngay", "moi ngay"),
}
NUMBERS = {"mot": 1, "hai": 2, "ba": 3, "bon": 4, "tu": 4, "nam": 5, "sau": 6,
           "bay": 7, "tam": 8, "chin": 9, "muoi": 10}
NUMBER = r"(\d{1,5}|mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)"
QUANTITY_HINT = re.compile(r"\b(tinh|uoc tinh|dinh luong|khau phan|bao nhieu (goi|hop|kg)|may (goi|hop|kg))\b")


def fold(text):
    stripped = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(char for char in stripped if not unicodedata.combining(char))


def tokenize(text):
    normalized = unicodedata.normalize("NFC", text.strip().lower())
    tokens = re.findall(r"[^\W\d][\w]*", ViTokenizer.tokenize(normalized), flags=re.UNICODE)
    return tokens + [f"ascii_{fold(token)}" for token in tokens]


@lru_cache(maxsize=1)
def model():
    vectorizer = CountVectorizer(tokenizer=tokenize, token_pattern=None, ngram_range=(1, 2), lowercase=False)
    classifier = make_pipeline(vectorizer, MultinomialNB(alpha=0.7))
    samples = [(sentence, label) for label, rows in TRAINING.items() for sentence in rows]
    return classifier.fit([text for text, _ in samples], [label for _, label in samples])


def classify(message):
    classifier = model()
    features = classifier[0].transform([message])
    scores = classifier[1].predict_proba(features)[0]
    best = scores.argmax()
    if not features.nnz or scores[best] < 0.40:
        return "other", float(scores[best])
    return str(classifier[1].classes_[best]), float(scores[best])


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True, extra="forbid")


People = Annotated[int, Field(ge=1, le=100)]
Days = Annotated[int, Field(ge=1, le=90)]
Meals = Annotated[int, Field(ge=1, le=6)]
Grams = Annotated[int, Field(ge=1, le=1000)]


class EstimateInput(ApiModel):
    product_id: int = Field(gt=0)
    people: People
    days: Days
    meals_per_day: Meals
    grams_per_serving: Grams | None = None


class Context(ApiModel):
    intent: Intent | None = None
    product_id: int | None = Field(default=None, gt=0)
    category: Literal["mi-chu", "gao", "nong-san"] | None = None
    people: People | None = None
    days: Days | None = None
    meals_per_day: Meals | None = None
    grams_per_serving: Grams | None = None
    budget: int | None = Field(default=None, ge=1000, le=100_000_000)
    purpose: str | None = Field(default=None, max_length=60)
    waiting_for: Literal["product", "people", "days", "mealsPerDay", "purpose", "budget"] | None = None


class ChatInput(ApiModel):
    message: str = Field(min_length=1, max_length=600)
    context: Context = Field(default_factory=Context)


def integer(raw):
    return int(raw) if raw.isdecimal() else NUMBERS.get(raw)


def match_amount(text, currency=False):
    pattern = r"(?<!\d)(\d[\d., ]{0,13}?)\s*(nghin|ngan|trieu|k|tr|vnd|dong|₫)(?=\W|$)"
    if match := re.search(pattern, text):
        raw, denomination = match.groups()
        if denomination in {"k", "nghin", "ngan", "tr", "trieu"}:
            multiplier = 1_000_000 if denomination in {"tr", "trieu"} else 1000
            if not re.fullmatch(r"\d+(?:[,.]\d{1,2})?", raw.strip()):
                return None
            return int(float(raw.strip().replace(",", ".")) * multiplier)
        return int(re.sub(r"\D", "", raw))
    prefixed = re.search(r"(?:duoi|tam|ngan sach|toi da|khoang)\s+(\d[\d., ]*)$", text)
    if prefixed or (currency and re.fullmatch(r"[\d., ]+", text)):
        amount = re.sub(r"\D", "", prefixed[1] if prefixed else text)
        return int(amount) if amount else None
    return None


def estimate(product, inputs):
    portion = inputs.grams_per_serving or product.portion_grams
    need = inputs.people * inputs.days * inputs.meals_per_day * portion
    count = (need + product.package_grams - 1) // product.package_grams
    return {"productId": product.id, "name": product.name, "unit": product.unit,
            "packageGrams": product.package_grams, "gramsPerServing": portion, "requiredGrams": need,
            "packageCount": count, "packagedGrams": count * product.package_grams, "price": product.price,
            "total": count * product.price, "stock": product.available, "available": count <= product.available}


def suggestion(product, quantity=1):
    return {"productId": product.id, "name": product.name, "quantity": quantity}


def vnd(amount):
    return f"{amount:,}".replace(",", ".") + " ₫"


def contains(text, phrase):
    return f" {phrase} " in f" {text} "


def find_product(text, products):
    candidates = sorted(products, key=lambda item: len(item.name), reverse=True)
    for item in candidates:
        name = fold(item.name)
        short_name = name.removeprefix("mi chu ").removeprefix("gao ")
        aliases = [name, fold(item.slug.replace("-", " "))]
        if len(short_name.split()) > 1 or short_name == "nep":
            aliases.append(short_name)
        if any(contains(text, phrase) for phrase in aliases):
            return item
    return None


def capture(text, context, products):
    text = re.sub(r"[^\w.,₫/]+", " ", fold(text)).strip()
    terms = re.sub(r"[^\w]+", " ", text).strip()
    slots = {}
    product = find_product(terms, products)
    if product:
        slots.update(product_id=product.id, category=product.category.slug)
    else:
        category = next((key for key, names in ALIASES.items() if any(contains(terms, name) for name in names)), None)
        if category and context.category != category:
            slots.update(category=category, product_id=None)
    for name, pattern, maximum in (
        ("people", rf"\b{NUMBER}\s*nguoi\b", 100),
        ("days", rf"\b{NUMBER}\s*ngay\b", 90),
        ("meals_per_day", rf"\b{NUMBER}\s*bua\b", 6),
        ("grams_per_serving", rf"\b{NUMBER}\s*(?:g|gram)(?:\s*[/]\s*nguoi|\s+mot\s+nguoi|\s*moi\s*nguoi)", 1000),
    ):
        match = re.search(pattern, text)
        if match:
            value = integer(match[1])
            if value is not None and 1 <= value <= maximum:
                slots[name] = value
    if match := re.search(rf"\b{NUMBER}\s*tuan\b", text):
        if (weeks := integer(match[1])) and weeks <= 12:
            slots.setdefault("days", weeks * 7)
    if "meals_per_day" not in slots and re.search(r"\bmoi (sang|trua|toi)\b", text):
        slots["meals_per_day"] = 1
    amount = match_amount(text, context.waiting_for == "budget")
    if amount is not None and 1000 <= amount <= 100_000_000:
        slots["budget"] = amount
    for purpose, names in PURPOSES.items():
        if any(contains(terms, name) for name in names):
            slots["purpose"] = purpose
            break
    waiting = {"people": ("people", 100), "days": ("days", 90), "mealsPerDay": ("meals_per_day", 6)}
    if context.waiting_for in waiting and re.fullmatch(NUMBER, text):
        field, maximum = waiting[context.waiting_for]
        if 1 <= integer(text) <= maximum:
            slots[field] = integer(text)
    return slots


def respond(body, products):
    context = body.context.model_copy()
    message = fold(body.message)
    label, confidence = classify(body.message)
    slots = capture(body.message, context, products)
    if re.search(r"\b(bat dau lai|cau hoi moi)\b", message):
        context = Context()
    if not context.waiting_for and label in {"catalog", "stock"} and re.search(r"\b(gia|ton kho|con hang|nguon goc|quy cach)\b", message):
        context.intent = label
    elif not context.waiting_for or context.intent is None:
        if QUANTITY_HINT.search(message) and ("people" in slots or label != "catalog"):
            context.intent = "estimate"
        elif "people" in slots and ("days" in slots or "meals_per_day" in slots):
            context.intent = "estimate"
        elif label != "other" or context.intent is None:
            context.intent = label
    if context.intent == "other" and "budget" in slots:
        context.intent = "suggest"
    context = context.model_copy(update=slots)
    context.waiting_for = None
    candidates = [product for product in products if not context.category or product.category.slug == context.category]
    chosen = next((product for product in candidates if product.id == context.product_id), None)
    matched = [chosen] if chosen else candidates

    def reply(text, estimate_result=None, suggestions=None, question=None):
        context.waiting_for = question
        return {"reply": text, "mode": "naive_bayes", "intent": context.intent, "classifiedIntent": label,
                "confidence": round(confidence, 3), "context": context.model_dump(by_alias=True),
                "estimate": estimate_result, "suggestions": suggestions or []}

    if not products:
        return reply("Danh mục chưa có sản phẩm đang bán. Bạn có thể quay lại sau.")
    if context.intent == "estimate":
        for field, key, question in (
            ("people", "people", "Bạn muốn tính cho bao nhiêu người?"),
            ("days", "days", "Bạn dự định dùng trong bao nhiêu ngày?"),
            ("meals_per_day", "mealsPerDay", "Mỗi ngày bạn dự định dùng mấy bữa?"),
        ):
            if getattr(context, field) is None:
                return reply(question, question=key)
        if not context.category and not chosen:
            return reply("Bạn muốn tính cho mì Chũ, gạo hay một nông sản cụ thể?", question="product")
        if not chosen:
            chosen = next((product for product in candidates if product.available > 0), None)
            chosen = chosen or (candidates[0] if candidates else None)
        if not chosen:
            return reply("Danh mục này chưa có sản phẩm. Bạn muốn tính cho sản phẩm nào khác?", question="product")
        result = estimate(chosen, context)
        if result["available"] and (context.budget is None or result["total"] <= context.budget):
            return reply(f"Bạn cần {result['packageCount']} {chosen.unit} {chosen.name}, khoảng {vnd(result['total'])}.",
                         result, [suggestion(chosen, result["packageCount"])])
        alternatives = []
        for product in candidates:
            if product.id == chosen.id:
                continue
            alt = estimate(product, context)
            if alt["available"] and (context.budget is None or alt["total"] <= context.budget):
                alternatives.append(suggestion(product, alt["packageCount"]))
        reason = "Sản phẩm hiện chưa đủ số lượng." if not result["available"] else "Chi phí dự kiến vượt ngân sách."
        return reply(reason + (" Bạn có thể chọn một sản phẩm thay thế bên dưới." if alternatives else ""), result, alternatives[:3])

    if context.intent == "suggest":
        if not context.purpose:
            return reply("Bạn mua để ăn sáng, nấu cơm, làm quà hay dùng theo mục đích nào?", question="purpose")
        if context.budget is None:
            return reply("Bạn dự định chi khoảng bao nhiêu? Ví dụ: 150.000 đồng.", question="budget")
        suitable_categories = {"ăn sáng": {"mi-chu"}, "nấu cơm": {"gao"}, "nấu cháo": {"gao"},
                               "làm quà": {"nong-san"}, "ăn vặt": {"nong-san"}}
        allowed = suitable_categories.get(context.purpose)
        options = [item for item in matched if item.available > 0 and item.price <= context.budget
                   and (context.category or allowed is None or item.category.slug in allowed)]
        if not options:
            return reply(f"Chưa có sản phẩm phù hợp còn hàng trong ngân sách {vnd(context.budget)}.")
        options.sort(key=lambda item: (item.price, item.id))
        return reply(f"Bạn có thể chọn một trong các sản phẩm còn hàng, mỗi lựa chọn trong mức {vnd(context.budget)}.",
                     suggestions=[suggestion(item) for item in options[:3]])

    if context.intent in {"catalog", "stock"} or chosen:
        lines = [f"{item.name} – {vnd(item.price)}/{item.unit}, {item.package_grams} g/{item.unit}, "
                 f"{item.origin}, còn {item.available} {item.unit}." for item in matched[:5]]
        return reply("\n".join(lines) if lines else "Danh mục này chưa có sản phẩm đang bán.")
    return reply("Bạn muốn xem giá, tìm sản phẩm theo ngân sách hay tính lượng cần mua? Ví dụ: 5 người ăn mì mỗi sáng trong 7 ngày.")
