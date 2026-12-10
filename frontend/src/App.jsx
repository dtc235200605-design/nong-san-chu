import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Check, CircleAlert, Leaf, Menu, Search, ShoppingBag, Sparkles, Sprout, UserRound, Wheat, X } from 'lucide-react';
import { api } from './api.js';
import Admin from './Admin.jsx';
import Assistant from './Assistant.jsx';
import { Catalog, Home, ProductDetail, Story } from './Shop.jsx';
import { Account, Cart, Checkout, OrderDetail, Orders } from './Purchase.jsx';
import { messageOf, paths, readCart, readToken } from './store.js';
import './storefront.css';

export function Brand() {
  return <Link to="/" className="brand" aria-label="Chũ Farm, trang chủ">
    <span className="brand-icon"><Sprout size={23} strokeWidth={1.75} /></span>
    <span>Chũ<span className="brand-accent"> Farm</span></span>
  </Link>;
}

function Header({ cartCount, user }) {
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); }, [pathname]);
  return <>
    <div className="announcement"><Leaf size={14} aria-hidden="true" /> Nông sản đặc trưng vùng Chũ · Giao tận nhà</div>
    <header className="header">
      <div className="wrap header-inner">
        <button className="icon-button mobile-menu" type="button" aria-label={menu ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={menu} aria-controls="primary-navigation" onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
        <Brand />
        <nav className={`header-nav ${menu ? 'is-open' : ''}`} id="primary-navigation" aria-label="Điều hướng chính">
          <NavLink to="/" end>Trang chủ</NavLink>
          <NavLink to={paths.catalog}>Sản phẩm</NavLink>
          <NavLink to="/cau-chuyen">Câu chuyện</NavLink>
          <NavLink to={paths.assistant} className="nav-assistant"><Sparkles size={17} /> Trợ lý Chũ</NavLink>
          {user?.role === 'admin' && <NavLink to={paths.admin}>Quản trị</NavLink>}
        </nav>
        <div className="header-actions">
          <Link className="icon-button header-search" to={`${paths.catalog}?tim=1`} aria-label="Tìm sản phẩm"><Search size={21} /></Link>
          <Link className="icon-button" to={paths.account} aria-label={user ? `Tài khoản của ${user.name}` : 'Tài khoản'}><UserRound size={21} /></Link>
          <Link className="icon-button cart-link" to={paths.cart} aria-label={`Giỏ hàng, ${cartCount} sản phẩm`}>
            <ShoppingBag size={21} />{cartCount > 0 && <span aria-hidden="true">{cartCount > 99 ? '99+' : cartCount}</span>}
          </Link>
        </div>
      </div>
    </header>
  </>;
}

function Footer() {
  return <footer className="footer">
    <div className="wrap">
      <div className="footer-content">
        <div className="footer-brand"><Brand /><p>Nông sản đặc trưng vùng Chũ.<br />Từ bữa cơm hằng ngày đến món quà quê.</p></div>
        <div><strong>Mua sắm</strong><Link to={paths.catalog}>Tất cả sản phẩm</Link><Link to={paths.cart}>Giỏ hàng</Link><Link to={paths.assistant}>Trợ lý Chũ</Link></div>
        <div><strong>Chũ Farm</strong><Link to="/cau-chuyen">Câu chuyện</Link><Link to={paths.account}>Tài khoản</Link><Link to={paths.orders}>Đơn hàng của tôi</Link></div>
      </div>
      <div className="footer-foot"><span>© {new Date().getFullYear()} Chũ Farm</span><span>Hình ảnh sản phẩm mang tính minh họa.</span></div>
    </div>
  </footer>;
}

function ScrollToPage() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
  return null;
}

function NotFound() {
  return <section className="wrap inner-page">
    <div className="empty"><Wheat size={44} /><h1>Trang này không tồn tại</h1>
      <Link className="btn btn-primary" to={paths.catalog}>Xem sản phẩm</Link></div>
  </section>;
}

