# Run on Windows 11

1. Download and install Node.js 22.18 or newer from https://nodejs.org/.
2. Extract `personal-ai-seo-studio.zip` to a normal writable folder, for example `C:\Projects\personal-ai-seo-studio`.
3. Open that folder in Antigravity.
4. Open the integrated terminal. PowerShell is fine; Git Bash also works.
5. Check versions:

```powershell
node --version
npm --version
```

6. Install dependencies:

```powershell
npm install
```

7. Start the app:

```powershell
npm run dev
```

8. Open `http://localhost:3000` in Chrome or Edge.

If port 3000 is already used, Next.js will normally offer another available port and print its URL in the terminal.

## If npm install fails

- Confirm the machine has internet access and can reach the npm registry.
- Retry `npm install` after checking whether a VPN, proxy, or antivirus is interfering.
- Do not download random `node_modules` archives or paste API keys into chat.
- Copy the complete terminal error into the Antigravity project chat and ask it to diagnose without changing the product scope.
