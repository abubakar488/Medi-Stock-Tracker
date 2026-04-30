const mongoose = require('mongoose');
const dbUrl    = process.argv[2] || 'mongodb://localhost:27017/pharmacy_test_db';

const medicineSchema = new mongoose.Schema({
  name: String, genericName: String, manufacturer: String,
  category: String, price: Number, quantity: Number,
  unit: String, expiryDate: Date, batchNumber: String, description: String,
}, { timestamps: true });

const medicines = [
  { name:'Panadol',       genericName:'Paracetamol',          manufacturer:'GSK',        category:'Analgesic',    price:25,   quantity:500, unit:'tablets', expiryDate:new Date('2027-06-30'), batchNumber:'GSK-001', description:'Pain & fever relief 500mg' },
  { name:'Brufen',        genericName:'Ibuprofen',            manufacturer:'Abbott',     category:'NSAID',        price:35,   quantity:200, unit:'tablets', expiryDate:new Date('2027-03-31'), batchNumber:'ABT-002', description:'Anti-inflammatory 400mg' },
  { name:'Augmentin',     genericName:'Amoxicillin/Clav',     manufacturer:'GSK',        category:'Antibiotic',   price:180,  quantity:50,  unit:'tablets', expiryDate:new Date('2026-12-31'), batchNumber:'GSK-003', description:'Antibiotic 625mg' },
  { name:'Flagyl',        genericName:'Metronidazole',        manufacturer:'Sanofi',     category:'Antibiotic',   price:45,   quantity:150, unit:'tablets', expiryDate:new Date('2027-01-31'), batchNumber:'SAN-004', description:'Antiprotozoal 400mg' },
  { name:'Nexium',        genericName:'Esomeprazole',         manufacturer:'AstraZeneca',category:'PPI',          price:220,  quantity:80,  unit:'capsules',expiryDate:new Date('2026-09-30'), batchNumber:'AZ-005',  description:'Acid reducer 20mg' },
  { name:'Lipitor',       genericName:'Atorvastatin',         manufacturer:'Pfizer',     category:'Statin',       price:150,  quantity:120, unit:'tablets', expiryDate:new Date('2027-04-30'), batchNumber:'PFZ-006', description:'Cholesterol 20mg' },
  { name:'Calpol',        genericName:'Paracetamol',          manufacturer:'GSK',        category:'Analgesic',    price:55,   quantity:300, unit:'ml',      expiryDate:new Date('2026-11-30'), batchNumber:'GSK-007', description:'Children syrup 120mg/5ml' },
  { name:'Ventolin',      genericName:'Salbutamol',           manufacturer:'GSK',        category:'Bronchodilator',price:280, quantity:40,  unit:'inhaler', expiryDate:new Date('2027-08-31'), batchNumber:'GSK-008', description:'Reliever 100mcg' },
  { name:'Glucophage',    genericName:'Metformin',            manufacturer:'Merck',      category:'Antidiabetic', price:85,   quantity:200, unit:'tablets', expiryDate:new Date('2027-05-31'), batchNumber:'MRK-009', description:'Diabetes 500mg' },
  { name:'Vitamin C',     genericName:'Ascorbic Acid',        manufacturer:'Herbion',    category:'Supplement',   price:120,  quantity:400, unit:'tablets', expiryDate:new Date('2028-01-31'), batchNumber:'HER-010', description:'Vitamin C 500mg' },
  { name:'Zithromax',     genericName:'Azithromycin',         manufacturer:'Pfizer',     category:'Antibiotic',   price:340,  quantity:30,  unit:'tablets', expiryDate:new Date('2026-10-31'), batchNumber:'PFZ-011', description:'Antibiotic 500mg' },
  { name:'Insulin Glargine',genericName:'Insulin Glargine',   manufacturer:'Sanofi',     category:'Antidiabetic', price:950,  quantity:25,  unit:'vials',   expiryDate:new Date('2026-07-31'), batchNumber:'SAN-012', description:'Long-acting 100 IU/ml' },
  // Expired — must NOT appear in search results
  { name:'Panadol Extra', genericName:'Paracetamol/Caffeine', manufacturer:'GSK',        category:'Analgesic',    price:30,   quantity:100, unit:'tablets', expiryDate:new Date('2022-01-01'), batchNumber:'EXP-000', description:'EXPIRED TEST' },
];

(async () => {
  let conn;
  try {
    conn = await mongoose.createConnection(dbUrl);
    console.log(`✅ Connected to: ${dbUrl}`);

    const Medicine = conn.model('Medicine', medicineSchema);
    await Medicine.deleteMany({});
    await Medicine.insertMany(medicines);

    // Text index for search performance
    await conn.db.collection('medicines').createIndex({ name:'text', genericName:'text' });

    const total = await Medicine.countDocuments();
    const exp   = await Medicine.countDocuments({ expiryDate: { $lte: new Date() } });
    console.log(`✅ Seeded ${total} medicines (${exp} expired — will be filtered in search)`);
    console.log('✅ Text search index created');
  } catch (err) {
    console.error('❌ Error:', err.message);
  } finally {
    if (conn) await conn.close();
    process.exit(0);
  }
})();
