import React, { useEffect, useRef, useState } from 'react';
import { Calculator, CircleAlert, LoaderCircle, Send, ShoppingBasket, Sparkles } from 'lucide-react';
import { api, money } from './api.js';

const prompts = [
  'Nhà có 5 người ăn mì Chũ mỗi sáng trong 7 ngày',
  'Gợi ý đặc sản vùng Chũ dưới 150.000 đồng',
  'Cửa hàng có những loại gạo nào?',
];

function EstimateResult({ value }) {
  if (!value) return null;
  const grams = (n) => Number(n).toLocaleString('vi-VN') + ' g';
  const unit = value.unit || 'gói';
  return (
    <div className="assistant-result">
      <strong>{value.name}</strong>
      <dl>
        <div><dt>Lượng cần dùng</dt><dd>{grams(value.requiredGrams)}</dd></div>
        <div><dt>Quy cách</dt><dd>{grams(value.packageGrams)}/{unit}</dd></div>
        <div><dt>Số lượng cần mua</dt><dd>{value.packageCount} {unit} · {grams(value.packagedGrams)}</dd></div>
        <div><dt>Tiền hàng dự kiến</dt><dd>{money(value.total)}</dd></div>
      </dl>
      {!value.available && <p className="ops-error">Hiện còn {value.stock} {unit}, chưa đủ cho nhu cầu này.</p>}
    </div>
  );
}

function Suggestions({ result, products, addToCart, onAddManyToCart }) {
  const suggestions = result?.suggestions ?? [];
  const lines = suggestions.map(({ productId, quantity, name }) => ({
    product: products.find((product) => Number(product.id) === Number(productId)), quantity, name, productId,
  }));
  if (lines.length === 0) return null;
  return (
    <div className="assistant-suggestions">
      {lines.map(({ product, quantity, name, productId }) => (
        <div key={productId}>
          <span><strong>{product?.name || name}</strong><small>{product ? `${quantity} ${product.unit} · ${money(product.price * quantity)}` : `${quantity} sản phẩm`}</small></span>
          <button type="button" className="btn btn-secondary" onClick={() => addToCart(product, quantity)} disabled={!product || product.stock < quantity}>
            <ShoppingBasket size={17} /> Thêm vào giỏ
          </button>
        </div>
      ))}
      {lines.length > 1 && onAddManyToCart && result.intent !== 'estimate' && result.intent !== 'suggest'
        && lines.every(({ product, quantity }) => product && product.stock >= quantity) && (
        <button type="button" className="btn btn-primary" onClick={() => onAddManyToCart(lines)}>Thêm tất cả vào giỏ</button>
      )}
    </div>
  );
}

