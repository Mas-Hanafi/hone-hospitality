/**
 * Puts the three login settings into the linked Vercel project (production). Run it yourself, so the values pass from
 * .env.local straight to Vercel without being shown: node --env-file=.env.local scripts/set-vercel-env.ts
 */
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) throw new Error("GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET harus ada di .env.local.");

// Log in first: a login started halfway would swallow the value being piped in, and nothing would be saved.
if (spawnSync("vercel whoami", { stdio: "inherit", shell: true }).status !== 0) throw new Error("Belum login ke Vercel.");

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const email = (await prompt.question("Alamat Gmail yang boleh masuk ke dashboard: ")).trim().toLowerCase();
prompt.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Itu bukan alamat email. Tidak ada yang diubah.");

for (const [name, value, secrecy] of [["OWNER_EMAIL", email, "--no-sensitive"], ["GOOGLE_CLIENT_ID", GOOGLE_CLIENT_ID, "--no-sensitive"], ["GOOGLE_CLIENT_SECRET", GOOGLE_CLIENT_SECRET, "--sensitive"]]) {
  // The value goes through standard input, never on the command line. A shell is needed to run vercel.cmd on Windows.
  const { status } = spawnSync(`vercel env add ${name} production --force --yes ${secrecy}`, { input: value, stdio: ["pipe", "inherit", "inherit"], shell: true });
  if (status !== 0) throw new Error(`Gagal menyimpan ${name}.`);
}
console.log("Tiga pengaturan tersimpan di Vercel.");
