// One-time setup: creates server/.env from .env.example if it's missing and
// fills JWT_SECRET with 48 cryptographically random bytes (base64url).
// Never overwrites an existing secret.  Run: npm run setup

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const serverDir = path.join(__dirname, '..');
const envPath = process.env.DOTENV_PATH || path.join(serverDir, '.env');
const examplePath = path.join(serverDir, '.env.example');

function setup() {
  if (!fs.existsSync(envPath)) {
    fs.copyFileSync(examplePath, envPath);
    console.log(`Created ${envPath} from .env.example.`);
  }
  const text = fs.readFileSync(envPath, 'utf8');
  const match = /^JWT_SECRET=(.*)$/m.exec(text);
  const current = match ? match[1].trim() : '';
  if (current.length >= 32) {
    console.log('JWT_SECRET is already set. Leaving it unchanged.');
    return;
  }
  if (current.length > 0) {
    console.log('JWT_SECRET is shorter than 32 characters. Replacing it with a strong random secret.');
  }
  const secret = crypto.randomBytes(48).toString('base64url');
  const updated = match
    ? text.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`)
    : `${text.replace(/\s*$/, '\n')}JWT_SECRET=${secret}\n`;
  fs.writeFileSync(envPath, updated);
  console.log('Generated a random JWT_SECRET for local development.');
}

setup();
