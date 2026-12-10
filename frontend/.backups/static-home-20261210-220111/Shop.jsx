import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, MapPin, Package, Pause, Play, Search, ShoppingBag, Sparkles, Star, Wheat } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, money } from './api.js';
import { formatDate, packageSize, paths } from './store.js';
import CategoryStories from './CategoryStories.jsx';

const summaries = {
  'mi-chu': 'Sợi mì gạo khô cho bữa sáng và những món xào.',
  gao: 'Gạo tẻ và gạo nếp cho bữa cơm, món cháo và xôi.',
  'nong-san': 'Trái cây sấy, mật ong và nông sản khô.',
};

const specialties = [
  {
    name: 'Mì Chũ',
    image: '/images/mi-truyen-thong.webp',
    alt: 'Ảnh minh họa bó mì gạo khô trên mẹt tre',
    summary: 'Sợi mì gạo khô gắn với làng nghề Thủ Dương, xã Nam Dương.',
    story: 'Người làm mì ngâm gạo, xay bột, tráng bánh, phơi rồi cắt thành sợi. Mì thường dùng cho món nước và món xào.',
    to: `${paths.catalog}?nhom=mi-chu`,
    label: 'Xem các loại mì Chũ',
    source: 'https://hoinongdan.bacninh.gov.vn/23189-tu-sang-kien-cua-hoi-vien-nong-dan-den-giai-phap-doat-giai-nhat-sang-tao-ky-thuat.html',
    sourceName: 'Làng mì Thủ Dương',
  },
  {
    name: 'Vải thiều Lục Ngạn',
    image: '/images/vai-say.webp',
    alt: 'Ảnh minh họa vải thiều sấy',
    summary: 'Thức quả đầu hè nổi tiếng của Lục Ngạn, có thể dùng tươi hoặc làm vải sấy.',
    story: 'Vào mùa thu hoạch, các nhà vườn bán vải tươi và dùng một phần quả để chế biến. Thanh Hải là một trong những nơi có sản phẩm vải thiều sấy khô.',
    to: `${paths.catalog}/vai-say`,
    label: 'Xem vải thiều sấy',
    source: 'https://nhakhach.bacninh.gov.vn/vai-thieusay-kho-thanh-hai-dac-san-noi-tieng-bac-giang/',
    sourceName: 'Giới thiệu vải thiều sấy Thanh Hải',
  },
  {
    name: 'Mật ong hoa vải',
    image: '/images/mat-ong.webp',
    alt: 'Ảnh minh họa hũ mật ong và que lấy mật',
    summary: 'Sản vật của mùa hoa vải, thường dùng để pha đồ uống hoặc làm quà.',
    story: 'Khi hoa vải nở, người nuôi ong đưa đàn đến gần các vườn vải để lấy mật. Mùa hoa vì thế cũng là mùa làm mật của nhiều hộ trong vùng.',
    to: `${paths.catalog}/mat-ong`,
    label: 'Xem mật ong hoa vải',
    source: 'https://dulichbacninh.gov.vn/kham-pha/mua-hoa-vai-thieu-luc-ngan.html',
    sourceName: 'Thông tin du lịch Bắc Ninh',
  },
  {
    name: 'Gạo nếp Phì Điền',
    image: '/images/gao-nep.webp',
    alt: 'Ảnh minh họa bát gạo nếp',
    summary: 'Nếp cái hoa vàng của vùng Lục Ngạn, thơm và thích hợp để đồ xôi.',
    story: 'Gạo nếp Phì Điền được biết đến với hạt to, đều. Hợp tác xã ở Phì Điền được thành lập để phát triển nghề trồng giống nếp này.',
    to: `${paths.catalog}?nhom=gao`,
    label: 'Xem danh mục gạo',
    source: 'https://hoinongdan.bacninh.gov.vn/18638-lua-nep-phi-dien.html',
    sourceName: 'Lúa nếp Phì Điền',
  },
];

function RegionalSpecialties({ detailed = false }) {
  return <div className="specialty-grid">
    {specialties.map(({ name, image, alt, summary, story, to, label, source, sourceName }) => (
      <article className="specialty-card" key={name}>
        <img className="specialty-image" src={image} alt={alt} loading="lazy" decoding="async" />
        <div className="specialty-copy">
          <h3>{name}</h3>
          <p>{summary}</p>
          {detailed && <p>{story} <a className="specialty-source" href={source}>{sourceName}</a></p>}
          <Link className="text-link specialty-link" to={to}>{label}</Link>
        </div>
      </article>
    ))}
  </div>;
}

