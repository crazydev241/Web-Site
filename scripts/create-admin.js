try { process.loadEnvFile(); } catch {}
import readline from 'node:readline/promises';
import argon2 from 'argon2';
const { update } = await import('../store.js');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const user = (await rl.question('Identifiant : ')).trim();
const password = await rl.question('Mot de passe (12+ caractères, visible à la saisie) : ');
rl.close();
if (!user || password.length < 12) { console.error('Refusé.'); process.exit(1); }
const hash = await argon2.hash(password, { type: argon2.argon2id });
await update(db => { db.admin = { user, hash }; });
console.log('Compte créé.');