function Store() {
  const [cart, setCart] = useState(readCart);
  const cartRef = useRef(cart);
  const [collection, setCollection] = useState({ categories: [], products: [], loading: true, error: '' });
  const [options, setOptions] = useState({ data: null, error: '' });
  const [token, setToken] = useState(readToken);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const [toast, setToast] = useState(null);
  const toastTimer = useRef();
  const catalogRequest = useRef(0);
  const { pathname } = useLocation();

  function announce(text, tone = 'success') {
    setToast({ text, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const refreshCatalog = useCallback(async () => {
    const request = ++catalogRequest.current;
    try {
      const [{ categories }, { products }] = await Promise.all([api('/categories'), api('/products')]);
      if (request === catalogRequest.current) setCollection({ categories, products, error: '', loading: false });
    } catch (error) {
      if (request === catalogRequest.current) {
        setCollection((previous) => ({ ...previous, loading: false, error: messageOf(error, 'Không tải được danh mục sản phẩm.') }));
      }
    }
  }, []);

  const refreshOptions = useCallback(async () => {
    try {
      setOptions({ data: await api('/checkout/options'), error: '' });
    } catch (error) {
      setOptions((previous) => ({ ...previous, error: messageOf(error, 'Không tải được phương thức thanh toán.') }));
    }
  }, []);

  useEffect(() => { refreshCatalog(); refreshOptions(); }, [refreshCatalog, refreshOptions]);

  useEffect(() => {
    window.addEventListener('focus', refreshCatalog);
    return () => window.removeEventListener('focus', refreshCatalog);
  }, [refreshCatalog]);

  function saveSession(session) {
    setToken(session.token);
    setUser(session.user);
    setAuthLoading(false);
    try { sessionStorage.setItem('chufarm.token', session.token); } catch { /* session remains in memory */ }
  }

  function logout() {
    setToken('');
    setUser(null);
    setAuthLoading(false);
    try { sessionStorage.removeItem('chufarm.token'); } catch { /* session cleared in memory */ }
  }

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    api('/auth/me', { token, signal: controller.signal }).then(({ user: account }) => {
      if (!controller.signal.aborted) setUser(account);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error.status === 401 || error.status === 403) logout();
      else announce('Không thể kiểm tra phiên đăng nhập. Bạn có thể thử đăng nhập lại.', 'error');
    }).finally(() => {
      if (!controller.signal.aborted) setAuthLoading(false);
    });
    return () => controller.abort();
  }, [token]);

  function updateCart(next) {
    cartRef.current = next;
    setCart(next);
    try { localStorage.setItem('chufarm.cart', JSON.stringify(next)); } catch { /* cart remains in memory */ }
  }

  function addManyToCart(items) {
    if (!Array.isArray(items) || !items.length) return false;
    const next = new Map(cartRef.current.map(({ productId, quantity }) => [productId, quantity]));
    let added = 0;
    for (const { product, quantity } of items) {
      const current = collection.products.find(({ id }) => id === product?.id);
      if (!current || !Number.isSafeInteger(quantity) || quantity < 1) {
        announce('Sản phẩm này hiện không có trong danh mục.', 'error');
        return false;
      }
      const updated = (next.get(current.id) || 0) + quantity;
      if (updated > current.stock) {
        announce(`${current.name} chỉ còn ${current.stock} ${current.unit}. Vui lòng kiểm tra giỏ hàng.`, 'error');
        return false;
      }
      next.set(current.id, updated);
      added += quantity;
    }
    updateCart([...next].map(([productId, quantity]) => ({ productId, quantity })));
    announce(`Đã thêm ${added} sản phẩm vào giỏ.`);
    return true;
  }

  function setQuantity(productId, quantity) {
    if (quantity === 0) {
      updateCart(cartRef.current.filter((item) => item.productId !== productId));
      return true;
    }
    const product = collection.products.find(({ id }) => id === productId);
    if (!product || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > product.stock) {
      announce('Số lượng này vượt quá tồn kho hiện tại.', 'error');
      return false;
    }
    updateCart(cartRef.current.map((item) => item.productId === productId ? { ...item, quantity } : item));
    return true;
  }

  function completeOrder(orderedItems) {
    const ordered = new Map(orderedItems.map(({ productId, quantity }) => [productId, quantity]));
    updateCart(cartRef.current.flatMap(({ productId, quantity }) => {
      const remainder = quantity - (ordered.get(productId) || 0);
      return remainder > 0 ? [{ productId, quantity: remainder }] : [];
    }));
    refreshCatalog();
  }

  const cartLines = cart.map((item) => ({
    ...item,
    product: collection.products.find(({ id }) => id === item.productId) || null,
  }));
  const cartCount = cart.reduce((count, { quantity }) => count + quantity, 0);
  const addToCart = (product, quantity = 1) => addManyToCart([{ product, quantity }]);
  const shop = { ...collection, addToCart, refreshCatalog };
  const purchase = { cartLines, cartCount, setQuantity, options, refreshOptions, ...shop };
  const session = { user, token, authLoading, saveSession, logout, announce };

  return <>
    <ScrollToPage />
    <a className="skip-link" href="#main-content">Đến nội dung chính</a>
    <Header cartCount={cartCount} user={user} />
    <main id="main-content">
      <Routes>
        <Route path="/" element={<Home {...shop} />} />
        <Route path={paths.catalog} element={<Catalog {...shop} />} />
        <Route path={`${paths.catalog}/:slug`} element={<ProductDetail {...shop} {...session} />} />
        <Route path="/cau-chuyen" element={<Story />} />
        <Route path={paths.cart} element={<Cart {...purchase} />} />
        <Route path={paths.checkout} element={<Checkout {...purchase} {...session} completeOrder={completeOrder} />} />
        <Route path={paths.account} element={<Account {...session} />} />
        <Route path={paths.orders} element={<Orders {...session} />} />
        <Route path={`${paths.orders}/:id`} element={<OrderDetail {...session} refreshCatalog={refreshCatalog} />} />
        <Route path={paths.assistant} element={<Assistant products={collection.products} addToCart={addToCart}
          onAddToCart={addToCart} onAddManyToCart={addManyToCart} />} />
        <Route path={`${paths.admin}/*`} element={authLoading ? <p className="wrap inner-page">Đang tải tài khoản…</p> :
          <Admin user={user} token={token} categories={collection.categories} onCatalogChange={refreshCatalog} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </main>
    <Footer />
    {pathname !== paths.assistant && !pathname.startsWith(paths.admin) &&
      <Link className="assistant-float" to={paths.assistant} aria-label="Mở Trợ lý Chũ" title="Trợ lý Chũ"><Sparkles size={22} /></Link>}
    <div className="toast-stack" aria-live="polite" aria-atomic="true">{toast && <div className={`toast ${toast.tone}`}>
      {toast.tone === 'error' ? <CircleAlert size={20} /> : <Check size={20} />}<span>{toast.text}</span>
      {toast.tone === 'success' && toast.text.includes('vào giỏ') && <Link to={paths.cart} onClick={() => setToast(null)}>Xem giỏ</Link>}
      <button type="button" className="icon-button" aria-label="Đóng thông báo" onClick={() => setToast(null)}><X size={17} /></button>
    </div>}</div>
  </>;
}

export default function App() {
  return <BrowserRouter><Store /></BrowserRouter>;
}
