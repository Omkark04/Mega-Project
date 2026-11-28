// Usage: node utils/createSuperAdmin.js <email> <password> "<name>"
const { connectDB, mongoose } = require('../config/db');
const User = require('../models/User');

(async () => {
  const [email, password, name = 'Super Admin'] = process.argv.slice(2);
  if (!email || !password) {
    console.error('Usage: node utils/createSuperAdmin.js <email> <password> "<name>"');
    process.exit(1);
  }
  await connectDB();
  const exists = await User.findOne({ email });
  if (exists) { console.log('User already exists'); }
  else {
    await User.create({ name, email, password, role: 'super_admin', isEmailVerified: true });
    console.log('Super admin created:', email);
  }
  await mongoose.disconnect();
})();
