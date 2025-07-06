// Environment loader script
// This script loads the appropriate .env file based on NODE_ENV

const dotenv = require('dotenv');
const path = require('path');

// Determine which environment file to load
const nodeEnv = process.env.NODE_ENV || 'development';
const envFile = nodeEnv === 'production' ? '.env.production' : '.env';
const envPath = path.resolve(__dirname, envFile);

console.log(`Loading environment from: ${envFile}`);

// Load the environment file
const result = dotenv.config({ path: envPath });

if (result.error) {
  console.warn(`Warning: Could not load ${envFile}, falling back to .env`);
  // Fallback to default .env if specific env file doesn't exist
  dotenv.config();
} else {
  console.log(`✅ Environment loaded successfully from ${envFile}`);
}

module.exports = result;
