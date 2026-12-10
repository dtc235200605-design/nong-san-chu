import React, { useEffect, useState } from 'react';
import { Archive, BarChart3, ClipboardList, Package, Pencil, Plus, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, money, paymentLabels, statusLabels } from './api.js';
import { paths } from './store.js';

const tabs = [['summary', 'Tổng quan', BarChart3], ['products', 'Sản phẩm', Package], ['orders', 'Đơn hàng', ClipboardList]];
const nextStatuses = {
  pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered'], delivered: [], cancelled: [],
};
const dateLabel = (date) => new Date(date).toLocaleString('vi-VN');
const blankProduct = {
  name: '', slug: '', description: '', categoryId: '', price: '', packageGrams: '',
  stock: '', unit: 'gói', image: '', origin: '', portionGrams: '100', active: true,
};

function AdminSummary({ data }) {
  const { stats, customers } = data;
  return (
    <>
      <div className="admin-metrics">
        {[
          ['Doanh thu', money(stats.revenue)], ['Đơn hàng', stats.orders],
          ['Khách hàng', stats.customers], ['Sản phẩm sắp hết', stats.lowStock],
        ].map(([label, value]) => <div key={label} className="ops-panel"><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <section className="ops-panel">
        <div className="ops-panel-title"><Users size={21} /><h2>Khách hàng</h2></div>
        {customers.length ? <div className="admin-scroll">
          <table className="admin-table"><thead><tr><th>Tên khách</th><th>Email</th><th>Đơn hàng</th></tr></thead>
            <tbody>{customers.map((customer) => <tr key={customer.id}><td>{customer.name}</td><td>{customer.email}</td><td>{customer.orderCount}</td></tr>)}</tbody>
          </table>
        </div> : <p>Chưa có khách hàng.</p>}
      </section>
    </>
  );
}

function ProductForm({ editor, setEditor, categories, save, busy }) {
  function field(name, options = {}) {
    return {
      name, required: true, value: editor[name] ?? '', ...options,
      onChange: (event) => setEditor({ ...editor, [name]: event.target.value }),
    };
  }
  return (
    <form className="ops-panel ops-form admin-editor" onSubmit={save}>
      <div className="admin-row">
        <div className="ops-panel-title"><Pencil size={18} /><h2>{editor.id ? 'Sửa sản phẩm' : 'Sản phẩm mới'}</h2></div>
        <button type="button" className="ops-icon" aria-label="Đóng biểu mẫu" onClick={() => setEditor(null)} disabled={busy}><X size={19} /></button>
      </div>
      <fieldset className="ops-form" disabled={busy}>
        <div className="ops-fields">
          <label>Tên sản phẩm<input {...field('name', { maxLength: 120 })} /></label>
          <label>Đường dẫn<input {...field('slug', { maxLength: 140, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', placeholder: 'mi-chu-truyen-thong' })} /></label>
          <label>Danh mục<select {...field('categoryId')}><option value="">Chọn danh mục</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label>Nguồn gốc<input {...field('origin', { maxLength: 140 })} /></label>
          <label>Giá (đồng)<input type="number" min="1" {...field('price')} /></label>
          <label>Tồn kho<input type="number" min="0" {...field('stock')} /></label>
          <label>Khối lượng đóng gói (g)<input type="number" min="1" {...field('packageGrams')} /></label>
          <label>Khẩu phần mặc định (g)<input type="number" min="1" {...field('portionGrams')} /></label>
          <label>Đơn vị bán<select {...field('unit')}>{['gói', 'hộp', 'kg', 'chai', 'túi'].map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label>
          <label>Đường dẫn ảnh<input {...field('image', { required: false, maxLength: 400, placeholder: '/images/ten-san-pham.webp' })} /></label>
        </div>
        <label>Mô tả<textarea rows="3" {...field('description', { maxLength: 2000 })} /></label>
        <label className="ops-checkbox"><input type="checkbox" checked={Boolean(editor.active)} onChange={(event) => setEditor({ ...editor, active: event.target.checked })} /> Hiển thị trong cửa hàng</label>
        <button className="btn btn-primary">{busy ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
      </fieldset>
    </form>
  );
}

function AdminProducts({ products, categories, editor, setEditor, save, change, busy }) {
  return (
    <>
      <section className="ops-panel">
        <div className="admin-row">
          <div className="ops-panel-title"><Package size={20} /><h2>Sản phẩm và tồn kho</h2></div>
          <button type="button" className="btn btn-primary" onClick={() => setEditor({ ...blankProduct, categoryId: categories[0]?.id || '' })}><Plus size={17} /> Thêm sản phẩm</button>
        </div>
        <div className="admin-scroll">
          <table className="admin-table">
            <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá</th><th>Tồn kho</th><th>Đang giữ</th><th>Có thể bán</th><th>Hiển thị</th><th>Thao tác</th></tr></thead>
            <tbody>{products.map((product) => (
              <tr key={product.id}>
                <td><strong>{product.name}</strong></td><td>{product.categoryName}</td><td>{money(product.price)}</td>
                <td>{product.stock} {product.unit}</td><td>{product.reserved}</td>
                <td><span className={product.available < 6 ? 'admin-low' : ''}>{product.available}</span></td>
                <td>{product.active ? 'Đang bán' : 'Đã ẩn'}</td>
                <td><div className="admin-actions">
                  <button className="ops-icon" aria-label={`Sửa ${product.name}`} type="button" onClick={() => setEditor(product)}><Pencil size={17} /></button>
                  {Boolean(product.active) && <button className="ops-icon" aria-label={`Ẩn ${product.name}`} type="button" disabled={busy} onClick={() => change(product)}><Archive size={17} /></button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
          {products.length === 0 && <p>Chưa có sản phẩm.</p>}
        </div>
      </section>
      {editor && <ProductForm {...{ editor, setEditor, categories, save, busy }} />}
    </>
  );
}

function AdminOrders({ orders, updateOrder, busy }) {
  return (
    <section className="ops-panel">
      <div className="ops-panel-title"><ClipboardList size={21} /><h2>Đơn hàng</h2></div>
      {orders.length === 0 && <p>Chưa có đơn hàng.</p>}
      {orders.map((order) => (
        <details className="admin-order" key={order.id}>
          <summary><strong>{order.code}</strong><span>{order.recipient}</span><span>{money(order.total)}</span><span className="ops-pill">{statusLabels[order.status]}</span></summary>
          <div className="admin-order-info">
            <div>
              <p>{dateLabel(order.createdAt)} · {order.phone}</p>
              <p>{order.address}</p>
              {order.note && <p>Ghi chú — {order.note}</p>}
              <ul>{order.items.map((item) => <li key={item.productId}>{item.quantity} × {item.name} · {money(item.price)}</li>)}</ul>
              <p>Phí giao hàng — {money(order.shippingFee)}</p>
            </div>
            <div className="ops-form">
              <p><strong>{paymentLabels[order.paymentMethod]}</strong> · {paymentLabels[order.paymentStatus]}</p>
              {nextStatuses[order.status]?.length > 0 && (
                <form className="ops-form" key={order.status} onSubmit={(event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  const status = fields.get('status');
                  if (status) updateOrder(order.id, { status, refundConfirmed: status === 'cancelled' && fields.has('refund') });
                }}>
                  <label>Đổi trạng thái<select name="status" defaultValue="" required disabled={busy}><option value="">Chọn trạng thái</option>
                    {nextStatuses[order.status].map((status) =>
                      <option key={status} value={status} disabled={status === 'confirmed' && order.paymentMethod === 'QR' && order.paymentStatus !== 'paid'}>
                        {status === 'confirmed' ? 'Duyệt đơn, trừ tồn kho' : statusLabels[status]}
                      </option>)}
                  </select></label>
                  {order.paymentStatus === 'paid' && nextStatuses[order.status].includes('cancelled') &&
                    <label className="ops-checkbox"><input type="checkbox" name="refund" disabled={busy} /> Đã hoàn tiền qua ngân hàng (khi hủy đơn)</label>}
                  <button className="btn btn-secondary" disabled={busy}>Cập nhật đơn</button>
                </form>
              )}
              {order.paymentMethod === 'QR' && order.status !== 'cancelled' && order.paymentStatus === 'unpaid' && (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => updateOrder(order.id, { paymentStatus: 'paid' })}>Xác nhận đã nhận tiền</button>
              )}
            </div>
          </div>
        </details>
      ))}
    </section>
  );
}

export default function Admin({ user, token, categories = [], onCatalogChange }) {
  const [tab, setTab] = useState('summary');
  const [data, setData] = useState(null);
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (user?.role !== 'admin' || !token) return;
    const controller = new AbortController();
    setData(null);
    api(`/admin/${tab}`, { token, signal: controller.signal }).then(setData).catch((failure) => {
      if (failure.name !== 'AbortError') setError(failure.message);
    });
    return () => controller.abort();
  }, [tab, token, user?.role, generation]);

  async function mutate(path, options, success, catalogChanged = true) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(path, { ...options, token });
      setEditor(null);
      setNotice(success);
      setGeneration((version) => version + 1);
      if (catalogChanged) onCatalogChange?.();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const { id, name, slug, description, categoryId, price, packageGrams, stock, unit, image, origin, portionGrams, active } = editor;
    mutate(id ? `/admin/products/${id}` : '/admin/products', {
      method: id ? 'PATCH' : 'POST',
      body: { name, slug, description, categoryId: Number(categoryId), price: Number(price), packageGrams: Number(packageGrams), stock: Number(stock), unit, image, origin, portionGrams: Number(portionGrams), active: Boolean(active) },
    }, 'Đã lưu sản phẩm.');
  }

  if (user?.role !== 'admin') return (
    <section className="wrap inner-page ops-page"><div className="ops-panel">
      <h1>Quản trị Chũ Farm</h1><p>Đăng nhập bằng tài khoản quản trị để tiếp tục.</p>
      <Link className="btn btn-primary" to={paths.account} state={{ returnTo: paths.admin }}>Đăng nhập</Link>
    </div></section>
  );

  return (
    <section className="wrap inner-page ops-page">
      <header className="ops-heading"><h1>Quản trị Chũ Farm</h1><p>Quản lý cửa hàng, tồn kho và đơn hàng.</p></header>
      <nav className="admin-tabs" aria-label="Quản trị">
        {tabs.map(([value, name, Icon]) => <button key={value} type="button" aria-pressed={value === tab} disabled={busy} onClick={() => {
          if (value === tab) return;
          setData(null); setEditor(null); setError(''); setNotice(''); setTab(value);
        }}><Icon size={19} /> {name}</button>)}
      </nav>
      {error && <p className="ops-error" role="alert">{error}</p>}
      {!data && (error
        ? <button className="btn btn-secondary" onClick={() => { setError(''); setGeneration((version) => version + 1); }}>Thử lại</button>
        : <p className="ops-pending" role="status">Đang tải dữ liệu…</p>)}
      {notice && <p className="ops-notice" role="status">{notice}</p>}
      {data && tab === 'summary' && <AdminSummary data={data} />}
      {data && tab === 'products' && <AdminProducts products={data.products} {...{ categories, editor, setEditor, save, busy }} change={(product) => mutate(`/admin/products/${product.id}`, { method: 'DELETE' }, 'Đã ẩn sản phẩm.')} />}
      {data && tab === 'orders' && <AdminOrders orders={data.orders} busy={busy} updateOrder={(id, body) => mutate(`/admin/orders/${id}`, { method: 'PATCH', body }, 'Đã cập nhật đơn hàng.', Boolean(body.status))} />}
    </section>
  );
}