export function ProductImage({ product }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [product?.image]);
  return <div className="product-image">
    {product?.image && !failed
      ? <img src={product.image} onError={() => setFailed(true)} alt={product.name} loading="lazy" />
      : <Wheat size={45} strokeWidth={1.25} aria-hidden="true" />}
  </div>;
}

function ProductCard({ product, addToCart }) {
  const url = `${paths.catalog}/${product.slug}`;
  return <article className="product-card">
    <Link to={url} tabIndex={-1} aria-hidden="true"><ProductImage product={product} /></Link>
    <div className="product-card-body">
      <small>{product.categoryName}</small>
      <h3><Link to={url}>{product.name}</Link></h3>
      <p className="product-origin"><MapPin size={15} /> {product.origin}</p>
      <p className="product-spec"><Package size={15} /> {packageSize(product.packageGrams)}/{product.unit}</p>
      <div className="product-price"><strong>{money(product.price)}</strong><span> / {product.unit}</span></div>
      <button type="button" className="btn btn-secondary" onClick={() => addToCart(product)} disabled={product.stock < 1}>
        <ShoppingBag size={17} /> {product.stock ? 'Thêm vào giỏ' : 'Tạm hết hàng'}
      </button>
    </div>
  </article>;
}

function Collection({ products, loading, error, refreshCatalog, addToCart }) {
  if (loading) return <p className="empty" role="status">Đang tải sản phẩm…</p>;
  if (error) return <div className="empty"><p role="alert">{error}</p><button type="button" className="btn btn-secondary" onClick={refreshCatalog}>Thử lại</button></div>;
  if (!products.length) return <p className="empty">Không tìm thấy sản phẩm phù hợp.</p>;
  return <div className="product-grid">{products.map((product) => <ProductCard key={product.id} {...{ product, addToCart }} />)}</div>;
}

