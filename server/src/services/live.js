// Only send a refresh signal. Every read of order data goes through requireAuth again.
const streams = new Map();

export function subscribe(req, res) {
  const id = req.user.id;
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  const clients = streams.get(id) ?? new Set();
  streams.set(id, clients);
  clients.add(res);
  const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 20000);
  // Bound the lifetime of a connection, including after a session is revoked.
  const expiry = setTimeout(() => res.end(), 60000);
  res.once('close', () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    clients.delete(res);
    if (!clients.size) streams.delete(id);
  });
}

export function refreshOrders(customer) {
  for (const client of streams.get(String(customer)) ?? []) {
    client.write('data: refresh\n\n');
  }
}

// Invalidate the schedule only after an Admin save. Clients re-read it from the API.
export function refreshSchedule() {
  for (const clients of streams.values()) {
    for (const client of clients) client.write('event: schedule\ndata: refresh\n\n');
  }
}

export function closeStreams() {
  for (const clients of streams.values()) {
    for (const client of clients) client.end();
  }
}
