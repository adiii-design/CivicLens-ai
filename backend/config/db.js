const mongoose = require('mongoose');

/**
 * Safely encodes an unencoded '@' inside the userinfo password of a mongodb+srv URI
 * without logging or exposing credentials.
 */
function normalizeMongoUri(rawUri) {
  const atMatches = rawUri.match(/@/g);
  if (!atMatches || atMatches.length <= 1) {
    return rawUri;
  }

  const schemeEnd = rawUri.indexOf('://');
  const lastAt = rawUri.lastIndexOf('@');
  if (schemeEnd === -1 || lastAt <= schemeEnd + 3) {
    return rawUri;
  }

  const prefix = rawUri.slice(0, schemeEnd + 3);
  const userInfo = rawUri.slice(schemeEnd + 3, lastAt).replace(/@/g, '%40');
  const hostAndRest = rawUri.slice(lastAt);
  return `${prefix}${userInfo}${hostAndRest}`;
}

const connectDB = async () => {
  const rawUri = process.env.MONGODB_URI;

  if (!rawUri || rawUri === 'your_mongodb_connection_string') {
    console.error('[Database] MONGODB_URI is missing.');
    return {
      connected: false,
      message: 'MONGODB_URI not configured',
    };
  }

  try {
    const uri = normalizeMongoUri(rawUri.trim());
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log(
      `[Database] MongoDB Atlas connected: ${conn.connection.host}`
    );

    return {
      connected: true,
      message: `Connected to ${conn.connection.host}`,
    };
  } catch (error) {
    console.error(
      `[Database] MongoDB connection failed: ${error.message}`
    );

    return {
      connected: false,
      message: error.message,
    };
  }
};

module.exports = connectDB;
