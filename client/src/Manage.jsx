import { useState } from 'react';
import { DateTime } from 'luxon';
import {
  Heading,
  useShop,
  useData,
  Load,
  Field,
  Submit,
  Confirm,
  Empty,
  Photo,
  dataFrom,
  money,
  api,
  dateTime,
  timeZone,
} from './shared';
import { Plus } from 'lucide-react';

function useEditor(resource) {
  const path = '/admin/' + resource;
  const query = useData(path);
  const [edit, setEdit] = useState(null);
  const { run, refresh, tell } = useShop();
  function mutate(url, method, body) {
    return run(async () => {
      await api(path + url, method, body);
      setEdit(null);
      query.reload();
      refresh();
      tell('Changes saved');
    });
  }
  function save(data) {
    return mutate(edit._id ? '/' + edit._id : '', edit._id ? 'PUT' : 'POST', data);
  }
  function remove(row) {
    return (
      <Confirm
        question={'Delete ' + (row.name || row.title) + '?'}
        onYes={() => mutate('/' + row._id, 'DELETE')}
      >
        Delete
      </Confirm>
    );
  }
  function button(row) {
    return (
      <button
        className="outline"
        onClick={() => {
          setEdit(row);
          window.scrollTo(0, 0);
        }}
      >
        Edit
      </button>
    );
  }
  const controls = (
    <div className="actions">
      <Submit>Save</Submit>
      <button type="button" onClick={() => setEdit(null)}>
        Cancel
      </button>
    </div>
  );
  return { path, edit, setEdit, save, button, remove, controls, query, mutate };
}
export function CategoriesAdmin() {
  const { edit, setEdit, save, button, remove, controls, query } = useEditor('categories');
  return (
    <>
      <Heading title="Categories">
        <button className="primary" onClick={() => setEdit({})}>
          New category
        </button>
      </Heading>
      {edit && (
        <form
          className="panel stack"
          key={edit._id}
          onSubmit={(e) => {
            e.preventDefault();
            const data = dataFrom(e.currentTarget);
            save({ name: data.name, isActive: !!data.active });
          }}
        >
          <Field name="name" label="Name" defaultValue={edit.name} required />
          <label>
            <input type="checkbox" name="active" defaultChecked={edit.isActive ?? true} /> Active
          </label>
          {controls}
        </form>
      )}
      <Load query={query}>
        {(rows) => (
          <div className="panel">
            {rows.map((row) => (
              <div className="row" key={row._id}>
                <b className="grow">{row.name}</b>
                <span>{row.isActive ? 'Active' : 'Hidden'}</span>
                {button(row)}
                {remove(row)}
              </div>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}
function localDate(value) {
  return value ? DateTime.fromISO(value, { zone: timeZone }).toFormat("yyyy-MM-dd'T'HH:mm") : '';
}
export function Notices() {
  const { edit, setEdit, save, button, remove, controls, query } = useEditor('announcements');
  function submit(e) {
    e.preventDefault();
    const data = dataFrom(e.currentTarget);
    for (const key of ['startsAt', 'endsAt'])
      data[key] = data[key] ? DateTime.fromISO(data[key], { zone: timeZone }).toUTC().toISO() : null;
    save({ ...data, isPublished: !!data.isPublished });
  }
  return (
    <>
      <Heading title="Announcements">
        <button className="primary" onClick={() => setEdit({})}>
          New notice
        </button>
      </Heading>
      {edit && (
        <form className="panel stack" key={edit._id} onSubmit={submit}>
          <Field name="title" label="Title" required defaultValue={edit.title} />
          <Field name="content" area label="Content" required defaultValue={edit.content} />
          <div className="two">
            <Field
              label="Start (IST)"
              type="datetime-local"
              defaultValue={localDate(edit.startsAt)}
              name="startsAt"
            />
            <Field
              label="End (IST)"
              type="datetime-local"
              name="endsAt"
              defaultValue={localDate(edit.endsAt)}
            />
          </div>
          <label>
            <input type="checkbox" name="isPublished" defaultChecked={edit.isPublished} /> Published
          </label>
          {controls}
        </form>
      )}
      <Load query={query}>
        {(rows) => (
          <div className="stack">
            {rows.map((row) => (
              <div className="panel stack" key={row._id}>
                <h3>{row.title}</h3>
                <p>{row.content}</p>
                <small>
                  {row.isPublished ? 'Published' : 'Draft'} ·{' '}
                  {row.startsAt ? dateTime(row.startsAt) : 'Any start'} –{' '}
                  {row.endsAt ? dateTime(row.endsAt) : 'No end'}
                </small>
                <div className="actions">
                  {button(row)}
                  {remove(row)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Load>
    </>
  );
}

const numbers = {
  caloriesKcal: 'Calories (kcal)',
  proteinGrams: 'Protein (g)',
  carbohydrateGrams: 'Carbs (g)',
  fatGrams: 'Fat (g)',
};
function FoodForm({ food, categories, finish, cancel }) {
  const { run, tell } = useShop();
  const [created, setCreated] = useState(food._id);
  const [removed, setRemoved] = useState(false);
  function submit(e) {
    e.preventDefault();
    const data = dataFrom(e.currentTarget);
    const {
      image,
      price,
      ingredients,
      allergens,
      stockQuantity,
      preparationTimeMinutes,
      isAvailable,
      ...fields
    } = data;
    if (
      image?.size &&
      (image.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(image.type))
    ) {
      tell('Choose a JPEG, PNG or WebP photo up to 5 MB.');
      return;
    }
    if (image?.size && removed) {
      tell('Choose a replacement or remove the current photo, one at a time.');
      return;
    }
    const nutrition = {};
    for (const key in numbers) {
      if (fields[key] !== '') nutrition[key] = Number(fields[key]);
      delete fields[key];
    }
    const list = (text) =>
      text
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean);
    const input = {
      ...fields,
      stockQuantity: Number(stockQuantity),
      preparationTimeMinutes: Number(preparationTimeMinutes),
      pricePaise: Math.round(Number(price) * 100),
      isAvailable: !!isAvailable,
      ingredients: list(ingredients),
      allergens: list(allergens),
      nutrition,
    };
    run(async () => {
      const item = await api(
        '/admin/food' + (created ? '/' + created : ''),
        created ? 'PUT' : 'POST',
        input,
      );
      setCreated(item._id);
      let saved = item;
      try {
        const url = '/admin/food/' + item._id + '/image';
        if (image?.size) {
          const form = new FormData();
          form.append('image', image);
          saved = await api(url, 'POST', form);
        } else if (removed) saved = await api(url, 'DELETE');
      } catch (error) {
        tell('Dish saved. ' + error.message);
        return;
      }
      finish();
      tell(saved.warning || 'Dish saved');
    });
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>{created ? 'Edit dish' : 'New dish'}</h2>
      <div className="two">
        <Field label="Food name" name="name" defaultValue={food.name} required />
        <Field
          label="Category"
          name="category"
          options={categories.map((c) => ({ label: c.name, value: c._id }))}
          defaultValue={food.category}
          required
        />
        <Field
          label="Price (₹)"
          name="price"
          type="number"
          step="0.01"
          min="0"
          required
          defaultValue={food.pricePaise != null ? food.pricePaise / 100 : ''}
        />
        <Field label="Diet" options={['Veg', 'Non-Veg']} name="foodType" defaultValue={food.foodType} />
        <Field
          label="Manual stock"
          name="stockQuantity"
          type="number"
          min="0"
          defaultValue={food.stockQuantity ?? 0}
          required
        />
        <Field
          label="Preparation (minutes)"
          name="preparationTimeMinutes"
          type="number"
          min="0"
          defaultValue={food.preparationTimeMinutes ?? 5}
          required
        />
        <Field
          label="Ingredients (comma separated)"
          name="ingredients"
          defaultValue={food.ingredients?.join(', ')}
        />
        <Field
          label="Allergens (comma separated)"
          name="allergens"
          defaultValue={food.allergens?.join(', ')}
        />
        {Object.entries(numbers).map(([key, label]) => (
          <Field
            key={key}
            label={label}
            name={key}
            defaultValue={food.nutrition?.[key]}
            type="number"
            min="0"
            step="any"
          />
        ))}
      </div>
      <Field label="Description" area name="description" defaultValue={food.description} />
      <label>
        <input type="checkbox" name="isAvailable" defaultChecked={food.isAvailable ?? true} /> Available
      </label>
      {food.image && (
        <div className="row">
          <Photo food={food} />
          <label>
            <input type="checkbox" checked={removed} onChange={(e) => setRemoved(e.target.checked)} />{' '}
            Remove current photo
          </label>
        </div>
      )}
      <Field
        type="file"
        name="image"
        accept="image/webp,image/png,image/jpeg"
        label="New photo · up to 5 MB"
      />
      <div className="actions">
        <Submit>Save dish</Submit>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function ManageFood() {
  const { edit, setEdit, button, query, mutate } = useEditor('food');
  const { refresh } = useShop();
  const categories = useData('/admin/categories');
  function finish() {
    setEdit(null);
    query.reload();
    refresh();
  }
  return (
    <>
      <Heading title="Food management">
        <button className="primary" onClick={() => setEdit({})}>
          <Plus size={17} />
          Add dish
        </button>
      </Heading>
      {edit ? (
        <Load query={categories}>
          {(rows) =>
            rows.length ? (
              <FoodForm food={edit} categories={rows} finish={finish} cancel={finish} />
            ) : (
              <Empty title="Create a category first" />
            )
          }
        </Load>
      ) : (
        <Load query={query}>
          {(rows) => (
            <div className="panel">
              {rows.map((row) => (
                <div className="row" key={row._id}>
                  <Photo food={row} />
                  <div className="grow">
                    <b>{row.name}</b>
                    <small>
                      {money(row.pricePaise)} ·{' '}
                      {row.isDeleted
                        ? 'Archived'
                        : row.isAvailable
                          ? row.stockQuantity + ' in stock'
                          : 'Unavailable'}
                    </small>
                  </div>
                  {button(row)}
                  <Confirm
                    question={row.isDeleted ? 'Restore dish?' : 'Archive dish?'}
                    onYes={() =>
                      mutate('/' + row._id + '/archive', 'PATCH', { isDeleted: !row.isDeleted })
                    }
                  >
                    {row.isDeleted ? 'Restore' : 'Archive'}
                  </Confirm>
                </div>
              ))}
            </div>
          )}
        </Load>
      )}
    </>
  );
}
export function Preferences({ hours = false }) {
  const query = useData('/admin/settings');
  return (
    <Load query={query}>
      {(settings) => (
        <SettingsForm
          key={String(hours) + settings.updatedAt}
          settings={settings}
          reload={query.reload}
          hours={hours}
        />
      )}
    </Load>
  );
}
function SettingsForm({ settings, hours, reload }) {
  const [schedule, setSchedule] = useState(settings.weeklyHours);
  const [dates, setDates] = useState(settings.holidays);
  const [date, setDate] = useState('');
  const { run, tell, refresh } = useShop();
  function submit(e) {
    e.preventDefault();
    const fields = dataFrom(e.currentTarget);
    const body = {
      weeklyHours: schedule,
      holidays: dates,
      pickupLocation: settings.pickupLocation,
      supportEmail: settings.supportEmail || '',
      supportPhone: settings.supportPhone || '',
      ...fields,
    };
    run(async () => {
      await api('/admin/settings', 'PUT', body);
      tell('Settings saved');
      refresh();
      reload();
    });
  }
  return (
    <>
      <Heading title={hours ? 'Operating hours' : 'Settings'} />
      <form className="panel stack" onSubmit={submit}>
        {hours ? (
          <>
            <h3>Weekly schedule · Asia/Kolkata</h3>
            {Object.entries(schedule).map(([day, time]) => (
              <div className="row" key={day}>
                <label className="capitalize grow">
                  <input
                    type="checkbox"
                    checked={!!time}
                    onChange={(e) =>
                      setSchedule({
                        ...schedule,
                        [day]: e.target.checked ? { opensAt: '08:00', closesAt: '18:00' } : null,
                      })
                    }
                  />{' '}
                  {day}
                </label>
                {time
                  ? ['opensAt', 'closesAt'].map((key) => (
                      <input
                        type="time"
                        key={key}
                        aria-label={day + ' ' + key}
                        value={time[key]}
                        required
                        onChange={(e) =>
                          setSchedule({ ...schedule, [day]: { ...time, [key]: e.target.value } })
                        }
                      />
                    ))
                  : 'Closed'}
              </div>
            ))}
            <h3>Holidays</h3>
            <div className="actions">
              <input
                aria-label="Holiday date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <button
                className="outline"
                type="button"
                onClick={() => {
                  if (date && !dates.includes(date)) setDates([...dates, date].sort());
                  setDate('');
                }}
              >
                Add date
              </button>
            </div>
            {dates.map((d) => (
              <div key={d} className="between">
                {d}
                <button type="button" onClick={() => setDates(dates.filter((v) => v !== d))}>
                  Remove
                </button>
              </div>
            ))}
          </>
        ) : (
          <>
            <Field
              name="pickupLocation"
              label="Pickup location"
              defaultValue={settings.pickupLocation}
              required
            />
            <Field
              name="supportEmail"
              label="Support email"
              type="email"
              defaultValue={settings.supportEmail}
            />
            <Field
              name="supportPhone"
              label="Support phone"
              type="tel"
              defaultValue={settings.supportPhone}
            />
            <div className="row">
              <img src="/api/menu-qr.png" alt="Common menu QR code" width="138" />
              <a className="accent" href="/api/menu-qr.png" download="smart-canteen.png">
                Download menu QR
              </a>
            </div>
          </>
        )}
        <Submit>Save changes</Submit>
      </form>
    </>
  );
}
