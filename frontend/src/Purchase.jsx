import React, { useEffect, useRef, useState } from 'react';
import { ClipboardList, ShoppingBag, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, money, paymentLabels, statusLabels } from './api.js';
import { ProductImage } from './Shop.jsx';
import { dateTime, formatDate, getShipping, packageSize, paths } from './store.js';

function NeedsAccount({ authLoading }) {
  const { pathname } = useLocation();
  return <div className="empty">{authLoading ? <p role="status">Đang kiểm tra tài khoản…</p> : <>
    <p>Đăng nhập để tiếp tục.</p><Link className="btn btn-primary" to={paths.account} state={{ returnTo: pathname }}>Đăng nhập</Link>
  </>}</div>;
}

function totals(cartLines, options) {
  const subtotal = cartLines.reduce((sum, { product, quantity }) => sum + (product?.price || 0) * quantity, 0);
  const shipping = getShipping(subtotal, options.data);
  const blocked = cartLines.some(({ product, quantity }) => !product || product.stock < quantity);
  return { subtotal, shipping, blocked };
}

function Totals({ subtotal, shipping, children }) {
  return <aside className="panel totals">
    <h2>Tóm tắt đơn hàng</h2>
    <dl className="facts">
      <div><dt>Tiền hàng</dt><dd>{money(subtotal)}</dd></div>
      <div><dt>Phí giao hàng</dt><dd>{shipping === null ? 'Đang tải' : money(shipping)}</dd></div>
      <div><dt>Tổng cộng</dt><dd>{shipping === null ? '—' : money(subtotal + shipping)}</dd></div>
    </dl>{children}
  </aside>;
}

export function Cart({ cartLines, setQuantity, options, refreshCatalog, loading }) {
  useEffect(() => { refreshCatalog(); }, [refreshCatalog]);
  const { subtotal, shipping, blocked } = totals(cartLines, options);
  return <section className="wrap inner-page">
    <header className="section-heading"><h1>Giỏ hàng</h1></header>
    {!cartLines.length ? <div className="empty"><ShoppingBag size={32} /><p>Giỏ hàng của bạn đang trống.</p><Link className="btn btn-primary" to={paths.catalog}>Xem sản phẩm</Link></div> :
      <div className="purchase-grid">
        <div className="panel cart-list">{cartLines.map(({ product, quantity, productId }) => <article className="cart-item" key={productId}>
          {product && <ProductImage product={product} />}
          <div className="cart-item-info">
            <h2>{product ? <Link to={`${paths.catalog}/${product.slug}`}>{product.name}</Link> : 'Sản phẩm không hiển thị'}</h2>
            {product && <p>{money(product.price)} / {product.unit} · {packageSize(product.packageGrams)}/{product.unit}</p>}
            {(!product || quantity > product.stock) && !loading && <p className="stock-message">{product ? `Hiện chỉ còn ${product.stock} ${product.unit}.` : 'Sản phẩm đã ngừng bán hoặc không tải được.'}</p>}
          </div>
          {product?.stock > 0 && <label>Số lượng<input type="number" min="1" max={product.stock}
            aria-label={`Số lượng ${product.name}`} key={quantity} defaultValue={quantity}
            onBlur={(event) => { if (!setQuantity(productId, Number(event.target.value || NaN))) event.target.value = quantity; }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
          /></label>}
          <button className="icon-button" type="button" aria-label={`Xóa ${product?.name || 'sản phẩm'} khỏi giỏ`} onClick={() => setQuantity(productId, 0)}><Trash2 size={19} /></button>
        </article>)}</div>
        <Totals {...{ subtotal, shipping }}>
          {blocked || loading ? <p className="stock-message">Kiểm tra lại số lượng để tiếp tục.</p> :
            <Link className="btn btn-primary" to={paths.checkout}>Tiến hành đặt hàng</Link>}
          {options.error && <p role="alert">{options.error}</p>}
        </Totals>
      </div>}
  </section>;
}

export function Checkout({ cartLines, options, refreshOptions, refreshCatalog, token, user, authLoading, completeOrder, loading }) {
  const navigate = useNavigate();
  const request = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('COD');
  const { subtotal, shipping, blocked } = totals(cartLines, options);
  useEffect(() => { refreshCatalog(); refreshOptions(); }, [refreshCatalog, refreshOptions]);

  async function submit(event) {
    event.preventDefault();
    if (busy || loading || blocked || shipping === null || !cartLines.length) return;
    const values = new FormData(event.currentTarget);
    const payload = {
      recipient: values.get('recipient'), phone: values.get('phone'), address: values.get('address'),
      note: values.get('note'), paymentMethod: method,
      items: cartLines.map(({ productId, quantity }) => ({ productId, quantity })),
    };
    const signature = JSON.stringify(payload);
    if (request.current?.signature !== signature) request.current = {
      signature, id: globalThis.crypto.randomUUID(),
    };
    setBusy(true); setError('');
    try {
      const { order } = await api('/orders', { method: 'POST', token, body: { ...payload, requestId: request.current.id } });
      completeOrder(order.items);
      navigate(`${paths.orders}/${order.id}`, { replace: true });
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) refreshCatalog();
    } finally {
      setBusy(false);
    }
  }

  return <section className="wrap inner-page">
    <header className="section-heading"><h1>Đặt hàng</h1></header>
    {!user ? <NeedsAccount {...{ authLoading }} /> : !cartLines.length ? <div className="empty">
      <p>Giỏ hàng đang trống.</p><Link className="btn btn-secondary" to={paths.catalog}>Chọn sản phẩm</Link>
    </div> : <div className="purchase-grid">
      <form className="panel form-grid" onSubmit={submit}>
        <h2>Thông tin nhận hàng</h2>
        <label>Người nhận<input name="recipient" defaultValue={user.name} autoComplete="name" minLength="2" maxLength="100" required /></label>
        <label>Số điện thoại<input type="tel" name="phone" autoComplete="tel" minLength="8" maxLength="25" required /></label>
        <label>Địa chỉ giao hàng<textarea name="address" autoComplete="street-address" rows="2" minLength="8" maxLength="300" required /></label>
        <label>Ghi chú<textarea name="note" rows="2" maxLength="500" /></label>
        <fieldset className="payment-options">
          <legend>Phương thức thanh toán</legend>
          <label><input type="radio" name="payment" value="COD" checked={method === 'COD'} onChange={() => setMethod('COD')} /> {paymentLabels.COD}</label>
          <label><input type="radio" name="payment" value="QR" checked={method === 'QR'} disabled={!options.data?.qrAvailable} onChange={() => setMethod('QR')} /> {paymentLabels.QR}</label>
        </fieldset>
        {options.data && !options.data.qrAvailable && <p>Chuyển khoản QR chưa được bật.</p>}
        {blocked && !loading && <p className="ops-error">Giỏ có sản phẩm không còn đủ hàng. <Link className="text-link" to={paths.cart}>Cập nhật giỏ</Link></p>}
        {(error || options.error) && <p role="alert" className="ops-error">{error || options.error}</p>}
        <button className="btn btn-primary" disabled={busy || loading || blocked || shipping === null || (method === 'QR' && !options.data?.qrAvailable)}>
          {busy ? 'Đang đặt đơn…' : 'Xác nhận đặt hàng'}
        </button>
      </form>
      <Totals {...{ subtotal, shipping }} />
    </div>}
  </section>;
}

