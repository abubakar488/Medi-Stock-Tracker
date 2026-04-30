/**
 * Create all required MongoDB indexes for performance.
 * Run once after deployment: node scripts/createIndexes.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const db = mongoose.connection.db;
    console.log('✅ Connected to MongoDB\n');

    const tasks = [
      { col: 'pharmacies', index: { location: '2dsphere' },       opts: {},                             label: 'Pharmacy 2dsphere' },
      { col: 'pharmacies', index: { status: 1, averageRating:-1 },opts: {},                             label: 'Pharmacy status+rating' },
      { col: 'orders',     index: { patientId:1, createdAt:-1 },   opts: {},                             label: 'Order patientId+date' },
      { col: 'orders',     index: { pharmacyId:1, status:1 },      opts: {},                             label: 'Order pharmacyId+status' },
      { col: 'orders',     index: { riderId:1, status:1 },         opts: {},                             label: 'Order riderId+status' },
      { col: 'ratings',    index: { pharmacyId:1, createdAt:-1 },  opts: {},                             label: 'Rating pharmacyId+date' },
      { col: 'ordermessages', index: { orderId:1, createdAt:1 },   opts: {},                             label: 'OrderMessage orderId+date' },
      { col: 'users',      index: { phone:1 },                     opts: { unique: true, sparse: true }, label: 'User phone unique' },
      { col: 'users',      index: { email:1 },                     opts: { unique: true, sparse: true }, label: 'User email unique' },
    ];

    for (const t of tasks) {
      await db.collection(t.col).createIndex(t.index, t.opts);
      console.log(`  ✅ ${t.label}`);
    }

    console.log('\n🎉 All indexes created successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
})();
