require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const User     = require('../models/User');

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    const existing = await User.findOne({ role: 'admin' });
    if (existing) {
      console.log('⚠️  Admin already exists:', existing.email);
      return process.exit(0);
    }

    await User.create({
      name:     'Super Admin',
      email:    'admin@medistocktracker.com',
      phone:    '03000000000',
      password: 'Admin@123',
      role:     'admin',
    });

    console.log('');
    console.log('✅ Admin created!');
    console.log('   Email:    admin@medistocktracker.com');
    console.log('   Password: Admin@123');
    console.log('   ⚠️  Change the password after first login!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
})();
