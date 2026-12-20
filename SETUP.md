# Athletic Charts - setup (about 25 minutes, one time, free)

What this does: every 6 hours a free GitHub robot reads your 3 Notion databases (read-only),
builds 7 chart pages and publishes them. You paste 7 links into Notion with /embed. Done.

## What it can access
- Only the 3 databases you share with the integration (Body (BCA), Body Measurement, Performance tests).
- Read-only: the integration has "Read content" only. It cannot edit or delete anything.
- Published pages contain ONLY dates and numbers + test names. No notes, no entry names, no Notion links.

## Step 1 - Notion integration (read-only)
1. Go to notion.so/profile/integrations -> New integration. Name: "Athletic Charts". Type: Internal.
2. Capabilities: tick ONLY "Read content". Untick Update and Insert. Save.
3. Copy the "Internal Integration Secret". Keep it private. Never paste it in Notion, chat, or code.
4. Open each of the 3 databases in Notion -> "..." menu -> Connections -> add "Athletic Charts".
   (Body (BCA), Body Measurement, Performance tests. Nothing else.)
5. Database IDs: open a database as a full page, copy the link. The ID is the 32 letters/numbers
   before "?v=". Yours (from your workspace):
   - Body (BCA):        436d769fcf238194a2cdfa546056a180
   - Body Measurement:  437d769fcf2380428ff1c6540be992ee
   - Performance tests: 436d769fcf23815d97fce0610c236874

## Step 2 - GitHub
1. Create a free account at github.com. New repository -> name "athletic-charts" -> **Public** -> create.
   (Public is required: free GitHub Pages only works on public repos. The code contains no data and no secrets.)
2. Upload every file from this folder, keeping the folders (including .github/workflows/update.yml).
   Easiest: "Add file -> Upload files" and drag the whole folder contents in.
3. Settings -> Secrets and variables -> Actions -> New repository secret. Add 5 secrets:
   - NOTION_TOKEN            (the secret from Step 1)
   - NOTION_BCA_DB           (ID above)
   - NOTION_MEASUREMENTS_DB  (ID above)
   - NOTION_PERFORMANCE_DB   (ID above)
   - SECRET_FOLDER           (make up 20+ random letters/numbers, e.g. k8Qw2mZx7LpR4vTn9bYc)
4. Settings -> Pages -> Source: "GitHub Actions".
5. Actions tab -> "Update charts" -> Run workflow. Wait ~1 minute for the green tick.

## Step 3 - Put charts in Notion
Your links look like:
  https://YOUR-USERNAME.github.io/athletic-charts/YOUR-SECRET-FOLDER/body-composition.html
Pages: body-composition, body-measurements, strength, power, endurance, mobility-flexibility, movement
In your Athletic Mode page: type /embed, paste a link, drag the corners to make it tall (about 900px).
Add a heading above each. On iPad/phone embeds work the same way.

## Sorting your tests
Tests are placed into Strength / Power / Endurance / Mobility / Flexibility / Movement by words in
the test name (e.g. "squat" -> Strength). Edit config.json on GitHub to add your own words.
Unrecognised tests fall back to their Type (Weighted -> Strength, everything else -> Endurance).

## Refresh
Automatic every 6 hours. For instant: Actions -> Update charts -> Run workflow.

## Privacy - read this
The pages are NOT password protected. They are unlisted: nobody can find them unless they have the
full link (search engines are told not to index them). Anyone who gets the link can view your numbers.
Don't share the links; if one leaks, change the SECRET_FOLDER secret and re-run - old links stop working.
Notion embeds cannot carry a login, so true password protection is not possible on the free route.

## Limits that could matter
- GitHub pauses scheduled jobs after 60 days with no repo activity; the workflow tries to re-enable itself.
  If charts stop updating, press Run workflow once.
- Notion API: ~3 requests/second; this job uses about 6 calls per run. Far below the limit.
- GitHub Pages soft limits (1 GB size, 100 GB/month traffic) - a personal dashboard is thousands of times smaller.
- Charts load the free Chart.js library from the jsDelivr CDN; if it were ever down, charts would not draw.
