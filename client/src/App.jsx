import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/plus-jakarta-sans';
import './style.css';
import { Header, Footer, Store } from './Store';
import { Menu, Categories, Home, Details, Cards } from './Menu';
import { Checkout, OrderDetail, Orders, Track } from './Orders';
import { Auth, Profile, Support } from './Account';
import { useShop, Empty, Heading, Skeleton } from './shared';

const Admin = lazy(() => import('./Admin'));

function Private({ role, children }) {
  const { user } = useShop();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ returnTo: location.pathname }} />;
  if (role && user.role !== role)
    return (
      <Empty title="Access restricted">
        <Link to="/">Return home</Link>
      </Empty>
    );
  return children;
}
function Customer({ children }) {
  return <Private role="Customer">{children}</Private>;
}
function Saved() {
  const { menu, wishlist } = useShop();
  return (
    <>
      <Heading title="My wishlist" />
      <Cards items={menu.items.filter((i) => wishlist.includes(i._id))} />
    </>
  );
}
function Website() {
  return (
    <>
      <Header />
      <main className="container website">
        <Routes>
          <Route index element={<Home />} />
          <Route path="menu" element={<Menu />} />
          <Route
            path="categories"
            element={
              <>
                <Heading title="Categories" />
                <Categories all />
              </>
            }
          />
          <Route path="food/:id" element={<Details />} />
          <Route path="track" element={<Track />} />
          <Route path="support" element={<Support />} />
          <Route
            path="profile"
            element={
              <Private>
                <Profile />
              </Private>
            }
          />
          <Route
            path="wishlist"
            element={
              <Customer>
                <Saved />
              </Customer>
            }
          />
          <Route
            path="cart"
            element={
              <Customer>
                <Checkout />
              </Customer>
            }
          />
          <Route
            path="checkout"
            element={
              <Customer>
                <Checkout checkout />
              </Customer>
            }
          />
          <Route
            path="orders"
            element={
              <Customer>
                <Orders />
              </Customer>
            }
          />
          <Route
            path="orders/:id"
            element={
              <Customer>
                <OrderDetail />
              </Customer>
            }
          />
          {['login', 'register', 'google'].map((mode) => (
            <Route
              key={mode}
              path={mode === 'google' ? 'complete-profile' : mode}
              element={<Auth key={mode} mode={mode} />}
            />
          ))}
          <Route
            path="*"
            element={
              <Empty title="Page not found">
                <Link to="/">Back home</Link>
              </Empty>
            }
          />
        </Routes>
      </main>
      <Footer />
    </>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <Store>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <Private role="Admin">
                <Suspense fallback={<Skeleton />}>
                  <Admin />
                </Suspense>
              </Private>
            }
          />
          <Route path="*" element={<Website />} />
        </Routes>
      </Store>
    </BrowserRouter>
  );
}
