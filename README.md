# Encore for Netlify

Encore is a PR agent for dance workshops. You describe the workshop, add your photo and pick a look. Encore makes the banner, writes the captions and plans a countdown of posts to your event. You approve each post before it goes out.

This folder is the lightweight version of Encore. The rest of this repo is the full server app. It is a single web page plus one small Netlify function, so it deploys on Netlify in a few minutes with no server to run.

## What is in this repo

| Path | What it does |
| --- | --- |
| index.html | The whole app. Home, Chat, Campaigns, Photos and Profile, in the clean mobile style with dark mode. |
| claude-shim.js | Connects the page to the functions below, handles sign in, Post it and downloads. |
| netlify/functions/claude.mjs | Sends the app's AI requests to Claude. Your Anthropic API key stays on the server. |
| netlify/functions/auth-*.mjs, me.mjs | Sign in with Instagram through Instagram's own login page, and sign out. |
| netlify/functions/publish*.mjs, media.mjs | Post it. Hands the image to Instagram, publishes it and returns the link. |
| lib/ | Shared code for the functions, including the sealed session cookie. |
| netlify.toml | Tells Netlify there is no build step and where the function lives. |

## Deploy on Netlify

1. Sign in at app.netlify.com with GitHub.
2. Choose Add new site, then Import an existing project, then GitHub, and pick this repo.
3. Leave every build setting empty. The netlify.toml at the top of the repo already points Netlify at this folder and its function.
4. Before the first deploy, or right after, open Site configuration, then Environment variables, and add the two below.
5. Deploy. Netlify gives you an address like encore-xxxx.netlify.app. You can rename it under Domain management.

## Settings

| Variable | Required | What it does |
| --- | --- | --- |
| ANTHROPIC_API_KEY | For AI | Your key from console.anthropic.com. Without it the app still works with simple rules and preset looks. |
| INSTAGRAM_APP_ID | For Instagram | The Instagram app ID from your Meta app. Not the Facebook app ID. |
| INSTAGRAM_APP_SECRET | For Instagram | The Instagram app secret from the same page. |
| SESSION_SECRET | For Instagram | Any long random text. It seals the sign in cookie. Make one with `openssl rand -hex 32`. |
| ALLOWED_INSTAGRAM | Strongly recommended | Instagram usernames allowed to sign in, separated by commas, for example `udhaydance`. Leave it empty only if you want anyone with a Creator or Business account to use your AI credit. |
| ACCESS_CODE | Only without Instagram | A code visitors enter once per device before the AI works. Use it if you skip Instagram sign in. |
| PUBLIC_URL | No | Your site address, if Netlify's own URL setting is not the address people use. |
| MODEL_QUICK | No | Model for small tasks like reading the brief. Defaults to claude-haiku-5-5. |
| MODEL_DEFAULT | No | Model for looks and captions. Defaults to claude-sonnet-5-5. |
| MODEL_COMPLEX | No | Model for heavy tasks. Defaults to claude-opus-5-5. |

After changing a variable, redeploy the site so the function picks it up (Deploys, then Trigger deploy).

## Turn on Sign in with Instagram and Post it

The app always opens on a Sign in with Instagram screen. Until these settings are in, tapping the button lists exactly which ones are missing. Look around first skips it for that visit. Signing in turns on the AI and the Post it button. Encore never sees the password, because the visitor signs in on Instagram's own page.

1. Make your Instagram account a Creator or Business account. In the Instagram app go to Settings, then Account type and tools, then Switch to professional account. Business is the safer choice for stories.
2. Go to developers.facebook.com and create an app. Choose the use case for managing messaging and content on Instagram.
3. In the app dashboard, open Instagram, then API setup with Instagram business login.
4. Add this redirect URL in the business login settings, with your own site address: `https://YOUR-SITE.netlify.app/auth/instagram/callback`
5. Copy the Instagram app ID and Instagram app secret into INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET in Netlify. Add SESSION_SECRET and ALLOWED_INSTAGRAM too.
6. In App roles, add your Instagram account as an Instagram tester, then accept the invite in the Instagram app under Settings, Website permissions, Apps and websites, Tester invites. For your own account the Meta app can stay in development mode with no app review.
7. Trigger a new deploy in Netlify, open the site and tap Sign in with Instagram.

Encore asks Instagram for 2 permissions. instagram_business_basic reads your username. instagram_business_content_publish publishes posts and stories.

How posting works:

1. Pick Feed, Story or both on a post, then tap Post it. Approve keeps the post for its scheduled time, and Home brings it back with Post it when the time comes.
2. Instagram does not take uploads. It downloads the image from your site, so Post it saves the image in Netlify Blobs for a moment and deletes it once the post is live. Netlify Blobs needs no setup.
3. If one format fails, the post card says which one, and Post it again only sends what is left.
4. Stories through the API may need a Business account.
5. The sign in lasts 60 days and renews itself while you use the app.

Meta's menu names change from time to time. If a step looks different, look for the same idea under a similar name.

## Run it on your computer

```bash
npm install -g netlify-cli
netlify dev
```

Put ANTHROPIC_API_KEY and ACCESS_CODE in a .env file first if you want the AI on. The .env file is ignored by git.

## How it works

1. Claude reads your brief, turns the look you describe into a poster recipe, edits it when you ask, and writes every caption. It never invents prices, spot counts or guests.
2. The banner is drawn in your browser from your own photo with color, light, backdrop and poster type. It cannot change your outfit or face.
3. The schedule posts every 2, 3, 5 or 7 days and ends with an event day post. Each post asks for your approval a day before it goes out.
4. When a post is due, Home shows it with Post it. Without Instagram sign in, download the image and caption, post from the Instagram app, then tap Mark posted.

## Known limits

1. Your photos, chats and campaigns are saved in the browser on the device you use. Another phone or browser starts empty, and clearing site data removes them. The browser gives about 5 MB, which fits roughly 15 to 20 photos.
2. Post it publishes when you tap it. Posts do not go out on their own at their scheduled time. Automatic posting and reels are in the full Encore server app, which needs an always-on server (Render or Docker).
3. Reels are not available here, because making the video needs a server. Download the story image and post a reel from the Instagram app if you want one.
4. Reminders appear when the app is open. There are no push notifications yet.
