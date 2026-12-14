# BillKit
Customisable billing software for small businesses (Electron + optional Firebase).

## Publish it
1. Upload all these files to a public GitHub repository.
2. Add file > Create new file, name it `.github/workflows/build.yml`, paste in the contents of `build.yml`.
3. Actions > Build EXE > Run workflow. The .exe appears under Releases.
4. Settings > Pages > Deploy from a branch > main, / (root).

## Run on your own computer
Install Node.js LTS, then `npm install`, `npm start`. Build the .exe on Windows with `npm run dist` (output in `dist/`).

## Limits
Windows only. Each computer numbers its own bills, so give each a different prefix. Product and setting changes are not merged between computers.
