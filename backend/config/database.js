const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI;

    if (!uri) {
      console.error(' MONGO_URI is not set in .env file');
      process.exit(1);
    }

    // Auto-detect connection type based on URL format
    const isAtlas = uri.includes('mongodb+srv://') || uri.includes('mongodb.net');
    const type    = isAtlas ? '  Atlas (Cloud)' : '  Local MongoDB';

    console.log(` Connecting to ${type}...`);

    const options = {
      maxPoolSize:              10,
      serverSelectionTimeoutMS: isAtlas ? 30000 : 10000,
      connectTimeoutMS:         isAtlas ? 30000 : 10000,
      socketTimeoutMS:          isAtlas ? 45000 : 30000,
      // Atlas requires TLS and write concern
      ...(isAtlas && {
        retryWrites: true,
        w: 'majority',
        tls: true,
      }),
    };

    const conn = await mongoose.connect(uri, options);
    console.log(` ${type} connected: ${conn.connection.host}`);

    // Handle disconnect and reconnect events
    mongoose.connection.on('disconnected', () => {
      console.warn('  MongoDB disconnected — will retry automatically...');
    });
    mongoose.connection.on('reconnected', () => {
      console.log(' MongoDB reconnected successfully');
    });

  } catch (error) {
    console.error(`\n MongoDB connection FAILED`);
    console.error(`   Error: ${error.message}\n`);

    // Show helpful fix hints based on error type
    const uri      = process.env.MONGO_URI || '';
    const isAtlas  = uri.includes('mongodb+srv://');

    if (isAtlas) {
      if (error.message?.includes('bad auth') || error.message?.includes('Authentication')) {
        console.error('   Fix: Wrong Atlas password — check MONGO_URI in .env file');
      } else if (error.message?.includes('ENOTFOUND') || error.message?.includes('querySrv')) {
        console.error('   Fix: Atlas cluster URL is incorrect — copy it from Atlas dashboard');
      } else {
        console.error('   Fix: Go to Atlas → Network Access → Add IP → Allow from anywhere (0.0.0.0/0)');
      }
    } else {
      console.error('   Fix: Start MongoDB service:');
      console.error('        mongod --dbpath "C:\\data\\db"');
    }

    process.exit(1);
  }
};

module.exports = connectDB;