export default function Assistant({ products = [], addToCart, onAddManyToCart }) {
  const [selection, setSelection] = useState('');
  const [people, setPeople] = useState(4);
  const [days, setDays] = useState(7);
  const [meals, setMeals] = useState(1);
  const [grams, setGrams] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [estimateBusy, setEstimateBusy] = useState(false);
  const [estimateError, setEstimateError] = useState('');
  const [message, setMessage] = useState('');
  const [conversation, setConversation] = useState([]);
  const [context, setContext] = useState(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const thread = useRef(null);
  const choices = products.filter((product) => product.packageGrams > 0 && product.portionGrams > 0);
  const product = choices.find(({ id }) => String(id) === selection) || choices[0];
  const cartActions = { products, addToCart, onAddManyToCart };

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [conversation, chatBusy]);

  function updateEstimateField(setValue, value) {
    setValue(value);
    setEstimate(null);
    setEstimateError('');
  }

  async function calculate(event) {
    event.preventDefault();
    if (!product || estimateBusy) return;
    setEstimate(null);
    setEstimateError('');
    setEstimateBusy(true);
    try {
      const result = await api('/assistant/estimate', {
        method: 'POST',
        body: {
          productId: product.id, people: Number(people), days: Number(days), mealsPerDay: Number(meals),
          ...(grams === '' ? {} : { gramsPerServing: Number(grams) }),
        },
      });
      setEstimate(result);
    } catch (error) {
      setEstimateError(error.message);
    } finally {
      setEstimateBusy(false);
    }
  }

  async function send(text) {
    const input = text.trim();
    if (!input || chatBusy) return;
    setChatError('');
    setChatBusy(true);
    try {
      const result = await api('/assistant/chat', { method: 'POST', body: { message: input, ...(context ? { context } : {}) } });
      setContext(result.context);
      setConversation((previous) => [...previous, { role: 'user', text: input }, { role: 'assistant', text: result.reply, result }]);
      setMessage('');
    } catch (error) {
      setChatError(error.message);
      setMessage(input);
    } finally {
      setChatBusy(false);
    }
  }

  return (
    <section className="inner-page wrap ops-page">
      <header className="ops-heading">
        <span className="ops-kicker"><Sparkles size={16} /> Trợ lý Chũ Farm</span>
        <h1>Hôm nay bạn cần mua gì?</h1>
        <p>Hỏi về sản phẩm hoặc tính lượng phù hợp cho gia đình.</p>
      </header>
      <div className="assistant-grid">
        <section className="ops-panel assistant-chat" aria-labelledby="chat-heading">
          <div className="ops-panel-title"><Sparkles size={22} /><h2 id="chat-heading">Hỏi trợ lý</h2>
            {conversation.length > 0 && <button type="button" className="text-link assistant-reset" disabled={chatBusy} onClick={() => {
              setConversation([]); setContext(null); setMessage(''); setChatError('');
            }}>Cuộc trò chuyện mới</button>}
          </div>
          <div ref={thread} className="assistant-thread" aria-live="polite" aria-busy={chatBusy}>
            {conversation.length === 0 && <div className="assistant-bubble">Chào bạn! Bạn đang tìm sản phẩm gì, mua cho bao nhiêu người hay có ngân sách khoảng bao nhiêu?</div>}
            {conversation.map((entry, index) => (
              <div key={index} className={`assistant-bubble assistant-${entry.role}`}>
                <p>{entry.text}</p>
                <EstimateResult value={entry.result?.estimate} />
                <Suggestions result={entry.result} {...cartActions} />
              </div>
            ))}
            {chatBusy && <p className="ops-pending"><LoaderCircle size={17} /> Đang tra cứu danh mục…</p>}
          </div>
          {conversation.length === 0 && <div className="assistant-prompts">{prompts.map((prompt) => (
            <button type="button" key={prompt} onClick={() => send(prompt)} disabled={chatBusy}>{prompt}</button>
          ))}</div>}
          {chatError && <p className="ops-error" role="alert">{chatError}</p>}
          <form className="assistant-message" onSubmit={(event) => { event.preventDefault(); send(message); }}>
            <input aria-label="Câu hỏi cho trợ lý" placeholder="Ví dụ: Mì Chũ có những loại nào?" value={message} maxLength={600} onChange={(event) => setMessage(event.target.value)} disabled={chatBusy} required />
            <button className="btn btn-primary" aria-label="Gửi câu hỏi" disabled={chatBusy || !message.trim()}><Send size={19} /></button>
          </form>
          <p className="assistant-source">Chỉ hỏi về sản phẩm và nhu cầu mua. Tránh nhập thông tin cá nhân.</p>
        </section>
        <section className="ops-panel" aria-labelledby="estimate-heading">
          <div className="ops-panel-title"><Calculator size={22} /><h2 id="estimate-heading">Tính lượng cần mua</h2></div>
          <form className="ops-form" onSubmit={calculate}>
            <fieldset className="ops-form" disabled={estimateBusy}>
              <label>Sản phẩm
                <select value={product?.id ?? ''} onChange={(event) => { updateEstimateField(setSelection, event.target.value); setGrams(''); }} required>
                  {choices.length === 0 && <option value="">Chưa có sản phẩm phù hợp</option>}
                  {choices.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.packageGrams} g</option>)}
                </select>
              </label>
              <div className="ops-fields">
                <label>Số người<input type="number" min="1" max="100" value={people} onChange={(event) => updateEstimateField(setPeople, event.target.value)} required /></label>
                <label>Số ngày<input type="number" min="1" max="90" value={days} onChange={(event) => updateEstimateField(setDays, event.target.value)} required /></label>
                <label>Số bữa/ngày<input type="number" min="1" max="6" value={meals} onChange={(event) => updateEstimateField(setMeals, event.target.value)} required /></label>
                <label>Gram/người/bữa<input type="number" min="1" max="1000" value={grams} placeholder={String(product?.portionGrams || '')} onChange={(event) => updateEstimateField(setGrams, event.target.value)} /></label>
              </div>
              <button className="btn btn-primary" disabled={!product || estimateBusy}><Calculator size={18} /> {estimateBusy ? 'Đang tính…' : 'Tính số lượng'}</button>
            </fieldset>
          </form>
          {estimateError && <p className="ops-error" role="alert"><CircleAlert size={17} /> {estimateError}</p>}
          <div aria-live="polite">
            <EstimateResult value={estimate?.estimate} />
            <Suggestions result={estimate} {...cartActions} />
          </div>
        </section>
      </div>
    </section>
  );
}
