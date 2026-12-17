import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { api, dateTime, token, useData, useShop } from './shared';

export function Notifications() {
  const { tell, refresh: refreshMenu } = useShop();
  const feed = useData('/customer/notifications', 30000);
  const latest = useRef();
  const panel = useRef();
  const unread = feed.data?.filter((entry) => !entry.read) ?? [];

  useEffect(() => {
    if (!window.EventSource) return;
    const events = new EventSource('/api/customer/events');
    const refresh = () => window.dispatchEvent(new Event('orders-updated'));
    events.onopen = () => {
      refresh();
      refreshMenu();
    };
    events.addEventListener('schedule', refreshMenu);
    events.onmessage = refresh;
    return () => events.close();
  }, [refreshMenu]);

  useEffect(() => {
    if (!feed.data) return;
    const entry = feed.data[0];
    if (
      latest.current !== undefined &&
      entry &&
      latest.current !== entry.id &&
      !entry.read &&
      entry.status !== 'Pending'
    ) {
      tell('Order #' + token(entry.token) + ' · ' + entry.status);
    }
    latest.current = entry?.id ?? null;
  }, [feed.data, tell]);

  async function markRead(entries) {
    try {
      await api('/customer/notifications/read', 'PATCH', { ids: entries.map((entry) => entry.id) });
      feed.reload();
    } catch (error) {
      tell(error.message);
    }
  }

  return (
    <>
      <button
        className="icon bag"
        popoverTarget="order-updates"
        aria-label={'Order notifications, ' + unread.length + ' unread'}
      >
        <Bell />
        {unread.length > 0 && <sup>{unread.length}</sup>}
      </button>
      <section popover="auto" id="order-updates" ref={panel} aria-label="Order updates">
        <div className="between">
          <h3>Order updates</h3>
          {unread.length > 0 && (
            <button className="accent" onClick={() => markRead(unread)}>
              Mark all read
            </button>
          )}
        </div>
        {feed.error ? (
          <button onClick={feed.reload}>Retry loading updates</button>
        ) : !feed.data ? (
          <p>Loading updates…</p>
        ) : (
          !feed.data.length && <p>No order updates yet.</p>
        )}
        {feed.data?.map((entry) => (
          <Link
            key={entry.id}
            className={entry.read ? '' : 'unread'}
            to={'/orders/' + entry.orderId}
            onClick={() => {
              panel.current.hidePopover();
              if (!entry.read) markRead([entry]);
            }}
          >
            <strong>
              Order #{token(entry.token)} · {entry.status}
            </strong>
            <small>{dateTime(entry.createdAt)}</small>
          </Link>
        ))}
      </section>
    </>
  );
}
