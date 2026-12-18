# Community Calendar

> **PLACEHOLDER content:** all 38 starting entries are examples marked `placeholder: true`.
> They show up with a yellow **PLACEHOLDER** tag on the site. Replace or delete them before you share the site.

A six-month calendar website (January to June 2027) for:

| Folder | What goes in it | Color on the site |
|---|---|---|
| `content/events-community/` | Events, meetups, volunteer days | Blue |
| `content/social-media/` | Planned social posts and newsletters | Teal |
| `content/promotions/` | Promotions and offers (can run several days) | Gold |

Each item is one small text file. Edit the file in GitHub, and the website updates itself in about a minute.

The site includes:
- Month view
- List view
- Category filters
- Search
- An **Add to my calendar** button with a subscribable `.ics` feed for Google Calendar or Outlook

---

## 1. Put this project on GitHub

If Claude already pushed it for you, skip to step 2.

1. Go to https://github.com/new
2. In **Repository name**, type `community-calendar`. Choose **Private** if only your team should see the files.
3. Click **Create repository**.
4. On the next page, click **uploading an existing file**.
5. Drag in everything from this project folder, including the `content`, `scripts` and `src` folders. Then click **Commit changes**.

## 2. Publish it on Netlify (about 2 minutes)

1. Go to https://app.netlify.com and sign in. Choose **Sign in with GitHub**.
2. Click **Add new site**, then **Import an existing project**.
3. Click **GitHub**, then authorize Netlify if it asks.
4. Pick the `community-calendar` repository.
   - If you don't see it, click **Configure the Netlify app on GitHub** and give Netlify access to that repository.
5. Leave the build settings as they are. They are read from `netlify.toml`:
   - Build command: `node scripts/build.js`
   - Publish directory: `dist`
6. Click **Deploy**. When it finishes, Netlify shows your site address, such as `https://something.netlify.app`.
7. Optional: to get a nicer address, go to **Site configuration**, then **Change site name**.

From now on, every change you commit on GitHub redeploys the site automatically.

## 3. Add, change or remove an item

**To add an item:**
1. On GitHub, open the folder you want, for example `content/promotions`.
2. Open `_template.md` and copy its text.
3. Go back to the folder and click **Add file**, then **Create new file**.
4. Name the file with the date first, for example `2027-03-14-spring-raffle.md`.
5. Paste the template text in, fill in the fields, and click **Commit changes**.

**To change an item:** open its file, click the pencil icon (**Edit this file**), make your changes, and click **Commit changes**.

**To remove an item:** set `status: Cancelled`, or delete the file. Deleting is done from the **...** menu, then **Delete file**.

**To mark a real item:** change `placeholder: true` to `placeholder: false`. You can also just delete that line.

### Fields

| Field | Required | Example |
|---|---|---|
| `title` | Yes | `Spring Open House` |
| `date` | Yes | `2027-03-20` (always YYYY-MM-DD) |
| `end_date` | No | `2027-03-31`, for items that run several days |
| `time` | No | `10:00 AM - 12:00 PM` |
| `location` | No | `Main Hall` |
| `channel` | No | `Instagram, Facebook` |
| `owner` | No | Name or team responsible |
| `status` | No | `Idea`, `Planned`, `In progress`, `Scheduled`, `Done`, `Cancelled` |
| `link` | No | Must start with `https://` |
| `placeholder` | No | `true` shows the yellow PLACEHOLDER tag |

Anything you write below the second `---` line shows up as the description.

### If a change doesn't show up

Netlify checks every file before publishing. If something is wrong, the old version stays live and nothing breaks. To find the problem:

1. In Netlify, go to **Deploys** and open the failed deploy.
2. Read the log. It names the file and the problem, for example: `date must be a real date written as YYYY-MM-DD`.
3. Fix the file on GitHub. Netlify deploys again by itself.

## 4. Change the title, months or colors

Edit `site.config.json`:

- `title` and `subtitle` set the heading text.
- `start` (for example `2027-07`) and `months` (for example `6`) set the date range. Use these to roll the calendar forward.
- `categories` sets the labels and colors. Each `id` must match a folder name in `content/`.

## 5. Preview on your own computer (optional)

This needs Node.js 18 or newer, from https://nodejs.org.

```
node scripts/build.js
npx serve dist
```

Then open the address it prints.

## Privacy note

The website and the `.ics` feed are public to anyone who has the link, even if the GitHub repository is private. Don't put personal phone numbers, home addresses or customer details in the content files.
