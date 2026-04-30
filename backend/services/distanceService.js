const axios = require('axios');

// ─── Haversine Distance (straight-line, fast, no API call) ───────────────────
const calculateHaversineDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371; // Earth radius in km
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // Round to 1 decimal place
};

// ─── Google Distance Matrix API (road distance) ───────────────────────────────
const getDrivingDistance = async (originLat, originLng, destLat, destLng) => {
  if (!process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY.includes('YOUR_')) {
    return null; // Skip if no valid API key
  }
  try {
    const response = await axios.get(
      'https://maps.googleapis.com/maps/api/distancematrix/json',
      {
        params: {
          origins:      `${originLat},${originLng}`,
          destinations: `${destLat},${destLng}`,
          key:          process.env.GOOGLE_MAPS_API_KEY,
          units:        'metric',
          mode:         'driving',
        },
        timeout: 5000,
      }
    );
    const element = response.data.rows?.[0]?.elements?.[0];
    if (element?.status === 'OK') {
      return {
        distanceText:  element.distance.text,
        distanceValue: element.distance.value / 1000, // meters → km
        durationText:  element.duration.text,
      };
    }
    return null;
  } catch (error) {
    console.error('Distance Matrix error:', error.message);
    return null;
  }
};

module.exports = { calculateHaversineDistance, getDrivingDistance };
