<img src="icons/icon-192.png" width="96" alt="">

# Raising Parents

Gold star charts for the people who raised you.

- **Parties and charts.** Start a party, then add a sticker chart for each parent.
- **Add or remove stars.** Half, one or three at a time, each with an optional reason. The record shows who did it.
- **Grounded.** Anyone below zero stars gets the stamp until they earn their way back.
- **Moods.** Each star's face goes from sobbing to thrilled as the total changes.
- **Rewards.** Set a star goal and a prize, then hand it over when they earn it.
- **Parent of the Month.** The monthly leader wears a crown and gets a certificate.
- **Badges.** Earned automatically, from Hot Streak to Repeat Offender.
- **Wheel of Consequences.** Grounded parents get one spin for a silly sentence. Owners can write their own under Settings.
- **Year in review.** A recap image, available in December and January.
- **Reactions.** Anyone at the party can react to an entry in the record.
- **Bounties.** Post a challenge worth up to 3 stars. Parents claim it, an owner pays up.
- **Apology letters.** A grounded parent can write one to earn back half a star.
- **Wanted posters.** Turn any removed star into a poster. The main page shows the most wanted parent of the last 30 days.
- **Parent Bingo and Head to head.** One shared bingo card with squares owners can edit, and a stat-by-stat face-off.
- **Horoscopes.** A new one for each parent every day, on their full record.
- **Photos.** Owners can add a photo of each parent. It shows in their star, on posters and in the Gazette. Photos are stored in your database, never in this repository, and anyone with the party link can see them.
- **Themes.** Seventeen looks, each with its own scene. Everyone can pick one for their device, and owners can set the party's.
- **The Gazette.** A front page written from the week's record. Owners can edit it for everyone.
- **Trading cards.** One per parent, with stats owners can edit.
- **Predictions.** Guess who gets grounded next. The app keeps score.
- **Double star days.** Pick a day when everything counts twice.
- **Sounds and holiday hats.** Sound can be turned off at the bottom of the party page.
- **Tattle box.** Guests can suggest adding or removing a star, and parents can appeal a removal. An owner decides.
- **Report cards.** Save a graded image for the family chat. Owners can edit the grade, comments and sign-off first.

Anyone with the party link can look. Only people with the owner key can change boards. To add a co-owner, tap Invite people and send them the owner link.

## Put it on GitHub Pages

1. In this repo, go to **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.
2. Open <https://teprice92.github.io/raising-parents/> after a minute or two.

There is no build step. If you host a copy somewhere else, update `og:image` in `index.html` so link previews show the icon.

## Turn on sharing

GitHub Pages only serves files, so shared boards live in a free Firebase database. Until you connect one, the app runs in practice mode and saves to a single browser. Menu names in Firebase may differ slightly from these.

1. At <https://console.firebase.google.com>, create a project. The free Spark plan is enough, and you can skip Analytics.
2. **Authentication > Sign-in method**: enable **Anonymous**.
3. **Realtime Database**: create a database in **locked mode**.
4. On its **Rules** tab, replace everything with the contents of `database.rules.json` and publish. **Don't skip this: these rules are what enforce the owner key.**
5. **Project settings > Your apps**: add a web app and copy its config values into `config.js`. Make sure `databaseURL` is there; it's on the Realtime Database page if not.
6. Commit and push.

The config values are meant to be public, so committing them is fine.

## Good to know

- **Version:** it's shown at the bottom of every screen. Bump it in `version.js` with each change you push. GitHub Pages can take a few minutes to serve an update.
- **iPhone home screen:** open the party, then tap Share > Add to Home Screen. The icon opens that party with your name filled in. Owners enter the key once more in the new app, because iPhones keep its storage separate from Safari's.
- **Lost owner key:** in the Firebase console, open Realtime Database and find `secrets/<party code>`. The party code is the last part of the party link.
- **Removing people:** owners tap Manage next to the party list. It takes a name off the list, but anyone with the link can still look or rejoin.
- **Leaked owner key:** Settings > Change key locks out everyone using the old one.
- **Privacy:** anyone who has a party link can read that party's boards, so treat the link like a group chat invite.
- **Who can start parties:** anyone who finds your site can start their own, using your free quota.

`vendor/firebase.js` is the official Firebase SDK 13.5.1 (app, auth, database) bundled into one file. Fonts are Titan One and Andika, licensed under the OFL.
