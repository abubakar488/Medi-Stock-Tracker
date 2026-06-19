const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Rider = require('./models/Rider');
const IndependentErrand = require('./models/IndependentErrand');

function idsMatch(a, b) {
  return String(a) === String(b);
}

async function loadSocketUser(decoded) {
  if (decoded.role === 'patient' || decoded.role === 'admin') {
    return User.findById(decoded.id).then(u => (u ? { ...u.toObject(), role: decoded.role } : null));
  }
  if (decoded.role === 'rider') {
    return Rider.findById(decoded.id).then(u => (u ? { ...u.toObject(), role: 'rider' } : null));
  }
  return null;
}

function initSocket(httpServer, app) {
  const { Server } = require('socket.io');
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN || '*',
      methods: ['GET', 'POST'],
    },
  });

  app.set('io', io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await loadSocketUser(decoded);
      if (!user) return next(new Error('User not found'));
      socket.user = user;
      socket.userId = String(user._id);
      socket.userRole = user.role;
      next();
    } catch (e) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('errand:join', async ({ errandId }) => {
      if (!errandId) return;
      const errand = await IndependentErrand.findById(errandId);
      if (!errand) return;
      const role = socket.userRole;
      const ok =
        (role === 'patient' && idsMatch(errand.patientId, socket.userId)) ||
        (role === 'rider' && idsMatch(errand.riderId, socket.userId));
      if (!ok) return;
      socket.join(`errand:${errandId}`);
      socket.emit('errand:joined', { errandId });
    });

    socket.on('errand:leave', ({ errandId }) => {
      if (errandId) socket.leave(`errand:${errandId}`);
    });

    socket.on('rider:location', async ({ errandId, latitude, longitude }) => {
      if (socket.userRole !== 'rider' || !errandId) return;
      const lat = Number(latitude);
      const lng = Number(longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const errand = await IndependentErrand.findById(errandId);
      if (!errand || !idsMatch(errand.riderId, socket.userId)) return;

      await Rider.findByIdAndUpdate(socket.userId, {
        currentLocation: { type: 'Point', coordinates: [lng, lat] },
      });

      io.to(`errand:${errandId}`).emit('rider:location', {
        errandId,
        latitude: lat,
        longitude: lng,
        updatedAt: new Date().toISOString(),
      });
    });
  });

  return io;
}

module.exports = { initSocket };
