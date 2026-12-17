import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { admin } from '../src/auth/validation.js';
import { hashPassword } from '../src/auth/accounts.js';
import { User } from '../src/models/User.js';

async function seed() {
  const credentials = admin.safeParse({
    name: process.env.ADMIN_NAME,
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  if (!env.mongoUri || !credentials.success) {
    throw new Error('Set MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL and a valid ADMIN_PASSWORD.');
  }

  await connectDatabase();
  const { name, email, password } = credentials.data;
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'Admin') throw new Error('That email already belongs to a customer.');
    console.info('Admin already exists. No changes made.');
    return;
  }
  await User.create({
    name, email, role: 'Admin', passwordHash: await hashPassword(password),
  });
  console.info('Admin created.');
}

try {
  await seed();
} catch (error) {
  const expected = ['Set MONGODB_URI', 'That email already belongs', 'MongoDB connection failed',
    'MongoDB index initialization failed'];
  console.error(expected.some((prefix) => error.message.startsWith(prefix))
    ? error.message : 'Could not create Admin. Check the configuration and account uniqueness.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