export function Home(shop) {
  const [motionPaused, setMotionPaused] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  return <>
    <section className={`hero hero-animated${motionPaused ? ' is-motion-paused' : ''}`}>
      <div className="hero-scene" aria-hidden="true">
        <img className="hero-landscape" src="/images/hero-landscape.webp" alt="" fetchPriority="high" decoding="async" />
        <div className="hero-sky">
          <span className="hero-cloud hero-cloud-near" />
          <span className="hero-cloud hero-cloud-far" />
          <div className="hero-flock">
            <span className="hero-bird" />
            <span className="hero-bird" />
            <span className="hero-bird" />
          </div>
        </div>
        <img className="hero-tray" src="/images/hero-tray.webp" alt="" decoding="async" />
      </div>
      <div className="wrap hero-content">
        <div className="hero-copy">
        <span className="eyebrow"><Wheat size={17} /> Nông sản đặc trưng vùng Chũ</span>
        <h1>Hương vị vùng Chũ,<br /> về với bữa cơm nhà</h1>
        <p>Chọn mì Chũ, gạo và đặc sản địa phương. Hỏi trợ lý để biết mua bao nhiêu cho cả nhà.</p>
        <div className="hero-actions">
          <Link className="btn btn-primary" to={paths.catalog}>Khám phá sản phẩm</Link>
          <Link className="btn btn-light" to={paths.assistant}><Sparkles size={19} /> Hỏi trợ lý Chũ</Link>
        </div>
        </div>
      </div>
      <button type="button" className="hero-motion-toggle" aria-pressed={motionPaused} onClick={() => setMotionPaused(!motionPaused)}>
        {motionPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        {motionPaused ? 'Bật chuyển động' : 'Tạm dừng chuyển động'}
      </button>
    </section>
    <section className="wrap shop-section" aria-labelledby="category-heading">
      <h2 className="section-title" id="category-heading">Mua theo danh mục</h2>
      <p className="category-story-hint">Chọn danh mục để đọc câu chuyện về từng sản phẩm.</p>
      <div className="category-grid category-grid-illustrated">{shop.categories.map((category) => <Link className="category-card category-card-illustrated" key={category.id} to={`/cau-chuyen#cau-chuyen-${category.slug}`}>
        <div className="category-photo-frame"><img className="category-photo" src={`/images/category-${category.slug}.webp`} alt="" loading="lazy" decoding="async" /></div>
        <div className="category-card-caption"><div><strong>{category.name}</strong><p>{summaries[category.slug]}</p></div><ArrowDown size={19} aria-hidden="true" /></div>
      </Link>)}</div>
    </section>
    <section className="wrap shop-section" aria-labelledby="product-heading">
      <div className="section-row"><h2 className="section-title" id="product-heading">Sản phẩm nổi bật</h2><Link className="text-link" to={paths.catalog}>Xem tất cả</Link></div>
      <Collection {...shop} products={shop.products.slice(0, 4)} />
    </section>
    <section className="wrap shop-section" aria-labelledby="regional-heading">
      <header className="region-intro">
        <div>
          <span className="eyebrow"><MapPin size={16} aria-hidden="true" /> Chũ, Bắc Ninh</span>
          <h2 className="section-title" id="regional-heading">Đặc sản vùng Chũ</h2>
          <p>Quanh Chũ và Lục Ngạn, những làng làm mì gạo, vườn vải và ruộng nếp mang đến nhiều thức quà địa phương.</p>
        </div>
        <Link className="btn btn-secondary" to="/cau-chuyen">Đọc chuyện vùng Chũ</Link>
      </header>
      <RegionalSpecialties />
    </section>
    <section className="wrap shop-section">
      <div className="assistant-banner"><Sparkles size={34} /><div><h2>Nhà bạn cần mua bao nhiêu?</h2>
        <p>Cho trợ lý biết số người, số ngày và số bữa để tính theo quy cách đóng gói.</p></div>
        <Link to={paths.assistant} className="btn btn-primary">Mở trợ lý</Link></div>
    </section>
  </>;
}

const simplify = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

export function Catalog(shop) {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const category = params.get('nhom') || '';
  const sort = params.get('sapxep') || '';
  const [draft, setDraft] = useState(search);
  const field = useRef();
  useEffect(() => { setDraft(search); }, [search]);
  useEffect(() => { if (params.get('tim')) field.current?.focus(); }, [params]);
  const match = simplify(search).trim().split(/\s+/u);
  const products = shop.products.filter((product) => (!category || product.categorySlug === category) &&
    match.every((term) => simplify(`${product.name} ${product.origin} ${product.description}`).includes(term)));
  if (sort) products.sort((left, right) => sort === 'cao' ? right.price - left.price : left.price - right.price);

  function change(key, value) {
    const next = new URLSearchParams(params);
    next.delete('tim');
    if (value) next.set(key, value); else next.delete(key);
    setParams(next);
  }

  return <section className="wrap inner-page">
    <header className="section-heading"><h1>Nông sản vùng Chũ</h1><p>Tìm sản phẩm theo tên, nguồn gốc hoặc danh mục.</p></header>
    <div className="catalog-controls">
      <form role="search" className="search-form" onSubmit={(event) => { event.preventDefault(); change('q', draft.trim()); }}>
        <input ref={field} type="search" aria-label="Tên hoặc nguồn gốc" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ví dụ: mì Chũ, gạo nếp" maxLength={120} />
        <button className="btn btn-primary"><Search size={18} /> Tìm</button>
      </form>
      <label>Danh mục<select value={category} onChange={(event) => change('nhom', event.target.value)}>
        <option value="">Tất cả</option>{shop.categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
      </select></label>
      <label>Sắp xếp<select value={sort} onChange={(event) => change('sapxep', event.target.value)}>
        <option value="">Mặc định</option><option value="thap">Giá tăng dần</option><option value="cao">Giá giảm dần</option>
      </select></label>
    </div>
    <Collection {...shop} products={products} />
  </section>;
}

export function ProductDetail({ token, addToCart }) {
  const { slug } = useParams();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [version, reload] = useState(0);
  useEffect(() => {
    setDetail(null); setError(''); setReviewError(''); setQuantity(1);
    const controller = new AbortController();
    api(`/products/${encodeURIComponent(slug)}`, { signal: controller.signal }).then(setDetail).catch((failure) => {
      if (failure.name !== 'AbortError') setError(failure.message);
    });
    return () => controller.abort();
  }, [slug, version]);

  async function submitReview(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setReviewError('');
    try {
      await api(`/products/${detail.product.id}/reviews`, {
        method: 'POST', token, body: { rating: Number(fields.get('rating')), comment: fields.get('comment') },
      });
      reload((previous) => previous + 1);
    } catch (failure) {
      setReviewError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!detail) return <section className="wrap inner-page"><div className="empty">
    {error ? <p role="alert">{error}</p> : <p role="status">Đang tải sản phẩm…</p>}
    <Link className="text-link" to={paths.catalog}>Về danh mục</Link>
  </div></section>;
  const { product, reviews } = detail;
  return <section className="wrap inner-page">
    <Link className="text-link" to={paths.catalog}>Tất cả sản phẩm</Link>
    <div className="product-detail">
      <ProductImage product={product} />
      <div className="panel">
        <div className="eyebrow">{product.categoryName}</div>
        <h1>{product.name}</h1>
        <p>{product.description}</p>
        <dl className="facts">
          <div><dt>Nguồn gốc</dt><dd>{product.origin}</dd></div>
          <div><dt>Quy cách bán</dt><dd>{packageSize(product.packageGrams)}/{product.unit}</dd></div>
          <div><dt>Có thể đặt</dt><dd>{product.stock} {product.unit}</dd></div>
        </dl>
        <p className="product-price"><strong>{money(product.price)}</strong> / {product.unit}</p>
        <form className="detail-actions" onSubmit={(event) => { event.preventDefault(); addToCart(product, Number(quantity)); }}>
          <label>Số lượng<input type="number" min="1" max={Math.max(product.stock, 1)} value={quantity} onChange={(event) => setQuantity(event.target.value)} disabled={!product.stock} required /></label>
          <button className="btn btn-primary" disabled={!product.stock}><ShoppingBag size={18} /> Thêm vào giỏ</button>
        </form>
      </div>
    </div>
    <section className="panel reviews">
      <div className="section-row"><h2>Đánh giá sản phẩm</h2><span><Star size={17} /> {product.rating}/5 · {product.reviewCount} đánh giá</span></div>
      {reviews.length ? <ul>{reviews.map((review) => <li key={review.id}>
        <strong>{review.name} · {review.rating}/5</strong><small>{formatDate(review.createdAt)}</small><p>{review.comment}</p>
      </li>)}</ul> : <p>Chưa có đánh giá.</p>}
      {token && <form className="form-grid" onSubmit={submitReview}>
        <label>Số sao<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} sao</option>)}</select></label>
        <label>Nhận xét<textarea name="comment" required minLength="3" maxLength="800" rows="3" /></label>
        {reviewError && <p role="alert" className="ops-error">{reviewError}</p>}
        <button className="btn btn-secondary" disabled={busy}>Gửi đánh giá</button>
      </form>}
    </section>
  </section>;
}

