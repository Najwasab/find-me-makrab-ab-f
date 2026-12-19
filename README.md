# FIND ME — MAKRAB AB F

React + Vite project for the FIND ME photobooth/game app.

## Run locally

1. Install Node.js 20 or newer.
2. Open this folder in a terminal.
3. Run:

   ```bash
   npm install
   npm run dev
   ```

4. Open the local URL printed by Vite.

## Deploy to Vercel

1. Extract this ZIP.
2. Upload the contents of this folder to a new GitHub repository (the files `package.json`, `index.html`, `vite.config.js`, and the `src` folder must be at the repository root).
3. In Vercel, choose **Add New → Project**, import that GitHub repository, and deploy.
4. Framework preset: **Vite**; Build Command: `npm run build`; Output Directory: `dist`.

Firebase is optional in the current source. Without Firebase environment variables, the app falls back to its local/demo mode; cross-device multiplayer synchronization requires Firebase configuration.

## Important

Use the complete `src/App.jsx` in this project. It contains the full app and its `export default function App()` export. Do not use the earlier failed Vercel deployment as the source for a redeploy.
