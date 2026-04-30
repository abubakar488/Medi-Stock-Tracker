require('dotenv').config();
const mongoose = require('mongoose');
const MedicineMaster = require('../models/MedicineMaster');

// ── Pakistan Medicines Dataset (embedded from CSV) ───────────────────────────
const MEDICINES_DATA = [
  { name: "Panadol", manufacturer: "GSK", strength: "500mg", form: "Tablet", indication: "Fever, mild pain", sideEffects: "Liver damage (high dose)", ageRestriction: "None", prescriptionRequired: false, suggestedPrice: 35 },
  { name: "Arinac Forte", manufacturer: "Abbott", strength: "400mg + 60mg", form: "Tablet", indication: "Cold, flu, fever, nasal congestion", sideEffects: "Nausea, dizziness, dry mouth", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Arinac", manufacturer: "Abbott", strength: "200mg + 30mg", form: "Tablet", indication: "Cold, flu, nasal congestion", sideEffects: "Drowsiness, high BP", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 65 },
  { name: "OMC-D", manufacturer: "Sami Pharma", strength: "20mg", form: "Tablet", indication: "Acidity, gastric issues", sideEffects: "Headache, diarrhea", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 100 },
  { name: "Paracetamol", manufacturer: "Various", strength: "500mg", form: "Tablet", indication: "Fever, pain", sideEffects: "Liver issues (overdose)", ageRestriction: "None", prescriptionRequired: false, suggestedPrice: 30 },
  { name: "Calpol", manufacturer: "GSK", strength: "500mg", form: "Tablet", indication: "Fever and pain in children", sideEffects: "Rare skin rash", ageRestriction: "0+", prescriptionRequired: false, suggestedPrice: null },
  { name: "Brufen", manufacturer: "Abbott", strength: "400mg", form: "Tablet", indication: "Pain, inflammation", sideEffects: "Stomach upset", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 70 },
  { name: "Azomax", manufacturer: "Pfizer", strength: "500mg", form: "Tablet", indication: "Infections (respiratory, skin)", sideEffects: "Diarrhea, nausea", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 500 },
  { name: "Amoxil", manufacturer: "GSK", strength: "500mg", form: "Capsule", indication: "Bacterial infections", sideEffects: "Nausea, allergy", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 150 },
  { name: "Disprol", manufacturer: "Various", strength: "500mg", form: "Tablet", indication: "Fever, pain", sideEffects: "Rash, allergy", ageRestriction: "None", prescriptionRequired: false, suggestedPrice: 40 },
  { name: "Augmentin", manufacturer: "GSK", strength: "625mg", form: "Tablet", indication: "Strong bacterial infections", sideEffects: "Diarrhea, nausea", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 600 },
  { name: "Flagyl", manufacturer: "Pfizer", strength: "400mg", form: "Tablet", indication: "Stomach & intestinal infections", sideEffects: "Metallic taste, nausea", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 80 },
  { name: "Rigix", manufacturer: "AGP", strength: "10mg", form: "Tablet", indication: "Allergy, sneezing", sideEffects: "Drowsiness", ageRestriction: "6+", prescriptionRequired: false, suggestedPrice: 50 },
  { name: "Tamsol D", manufacturer: "Himont", strength: "0.4mg + 0.5mg", form: "Tablet", indication: "Prostate enlargement", sideEffects: "Dizziness, low BP", ageRestriction: "18+", prescriptionRequired: true, suggestedPrice: 200 },
  { name: "Gravinate", manufacturer: "Platinum Pharma", strength: "50mg", form: "Tablet", indication: "Nausea, vomiting, motion sickness", sideEffects: "Drowsiness", ageRestriction: "6+", prescriptionRequired: false, suggestedPrice: 50 },
  { name: "Panadol Extra", manufacturer: "GSK", strength: "500mg + 65mg", form: "Tablet", indication: "Headache, fatigue pain", sideEffects: "Liver issues, jitteriness", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 70 },
  { name: "Panadol Extend", manufacturer: "GSK", strength: "665mg", form: "Tablet", indication: "Long-lasting pain relief", sideEffects: "Liver damage (high dose)", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 100 },
  { name: "Disprin", manufacturer: "Various", strength: "300mg", form: "Tablet", indication: "Headache, blood thinner", sideEffects: "Stomach bleeding", ageRestriction: "16+", prescriptionRequired: false, suggestedPrice: 30 },
  { name: "Risek", manufacturer: "Getz Pharma", strength: "20mg", form: "Tablet", indication: "Acidity, ulcers", sideEffects: "Headache, stomach pain", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 100 },
  { name: "ORS Sachets", manufacturer: "Various", strength: "N/A", form: "Oral Powder", indication: "Dehydration", sideEffects: "None", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: null },
  { name: "Ventolin", manufacturer: "GSK", strength: "4mg", form: "Inhaler", indication: "Asthma, breathing issues", sideEffects: "Tremors, fast heartbeat", ageRestriction: "5+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Ponstan", manufacturer: "Pfizer", strength: "250mg", form: "Tablet", indication: "Cramps, toothache", sideEffects: "Nausea, headache", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 20 },
  { name: "Nuberol Forte", manufacturer: "Sami Pharma", strength: "450mg + 35mg", form: "Tablet", indication: "Muscle pain, spasm", sideEffects: "Drowsiness", ageRestriction: "18+", prescriptionRequired: true, suggestedPrice: 55 },
  { name: "Hydryllin", manufacturer: "Searle", strength: "N/A", form: "Syrup", indication: "Cough, congestion", sideEffects: "Drowsiness", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 65 },
  { name: "Losec", manufacturer: "AstraZeneca", strength: "20mg", form: "Tablet", indication: "GERD, ulcers", sideEffects: "Constipation, headache", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 45 },
  { name: "Cetamol Cold", manufacturer: "GSK", strength: "500mg + 30mg", form: "Tablet", indication: "Cold, fever, body aches", sideEffects: "Drowsiness, dry mouth", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 25 },
  { name: "Cetirizine", manufacturer: "AGP", strength: "10mg", form: "Tablet", indication: "Allergy, sneezing", sideEffects: "Drowsiness, dizziness", ageRestriction: "6+", prescriptionRequired: false, suggestedPrice: 35 },
  { name: "Actifed", manufacturer: "GSK", strength: "N/A", form: "Tablet", indication: "Cold, runny nose, cough", sideEffects: "Drowsiness, dry mouth", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 40 },
  { name: "Piriton", manufacturer: "GSK", strength: "N/A", form: "Tablet", indication: "Allergies, flu symptoms", sideEffects: "Drowsiness", ageRestriction: "1+", prescriptionRequired: false, suggestedPrice: 60 },
  { name: "Naproxen", manufacturer: "Bosch", strength: "250mg", form: "Tablet", indication: "Joint pain, cramps", sideEffects: "Nausea, dizziness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 15 },
  { name: "Celebrex", manufacturer: "Pfizer", strength: "200mg", form: "Capsule", indication: "Arthritis, back pain", sideEffects: "Stomach issues", ageRestriction: "18+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Cefspan", manufacturer: "Searle", strength: "400mg", form: "Tablet", indication: "Throat, ear, sinus infections", sideEffects: "Diarrhea, rash", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: null },
  { name: "Levoflox", manufacturer: "Getz Pharma", strength: "500mg", form: "Tablet", indication: "Urinary & respiratory infections", sideEffects: "Dizziness, nausea", ageRestriction: "16+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Erythrocin", manufacturer: "Bosch", strength: "250mg", form: "Tablet", indication: "Skin & respiratory infections", sideEffects: "Nausea, cramps", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 50 },
  { name: "Montiget", manufacturer: "Getz Pharma", strength: "10mg", form: "Tablet", indication: "Allergy, asthma", sideEffects: "Headache, abdominal pain", ageRestriction: "6+", prescriptionRequired: true, suggestedPrice: 40 },
  { name: "Zyrtec", manufacturer: "UCB", strength: "10mg", form: "Tablet", indication: "Allergy, runny nose", sideEffects: "Drowsiness, dry mouth", ageRestriction: "6+", prescriptionRequired: false, suggestedPrice: null },
  { name: "Telfast", manufacturer: "Sanofi", strength: "120mg", form: "Tablet", indication: "Seasonal allergies", sideEffects: "Dry mouth, headache", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: null },
  { name: "Histac", manufacturer: "AGP", strength: "10mg", form: "Tablet", indication: "Allergy, skin rash", sideEffects: "Drowsiness", ageRestriction: "6+", prescriptionRequired: false, suggestedPrice: 8 },
  { name: "Coughnil", manufacturer: "Sami Pharma", strength: "N/A", form: "Syrup", indication: "Cough, throat irritation", sideEffects: "Drowsiness", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 35 },
  { name: "Broxol", manufacturer: "Searle", strength: "N/A", form: "Syrup", indication: "Cough with mucus", sideEffects: "Stomach upset", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 20 },
  { name: "Benylin", manufacturer: "Janssen", strength: "N/A", form: "Syrup", indication: "Flu, dry cough", sideEffects: "Drowsiness, dizziness", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 55 },
  { name: "Claritek", manufacturer: "Getz Pharma", strength: "500mg", form: "Tablet", indication: "Throat, lung infections", sideEffects: "Nausea, diarrhea", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 65 },
  { name: "Mucosolvan", manufacturer: "Boehringer", strength: "N/A", form: "Syrup", indication: "Chest congestion", sideEffects: "Nausea, diarrhea", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 25 },
  { name: "Zentel", manufacturer: "GSK", strength: "400mg", form: "Tablet", indication: "Worm infestation", sideEffects: "Abdominal pain, nausea", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 60 },
  { name: "Betnovate", manufacturer: "GSK", strength: "N/A", form: "Cream", indication: "Skin allergies, eczema", sideEffects: "Burning, thinning skin", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: null },
  { name: "Daktarin", manufacturer: "Janssen", strength: "N/A", form: "Cream", indication: "Fungal infections", sideEffects: "Irritation, redness", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: null },
  { name: "Ciproxin", manufacturer: "Bayer", strength: "500mg", form: "Tablet", indication: "Urinary and GI infections", sideEffects: "Nausea, dizziness", ageRestriction: "18+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Rivotril", manufacturer: "Roche", strength: "0.5mg", form: "Tablet", indication: "Anxiety, seizures", sideEffects: "Drowsiness, dependency risk", ageRestriction: "18+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Neurobion", manufacturer: "Merck", strength: "N/A", form: "Injection", indication: "B12 & nerve pain", sideEffects: "Injection site pain", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: null },
  { name: "Entamizole", manufacturer: "Searle", strength: "400mg + 500mg", form: "Tablet", indication: "Amoebiasis, GI infection", sideEffects: "Metallic taste, nausea", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: null },
  { name: "Lomotil", manufacturer: "Jonas Pharma", strength: "2.5mg", form: "Tablet", indication: "Diarrhea", sideEffects: "Dry mouth, constipation", ageRestriction: "16+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Zantac", manufacturer: "GSK", strength: "150mg", form: "Tablet", indication: "Acid reflux, ulcers", sideEffects: "Constipation, headache", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Imodium", manufacturer: "Janssen", strength: "2mg", form: "Tablet", indication: "Diarrhea", sideEffects: "Drowsiness, dry mouth", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: null },
  { name: "Spasfon", manufacturer: "PharmEvo", strength: "80mg", form: "Tablet", indication: "Abdominal cramps", sideEffects: "Nausea, dizziness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: null },
  { name: "Clarinase Repetabs", manufacturer: "MSD", strength: "5mg + 120mg", form: "Tablet", indication: "Cold, sinus", sideEffects: "Insomnia, dry mouth", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 90 },
  { name: "Histazine", manufacturer: "Hilton Pharma", strength: "10mg", form: "Tablet", indication: "Allergy, flu", sideEffects: "Drowsiness", ageRestriction: "2+", prescriptionRequired: false, suggestedPrice: 80 },
  { name: "Myteka", manufacturer: "Getz Pharma", strength: "10mg", form: "Tablet", indication: "Asthma, allergy", sideEffects: "Headache, behavior change", ageRestriction: "6+", prescriptionRequired: true, suggestedPrice: 85 },
  { name: "Caviplex", manufacturer: "ATCO Pharma", strength: "N/A", form: "Tablet", indication: "Multivitamin supplement", sideEffects: "Nausea (rare)", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 100 },
  { name: "Volini Gel", manufacturer: "Reckitt", strength: "1% Diclofenac", form: "Gel", indication: "Muscle pain, sprain", sideEffects: "Skin irritation", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 90 },
  { name: "Metrogyl Gel", manufacturer: "Abbott", strength: "2% Metronidazole", form: "Gel", indication: "Acne, skin infection", sideEffects: "Burning sensation", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 70 },
  { name: "Silverex Gel", manufacturer: "Maxitech Pharma", strength: "1% Silver Sulfadiazine", form: "Gel", indication: "Burns, wounds", sideEffects: "Skin dryness", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 110 },
  { name: "Dologel", manufacturer: "Macleods", strength: "2% Lidocaine", form: "Gel", indication: "Mouth ulcers, oral pain", sideEffects: "Temporary numbness", ageRestriction: "5+", prescriptionRequired: false, suggestedPrice: 95 },
  { name: "Fastum Gel", manufacturer: "Menarini", strength: "2.5% Ketoprofen", form: "Gel", indication: "Joint/muscle pain", sideEffects: "Redness, itching", ageRestriction: "18+", prescriptionRequired: false, suggestedPrice: 90 },
  { name: "Iodex Ultra Gel", manufacturer: "GSK", strength: "5% Iodine Complex", form: "Gel", indication: "Joint/muscle relief", sideEffects: "Burning, redness", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 75 },
  { name: "Dicloran Gel", manufacturer: "Sami Pharma", strength: "1% Diclofenac", form: "Gel", indication: "Arthritis, pain", sideEffects: "Peeling, redness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 100 },
  { name: "Burnol Gel", manufacturer: "Dr. Morepen", strength: "0.2% Nitrofurazone", form: "Gel", indication: "Minor burns", sideEffects: "Stinging, yellow stain", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 95 },
  { name: "Neosporin Ointment", manufacturer: "GSK", strength: "5000 IU Bacitracin", form: "Ointment", indication: "Infected cuts/allergy", sideEffects: "Allergy, itching", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 125 },
  { name: "Daktarin Gel", manufacturer: "Janssen Pharma", strength: "2% Miconazole Nitrate", form: "Gel", indication: "Fungal infections", sideEffects: "Stinging", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 130 },
  { name: "Betnovate-N Gel", manufacturer: "GSK", strength: "0.1% Betamethasone", form: "Gel", indication: "Eczema, psoriasis", sideEffects: "Skin thinning", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 250 },
  { name: "Refresh Eye Gel", manufacturer: "Allergan", strength: "0.3% Carboxymethylcellulose", form: "Eye Drops", indication: "Eye dryness, strain", sideEffects: "Burning, blurred vision", ageRestriction: "5+", prescriptionRequired: false, suggestedPrice: 180 },
  { name: "Zytee Gel", manufacturer: "Shield", strength: "8% Choline Salicylate + 2% Lidocaine", form: "Gel", indication: "Mouth ulcers, gum pain", sideEffects: "Burning, numbness", ageRestriction: "5+", prescriptionRequired: false, suggestedPrice: 170 },
  { name: "Polyfax Skin Ointment", manufacturer: "GlaxoSmithKline", strength: "500 IU Polymyxin B", form: "Ointment", indication: "Bacterial skin infections", sideEffects: "Itching, redness", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 160 },
  { name: "Bactroban", manufacturer: "Mupri Pharma", strength: "2% Mupirocin", form: "Gel", indication: "Bacterial skin infections", sideEffects: "Itching, burning", ageRestriction: "All ages", prescriptionRequired: true, suggestedPrice: 110 },
  { name: "Soframycin", manufacturer: "Franco-Indian Pharma", strength: "1% Framycetin", form: "Gel", indication: "Wound healing, cuts", sideEffects: "Allergy, redness", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 190 },
  { name: "Dermovate", manufacturer: "Novo Nordisk", strength: "0.05% Clobetasol Propionate", form: "Gel", indication: "Severe eczema, psoriasis", sideEffects: "Skin thinning, redness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 60 },
  { name: "Lamisil Gel", manufacturer: "Novartis", strength: "1% Terbinafine", form: "Gel", indication: "Fungal infections", sideEffects: "Peeling, dryness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 100 },
  { name: "Canesten", manufacturer: "Bayer", strength: "1% Clotrimazole", form: "Gel", indication: "Vaginal/skin fungal infections", sideEffects: "Irritation", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 130 },
  { name: "Zindaclin Gel", manufacturer: "GSK", strength: "1% Clindamycin", form: "Gel", indication: "Acne vulgaris", sideEffects: "Dry skin, peeling", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 180 },
  { name: "Retin-A Gel", manufacturer: "Janssen", strength: "0.025% Tretinoin", form: "Gel", indication: "Acne, anti-aging", sideEffects: "Redness, peeling", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 170 },
  { name: "Emla Gel", manufacturer: "AstraZeneca", strength: "2.5% Lidocaine + 2.5% Prilocaine", form: "Gel", indication: "Skin numbing for procedures", sideEffects: "Burning, numbness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 160 },
  { name: "Voveran Emulgel", manufacturer: "Novartis", strength: "1.16% Diclofenac", form: "Gel", indication: "Joint/muscle inflammation", sideEffects: "Skin irritation", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 120 },
  { name: "Terbinafine Gel", manufacturer: "Sami Pharma", strength: "1% Terbinafine", form: "Gel", indication: "Skin fungal infection", sideEffects: "Rash, dryness", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 110 },
  { name: "Aczone Gel", manufacturer: "Ali Gohar Pharma", strength: "5% Dapsone", form: "Gel", indication: "Acne vulgaris", sideEffects: "Itching, burning", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 190 },
  { name: "Aloe Vera Gel", manufacturer: "Pure Leaf", strength: "N/A", form: "Gel", indication: "Skin moisturizing, sunburn", sideEffects: "No major side effects", ageRestriction: "All ages", prescriptionRequired: false, suggestedPrice: 60 },
  { name: "Candid-B Cream", manufacturer: "Glenmark", strength: "1% Clotrimazole + 0.05% Beclomethasone", form: "Cream", indication: "Fungal infections & inflammation", sideEffects: "Skin thinning, irritation", ageRestriction: "12+", prescriptionRequired: true, suggestedPrice: 100 },
  { name: "Ibuprofen Children", manufacturer: "Abbott", strength: "100mg/5ml", form: "Syrup", indication: "Fever, pain in children", sideEffects: "Stomach upset", ageRestriction: "0+", prescriptionRequired: false, suggestedPrice: 45 },
  { name: "Moov Gel", manufacturer: "Reckitt Benckiser", strength: "1.16% Diclofenac", form: "Gel", indication: "Back pain, sprain", sideEffects: "Warmth, rash", ageRestriction: "12+", prescriptionRequired: false, suggestedPrice: 150 },
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    let inserted = 0, skipped = 0;

    for (const med of MEDICINES_DATA) {
      // Upsert by name + manufacturer — safe to re-run
      const result = await MedicineMaster.updateOne(
        { name: med.name, manufacturer: med.manufacturer },
        { $setOnInsert: med },
        { upsert: true }
      );
      if (result.upsertedCount > 0) inserted++;
      else skipped++;
    }

    const total = await MedicineMaster.countDocuments();
    console.log(`\n📊 Seed Complete:`);
    console.log(`   ✅ Inserted: ${inserted} new medicines`);
    console.log(`   ⏭️  Skipped:  ${skipped} already existed`);
    console.log(`   📦 Total in DB: ${total} medicines`);

    process.exit(0);
  } catch (err) {
    console.error('❌ Seed failed:', err.message);
    process.exit(1);
  }
}

seed();
