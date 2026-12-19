const mongoose = require("mongoose");

let connectionPromise;

function getAtlasConnection() {
  if (!process.env.ATLAS_URI) {
    const error = new Error(
      "MongoDB Atlas is not configured. Set ATLAS_URI to a valid Atlas connection string."
    );
    error.statusCode = 503;
    throw error;
  }

  if (!connectionPromise) {
    const connection = mongoose.createConnection();
    connectionPromise = connection
      .openUri(process.env.ATLAS_URI)
      .then(() => connection)
      .catch((error) => {
        connectionPromise = undefined;
        const wrapped = new Error(
          "Could not connect to MongoDB Atlas. Verify ATLAS_URI and Atlas network access."
        );
        wrapped.statusCode = 503;
        wrapped.cause = error;
        throw wrapped;
      });
  }

  return connectionPromise;
}

module.exports = { getAtlasConnection };
