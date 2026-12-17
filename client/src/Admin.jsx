import { useState } from 'react';
import { DateTime } from 'luxon';
import { Link, NavLink, Routes, Route, Navigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ReceiptText,
  Utensils,
  Shapes,
  Users,
  ChartColumn,
  Megaphone,
  Star,
  MessageSquare,
  Clock,
  Settings,
  LogOut,
  Menu,
  ArrowUpRight,
} from 'lucide-react';
import {
  Brand,
  Heading,
  Photo,
  useShop,
  useData,
  Load,
  Field,
  Confirm,
  Empty,
  dataFrom,
  money,
  api,
  dateTime,
  timeZone,
  stageNames,
} from './shared';
import { OrderList, OrderDetail } from './Orders';
import { ManageFood, CategoriesAdmin, Notices, Preferences } from './Manage';

const links = [
  ['', LayoutDashboard, 'Dashboard'],
  ['orders', ReceiptText, 'Orders'],
  ['food', Utensils, 'Food management'],
  ['categories', Shapes, 'Categories'],
  ['customers', Users, 'Customers'],
  ['reports', ChartColumn, 'Sales reports'],
  ['announcements', Megaphone, 'Announcements'],
  ['reviews', Star, 'Reviews'],
  ['complaints', MessageSquare, 'Complaints'],
  ['hours', Clock, 'Operating hours'],
  ['settings', Settings, 'Settings'],
];
export default function Admin() {
  const { logout } = useShop();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="admin">
      <aside className={'sidebar ' + (expanded ? 'expanded' : '')}>
        <div className="between">
          <Brand />
          <button className="mobile" aria-label="Toggle sidebar" onClick={() => setExpanded(!expanded)}>
            <Menu />
          </button>
        </div>
        <nav>
          {links.map(([path, Icon, name]) => (
            <NavLink key={path} onClick={() => setExpanded(false)} to={'/admin/' + path} end={!path}>
              <Icon size={18} />
              {name}
            </NavLink>
          ))}
          <Link to="/profile">
            <ArrowUpRight size={18} />
            My profile
          </Link>
          <button onClick={logout}>
            <LogOut size={18} />
            Log out
          </button>
        </nav>
      </aside>
      <main>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<ManageOrders />} />
          <Route path="orders/:id" element={<OrderDetail admin />} />
          <Route path="food" element={<ManageFood />} />
          <Route path="categories" element={<CategoriesAdmin />} />
          <Route path="customers" element={<Customers />} />
          <Route path="reports" element={<Reports />} />
          <Route path="announcements" element={<Notices />} />
          {['reviews', 'complaints'].map((path) => (
            <Route key={path} path={path} element={<Feedback type={path} />} />
          ))}
          <Route path="hours" element={<Preferences hours />} />
          <Route path="settings" element={<Preferences />} />
          <Route path="*" element={<Navigate to="/admin" />} />
        </Routes>
      </main>
    </div>
  );
}
function Stats({ values }) {
  return (
    <div className="stats">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          {k}
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}
function Best({ rows }) {
  return (
    <div className="panel">
      <h3>Best sellers</h3>
      {rows.length ? (
        rows.map((r) => (
          <div className="row" key={r._id}>
            <Photo food={r} />
            <b className="grow">{r.name}</b>
            <span>{r.quantity} sold</span>
            <b>{money(r.amount)}</b>
          </div>
        ))
      ) : (
        <p>No paid orders in this period.</p>
      )}
    </div>
  );
}
function Dashboard() {
  const query = useData('/admin/dashboard', 20000);
  return (
    <>
      <Heading title="Dashboard">
        <Link className="primary" to="/admin/orders">
          Manage orders
        </Link>
      </Heading>
      <Load query={query}>
        {({ counts, recent, today, best }) => (
          <div className="stack">
            <Stats
              values={{
                'Total orders': Object.values(counts).reduce((a, b) => a + b, 0),
                Pending: counts.Pending || 0,
                Preparing: counts.Preparing || 0,
                Completed: counts.Completed || 0,
                'Today’s revenue': money(today.revenue),
              }}
            />
            <div className="split">
              <Best rows={best} />
              <div className="panel stack">
                <h3>Quick actions</h3>
                {['food', 'announcements', 'hours', 'reports'].map((path) => (
                  <Link className="between" to={'/admin/' + path} key={path}>
                    {links.find((l) => l[0] === path)[2]} <ArrowUpRight size={17} />
                  </Link>
                ))}
              </div>
            </div>
            <h2>Recent orders</h2>
            <OrderList admin rows={recent} />
          </div>
        )}
      </Load>
    </>
  );
}
function ManageOrders() {
  const [params, setParams] = useState('');
  const query = useData('/admin/orders?' + params, 15000);
  function search(e) {
    e.preventDefault();
    const fields = dataFrom(e.currentTarget);
    setParams(new URLSearchParams(Object.entries(fields).filter(([, v]) => v)).toString());
  }
  return (
    <>
      <Heading title="Orders" />
      <form className="filters" onSubmit={search}>
        <input name="search" aria-label="Token or name" placeholder="Token or pickup name" />
        <input name="date" aria-label="Order date" type="date" />
        <select name="status" aria-label="Order status">
          <option value="">All statuses</option>
          {[...stageNames, 'Cancelled', 'Rejected'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select name="source" aria-label="Order source">
          <option value="">All sources</option>
          <option>QR</option>
          <option>Website</option>
        </select>
        <button className="primary">Filter</button>
        <button type="reset" onClick={() => setParams('')}>
          Reset
        </button>
      </form>
      <Load query={query}>
        {(rows) => {
          // The API lists history newest first. Show uncollected tokens in service order.
          const active = (order) => stageNames.slice(0, 4).includes(order.orderStatus);
          const queue = rows.filter(active).reverse();
          const history = rows.filter((order) => !active(order));
          return <OrderList rows={[...queue, ...history]} admin />;
        }}
      </Load>
    </>
  );
}
function Customers() {
  const query = useData('/admin/customers');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  return (
    <>
      <Heading title="Customers" />
      <p>Contact details and college IDs are self-reported. The canteen does not verify enrolment.</p>
      <div className="filters">
        <input
          aria-label="Search customers"
          placeholder="Search name or email"
          onChange={(e) => setSearch(e.target.value.toLowerCase())}
        />
        <select aria-label="Customer type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All customers</option>
          <option>Student</option>
          <option>Teacher</option>
          <option>Staff</option>
        </select>
      </div>
      <Load query={query}>
        {(rows) => {
          const matches = rows.filter(
            (r) =>
              (!type || r.customerType === type) &&
              (r.name + ' ' + r.email).toLowerCase().includes(search),
          );
          return matches.length ? (
            <div className="panel">
              {matches.map((r) => (
                <div className="row" key={r._id}>
                  <div className="grow">
                    <b>{r.name}</b>
                    <small>
                      {r.email} · {r.phoneNumber}
                    </small>
                  </div>
                  <div>
                    {r.customerType}
                    <small>{r.collegeId}</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="No matching customers" />
          );
        }}
      </Load>
    </>
  );
}
function Reports() {
  const { menu } = useShop();
  const [selection, setSelection] = useState('Today');
  const today = menu.canteen.date;
  const date = DateTime.fromISO(today, { zone: timeZone });
  const starts = {
    Today: today,
    'Last 7 days': date.minus({ days: 6 }).toISODate(),
    'This month': date.startOf('month').toISODate(),
  };
  const range = typeof selection === 'string' ? { from: starts[selection], to: today } : selection;
  const params = new URLSearchParams(range).toString();
  const query = useData('/admin/reports?' + params);
  return (
    <>
      <Heading title="Sales reports">
        <a className="primary" href={'/api/admin/reports.csv?' + params}>
          Export CSV
        </a>
      </Heading>
      <div className="actions">
        {Object.keys(starts).map((label) => (
          <button className="outline" key={label} onClick={() => setSelection(label)}>
            {label}
          </button>
        ))}
      </div>
      <form
        className="filters"
        key={params}
        onSubmit={(e) => {
          e.preventDefault();
          setSelection(dataFrom(e.currentTarget));
        }}
      >
        <Field name="from" label="From" type="date" defaultValue={range.from} required />
        <Field name="to" label="Through" type="date" defaultValue={range.to} required />
        <button className="primary">Apply range</button>
      </form>
      <Load query={query}>
        {({ totals: t, best, orders }) => (
          <div className="stack">
            <Stats
              values={{
                Orders: t.orders,
                Revenue: money(t.revenue),
                Cash: money(t.Cash),
                UPI: money(t.UPI),
                Paid: t.paid,
                Unpaid: t.unpaid,
                'Unpaid total': money(t.unpaidTotal),
                'Cancelled / rejected': t.void,
              }}
            />
            <p>Orders placed in this date range (IST). Revenue includes paid orders only.</p>
            <Best rows={best} />
            <div className="panel">
              {orders.map((o) => (
                <Link key={o._id} className="row" to={'/admin/orders/' + o._id}>
                  <b>#{o.token}</b>
                  <span className="grow">{o.orderStatus}</span>
                  <span>
                    {o.paymentMethod} · {o.paymentStatus}
                  </span>
                  <b>{money(o.totalAmountPaise)}</b>
                </Link>
              ))}
            </div>
          </div>
        )}
      </Load>
    </>
  );
}
function Feedback({ type }) {
  const { run, refresh } = useShop();
  const path = '/admin/' + type;
  const query = useData(path);
  return (
    <>
      <Heading title={type === 'reviews' ? 'Reviews' : 'Complaints'} />
      <Load query={query}>
        {(rows) =>
          rows.length ? (
            <div className="stack">
              {rows.map((row) => (
                <article key={row._id} className="panel stack">
                  <div className="between">
                    <h3>{row.subject || row.foodItem?.name}</h3>
                    {row.rating && <span className="stars">{'★'.repeat(row.rating)}</span>}
                  </div>
                  <p>{row.description || row.writtenReview}</p>
                  <small>
                    {row.customer?.name} · {row.customer?.email} · {dateTime(row.createdAt)}{' '}
                    {row.orderToken && ' · #' + row.orderToken}
                  </small>
                  {type === 'complaints' &&
                    (row.resolvedAt ? (
                      <small>Resolved · {dateTime(row.resolvedAt)}</small>
                    ) : (
                      <Confirm
                        question="Mark this complaint as resolved?"
                        onYes={() =>
                          run(async () => {
                            await api(path + '/' + row._id + '/resolve', 'PATCH', {});
                            query.reload();
                          })
                        }
                      >
                        Mark resolved
                      </Confirm>
                    ))}
                  {type === 'reviews' && (
                    <Confirm
                      question="Remove this review?"
                      onYes={() =>
                        run(async () => {
                          await api(path + '/' + row._id, 'DELETE');
                          refresh();
                          query.reload();
                        })
                      }
                    >
                      Remove review
                    </Confirm>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <Empty title={'No ' + type} />
          )
        }
      </Load>
    </>
  );
}
