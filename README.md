![CodeLo](./art/logo-small.png)

A free, open-source code editor for classroom tests and exams. CodeLo runs locally on the teacher's or lecturer's computer — students join over the local network (LAN) and submit their work straight to the host machine. **No cloud accounts, no external servers, and no internet connection required during the exam.**

> **About This Fork:** This repository (**[AloidTech/CodeLo](https://github.com/AloidTech/CodeLo)**) is an enhanced fork of the original **[TibeDev/CodeLo](https://github.com/TibeDev/CodeLo)** created by **Tibe Van den Brande** ([codelo.org](https://codelo.org)). It keeps the original local-first exam engine while adding a redesigned host dashboard, class-list login controls, device-locking & anti-impersonation alerts, stricter Safe Exam Browser enforcement, and quality-of-life tools for students.

---

## Screenshots

### Host Dashboard — Session Setup
![Host Dashboard Session Setup](./docs/screenshots/host-setup.png)

### Host Dashboard — Live Exam Monitoring
![Host Dashboard Live Session](./docs/screenshots/host-live.png)

### Student Code Editor & Live Preview
![Student Code Editor](./docs/screenshots/student-editor.png)

---

## What Was Added in This Fork (At a Glance)

Everything added here is designed to make running a classroom coding test smoother, safer, and easier to manage—without needing any technical setup:

- **Redesigned, 100% Offline Host Dashboard:** A clean, spacious desktop dashboard where everything (session settings, autocomplete toggles, Safe Exam Browser setup, and access rules) lives in one clear view. All fonts and icons are bundled offline so nothing breaks on an isolated classroom network.
- **Smarter Time & Preference Controls:**
  - Simple `Hour : Min` (`AM / PM`) picker with one-click **`+30m`**, **`+1h`**, and **`+2h`** duration buttons.
  - Built-in guardrail so you cannot accidentally start an exam with an end time earlier than the current time.
  - **Auto-save preferences** toggle to remember your folder, autocomplete, SEB, and access rules between launches, plus a **New Exam** reset button.
- **Class Roster / Allowed Student List:** Upload an Excel (`.xlsx`), CSV, or TXT class sheet, preview the table right inside CodeLo, and pick which column holds student names so only enrolled students can sign in.
- **Device Locking & Anti-Impersonation Alerts:**
  - **One name per browser:** Prevents a student from logging out and submitting again under someone else's name without your approval.
  - **Live approval cards:** If a student legitimately needs to switch names or request another attempt, a request card appears on your dashboard for one-click **Approve** or **Deny**.
  - **Shared-device & device-type indicators:** See whether each student connected from a PC, Mac, tablet, or phone, hover for their IP/OS/browser details, and get an automatic visual alert if two different names submit from the same device.
- **Submission Limits & Retry Control:** Optionally cap how many times each student can submit (e.g., max 3 submissions) and grant individual retries from the dashboard if needed.
- **Streamlined Safe Exam Browser (SEB) Setup & Enforcement:**
  - Generate the locked-down `.seb` configuration file directly from the setup screen before class starts, with **Save `.seb` As…** and **Show in folder** buttons to share it via USB, LMS, or LAN.
  - Optional **Enforce Browser Exam Key** toggle that verifies Safe Exam Browser's security hash on the server—blocking students from opening the test link in a regular browser like Chrome or Edge.
- **Upgraded Student Exam Workspace:**
  - Upgraded to **Monaco Editor** (the same editor engine as VS Code) with **Emmet** abbreviations, inline **CSS color decorators**, Prettier formatting, syntax diagnostics, and a collapsible **Console drawer** for debugging JavaScript logs and errors.
  - Upload **multiple reference images** (design mockups or exam question pictures) displayed in a larger floating viewer with **Prev / Next** navigation.
  - Includes a standalone single-file offline IDE (`codelo-ide.html`) for practice without starting an exam server.

---

## Original vs. Enhanced Build Comparison

| Build / Repository | Link | What's Included |
| --- | --- | --- |
| **Original CodeLo (Upstream)** by Tibe Van den Brande | [TibeDev/CodeLo](https://github.com/TibeDev/CodeLo) · [Releases](https://github.com/TibeDev/CodeLo/releases) · [codelo.org/downloads](https://codelo.org/downloads) | Local Express LAN exam server, HTML/CSS/JS CodeMirror editor (based on [VDB-Editor](https://github.com/TibeDev/VDB-Editor)), single template/reference upload, basic compact host window, `.seb` file generator with quit/unlock passwords and LAN URL filter. |
| **Enhanced Fork (Current Build — `v1.1.2`)** | [AloidTech/CodeLo](https://github.com/AloidTech/CodeLo) · [Windows Installer (`v1.1.2`)](https://github.com/AloidTech/CodeLo/releases/tag/v1.1.2) | Everything from the original **plus:** Monaco Editor + Emmet + built-in Console drawer, redesigned offline Kindstep-style dashboard, Excel/CSV/TXT student roster restriction, one-name-per-browser locking & live approval queue, shared-device detection & hover inspection, max-submission limits & retry requests, optional strict SEB Browser Exam Key enforcement, direct **Save `.seb` As…** export, multi-image larger reference viewer, standalone single-file `codelo-ide.html`, auto-saved host preferences, and a manual **Software Update** menu with download progress & restart confirmation. |

---

## How to Run an Exam (4-Step Lecturer Guide)

> **Full Guide:** See the **[Step-by-Step Class Setup & Instruction Manual](./docs/INSTRUCTION_MANUAL.md)** for a complete walkthrough of every setting, live monitoring, and exam-day troubleshooting.

1. **Install & Open CodeLo:** Download and run **`CodeLo-Setup-1.1.2.exe`** from the [v1.1.2 Release](https://github.com/AloidTech/CodeLo/releases/tag/v1.1.2) (or launch `npm start` from source).
2. **Set Up the Test:** Choose your **Submissions folder**, enter a **Session name** (e.g., `Web Design Test - Tuesday`), pick an **End time** (or click `+1h`), and optionally attach a starter `.html` template or reference images.
3. **Configure Security & SEB:** Under **Access & device control**, enable a class roster sheet, one-name-per-browser locking, or submission limits if desired. Under **Safe Exam Browser**, set your unlock and quit passwords, toggle **Enforce Browser Exam Key** if you want to block normal browsers, and click **Generate .seb file**.
4. **Start & Monitor Live:** Click **Start Session** and share either the `.seb` file (via **Save .seb As…** or the `/seb` LAN link) or the **Student editor URL**. Watch submissions arrive in real time—every submission is saved automatically as a timestamped `.html` file inside your chosen folder.

---

## Supported Languages & Editor

- **HTML** ✅
- **CSS** ✅
- **JavaScript** ✅

The student editor is based on [VDB-Editor](https://github.com/TibeDev/VDB-Editor) by Tibe Van den Brande, now powered by **Monaco Editor** with Emmet, live HTML/CSS/JS preview, a built-in Console drawer, Prettier formatting, syntax diagnostics, and inline color pickers.

## Safe Exam Browser

CodeLo works with [Safe Exam Browser](https://safeexambrowser.org) for locked-down exam conditions. The built-in generator produces an encrypted `.seb` file configured for your session—including fullscreen kiosk mode, LAN URL filtering, blocked popups/new windows, isolated clipboard, and quit/unlock passwords—so you don't have to configure SEB by hand.

When **Enforce Browser Exam Key** is turned on, CodeLo also checks SEB's cryptographic request hash on the server so regular browsers cannot access the exam page or submit work. (You can leave it off if you prefer students to connect with standard browsers.)

---

## Running from Source

```bash
git clone https://github.com/AloidTech/CodeLo.git
cd CodeLo
npm install
npm start
```

To build the Windows installer (`dist/CodeLo-Setup-1.1.2.exe`):

```bash
npm run build
```

---

## License & Attribution

- **Combined Work:** Licensed under the **PolyForm Noncommercial License 1.0.0** — free to use, modify, and share for noncommercial and educational purposes (including schools and universities). See [`LICENSE`](./LICENSE) for full terms.
- **Required Upstream Notice:**
  > Required Notice: Copyright Tibe Van den Brande (https://github.com/TibeDev)
- **Fork Modifications & Additions:** All original changes and new files added in this fork are additionally licensed under the **MIT License** as detailed in [`LICENSE-MODIFICATIONS`](./LICENSE-MODIFICATIONS).
