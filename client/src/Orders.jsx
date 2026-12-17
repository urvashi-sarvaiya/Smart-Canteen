import { useEffect, useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { Clock3, Check, Trash2, ArrowRight, ReceiptText, MapPin } from 'lucide-react';
import {
  useShop,
  api,
  money,
  token,
  dateTime,
  stageNames,
  Load,
  useData,
  Field,
  dataFrom,
  Submit,
  Confirm,
  Qty,
  Heading,
  Photo,
  Empty,
  Badge,
} from './shared';

export function Lines({ order, cart = false }) {
  const { quantity } = useShop();
  return order.items.map((line) => (
    <div className="row line" key={line.foodItem}>
      <Photo food={line} />
      <div className="grow">
        <b>{line.name}</b>
        <small>
          {money(line.pricePaise ?? line.unitPricePaise)} {cart ? 'each' : ' × ' + line.quantity}
        </small>
        {cart && !line.available && <strong className="danger">Unavailable · remove to continue</strong>}
      </div>
      {cart && (
        <>
          <Qty id={line.foodItem} qty={line.quantity} />
          <button aria-label={'Remove ' + line.name} onClick={() => quantity(line.foodItem, 0)}>
            <Trash2 size={17} />
          </button>
        </>
      )}
      <b>{money((line.pricePaise ?? line.unitPricePaise) * line.quantity)}</b>
    </div>
  ));
}
function Wait({ minutes }) {
  return minutes > 0 ? (
    <div className="wait">
      <Clock3 size={18} />
      Estimated wait · {minutes} min
    </div>
  ) : null;
}
export function Checkout({ checkout = false }) {
  const { user, menu, cart, setCart, go, run, tell, busy } = useShop();
  const [confirm, setConfirm] = useState(null);
  const [draft, setDraft] = useState({});
  const [loaded, ready] = useState(false);
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    // Cart and checkout share this component. A confirmation belongs only to
    // the checkout visit that created it, even when navigating with Back.
    setConfirm(null);
    ready(false);
    setRetry(false);
    let active = true;
    api('/customer/cart')
      .then((data) => {
        if (active) {
          setCart(data);
          ready(true);
        }
      })
      .catch(() => {
        if (active) setRetry(true);
      });
    return () => {
      active = false;
    };
  }, [checkout]);
  useEffect(() => {
    if (!loaded || busy || confirm) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const updated = await api('/customer/cart');
        if (active) setCart(updated);
      } catch {
        // The checkout request always revalidates the cart, including after a missed poll.
      }
    }, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loaded, busy, confirm, setCart]);
  if (retry)
    return (
      <Empty title="Could not load your cart">
        <Link to="/menu">Back to menu</Link>
      </Empty>
    );
  if (!loaded)
    return (
      <div className="skeleton">
        <i />
      </div>
    );
  if (!cart.items.length)
    return (
      <Empty title="Your cart is empty">
        <Link className="primary" to="/menu">
          Explore menu
        </Link>
      </Empty>
    );
  const unavailable = cart.items.some((i) => !i.available);
  const blocked = !menu.canteen.open || unavailable;
  async function review(e) {
    e.preventDefault();
    const data = dataFrom(e.currentTarget);
    setDraft(data);
    run(async () => {
      const update = await api('/customer/cart');
      setCart(update);
      if (cart.key !== update.key || !update.open || update.items.some((i) => !i.available)) {
        tell('Check your updated cart before ordering.');
        go('/cart');
        return;
      }
      setConfirm({
        ...data,
        key: cart.key,
        orderSource: sessionStorage.getItem('order-source') === 'QR' ? 'QR' : 'Website',
      });
    });
  }
  function place() {
    run(async () => {
      try {
        const order = await api('/customer/orders', 'POST', confirm);
        sessionStorage.removeItem('order-source');
        setCart({ items: [] });
        go('/orders/' + order._id, { replace: true, state: { placed: true } });
      } catch (error) {
        if (error.status === 409) {
          setConfirm(null);
          go('/cart');
        }
        throw error;
      }
    });
  }
  return (
    <>
      <Heading title={confirm ? 'Confirm your order' : checkout ? 'Checkout' : 'Your cart'}>
        <Link className="accent" to={checkout ? '/cart' : '/menu'}>
          {checkout ? 'Edit cart' : 'Add more food'}
        </Link>
      </Heading>
      <div className="split">
        <div className="panel">
          <Lines order={cart} cart={!checkout} />
          <div className="between summary">
            <b>Order total</b>
            <h2>{money(cart.totalPaise)}</h2>
          </div>
        </div>
        <div className="panel stack">
          <h2>Counter pickup</h2>
          <div className="meta">
            <MapPin size={17} />
            {menu.canteen.settings.pickupLocation}
          </div>
          <Wait minutes={cart.waitMinutes} />
          {unavailable && <p className="warn">Remove unavailable items from your cart first.</p>}
          {!menu.canteen.open && <p className="warn">Ordering is closed right now.</p>}
          {!checkout ? (
            <>
              <p>Pay by cash or UPI when you collect your order.</p>
              <button disabled={blocked} className="primary" onClick={() => go('/checkout')}>
                Checkout <ArrowRight size={18} />
              </button>
            </>
          ) : confirm ? (
            <>
              <p>
                {confirm.name} · {confirm.phoneNumber}
              </p>
              <p>{confirm.notes}</p>
              <b>
                {confirm.paymentMethod} at pickup · {money(cart.totalPaise)}
              </b>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  place();
                }}
              >
                <Submit disabled={blocked}>Place order</Submit>
              </form>
              <button onClick={() => setConfirm(null)}>Edit details</button>
            </>
          ) : (
            <form className="stack" onSubmit={review}>
              <Field name="name" label="Pickup name" defaultValue={draft.name ?? user.name} required />
              <Field
                name="phoneNumber"
                label="Phone number"
                type="tel"
                defaultValue={draft.phoneNumber ?? user.phoneNumber}
                required
              />
              <Field
                name="notes"
                label="Order notes (optional)"
                defaultValue={draft.notes}
                area
                maxLength={1000}
              />
              <Field
                name="paymentMethod"
                label="Pay at counter"
                defaultValue={draft.paymentMethod}
                options={['Cash', 'UPI']}
              />
              <Submit disabled={blocked}>Review order</Submit>
            </form>
          )}
        </div>
      </div>
    </>
  );
}

