# Moto Verify website

The website of Moto Verify: a careful check of your brand-new car at the showroom, before you take it home. In Delhi, Gurgaon, Faridabad, Noida, Greater Noida and Ghaziabad.

It is plain HTML, CSS and JavaScript, without a framework and without a build step.

| Folder | What it is |
|---|---|
| `website` | The website: pages, styles, scripts, pictures |
| `server` | The booking server: a Supabase function and its table |
| `.github`, `tests`, `tools` | The checks that run with every push |

## Look at it

You need Node.js 20 or newer. Run this line, then open http://localhost:8080:

```bash
npm start
```

## Check it

You need Google Chrome too. The tests look through the files, visit every page as a phone and as a laptop, use the checklist, and book a check with a pretended booking server.

```bash
npm install
npm test
```

## How a change goes online

| Branch | What it is for |
|---|---|
| `him-build-sols` | The work. GitHub checks every push. |
| `stage` | The test website. What is merged here appears on https://stage.motoverify.in. |
| `main` | The real website. What is merged here appears on https://motoverify.in. |

A change goes from `him-build-sols` to `stage` and then to `main`, each time with a pull request. It can only be merged when the check has passed.

## Rights

© 2026 Moto Verify. All rights reserved. You are welcome to read the code, but please don't use the code, the texts or the pictures for another website.

Some parts were made by others and have their own licences. They are listed in [website/licences.txt](website/licences.txt).
