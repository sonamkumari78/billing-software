require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User } = require('../models');

async function run() {
  await sequelize.sync();

  // Only ONE Super Admin is allowed
  const existing = await User.findOne({ where: { isSuperAdmin: true } });
  if (existing) {
    console.log('ℹSuper Admin already exists:', existing.email);
    return process.exit(0);
  }

  const passwordHash = await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 10);
  const user = await User.create({
    name: process.env.SUPER_ADMIN_NAME,
    email: process.env.SUPER_ADMIN_EMAIL,
    passwordHash,
    isSuperAdmin: true,
  });

  console.log('Super Admin created:', user.email);
  process.exit(0);
}

run().catch((err) => {
  console.error( err.message);
  process.exit(1);
});