export function Timeline({ order }) {
  const index = stageNames.indexOf(order.orderStatus);
  return (
    <div className="stack">
      <div className="between">
        <h2>Token #{token(order.token)}</h2>
        <Badge>{order.orderStatus}</Badge>
      </div>
      {index >= 0 && (
        <ol className="timeline">
          {stageNames.map((name, i) => (
            <li
              key={name}
              className={i <= index ? 'done' : ''}
              aria-current={i === index ? 'step' : undefined}
            >
              <span>{i <= index && <Check size={15} />}</span>
              {name}
            </li>
          ))}
        </ol>
      )}
      <Wait minutes={order.waitMinutes} />
      {index === 3 && <strong>Your order is ready at the pickup counter.</strong>}
    </div>
  );
}
export function Track() {
  const [order, setOrder] = useState();
  const { run } = useShop();
  function track(e) {
    e.preventDefault();
    const values = dataFrom(e.currentTarget);
    setOrder(null);
    run(async () => setOrder(await api('/track', 'POST', { ...values, token: Number(values.token) })));
  }
  return (
    <div className="narrow stack">
      <Heading title="Track order" />
      <form className="panel stack" onSubmit={track}>
        <p>Use the token and six-digit pickup code from your order confirmation.</p>
        <Field required label="Order token" name="token" inputMode="numeric" pattern="[0-9]+" />
        <Field required label="Pickup code" name="pickupCode" inputMode="numeric" pattern="[0-9]{6}" />
        <Submit>{order ? 'Refresh status' : 'Track order'}</Submit>
      </form>
      {order && (
        <div className="panel">
          <Timeline order={order} />
        </div>
      )}
    </div>
  );
}
export function OrderList({ rows, admin = false }) {
  if (!rows.length)
    return (
      <Empty icon={ReceiptText} title="No orders found">
        {!admin && <Link to="/menu">Browse menu</Link>}
      </Empty>
    );
  return (
    <div className="panel">
      {rows.map((order) => (
        <Link
          key={order._id}
          className="row order"
          to={(admin ? '/admin' : '') + '/orders/' + order._id}
        >
          <b className="num">#{token(order.token)}</b>
          <div className="grow">
            <b>{admin ? order.customerDetails.name : order.items.map((i) => i.name).join(', ')}</b>
            <small>
              {dateTime(order.createdAt)} · {order.orderSource}
            </small>
          </div>
          <Badge>{order.orderStatus}</Badge>
          <div>
            <b>{money(order.totalAmountPaise)}</b>
            <small>
              {order.paymentMethod} · {order.paymentStatus}
            </small>
          </div>
          <ArrowRight size={17} />
        </Link>
      ))}
    </div>
  );
}
export function Orders() {
  const orders = useData('/customer/orders', 20000);
  return (
    <>
      <Heading title="My orders">
        <Link to="/track" className="accent">
          Track by token
        </Link>
      </Heading>
      <Load query={orders}>{(rows) => <OrderList rows={rows} />}</Load>
    </>
  );
}
function ReviewForm({ line, order, existing, reload }) {
  const { run, tell, refresh } = useShop();
  const [edit, setEdit] = useState(false);
  function change(method, body) {
    run(async () => {
      await api('/customer/reviews' + (existing ? '/' + existing._id : ''), method, body);
      setEdit(false);
      reload();
      refresh();
      tell(method === 'DELETE' ? 'Review deleted' : 'Review saved');
    });
  }
  function submit(e) {
    e.preventDefault();
    const data = dataFrom(e.currentTarget);
    data.rating = Number(data.rating);
    if (existing) change('PATCH', data);
    else change('POST', { ...data, order: order._id, foodItem: line.foodItem });
  }
  return (
    <div className="stack">
      <b>{line.name}</b>
      {existing && !edit ? (
        <>
          <span className="stars">{'★'.repeat(existing.rating)}</span>
          <p>{existing.writtenReview}</p>
          <div className="actions">
            <button onClick={() => setEdit(true)}>Edit</button>
            <Confirm question="Delete this review?" onYes={() => change('DELETE')}>
              Delete
            </Confirm>
          </div>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <Field name="rating" label="Stars" defaultValue={existing?.rating} options={[5, 4, 3, 2, 1]} />
          <Field
            name="writtenReview"
            label="Your review"
            maxLength={2000}
            defaultValue={existing?.writtenReview}
            required
            area
          />
          <Submit>Save review</Submit>
        </form>
      )}
    </div>
  );
}
export function OrderDetail({ admin = false }) {
  const { id } = useParams();
  const { state } = useLocation();
  const { run, tell, menu } = useShop();
  const path = (admin ? '/admin' : '/customer') + '/orders/' + id;
  const order = useData(path, 15000);
  const reviews = useData(admin ? null : '/customer/reviews');
  function action(endpoint, body) {
    run(async () => {
      await api(path + endpoint, admin ? 'PATCH' : 'POST', body);
      order.reload();
      tell('Order updated');
    });
  }
  return (
    <Load query={order}>
      {(o) => {
        const index = stageNames.indexOf(o.orderStatus);
        return (
          <>
            <Heading title={state?.placed ? 'Order placed' : 'Order details'}>
              <Link to={admin ? '/admin/orders' : '/orders'} className="accent">
                All orders
              </Link>
            </Heading>
            <div className="stack">
              <div className="panel">
                <Timeline order={o} />
              </div>
              <div className="split">
                <div className="panel">
                  <Lines order={o} />
                  <div className="between summary">
                    <b>Total</b>
                    <h3>{money(o.totalAmountPaise)}</h3>
                  </div>
                </div>
                <div className="panel stack">
                  {o.pickupCode && <b>Pickup code · {o.pickupCode}</b>}
                  <small>
                    {dateTime(o.createdAt)} · {o.orderSource}
                  </small>
                  <p>
                    {o.customerDetails.name} · {o.customerDetails.phoneNumber}
                  </p>
                  <p>{menu.canteen.settings.pickupLocation}</p>
                  {o.notes && <p>Notes · {o.notes}</p>}
                  <b>
                    {o.paymentMethod} at counter · {o.paymentStatus}
                  </b>
                  <button className="outline" onClick={order.reload}>
                    Refresh status
                  </button>
                  {!admin && index >= 0 && index < 2 && (
                    <Confirm
                      question="Cancel this order?"
                      label="Yes, cancel"
                      onYes={() => action('/cancel')}
                    >
                      Cancel order
                    </Confirm>
                  )}
                  {admin && index === 3 && o.paymentStatus !== 'Paid' ? (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        action('/payment', dataFrom(e.currentTarget));
                      }}
                    >
                      <Field
                        label="Payment received by"
                        name="method"
                        options={['Cash', 'UPI']}
                        defaultValue={o.paymentMethod}
                      />
                      <Submit>Confirm payment received</Submit>
                    </form>
                  ) : (
                    admin &&
                    index >= 0 &&
                    index < 5 && (
                      <button
                        className="primary"
                        onClick={() => action('/status', { status: stageNames[index + 1] })}
                      >
                        Mark {stageNames[index + 1]}
                      </button>
                    )
                  )}
                  {admin && index === 0 && (
                    <Confirm
                      question="Reject this order?"
                      onYes={() => action('/status', { status: 'Rejected' })}
                    >
                      Reject
                    </Confirm>
                  )}
                </div>
              </div>
              {!admin && index === 5 && (
                <div className="panel stack">
                  <h2>Rate your meal</h2>
                  <Load query={reviews}>
                    {(rows) =>
                      o.items.map((line) => (
                        <ReviewForm
                          key={line.foodItem}
                          line={line}
                          order={o}
                          existing={rows.find((r) => r.order === id && r.foodItem === line.foodItem)}
                          reload={reviews.reload}
                        />
                      ))
                    }
                  </Load>
                </div>
              )}
            </div>
          </>
        );
      }}
    </Load>
  );
}