export function Account({ user, authLoading, saveSession, logout }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  async function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body = { email: values.get('email'), password: values.get('password') };
    if (register) body.name = values.get('name');
    setBusy(true); setError('');
    try {
      const session = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body });
      saveSession(session);
      const to = location.state?.returnTo;
      if (to && to.startsWith('/') && !to.startsWith('//')) navigate(to, { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="wrap inner-page">
    <header className="section-heading"><h1>Tài khoản</h1></header>
    {authLoading ? <p role="status">Đang kiểm tra tài khoản…</p> : user ? <div className="panel account-panel">
      <h2>{user.name}</h2><p>{user.email}</p>
      <div className="inline-actions">
        <Link className="btn btn-primary" to={user.role === 'admin' ? paths.admin : paths.orders}>{user.role === 'admin' ? 'Mở trang quản trị' : 'Đơn hàng của tôi'}</Link>
        <button className="btn btn-secondary" onClick={logout}>Đăng xuất</button>
      </div>
    </div> : <form className="panel form-grid account-panel" onSubmit={submit}>
      <h2>{register ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
      {register && <label>Họ và tên<input name="name" autoComplete="name" required minLength="2" maxLength="100" /></label>}
      <label>Email<input type="email" name="email" autoComplete="email" required maxLength="190" /></label>
      <label>Mật khẩu<input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 10 : 1} maxLength="128" required /></label>
      {error && <p className="ops-error" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang xử lý…' : register ? 'Đăng ký' : 'Đăng nhập'}</button>
      <button className="text-link" type="button" onClick={() => { setRegister(!register); setError(''); }} disabled={busy}>
        {register ? 'Tôi đã có tài khoản' : 'Tạo tài khoản mới'}
      </button>
    </form>}
  </section>;
}

function useOrderData(token, path) {
  const [state, setState] = useState({ data: null, error: '' });
  useEffect(() => {
    setState({ data: null, error: '' });
    if (!token) return undefined;
    const controller = new AbortController();
    api(path, { token, signal: controller.signal }).then((data) => setState({ data, error: '' })).catch((failure) => {
      if (failure.name !== 'AbortError') setState({ data: null, error: failure.message });
    });
    return () => controller.abort();
  }, [token, path]);
  return [state, setState];
}

export function Orders({ token, user, authLoading }) {
  const [{ data, error }] = useOrderData(token, '/orders');
  return <section className="wrap inner-page">
    <header className="section-heading"><h1>Đơn hàng của tôi</h1></header>
    {!user ? <NeedsAccount {...{ authLoading }} /> : error ? <p role="alert" className="ops-error">{error}</p> : !data ? <p role="status">Đang tải đơn hàng…</p>
      : data.orders.length === 0 ? <div className="empty"><ClipboardList size={32} /><p>Bạn chưa có đơn hàng.</p><Link className="btn btn-primary" to={paths.catalog}>Xem sản phẩm</Link></div>
      : <div className="order-list">{data.orders.map((order) => <Link className="panel order-card" key={order.id} to={`${paths.orders}/${order.id}`}>
        <div><strong>{order.code}</strong><p>{formatDate(order.createdAt, dateTime)}</p></div>
        <span className="ops-pill">{statusLabels[order.status]}</span><strong>{money(order.total)}</strong>
      </Link>)}</div>}
  </section>;
}

export function OrderDetail({ token, user, authLoading, refreshCatalog }) {
  const { id } = useParams();
  const [{ data, error }, setState] = useOrderData(token, `/orders/${encodeURIComponent(id)}`);
  const [cancelError, setCancelError] = useState('');
  const [busy, setBusy] = useState(false);
  const order = data?.order;
  async function cancel() {
    setBusy(true); setCancelError('');
    try {
      const edited = await api(`/orders/${order.id}/cancel`, { method: 'PATCH', token });
      setState({ data: edited, error: '' });
      refreshCatalog();
    } catch (failure) {
      setCancelError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="wrap inner-page">
    <Link className="text-link" to={paths.orders}>Đơn hàng của tôi</Link>
    <header className="section-heading"><h1>{order ? `Đơn ${order.code}` : 'Chi tiết đơn hàng'}</h1></header>
    {!user ? <NeedsAccount {...{ authLoading }} /> : error ? <p role="alert" className="ops-error">{error}</p> : !order ? <p role="status">Đang tải đơn hàng…</p> :
      <div className="purchase-grid">
        <div className="panel">
          <div className="section-row"><h2>Sản phẩm đã đặt</h2><span className="ops-pill">{statusLabels[order.status]}</span></div>
          <ul className="order-lines">{order.items.map((item) => <li key={item.productId}>
            <span>{item.quantity} {item.unit} · {item.name}<small>{packageSize(item.packageGrams)}/{item.unit}</small></span>
            <strong>{money(item.quantity * item.price)}</strong>
          </li>)}</ul>
          <h2>Giao đến</h2>
          <p>{order.recipient} · {order.phone}</p><p>{order.address}</p>
          {order.note && <p>Ghi chú — {order.note}</p>}
          {order.status === 'pending' && order.paymentStatus === 'unpaid' && <button className="btn btn-secondary" onClick={cancel} disabled={busy}>{busy ? 'Đang hủy…' : 'Hủy đơn chờ duyệt'}</button>}
          {cancelError && <p role="alert" className="ops-error">{cancelError}</p>}
        </div>
        <Totals subtotal={order.subtotal} shipping={order.shippingFee}>
          <p><strong>{paymentLabels[order.paymentMethod]}</strong><br />{paymentLabels[order.paymentStatus]}</p>
          {order.payment?.imageUrl && <div className="payment-qr">
            <img src={order.payment.imageUrl} alt={order.payment.demo ? 'QR minh họa' : 'QR chuyển khoản của đơn hàng'} />
            {order.payment.demo ? <p>QR minh họa dùng để thử luồng đặt hàng.</p> : <p>Người nhận {order.payment.name} · {order.payment.account}</p>}
            <p>Nội dung chuyển khoản <strong>{order.payment.reference}</strong></p>
            <p>Cửa hàng sẽ xác nhận sau khi đối soát.</p>
          </div>}
        </Totals>
      </div>}
  </section>;
}
