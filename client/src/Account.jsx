import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { CircleUserRound, LogOut } from 'lucide-react';
import { useShop, api, dataFrom, Field, Submit, Heading, useData, clock } from './shared';

const screens = {
  login: ['Log in', 'Sign in', 'login'],
  register: ['Create account', 'Create account', 'register'],
  google: ['Complete your profile', 'Complete registration', 'google/profile'],
};
const googleMessages = new Map([
  ['cancelled', 'Google sign-in was cancelled. You can try again.'],
  ['conflict', 'This account uses a different sign-in method. Sign in the way you registered.'],
  ['failed', 'Google sign-in could not be completed. Start again from this page.'],
]);
function CustomerFields() {
  return (
    <>
      <Field label="Phone number" name="phoneNumber" autoComplete="tel" type="tel" required />
      <Field label="College ID" name="collegeId" required />
      <Field name="customerType" label="Customer type" options={['Student', 'Teacher', 'Staff']} />
    </>
  );
}
export function Auth({ mode }) {
  const { menu, run, go, setUser, tell } = useShop();
  const { state, search } = useLocation();
  const [title, action, path] = screens[mode];
  const pending = useData(mode === 'google' ? '/auth/google/profile' : null);
  const [problem, setProblem] = useState(() =>
    mode === 'login' ? googleMessages.get(new URLSearchParams(search).get('google')) : '',
  );
  if (mode === 'google' && !pending.data) {
    return (
      <div className="auth panel stack">
        <h1>{title}</h1>
        {pending.error ? (
          <>
            <p role="alert">{pending.error}</p>
            <Link className="outline" to="/login">
              Back to login
            </Link>
          </>
        ) : (
          <p role="status">Loading your Google profile…</p>
        )}
      </div>
    );
  }
  function submit(e) {
    e.preventDefault();
    const data = dataFrom(e.currentTarget);
    run(async () => {
      setProblem('');
      try {
        const result = await api('/auth/' + path, 'POST', data);
        if (result?.user) {
          setUser(result.user);
          go(result.user.role === 'Admin' ? '/admin' : state?.returnTo || '/', { replace: true });
        } else if (mode === 'register') {
          tell(result.message);
          go('/login', { replace: true, state: { email: data.email, returnTo: state?.returnTo } });
        }
      } catch (error) {
        setProblem(error.message);
      }
    });
  }
  return (
    <div className="auth panel stack" key={mode}>
      <CircleUserRound size={36} className="orange" />
      <h1>{title}</h1>
      {mode === 'google' && <p>{pending.data.email}</p>}
      <form className="stack" onSubmit={submit}>
        {['register', 'google'].includes(mode) && (
          <Field
            key={pending.data?.name}
            name="name"
            label="Full name"
            defaultValue={pending.data?.name}
            autoComplete="name"
            required
          />
        )}
        {mode !== 'google' && (
          <Field
            name="email"
            label="Email address"
            autoComplete="email"
            type="email"
            defaultValue={state?.email}
            required
          />
        )}
        {mode !== 'google' && (
          <Field
            label={mode === 'login' ? 'Password' : 'Password · at least 12 characters'}
            type="password"
            name="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={mode === 'login' ? 1 : 12}
            required
          />
        )}
        {['register', 'google'].includes(mode) && <CustomerFields />}
        {problem && (
          <div className="warn" role="alert">
            {problem}
          </div>
        )}
        <Submit>{action}</Submit>
      </form>
      {['login', 'register'].includes(mode) && (
        <a
          className="outline"
          aria-disabled={!menu.googleEnabled}
          href={menu.googleEnabled ? '/api/auth/google' : undefined}
        >
          {menu.googleEnabled ? 'Continue with Google' : 'Google sign-in unavailable'}
        </a>
      )}
      {mode === 'login' ? (
        <Link to="/register" state={state} className="accent">
          Create an account
        </Link>
      ) : (
        <Link className="accent" to="/login" state={state}>
          Back to login
        </Link>
      )}
    </div>
  );
}
export function Profile() {
  const { user, setUser, run, go, tell, wishlist, logout } = useShop();
  const orders = useData(user.role === 'Customer' ? '/customer/orders' : null);
  const reviews = useData(user.role === 'Customer' ? '/customer/reviews' : null);
  function save(e) {
    e.preventDefault();
    const body = dataFrom(e.currentTarget);
    run(async () => {
      setUser(await api('/customer/profile', 'PATCH', body));
      tell('Profile saved');
    });
  }
  function password(e) {
    e.preventDefault();
    const body = dataFrom(e.currentTarget);
    run(async () => {
      await api('/auth/change-password', 'POST', body);
      sessionStorage.removeItem('order-source');
      setUser(null);
      go('/login');
      tell('Password changed. Sign in again.');
    });
  }
  return (
    <>
      <Heading title="My profile">
        <button onClick={logout} className="outline">
          <LogOut size={17} />
          Log out
        </button>
      </Heading>
      {user.role === 'Customer' ? (
        <div className="stats">
          <Link to="/orders">
            Orders<b>{orders.data?.length ?? '…'}</b>
          </Link>
          <Link to="/wishlist">
            Saved items<b>{wishlist.length}</b>
          </Link>
          <div>
            Reviews<b>{reviews.data?.length ?? '…'}</b>
          </div>
        </div>
      ) : (
        <Link to="/admin" className="accent">
          Admin dashboard
        </Link>
      )}
      <div className="split">
        <form className="panel stack" onSubmit={save}>
          <h2>Personal information</h2>
          <Field
            label="Full name"
            name="name"
            defaultValue={user.name}
            readOnly={user.role === 'Admin'}
            required
          />
          <Field label="Email address" readOnly value={user.email} />
          {user.role === 'Customer' && (
            <>
              <Field
                label="Phone number"
                name="phoneNumber"
                type="tel"
                defaultValue={user.phoneNumber}
                required
              />
              <Field label="College ID" value={user.collegeId || ''} readOnly />
              <Field label="Customer type" readOnly value={user.customerType} />
              <Submit>Save changes</Submit>
            </>
          )}
        </form>
        <form className="panel stack" onSubmit={password}>
          <h2>Change password</h2>
          <Field
            label="Current password"
            type="password"
            name="currentPassword"
            autoComplete="current-password"
            required
          />
          <Field
            label="New password · at least 12 characters"
            name="newPassword"
            minLength={12}
            type="password"
            autoComplete="new-password"
            required
          />
          <Submit>Change password</Submit>
        </form>
      </div>
    </>
  );
}
export function Support() {
  const { menu, user, run, tell } = useShop();
  const complaints = useData(user?.role === 'Customer' ? '/customer/complaints' : null, 30000);
  const { pickupLocation, supportEmail, supportPhone, weeklyHours, holidays } = menu.canteen.settings;
  function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = dataFrom(form);
    if (data.orderToken) data.orderToken = Number(data.orderToken);
    else delete data.orderToken;
    run(async () => {
      await api('/customer/complaints', 'POST', data);
      complaints.reload();
      form.reset();
      tell('Complaint submitted');
    });
  }
  return (
    <>
      <Heading title="Contact & support" />
      <div className="split">
        <div className="panel stack">
          <h2>{pickupLocation}</h2>
          {supportEmail && (
            <a className="accent" href={'mailto:' + supportEmail}>
              {supportEmail}
            </a>
          )}
          {supportPhone && <a href={'tel:' + supportPhone}>{supportPhone}</a>}
          <h3>Operating hours · IST</h3>
          {Object.entries(weeklyHours).map(([day, time]) => (
            <div key={day} className="between">
              <span className="capitalize">{day}</span>
              <span>{time ? clock(time.opensAt) + ' – ' + clock(time.closesAt) : 'Closed'}</span>
            </div>
          ))}
          {holidays.length > 0 && <p>Holidays · {holidays.join(', ')}</p>}
        </div>
        {user?.role === 'Customer' ? (
          <form className="panel stack" onSubmit={submit}>
            <h2>Submit a complaint</h2>
            <Field name="subject" label="Subject" required maxLength={160} />
            <Field
              name="orderToken"
              label="Order token (optional)"
              inputMode="numeric"
              pattern="[0-9]+"
            />
            <Field name="description" label="Description" area required maxLength={5000} />
            <Submit>Submit complaint</Submit>
            {complaints.data?.length > 0 && <h3>My complaints</h3>}
            {complaints.data?.map((row) => (
              <div key={row._id} className="between">
                <span>{row.subject}</span>
                <strong>{row.resolvedAt ? 'Resolved' : 'Open'}</strong>
              </div>
            ))}
            {complaints.error && (
              <button type="button" onClick={complaints.reload}>
                Retry loading complaints
              </button>
            )}
          </form>
        ) : (
          <div className="panel">
            <Link to="/login" className="accent">
              Log in as a customer to submit a complaint
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
