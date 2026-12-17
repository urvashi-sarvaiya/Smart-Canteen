import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Minus, Plus, ShoppingBag, TriangleAlert } from 'lucide-react';

export const Context = createContext(null);
export const useShop = () => useContext(Context);
export const money = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
export const token = (n) => String(n).padStart(3, '0');
export const timeZone = 'Asia/Kolkata';
export const dateTime = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
export const stageNames = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Collected', 'Completed'];
export const clock = (time) =>
  (Number(time.slice(0, 2)) % 12 || 12) +
  ':' +
  time.slice(3, 5) +
  (Number(time.slice(0, 2)) >= 12 ? ' PM' : ' AM');

export async function api(path, method = 'GET', body) {
  const file = body instanceof FormData;
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body && !file ? { 'Content-Type': 'application/json' } : {},
    body: file ? body : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    if (res.status === 401 && /^\/(admin|customer)\//.test(path))
      window.dispatchEvent(new Event('session-ended'));
    throw Object.assign(new Error(data?.error || 'Cannot reach the canteen. Try again.'), {
      status: res.status,
    });
  }
  return data;
}

export function useData(path, interval = 0) {
  const [state, setState] = useState({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    let latest = 0;
    async function load() {
      const request = ++latest;
      try {
        const data = await api(path);
        if (active && request === latest) setState({ data, path });
      } catch (error) {
        if (active && request === latest) setState({ error: error.message, path });
      }
    }
    load();
    const live = path.startsWith('/customer/orders') || path === '/customer/notifications';
    if (live) window.addEventListener('orders-updated', load);
    const timer = interval ? setInterval(load, interval) : null;
    return () => {
      active = false;
      if (live) window.removeEventListener('orders-updated', load);
      clearInterval(timer);
    };
  }, [path, interval, revision]);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  return { ...(path === state.path ? state : {}), reload };
}

export function Load({ query, children }) {
  if (query.error)
    return (
      <Empty icon={TriangleAlert} title={query.error}>
        <button onClick={query.reload}>Try again</button>
      </Empty>
    );
  if (!query.data) return <Skeleton />;
  return children(query.data);
}
export function Skeleton() {
  return (
    <div className="skeleton" aria-label="Loading" role="status">
      <i />
      <i />
      <i />
    </div>
  );
}
export function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="logo">
        <ChefHat size={27} strokeWidth={2.3} />
      </span>
      <span>
        Smart<span className="orange">Canteen</span>
      </span>
    </Link>
  );
}
export function Empty({ title, children, icon: Icon = ShoppingBag }) {
  return (
    <div className="empty">
      <Icon size={34} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Heading({ title, children }) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
export function Badge({ children }) {
  return <span className={'badge ' + children}>{children}</span>;
}
export function Photo({ food, detail = false, alt = food.name }) {
  const [failed, setFailed] = useState(null);
  const bundled = /^\/food\/[a-z-]+\.webp$/.test(food.image);
  const small = bundled && food.image.replace('/food/', '/food/small/');
  return food.image && food.image !== failed ? (
    <img
      className="photo"
      src={food.image}
      srcSet={small && !detail ? small + ' 480w, ' + food.image + ' 1200w' : undefined}
      sizes={small && !detail ? '(max-width: 600px) 45vw, 300px' : undefined}
      alt={alt}
      loading={detail ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(food.image)}
    />
  ) : (
    <div className="noPhoto" role="img" aria-label={'Photo unavailable for ' + food.name}>
      <ChefHat size={40} />
    </div>
  );
}
export function Qty({ id, qty }) {
  const { quantity, busy } = useShop();
  return (
    <div className="qty">
      <button
        type="button"
        disabled={busy}
        aria-label="Decrease quantity"
        onClick={() => quantity(id, qty - 1)}
      >
        <Minus size={16} />
      </button>
      <b>{qty}</b>
      <button
        type="button"
        disabled={busy}
        aria-label="Increase quantity"
        onClick={() => quantity(id, qty + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
export function Field({ label, options, area, ...props }) {
  return (
    <label className="field">
      {label}
      {options ? (
        <select {...props}>
          {options.map((option) => (
            <option key={option.value ?? option} value={option.value ?? option}>
              {option.label ?? option}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea rows={4} {...props} />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}
export function dataFrom(form) {
  return Object.fromEntries(new FormData(form));
}
export function Submit({ children, disabled = false }) {
  const { busy } = useShop();
  return (
    <button className="primary" disabled={busy || disabled}>
      {busy ? 'Please wait…' : children}
    </button>
  );
}
export function Confirm({ question, onYes, label = 'Confirm', children }) {
  const [open, setOpen] = useState(false);
  const { busy } = useShop();
  return (
    <>
      <button type="button" className="outline" onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setOpen(false)}
        >
          <h3>{question}</h3>
          <div className="actions">
            <button className="outline" onClick={() => setOpen(false)}>
              Go back
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                onYes();
              }}
            >
              {label}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
