# Stage 0 guide: the tasks only you can do (DRAFT)

Total cost: £0. If any screen asks for a card or offers an upgrade, stop and decline; do not enter payment details. Screen labels change over time, so if a button has a slightly different name, tell me what you see.

**Never send me passwords, recovery codes, API keys or the database password, in screenshots or text.** When a screenshot shows a key, cover it first.

## Task 1: Password manager and recovery sheet

1. Choose a free password manager (for example the free tier of Bitwarden; check its current terms). Create the account with a long master password only you know.
2. Write the master password and the manager's recovery details on paper and keep it somewhere safe, away from your devices.
3. Create one new email address used only for this project, with its own strong password and MFA.

Evidence: tell me yes or no for each of the three items. No details.

## Task 2: Accounts and MFA (GitHub, Supabase, Cloudflare)

For each of the three sites: sign up with the project email address, using the free plan, then turn on two-factor authentication.

1. Install an authenticator app on two separate devices (for example your phone and a second phone or tablet).
2. In each site's security settings, add the authenticator. Scan the same QR code with both devices at setup time so both generate the codes, or add a second factor if the site offers it.
3. Save each site's recovery codes in the password manager and on paper.
4. Sign out and back in on each site, using the code from the second device, to prove it works.

Evidence: for each site, a screenshot of the security settings page showing two-factor is on (no codes visible), plus the words "second device tested".

## Task 3: Private GitHub repository

1. In GitHub, create a new repository named subcontractiq. Choose **Private**. Do not add any template files.
2. Upload or push the files I have given you (the folder in the zip).
3. Open the repository's settings and check the visibility says Private.

Evidence: a screenshot of the repository's file list showing the Private label.

## Task 4: Install the free tools

Install Node.js (version 22.12 or newer, 22 LTS recommended; 20.19 or newer also works; older versions do not), Git, a code editor such as Visual Studio Code, and gitleaks (download it from its official GitHub releases page and follow its install notes for your system). The Supabase command-line tool is installed in Stage 1 when it is first needed. Docker is not needed.

In a terminal, run each of these and send me the output:

```
node -v
npm -v
git --version
gitleaks version
```

Then, inside the project folder:

```
npm install
npm run build
gitleaks detect --source .
```

Send me the output of all three. If `npm install` or `npm run build` show errors, send the text; I wrote the project files without being able to install packages, so I expect to fix small things. If `npm install` reports a peer-dependency conflict, do not use `--force` or `--legacy-peer-deps`; send me the message.

Expected behaviour of the configuration check: until you create `.env.local` (task 5 gives you the values), `npm run dev` shows a red "Missing configuration" page listing the two variable names. That is correct. It never shows values. The same page appears on Cloudflare if the two variables are not set before the build (task 8).

Test that gitleaks works: create a file named test-secret.txt containing the line `aws_access_key_id = AKIAIOSFODNN7EXAMPLE` (a well-known fake), run `gitleaks detect --no-git --source .`, confirm it reports a finding, then delete the file. Send me the output (the fake key is safe to share).

## Task 5: Supabase development project (London)

1. In the Supabase dashboard, create a new project on the **Free** plan, named subcontractiq-dev.
2. Region: choose **West Europe (London)**, shown as eu-west-2. If London is not offered, stop and tell me; do not pick another region.
3. Choose a strong database password and save it only in the password manager.
4. Do not create a second project.

Evidence: a screenshot of the project settings showing the name, region and Free plan (cover any password or key).

## Task 6: Development authentication settings

In the Supabase dashboard for subcontractiq-dev, go to Authentication, then:

1. Providers, Email: turn **Confirm email** on.
2. Password settings: set the minimum length to at least 12 characters.
3. URL configuration: set the Site URL to http://localhost:5173 for now, and add redirect URLs only for http://localhost:5173 (the Cloudflare address is added after task 8).
4. Leave the default rate limits as they are.
5. Do not enable any social logins.

Evidence: screenshots of each of these settings pages.

## Task 8: Cloudflare Pages

1. In Cloudflare, go to Workers and Pages, then create a new Pages project and connect it to your GitHub account, choosing only the subcontractiq repository.
2. Build command: `npm run build`. Build output directory: `dist`.
3. Add two environment variables: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, using the values from your development project's settings (the API page). The anon key is public by design. **Do not add the service-role key anywhere.**
4. Deploy. Open the address ending in pages.dev.
5. Add that address to the redirect URLs in Supabase (task 6).

Evidence: a screenshot of the deployed page showing the amber dummy-data banner, with the address visible, and a screenshot of the variables list showing only the two names (hide the values).

## Evidence summary

When you have finished, send me everything and I will check each item against the Stage 0 exit gate and report. I will not start Stage 1.
