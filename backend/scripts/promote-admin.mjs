import mongoose from 'mongoose';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import 'dotenv/config';
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI missing in backend/.env');
const rl = readline.createInterface({ input, output });
const email = (await rl.question('Enter the email of your EXISTING registered store account: ')).trim().toLowerCase();
rl.close();
if (!email || !email.includes('@')) throw new Error('Valid email required');
await mongoose.connect(uri);
const result = await mongoose.connection.collection('users').updateOne({ email }, { $set: { role: 'admin' } });
await mongoose.disconnect();
if (!result.matchedCount) { console.error('No account found. Register this email first and run again.'); process.exit(1); }
console.log('Admin role assigned. Log out and log in again so the new JWT contains admin role.');