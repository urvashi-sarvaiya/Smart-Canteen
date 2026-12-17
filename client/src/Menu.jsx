import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Clock3,
  Star,
  Plus,
  Search,
  Megaphone,
  Ticket,
  Flame,
} from 'lucide-react';
import { useShop, money, clock, Photo, Qty, Heading, useData, Load, Empty } from './shared';

export function Dietary({ type }) {
  return <span title={type} aria-label={type} className={'diet ' + (type === 'Veg' ? '' : 'meat')} />;
}
function Wish({ id }) {
  const { wishlist, save } = useShop();
  const saved = wishlist.includes(id);
  return (
    <button
      className={'wish icon ' + (saved ? 'saved' : '')}
      onClick={() => save(id)}
      aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
      aria-pressed={saved}
    >
      <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
function Add({ item }) {
  const { cart, quantity, busy } = useShop();
  const line = cart.items.find((i) => i.foodItem === item._id);
  if (!item.available) return <span className="muted">Unavailable</span>;
  if (line) return <Qty id={item._id} qty={line.quantity} />;
  return (
    <button disabled={busy} className="add" onClick={() => quantity(item._id, 1)}>
      Add <Plus size={16} />
    </button>
  );
}
export function Cards({ items }) {
  if (!items.length)
    return (
      <Empty title="No dishes here yet">
        <Link to="/menu" className="accent">
          Browse all food
        </Link>
      </Empty>
    );
  return (
    <div className="cards">
      {items.map((item) => (
        <article className="foodCard" key={item._id}>
          <Link className="cardPhoto" to={'/food/' + item._id}>
            <Photo food={item} />
          </Link>
          <Wish id={item._id} />
          <div className="cardInfo">
            <div className="meta">
              <Dietary type={item.foodType} />
              <span>{item.foodType}</span>
              <span className="rating">
                <Star size={14} fill="currentColor" />
                {item.rating ? item.rating.toFixed(1) : 'New'}
              </span>
            </div>
            <h3>
              <Link to={'/food/' + item._id}>{item.name}</Link>
            </h3>
            <div className="meta">
              <Clock3 size={14} />
              {item.preparationTimeMinutes} min
            </div>
            <div className="between">
              <strong>{money(item.pricePaise)}</strong>
              <Add item={item} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
function SectionTitle({ children, href, label }) {
  return (
    <div className="sectionTitle">
      <h2>{children}</h2>
      <Link className="accent" to={href}>
        {label}
        <ArrowRight size={17} />
      </Link>
    </div>
  );
}
export function Categories({ all = false }) {
  const { menu } = useShop();
  return (
    <div className={all ? 'categoryGrid' : 'categories'}>
      {menu.categories.map((cat) => {
        const item = menu.items.find((i) => i.category._id === cat._id && i.image);
        return (
          <Link to={'/menu?category=' + cat._id} key={cat._id}>
            <div>
              <Photo food={item || cat} alt={item ? cat.name + ' — ' + item.name : cat.name} />
            </div>
            {cat.name}
          </Link>
        );
      })}
    </div>
  );
}
const sorts = {
  popular: (a, b) => b.sold - a.sold || b.rating - a.rating,
  rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
  low: (a, b) => a.pricePaise - b.pricePaise,
  high: (a, b) => b.pricePaise - a.pricePaise,
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
};
export function Home() {
  const { menu } = useShop();
  const [notice, setNotice] = useState(0);
  const { open, hours } = menu.canteen;
  const count = menu.announcements.length;
  const announcement = menu.announcements[notice % count];
  const featured = menu.items.filter((item) => item.isFeatured && item.available);
  const popular = menu.items.filter((item) => item.sold > 0).sort(sorts.popular);
  const rated = menu.items.filter((item) => item.reviews > 0).sort(sorts.rating);
  return (
    <>
      <section className="hero">
        <div className="heroText">
          <div className={'open ' + (open ? '' : 'closed')}>
            <i />
            {open ? 'Open until ' + clock(hours.closesAt) : 'Closed for orders'}
          </div>
          <h1>
            Good food.
            <br />
            <span>Zero queues.</span>
          </h1>
          <p>Order ahead from your campus canteen and pick up your food when it’s ready.</p>
          <div className="actions">
            <Link className="primary" to="/menu">
              Explore menu <ArrowRight size={19} />
            </Link>
            <Link className="secondary" to="/track">
              <Ticket size={19} />
              Track order
            </Link>
          </div>
        </div>
      </section>
      {announcement && (
        <aside className="notice">
          <Megaphone size={21} />
          <div>
            <strong>{announcement.title}</strong>
            <span>{announcement.content}</span>
          </div>
          {count > 1 && (
            <div className="actions">
              <button
                aria-label="Previous announcement"
                onClick={() => setNotice((notice + count - 1) % count)}
              >
                <ChevronLeft size={18} />
              </button>
              <button aria-label="Next announcement" onClick={() => setNotice((notice + 1) % count)}>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </aside>
      )}
      <section>
        <SectionTitle href="/categories" label="View all">
          Explore categories
        </SectionTitle>
        <Categories />
      </section>
      {featured.length > 0 && (
        <section>
          <SectionTitle href="/menu" label="View full menu">
            Featured dishes
          </SectionTitle>
          <Cards items={featured.slice(0, 8)} />
        </section>
      )}
      {popular.length > 0 && (
        <section>
          <SectionTitle href="/menu" label="View full menu">
            Popular right now <Flame className="orange" fill="#ff8526" size={25} />
          </SectionTitle>
          <Cards items={popular.slice(0, 4)} />
        </section>
      )}
      {rated.length > 0 && (
        <section>
          <SectionTitle href="/menu?sort=rating" label="View all">
            Top rated
          </SectionTitle>
          <Cards items={rated.slice(0, 4)} />
        </section>
      )}
    </>
  );
}
export function Menu() {
  const { menu } = useShop();
  const [search, setSearch] = useSearchParams();
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);
  const [type, setType] = useState('');
  const [available, setAvailable] = useState(false);
  const [price, setPrice] = useState('');
  const category = search.get('category') || '';
  const sort = Object.hasOwn(sorts, search.get('sort')) ? search.get('sort') : 'popular';
  const matches = menu.items.filter((i) =>
    [i.name, i.category.name, ...i.ingredients]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const items = matches
    .filter(
      (i) =>
        (!category || i.category._id === category) &&
        (!type || i.foodType === type) &&
        (!available || i.available) &&
        (!price || i.pricePaise <= Number(price) * 100),
    )
    .sort(sorts[sort]);
  function update(key, val) {
    const next = new URLSearchParams(search);
    next.set(key, val);
    setSearch(next, { replace: true });
  }
  return (
    <>
      <Heading title="Food menu" />
      <div className="filters">
        <div
          className="search"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.currentTarget.querySelector('input').focus();
              setFocus(false);
            }
          }}
        >
          <Search size={20} />
          <input
            aria-label="Search food"
            autoFocus={search.has('search')}
            placeholder="Search food or ingredients"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFocus(true);
            }}
            onFocus={() => setFocus(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setFocus(false);
            }}
          />
          {focus && query && matches.length > 0 && (
            <div className="suggest">
              {matches.slice(0, 6).map((i) => (
                <Link key={i._id} onMouseDown={(e) => e.preventDefault()} to={'/food/' + i._id}>
                  {i.name}
                  <span>{money(i.pricePaise)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
        <select aria-label="Diet" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All diets</option>
          <option>Veg</option>
          <option>Non-Veg</option>
        </select>
        <input
          className="price"
          type="number"
          aria-label="Maximum price"
          min="0"
          placeholder="Max ₹"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
          Available
        </label>
        <select aria-label="Sort" value={sort} onChange={(e) => update('sort', e.target.value)}>
          {Object.entries({
            popular: 'Most popular',
            rating: 'Highest rated',
            low: 'Price ↑',
            high: 'Price ↓',
            newest: 'Newest',
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {[{ _id: '', name: 'All items' }, ...menu.categories].map((c) => (
          <button
            key={c._id}
            className={category === c._id ? 'selected' : ''}
            onClick={() => update('category', c._id)}
          >
            {c.name}
          </button>
        ))}
      </div>
      {!menu.canteen.open && (
        <p className="warn">The canteen is closed. You can still browse the menu.</p>
      )}
      {items.length ? (
        <Cards items={items} />
      ) : (
        <Empty title="No matching dishes">
          <button
            onClick={() => {
              setSearch({});
              setQuery('');
              setAvailable(false);
              setPrice('');
              setType('');
            }}
          >
            Clear filters
          </button>
        </Empty>
      )}
    </>
  );
}
export function Details() {
  const { id } = useParams();
  const { menu } = useShop();
  const item = menu.items.find((i) => i._id === id);
  const reviews = useData('/food/' + id + '/reviews');
  if (!item)
    return (
      <Empty title="This dish is no longer listed">
        <Link to="/menu">Back to menu</Link>
      </Empty>
    );
  const nutrition = item.nutrition || {};
  return (
    <>
      <Link className="back" to="/menu">
        <ChevronLeft size={18} />
        Menu
      </Link>
      <div className="split details">
        <div className="detailPhoto">
          <Photo food={item} detail />
          <Wish id={id} />
        </div>
        <div className="stack">
          <div className="meta">
            <Dietary type={item.foodType} />
            {item.foodType} · {item.category.name}
          </div>
          <h1>{item.name}</h1>
          <div className="actions">
            <span className="rating">
              <Star size={15} fill="currentColor" />
              {item.rating.toFixed(1)} ({item.reviews})
            </span>
            <Clock3 size={16} />
            {item.preparationTimeMinutes} min
          </div>
          <p>{item.description}</p>
          <div className="between">
            <h2>{money(item.pricePaise)}</h2>
            <Add item={item} />
          </div>
          <hr />
          <div>
            <b>Ingredients</b>
            <p>{item.ingredients.join(', ') || 'Ask at the counter'}</p>
          </div>
          <div>
            <b>Allergens</b>
            <p>{item.allergens.join(', ') || 'Check with the canteen before ordering'}</p>
          </div>
          <div className="nutrients">
            {Object.entries({
              caloriesKcal: 'kcal',
              proteinGrams: 'g protein',
              carbohydrateGrams: 'g carbs',
              fatGrams: 'g fat',
            }).map(
              ([key, label]) =>
                nutrition[key] != null && (
                  <span key={key}>
                    <b>{nutrition[key]}</b> {label}
                  </span>
                ),
            )}
          </div>
        </div>
      </div>
      <section>
        <h2>Customer reviews</h2>
        <Load query={reviews}>
          {(rows) =>
            rows.length ? (
              rows.map((r) => (
                <div className="row" key={r.createdAt + r.name}>
                  <b>{r.name}</b>
                  <span className="stars">{'★'.repeat(r.rating)}</span>
                  <span>{r.writtenReview}</span>
                </div>
              ))
            ) : (
              <p>No reviews yet.</p>
            )
          }
        </Load>
      </section>
    </>
  );
}
