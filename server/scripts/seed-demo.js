import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { photoPath } from './menu/photos.js';
import {
  Announcement,
  CanteenSettings,
  Category,
  FoodItem,
  Order,
  Review,
  User,
} from '../src/models/index.js';
import { days } from '../src/services/canteen.js';

const dishes = [
  [
    'Paneer Tikka Roll',
    'Wraps',
    95,
    8,
    'Smoky paneer, mint chutney and crunchy onions in a flaky paratha.',
    'Paneer,Peppers,Onion,Paratha,Mint chutney',
    'Milk,Wheat',
    430,
    19,
    46,
    19,
  ],
  [
    'Veg Hakka Noodles',
    'Noodles',
    85,
    10,
    'Wok-tossed noodles with cabbage, carrots and a hit of chilli garlic.',
    'Noodles,Cabbage,Carrot,Soy sauce,Garlic',
    'Soy,Wheat',
    370,
    10,
    58,
    11,
  ],
  [
    'Crispy Veg Burger',
    'Burgers',
    75,
    7,
    'A crisp vegetable patty, cheddar, lettuce and house sauce in a toasted bun.',
    'Sesame bun,Potato,Peas,Cheddar,Lettuce',
    'Milk,Wheat,Sesame',
    410,
    13,
    50,
    17,
  ],
  [
    'Classic Cold Coffee',
    'Drinks',
    60,
    4,
    'Chilled coffee blended with milk, cocoa and a swirl of whipped cream.',
    'Coffee,Milk,Cocoa,Cream',
    'Milk',
    230,
    7,
    27,
    10,
  ],
  [
    'Masala Dosa',
    'South Indian',
    65,
    9,
    'Golden rice crêpe with potato masala, sambar and coconut chutney.',
    'Rice,Lentils,Potato,Coconut,Mustard',
    'Mustard',
    340,
    9,
    53,
    10,
  ],
  [
    'Chicken Biryani',
    'Meals',
    140,
    12,
    'Fragrant basmati rice layered with spiced chicken, mint and fried onions.',
    'Basmati rice,Chicken,Yoghurt,Mint,Onions',
    'Milk',
    620,
    31,
    72,
    23,
  ],
  [
    'Grilled Cheese Sandwich',
    'Snacks',
    70,
    6,
    'Toasted sandwich filled with sweetcorn, peppers and melted cheese.',
    'Bread,Cheese,Corn,Peppers',
    'Milk,Wheat',
    360,
    13,
    42,
    16,
  ],
  [
    'Brownie Sundae',
    'Desserts',
    80,
    4,
    'A warm fudge brownie with vanilla ice cream and chocolate sauce.',
    'Chocolate,Flour,Butter,Vanilla ice cream',
    'Milk,Wheat',
    450,
    6,
    60,
    21,
  ],
  [
    'Punjabi Samosa',
    'Snacks',
    25,
    3,
    'Two crisp pastries filled with spiced potato and green peas.',
    'Potatoes,Peas,Flour,Green chilli',
    'Wheat',
    290,
    6,
    37,
    13,
  ],
  [
    'Creamy Penne',
    'Meals',
    105,
    11,
    'Penne tossed in a creamy garlic sauce with herbs and peppers.',
    'Pasta,Garlic,Cream,Peppers',
    'Milk,Wheat',
    470,
    15,
    62,
    18,
  ],
  [
    'Margherita Pizza',
    'Snacks',
    120,
    14,
    'Personal pizza with tomato sauce, mozzarella and basil.',
    'Flour,Tomato,Basil,Mozzarella',
    'Wheat,Milk',
    520,
    21,
    67,
    18,
  ],
  [
    'Mint Lime Cooler',
    'Drinks',
    45,
    3,
    'Fresh lime and crushed mint over ice with sparkling soda.',
    'Lime,Mint,Soda,Sugar',
    '',
    95,
    0,
    23,
    0,
  ],
];

export async function seedDemo() {
  const db = mongoose.connection;
  if (
    process.env.NODE_ENV !== 'development' ||
    db.host !== '127.0.0.1' ||
    db.name !== 'smart_canteen_demo'
  )
    throw new Error('Requires disposable demo database.');
  if ((await FoodItem.exists({})) || (await User.exists({})))
    throw new Error('Demo database already populated.');
  const weeklyHours = Object.fromEntries(
    days.map((day) => [day, { opensAt: '00:00', closesAt: '23:59' }]),
  );
  await CanteenSettings.create({ weeklyHours });
  await Announcement.create([
    {
      title: 'Pickup reminder',
      content: 'Have your order token ready when you reach the pickup counter.',
      isPublished: true,
    },
    {
      title: 'New on the menu',
      content: 'Try the Paneer Tikka Roll with a Mint Lime Cooler.',
      isPublished: true,
    },
  ]);
  const categories = await Category.create(
    ['Burgers', 'Wraps', 'South Indian', 'Noodles', 'Meals', 'Snacks', 'Drinks', 'Desserts'].map(
      (name) => ({ name }),
    ),
  );
  const foods = await FoodItem.create(
    dishes.map(
      (
        [
          name,
          group,
          price,
          minutes,
          description,
          ingredients,
          allergens,
          caloriesKcal,
          proteinGrams,
          carbohydrateGrams,
          fatGrams,
        ],
        i,
      ) => ({
        name,
        description,
        image: photoPath(name === 'Creamy Penne' ? 'Creamy Veg Penne' : name),
        category: categories.find((c) => c.name === group)._id,
        pricePaise: price * 100,
        preparationTimeMinutes: minutes,
        stockQuantity: 60,
        foodType: i === 5 ? 'Non-Veg' : 'Veg',
        ingredients: ingredients.split(','),
        allergens: allergens ? allergens.split(',') : [],
        nutrition: { caloriesKcal, proteinGrams, carbohydrateGrams, fatGrams },
      }),
    ),
  );
  const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
  const customers = await User.create(
    ['Aarav', 'Diya', 'Zoya', 'Kabir'].map((name, i) => ({
      name,
      email: name.toLowerCase() + '@demo.invalid',
      customerType: 'Student',
      collegeId: 'DEMO-' + i,
      passwordHash,
    })),
  );
  const reviews = [
    'Fresh and perfectly spiced.',
    'Just right for a quick lunch.',
    'A favourite between lectures.',
    'Worth ordering again.',
  ];
  for (let i = 0; i < foods.length; i++) {
    const foodItem = foods[i]._id;
    for (let j = 0; j < 3; j++) {
      const customer = customers[(i + j) % 4]._id;
      const order = await Order.create({
        customer,
        items: [{ foodItem, quantity: j === 0 ? [6, 4, 5, 3, 2, 2, 1, 1, 2, 1, 1, 1][i] : 1 }],
        orderSource: j ? 'Website' : 'QR',
        orderStatus: 'Completed',
        paymentMethod: j ? 'UPI' : 'Cash',
        paymentStatus: 'Paid',
        paidAt: new Date(),
      });
      await Review.create({
        customer,
        order: order.id,
        foodItem,
        rating: (i + j) % 4 === 1 ? 4 : 5,
        writtenReview: reviews[(j + i) % 4],
      });
    }
  }
}