export function Story() {
  return <section className="wrap inner-page" aria-labelledby="story-title">
    <div className="story-grid panel">
      <div><span className="eyebrow"><MapPin size={18} aria-hidden="true" /> Chũ, Bắc Ninh</span><h1 id="story-title">Từ vùng Chũ đến bếp nhà</h1>
        <p>Phường Chũ thuộc tỉnh Bắc Ninh. Chũ và vùng Lục Ngạn lân cận được biết đến với những vườn cây ăn quả và nghề làm mì gạo. <a className="specialty-source" href="https://hcc.bacninh.gov.vn/news/-/details/1089901/phuong-chu-chu-ong-thich-ung-voi-cong-dich-vu-cong-quoc-gia-moi-128199706">Thông tin về phường Chũ</a></p>
        <p>Mùa hoa vải mang đến mật ong hoa vải. Khi vải chín, nhà vườn bán quả tươi và chế biến thành vải sấy. Ở các làng nghề như Thủ Dương, người dân vẫn làm mì gạo cho bữa ăn hằng ngày.</p>
      </div>
      <img className="story-image" src="/images/story.webp" alt="Ảnh minh họa mì gạo đang phơi trên giàn tre" width="960" height="640" />
    </div>
    <CategoryStories />
    <section className="shop-section" aria-labelledby="story-specialties">
      <div className="section-row"><h2 className="section-title" id="story-specialties">Đặc sản vùng Chũ và Lục Ngạn</h2></div>
      <RegionalSpecialties detailed />
      <p className="specialty-note">Ảnh và danh mục hiện dùng dữ liệu minh họa. Thông tin nguồn gốc được ghi trên trang từng sản phẩm.</p>
    </section>
  </section>;
}
