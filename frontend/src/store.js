export const paths = {
  catalog: '/san-pham',
  cart: '/gio-hang',
  checkout: '/thanh-toan',
  account: '/tai-khoan',
  orders: '/don-hang',
  assistant: '/tro-ly',
  admin: '/quan-tri',
};

export const orderStatuses = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
};

export const paymentMethods = {
  COD: 'Thanh toán khi nhận hàng',
  QR: 'Chuyển khoản QR',
};

export const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const shortDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'long',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatDate(value, format = shortDate) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? format.format(date) : '—';
}

export function packageSize(grams) {
  return grams >= 1000 ? `${(grams / 1000).toLocaleString('vi-VN')} kg` : `${grams} g`;
}

export function getShipping(subtotal, options) {
  if (!options) return null;
  return subtotal >= options.freeShippingMinimum ? 0 : options.shippingFee;
}

export function messageOf(error, fallback = 'Có lỗi xảy ra. Bạn vui lòng thử lại.') {
  return error?.message || fallback;
}

export function readCart() {
  try {
    const rows = JSON.parse(localStorage.getItem('chufarm.cart') || '[]');
    if (!Array.isArray(rows)) return [];
    const valid = rows.filter(({ productId, quantity } = {}) =>
      Number.isSafeInteger(productId) && productId > 0 &&
      Number.isSafeInteger(quantity) && quantity > 0);
    return [...new Map(valid.map((item) => [item.productId, item])).values()];
  } catch {
    return [];
  }
}

export function readToken() {
  try {
    return sessionStorage.getItem('chufarm.token') || '';
  } catch {
    return '';
  }
}
