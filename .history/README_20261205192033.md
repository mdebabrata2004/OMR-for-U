<div align="center">

<img src="docs/banner.svg" alt="OMR for U: free offline OMR practice sheet" width="100%">

<br><br>

# OMR for U

**Practice exams on a real-feeling OMR sheet.**
**Offline. Private. Free.**

<br>

[![Open the Live App](https://img.shields.io/badge/OPEN%20THE%20APP-omrforu.web.app-2563EB?style=for-the-badge&logo=googlechrome&logoColor=white)](https://omrforu.web.app)

<br>

![Offline first](https://img.shields.io/badge/Offline-first-16A34A?style=flat-square&labelColor=0F172A)
![PWA](https://img.shields.io/badge/PWA-installable-2563EB?style=flat-square&labelColor=0F172A)
![Questions](https://img.shields.io/badge/Questions-up%20to%20250-7C3AED?style=flat-square&labelColor=0F172A)
![No tracking](https://img.shields.io/badge/Tracking-none-DC2626?style=flat-square&labelColor=0F172A)
![Firebase Hosting](https://img.shields.io/badge/Hosted%20on-Firebase-F59E0B?style=flat-square&logo=firebase&logoColor=white&labelColor=0F172A)
![Vanilla JS](https://img.shields.io/badge/Built%20with-HTML%20%7C%20CSS%20%7C%20JS-64748B?style=flat-square&labelColor=0F172A)

<br>

[**Overview**](#overview) &nbsp;·&nbsp; [**Features**](#features) &nbsp;·&nbsp; [**How it works**](#how-it-works) &nbsp;·&nbsp; [**Privacy**](#privacy) &nbsp;·&nbsp; [**Tech stack**](#tech-stack) &nbsp;·&nbsp; [**Run locally**](#run-locally) &nbsp;·&nbsp; [**Credits**](#credits)

</div>

<br>

<div align="center">
  <img src="docs/preview.svg" alt="Preview of the OMR sheet screen and the self-check review screen" width="92%">
</div>

<br>

---

## Overview

**OMR for U** is a free digital OMR bubble sheet built for serious exam practice.

Choose your question count, pick a timer (or practise without one), fill the bubbles exactly like a real sheet, then check your own answers and see your **score, accuracy and time** in a clean dashboard.

It runs fully in the browser, works **without internet** after the first visit, and installs on your phone or laptop like a native app.

<div align="center">

| &nbsp;&nbsp;**250**&nbsp;&nbsp; | &nbsp;&nbsp;**0**&nbsp;&nbsp; | &nbsp;&nbsp;**0**&nbsp;&nbsp; | &nbsp;&nbsp;**100%**&nbsp;&nbsp; |
|:---:|:---:|:---:|:---:|
| max questions | accounts needed | trackers | works offline |

</div>

---

## Features

<table>
  <tr>
    <td width="33%" valign="top">
      <h4>⚙️ Flexible setup</h4>
      1 to 250 questions, 4 or 5 options, marks per question and negative marking (0, 0.25, 0.33, 0.5).
    </td>
    <td width="33%" valign="top">
      <h4>⏱️ Smart timer</h4>
      Countdown timer with auto-submit, or Unlimited practice mode with pause and resume.
    </td>
    <td width="33%" valign="top">
      <h4>🎯 Real OMR feel</h4>
      One single page. Tap to fill, tap again to clear. Flag questions and jump with the question palette.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>📴 Works offline</h4>
      Every tap is saved on your device instantly. Refresh, lock the phone or lose the network and nothing is lost.
    </td>
    <td valign="top">
      <h4>✅ Self-check review</h4>
      Mark each answer green (correct) or red (wrong) and watch the counters update live.
    </td>
    <td valign="top">
      <h4>📊 Result dashboard</h4>
      Donut chart, accuracy, net marks, average time per question and the slowest questions.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>📄 PDF report</h4>
      Printable A4 report with candidate details, summary and an OMR-style answer sheet.
    </td>
    <td valign="top">
      <h4>🧘 Focus mode</h4>
      Fullscreen with a minimal interface, so nothing distracts you during practice.
    </td>
    <td valign="top">
      <h4>🧹 End Exam wipe</h4>
      One tap clears the whole session from your device. History is saved only if you choose to.
    </td>
  </tr>
</table>

---

## How it works

```mermaid
flowchart LR
    A([Setup<br/>questions, options, timer]) --> B([Attempt<br/>fill the OMR sheet])
    B --> C([Self-check<br/>mark right or wrong])
    C --> D([Dashboard<br/>score, accuracy, time])
    D --> E([PDF report])
    D --> F([End Exam<br/>wipe session])
```

<br>

> [!TIP]
> Install it from your browser menu ("Add to Home Screen" or "Install app") and it opens like any other app, even in airplane mode.

---

## Privacy

Your practice is **your business**. OMR for U is built so there is nothing to collect.

| | |
|:---|:---|
| 🔓 **No account** | Nothing to sign up for or log in to |
| 🚫 **No permissions** | Never asks for camera, microphone, location, contacts or notifications |
| 🕶️ **No tracking** | No analytics, no ads, no third-party scripts |
| 📱 **Stays on your device** | Answers live in your own browser storage and are never sent to a server |
| ℹ️ **Hosting note** | Served by Firebase Hosting, which may keep standard server logs |

---

## Tech stack

| Area | Choice |
|:---|:---|
| **Frontend** | HTML, CSS, vanilla JavaScript (ES modules). No framework, no build step |
| **UI** | Bootstrap 5 and Bootstrap Icons, self-hosted so they work offline |
| **Offline** | Service Worker with a versioned app-shell cache, Web App Manifest |
| **Hosting** | Firebase Hosting |

<details>
<summary><b>Project structure</b> &nbsp;(click to expand)</summary>

<br>

```
public/
  index.html  404.html  sw.js  manifest.webmanifest  ping.txt  robots.txt  sitemap.xml
  css/     variables  base  home  omr  review  print
  js/      main  store  storage  timer  qtime  connectivity  sync  router  legal  config  utils
  js/ui/   home  omr  review  dashboard  printReport  modal  toast
  assets/  icons  og-image  vendor (bootstrap, bootstrap-icons)
docs/      banner.svg  preview.svg
firebase.json  .firebaserc
```

</details>

---

## Run locally

The app uses root paths such as `/sw.js`, so serve the **`public`** folder as the site root.

```bash
npx serve public
```

Then open **http://localhost:3000**.

> [!NOTE]
> With VS Code Live Server, set `"liveServer.settings.root": "/public"`.
> To test offline: DevTools → Network → Offline, then reload.

---

## Deploy

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```

> [!IMPORTANT]
> **On every release:** increase `CACHE_NAME` in `public/sw.js` (for example `omr-cache-v4` to `omr-cache-v5`) and list any new files in `PRECACHE_URLS`. Otherwise users keep seeing the old version.

---

## Credits

<table>
  <tr>
    <td align="center" width="50%">
      <sub>APP DEVELOPED BY</sub>
      <h3>Debabrata Mondal</h3>
    </td>
    <td align="center" width="50%">
      <sub>LOGO DESIGNED BY</sub>
      <h3>S Dey</h3>
    </td>
  </tr>
</table>

Built with [Bootstrap](https://getbootstrap.com) and [Bootstrap Icons](https://icons.getbootstrap.com) (MIT License).

---

## Feedback

Found a bug or have an idea? Write to **[m.debabrata3773@gmail.com](mailto:m.debabrata3773@gmail.com)**.

---

## License

Copyright &copy; 2026 OMR for U and Debabrata Mondal. All rights reserved.

This repository is published for viewing only. No permission is granted to copy, modify, redistribute or reuse the code, design or logo without written permission.

<br>

<div align="center">

[![Try OMR for U](https://img.shields.io/badge/TRY%20OMR%20FOR%20U-Start%20practising-2563EB?style=for-the-badge&logo=googlechrome&logoColor=white)](https://omrforu.web.app)

<sub>Developed by Debabrata Mondal &nbsp;·&nbsp; Logo designed by S Dey</sub>

</div>