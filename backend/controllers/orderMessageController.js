const Order        = require('../models/Order');
const OrderMessage = require('../models/OrderMessage');

function partyIds(order) {
  const patientId = order.patientId?._id?.toString?.() || order.patientId?.toString?.() || String(order.patientId);
  const riderId = order.riderId?._id?.toString?.() || order.riderId?.toString?.() || (order.riderId ? String(order.riderId) : null);
  return { patientId, riderId };
}

function canUseChat(order, role, uid) {
  if (order.status === 'cancelled') return { ok: false, reason: 'Chat is closed for cancelled orders.' };
  if (!order.riderId) return { ok: false, reason: 'Chat opens after a rider is assigned to your order.' };
  if (role === 'patient' && partyIds(order).patientId === uid) return { ok: true };
  if (role === 'rider' && partyIds(order).riderId === uid) return { ok: true };
  return { ok: false, reason: 'You are not allowed to view this conversation.' };
}

// ─── GET /api/order/:id/messages?since=ISO ───────────────────────────────────
exports.listMessages = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

    if (!order.riderId || order.status === 'cancelled') {
      return res.json({ success: true, messages: [], chatAvailable: false });
    }

    const uid = req.user._id.toString();
    const role = req.user.role;
    const access = canUseChat(order, role, uid);
    if (!access.ok) return res.status(403).json({ success: false, message: access.reason });

    const q = { orderId: order._id };
    if (req.query.since) {
      const d = new Date(req.query.since);
      if (!Number.isNaN(d.getTime())) q.createdAt = { $gt: d };
    }

    const messages = await OrderMessage.find(q).sort({ createdAt: 1 }).limit(300).lean();
    res.json({ success: true, messages, chatAvailable: true });
  } catch (err) { next(err); }
};

// ─── POST /api/order/:id/messages { text } ───────────────────────────────────
exports.postMessage = async (req, res, next) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Message text is required.' });
    if (text.length > 2000) return res.status(400).json({ success: false, message: 'Message is too long (max 2000 characters).' });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (!order.riderId || order.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Chat is not available for this order.' });
    }

    const uid = req.user._id.toString();
    const role = req.user.role;
    const access = canUseChat(order, role, uid);
    if (!access.ok) return res.status(403).json({ success: false, message: access.reason });

    const msg = await OrderMessage.create({
      orderId:    order._id,
      senderRole: role,
      senderId:   req.user._id,
      text,
    });

    res.status(201).json({
      success: true,
      message: {
        _id:         msg._id,
        orderId:     msg.orderId,
        senderRole:  msg.senderRole,
        senderId:    msg.senderId,
        text:        msg.text,
        createdAt:   msg.createdAt,
      },
    });
  } catch (err) { next(err); }
};
