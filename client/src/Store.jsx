import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link, NavLink } from 'react-router-dom';
import { Heart, ShoppingBag, Menu as Bars, X, UserRound, Search } from 'lucide-react';
import { Brand, useShop, Context, api, useData, Skeleton } from './shared';
import { Notifications } from './Notifications';

export function Store({ children }) {
  const menu = useData('/menu', 60000);
  const [user, setUser] = useState(undefined);
  const [cart, setCart] = useState({ items: [] });
  const [wishlist, setWishlist] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef();
  const lock = useRef(false);
  const go = useNavigate();
  const location = useLocation();
  // Cart and menu requests can finish out of order. Use one server decision
  // across all screens, including the final order confirmation.
  const canteen =
    cart.canteen?.checkedAt > menu.data?.canteen.checkedAt ? cart.canteen : menu.data?.canteen;
  const refresh = menu.reload;
  useEffect(() => {
    // Use server-relative time so a different browser clock cannot open ordering.
    const delay = Date.parse(canteen?.nextCheckAt) - Date.parse(canteen?.checkedAt);
    const next = delay > 0 ? setTimeout(refresh, delay + 50) : null;
    const resume = () => {
      if (!document.hidden) refresh();
    };
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      clearTimeout(next);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [canteen, refresh]);
  function tell(message) {
    clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(''), 3800);
  }
  async function run(action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      return await action();
    } catch (e) {
      tell(e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.pathname === '/menu' && params.get('source') === 'qr') {
      sessionStorage.setItem('order-source', 'QR');
      // Consume the scan once, including when the customer navigates back.
      params.delete('source');
      go({ pathname: location.pathname, search: params.toString() }, { replace: true });
    }
  }, [location.pathname, location.search, go]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    let active = true;
    api('/auth/me')
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      });
    function expire() {
      sessionStorage.removeItem('order-source');
      setUser(null);
      tell('Please sign in again.');
    }
    window.addEventListener('session-ended', expire);
    return () => {
      active = false;
      window.removeEventListener('session-ended', expire);
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    let active = true;
    setCart({ items: [] });
    setWishlist([]);
    if (user?.role === 'Customer')
      Promise.all([api('/customer/cart'), api('/customer/wishlist')])
        .then(([cart, list]) => {
          if (active) {
            setCart(cart);
            setWishlist(list);
          }
        })
        .catch((e) => tell(e.message));
    return () => {
      active = false;
    };
  }, [user?.id]);
  function access() {
    if (!user) {
      go('/login', { state: { returnTo: location.pathname + location.search } });
      return false;
    }
    if (user.role !== 'Customer') {
      tell('Sign in as a customer to order.');
      return false;
    }
    return true;
  }
  function quantity(id, quantity) {
    if (access())
      return run(async () => {
        const data = await api('/customer/cart/' + id, 'PUT', { quantity });
        setCart(data);
        if (!cart.items.some((i) => i.foodItem === id)) tell('Added to cart');
      });
  }
  function save(id) {
    if (access())
      run(async () => {
        const saved = !wishlist.includes(id);
        setWishlist(await api('/customer/wishlist/' + id, 'PUT', { saved }));
        tell(saved ? 'Saved to wishlist' : 'Removed from wishlist');
      });
  }
  function logout() {
    run(async () => {
      await api('/auth/logout', 'POST');
      sessionStorage.removeItem('order-source');
      setUser(null);
      go('/');
      tell('Signed out');
    });
  }
  const store = {
    user,
    setUser,
    menu: menu.data && { ...menu.data, canteen },
    refresh,
    cart,
    setCart,
    wishlist,
    busy,
    run,
    tell,
    quantity,
    save,
    logout,
    go,
  };
  return (
    <Context.Provider value={store}>
      {user === undefined || (!menu.data && !menu.error) ? (
        <div className="container">
          <Skeleton />
        </div>
      ) : menu.error && !menu.data ? (
        <div className="empty">
          <h2>{menu.error}</h2>
          <button onClick={menu.reload}>Retry</button>
        </div>
      ) : (
        children
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}

export function Header() {
  const { user, cart } = useShop();
  const [show, setShow] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setShow(false), [pathname]);
  const count = cart.items.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <header>
      <div className="container bar">
        <Brand />
        <nav className={show ? 'expanded' : ''}>
          <NavLink to="/">Home</NavLink>
          <NavLink to="/menu">Menu</NavLink>
          <NavLink to="/orders">My orders</NavLink>
          <NavLink to="/track">Track order</NavLink>
          {user?.role === 'Admin' && <NavLink to="/admin">Admin</NavLink>}
          <NavLink className="mobile" to={user ? '/profile' : '/login'}>
            {user ? 'Profile' : 'Log in'}
          </NavLink>
        </nav>
        <div className="tools">
          <Link aria-label="Search menu" className="icon searchLink" to="/menu?search=1">
            <Search />
          </Link>
          <Link aria-label="Wishlist" className="icon" to="/wishlist">
            <Heart />
          </Link>
          {user?.role === 'Customer' && <Notifications key={user.id} />}
          <Link aria-label="Cart" className="icon bag" to="/cart">
            <ShoppingBag />
            {count > 0 && <sup>{count}</sup>}
          </Link>
          <span className="divider" />
          <Link to={user ? '/profile' : '/login'} className="primary login">
            <UserRound size={18} />
            <span>{user ? user.name.split(' ')[0] : 'Log in'}</span>
          </Link>
          <button aria-label="Toggle menu" className="icon mobile" onClick={() => setShow(!show)}>
            {show ? <X /> : <Bars />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function Footer() {
  const { menu } = useShop();
  return (
    <footer>
      <div className="container">
        <Brand />
        <span>{menu.canteen.settings.pickupLocation}</span>
        <Link to="/categories">Categories</Link>
        <Link to="/track">Track order</Link>
        <Link to="/support">Contact & support</Link>
      </div>
    </footer>
  );
}
