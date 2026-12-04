require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User } = require('../models');

// Usage: npm run reset:password -- <email> <newPassword>
async function run() {
  const [email, newPassword] = process.argv.slice(2);

  if (!email || !newPassword || newPassword.length < 8) {
    console.log('Usage: npm run reset:password -- <email> <newPassword (min 8 chars)>');
    return process.exit(1);
  }

  await sequelize.authenticate();

  const user = await User.findOne({ where: { email } });
  if (!user) {
    console.log(' No user found with email:', email);
    return process.exit(1);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  console.log(' Password reset for:', email);
  process.exit(0);
}

run().catch((err) => {
  console.error( err.message);
  process.exit(1);
});