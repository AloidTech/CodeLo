# CodeLo — Step-by-Step Class Setup & Instruction Manual

This guide walks lecturers and teachers through installing **CodeLo**, setting up a secure classroom coding test, understanding every setting on the host dashboard, monitoring students live, and troubleshooting on exam day.

---

## 1. Before Class: Installation & Network Prep

### Installing CodeLo on a Host Laptop
You do **not** need Node.js, Git, or any developer tools on the laptop that hosts the exam.

1. **Download or copy `CodeLo Setup 1.0.0.exe`** (~102 MB) to the host Windows 10/11 (64-bit) laptop.
   - *Portable option:* If you prefer not to run the installer, zip the **entire** `dist\win-unpacked\` folder and extract it on the target laptop (do not copy `CodeLo.exe` by itself, as it needs the supporting files in that folder).
2. **Run the installer.**
   - If Windows SmartScreen shows *"Windows protected your PC"*, click **More info** → **Run anyway** (expected for independent open-source software).
3. **Allow Local Network Access when Windows Firewall prompts:**
   - The first time you open CodeLo, Windows Defender Firewall will ask whether to allow network access.
   - Tick **Private networks** (and **Public networks** if your campus Wi-Fi is marked Public) and click **Allow access**. This lets students reach CodeLo on port `3000` over the classroom LAN.

### Network & Student Device Checklist
- Connect the host laptop and all student computers to the **same local Wi-Fi or Ethernet network** (no internet access is required during the test).
- Make sure **Safe Exam Browser (SEB)** ([safeexambrowser.org](https://safeexambrowser.org)) is installed on student devices if you plan to run the exam in locked-down mode.
- Plug in the host laptop and disable sleep/hibernation so the server stays awake for the full exam.

---

## 2. Step-by-Step Class Setup (Session Setup Screen)

Open **CodeLo**. The **LAN Server** badge in the bottom-left sidebar automatically displays your host IP and port (for example, `192.168.63.57:3000`).

![CodeLo Session Setup Screen](./screenshots/host-setup.png)

### Step A — Fill in Exam Configuration
1. **Submissions folder** *(Required)*
   - Click **Choose folder** and pick where student work should be saved (for example, `C:\Exams\WebDesign-Tuesday`).
   - CodeLo automatically organizes files inside `<Submissions Folder>\<Session Name>\`:
     - `<Student Name>\<timestamp>.html` — every student submission
     - `<Session Name>.seb` — your generated Safe Exam Browser config file
     - `metadata.json` — device & submission log
2. **Session name** *(Required)*
   - Enter a clear title for the test (e.g., `Web Design Test - Tuesday`).
   - This appears at the top of the student editor and is used as the subfolder name for submissions.
3. **Session end time** *(Required)*
   - Enter the **Hour** (`01`–`12`), **Min** (`00`–`59`), and choose **AM** or **PM**, **or** click one of the quick duration buttons (**`+30m`**, **`+1h`**, **`+2h`**) to set the end time automatically from right now.
   - *Guardrail:* CodeLo blocks times earlier than the current clock time and disables **Start Session** until a valid future end time is set.
4. **Template code (optional)**
   - Click **Select a file** to attach a starter `.html` file. This **changes/replaces the default template code** that pre-loads when students open the editor. Click **×** to clear it and restore the default.
5. **Reference images (optional)**
   - Click **Select files** to attach **one or more** `.png`, `.jpg`, `.jpeg`, or `.webp` images—these can be **pictures of the exam questions**, instructions, or design mockups. Students can open a floating viewer to read the questions or compare their live preview against your images. Click **×** to clear them.
6. **New Exam button (top-right)**
   - Clears the current session name, end time, template/reference files, and generated `.seb` link so you can quickly set up a fresh test (keeping your saved preferences intact).

> **Important Network Note:** When you generate a `.seb` file, CodeLo locks in your laptop's **current network IP address**. If you prepare the `.seb` file on one network (such as at home or in your office) and then move to a different Wi-Fi/LAN network in the classroom, **you must click _Generate .seb file_ again before starting the session** so the file points to your new network IP.

### Step B — Choose Editor Autocomplete Options
In the **Editor autocomplete** card (top-right), toggle code suggestions on or off per language:
- **HTML autocomplete** — suggests HTML tags and attributes as students type.
- **CSS autocomplete** — suggests CSS properties and values.
- **JavaScript autocomplete** — suggests JavaScript keywords and methods.

### Step C — Configure Access & Device Control
Use the **Access & device control** card (bottom-left) to prevent unauthorized logins, impersonation, or spam submissions:

1. **Restrict logins to registry**
   - Turn this **On** to only allow students whose names appear on your class list.
   - Click **Upload sheet** to open the **Allowed Names Registry** window:
     - Choose an **Excel (`.xlsx`, `.xls`)**, **CSV (`.csv`)**, or **Text (`.txt`)** file.
     - Preview your table directly in the popup, pick the **Name column**, and set the **Start row** (e.g., `2` to skip a header row like `Student Name`).
     - Click **Apply** to confirm the extracted student count.
2. **One name per browser**
   - Locks each student's browser/device to the first name they sign in with.
   - If a student tries to log out and sign in under a different name, their screen pauses and sends a **Name-switch request** to your Live Session screen for your approval.
3. **Limit submissions per student**
   - Turn this **On** and set **Max submissions per student name** (using `-` / `+`, from `1` to `99`) to cap how many times each student can submit.
   - Once a student hits the limit, their editor locks so they cannot overwrite or spam extra copies unless they send a **Retry request** and you approve it.

### Step D — Generate Your Safe Exam Browser (`.seb`) File
In the **Safe Exam Browser** card (middle-right):

1. **SEB unlock password** *(Required to generate `.seb`)*
   - Encrypts the `.seb` configuration file so students cannot open it in a text editor or change lockdown rules.
2. **SEB quit password** *(Required to generate `.seb`)*
   - The password students (or you) must enter to exit Safe Exam Browser after the exam ends.
3. **Enforce Browser Exam Key** *(Recommended for strict exams)*
   - When **On**, CodeLo's server checks SEB's cryptographic request hash (`X-SafeExamBrowser-RequestHash`) on every request once a `.seb` file is generated.
   - Students who try to open the exam URL in Chrome, Edge, Safari, or Firefox are blocked with a `403` message—only devices launched via **that session's `.seb` file** can enter.
   - Leave this **Off** if you want students to join with regular browsers.
4. Click **Generate .seb file**.
   - A green **Ready** box appears with:
     - **Download URL** (`http://<your-ip>:3000/seb`) — click to copy for students once the session starts.
     - **Save .seb As…** — save a copy of the `.seb` file anywhere (Desktop, USB stick, LMS) even before starting the session.
     - **Show in folder** — open File Explorer directly to the saved `.seb` file.

> **Built-in SEB Lockdown Defaults & Network Rule:** Every `.seb` file generated by CodeLo automatically enables fullscreen kiosk mode, restricts browsing strictly to your host laptop's **current LAN IP address and port**, blocks popups and new windows, isolates the clipboard, and hides the address bar, back/forward buttons, and SEB preferences. Because the current network IP is embedded directly into the `.seb` file, **always regenerate the `.seb` file before starting the session if you switch Wi-Fi/LAN networks** after generating it.

### Step E — Optional: Auto-Save Preferences
In the **Preferences** card (bottom-right), turn **Auto-save preferences** **On** if you want CodeLo to remember your **submissions folder**, **autocomplete toggles**, **SEB passwords & enforcement toggle**, and **access/submission-limit settings** between launches. *(Your **session name** and **end time** always stay fresh for each new exam.)*

---

## 3. Running & Monitoring the Live Exam (Live Session Screen)

Once everything is ready, click **Start Session** in the top-right corner.

![CodeLo Live Session Screen](./screenshots/host-live.png)

### Sharing the Exam with Students
- **Using Safe Exam Browser (Recommended):** Distribute the `.seb` file you saved (via LMS, shared folder, or USB), **or** share the `/seb` download URL once the session is live. Students double-click the `.seb` file to launch straight into the locked-down exam.
- **Without SEB:** Share the **Student editor URL** (e.g., `http://192.168.63.57:3000/editor.html`) using the **Copy** button.

### Monitoring Submissions & Devices
The **Student submissions** table updates automatically every **2.5 seconds** (or manually via **Refresh**):
- **Student & Device Badge:** Shows each student's name and whether they connected from a **PC**, **Mac**, **Tablet**, or **Phone**.
- **Hover Inspection:** Hover your mouse over any student's name/badge to see their **IP Address**, **Device ID**, **OS**, and **Browser**.
- **Shared-Device Warning:** If a student's name has an orange underline, hovering reveals which other student name(s) submitted from the same device.
- **Last Upload & Submissions:** Shows the time of their latest upload and how many versions they have submitted.
- **Open folder:** Opens the local submissions folder in File Explorer at any time.

### Handling Live Approval Requests
- **Name-switch requests:** Appears automatically when **One name per browser** is on and a student asks to change their name. Click **Approve** or **Deny**.
- **Retry requests:** Appears when **Limit submissions per student** is on and a locked-out student asks for another try. Click **Approve & Delete** (which deletes their latest submission file so they can upload a fresh one) or **Deny**.

### Ending the Session
- **Automatic End:** When the countdown reaches `0:00`, every student's editor automatically submits their current work and locks the screen.
- **Manual End:** Clicking **End Session** asks for confirmation and immediately closes the live session. *(Only click **End Session** once all students have finished—ending manually discards unsaved work still sitting in student editors.)*

---

## 4. What Students See (Student Editor Quick Guide)

![CodeLo Student Editor](./screenshots/student-editor.png)

1. **Sign In:** Students enter their full name (verified against your uploaded class roster if enabled) and click **Start**.
2. **Code & Live Preview:** Students write **HTML**, **CSS**, and **JavaScript** across three resizable panels with a live rendered preview, Prettier formatting, syntax warning markers, layout/theme dropdowns, and a built-in **CSS Color Picker** (click any color swatch next to a hex/rgb/hsl value).
3. **Reference Images / Exam Questions:** If you uploaded reference images, an **eye icon** appears in the top bar. Clicking it opens a large, draggable/resizable popup showing your **exam question images or design mockups**, with **Prev / Next** buttons when multiple images are provided.
4. **Submit & Retry:** Clicking the **Upload** button saves a timestamped `.html` copy straight to your laptop. If a submission limit is enabled and they still have remaining retries, they can request a retry from the toolbar or lockout screen.
5. **Exiting SEB:** When finished, students exit Safe Exam Browser using the **SEB Quit Password** you configured.

---

## 5. Complete Settings Reference & Recommended Presets

| Section | Setting / Control | What It Does | Proctored Exam | Practice / Lab |
| --- | --- | --- | --- | --- |
| **Exam config** | **Submissions folder** | Destination folder on your PC for `.html` submissions, `.seb`, and `metadata.json`. | Required | Required |
| **Exam config** | **Session name** | Display title in student toolbar and subfolder name for this test. | Required | Required |
| **Exam config** | **Session end time** | Countdown target (`Hour : Min AM/PM` or `+30m` / `+1h` / `+2h`). Blocks past times. | Required | Required |
| **Exam config** | **Template code** | Optional `.html` file that **changes the default starter code** loaded when students begin. | Optional | Optional |
| **Exam config** | **Reference images** | One or more `.png`/`.jpg`/`.webp` images (e.g., **exam question pictures** or design mockups) shown in the student viewer. | Optional | Optional |
| **Autocomplete** | **HTML / CSS / JS** | Enables or disables code-completion suggestions per language. | Off or HTML/CSS only | All On |
| **Access control** | **Restrict logins to registry** | Only allows names matching an uploaded `.xlsx`/`.csv`/`.txt` roster. | **On** | Off |
| **Access control** | **One name per browser** | Locks each browser to one name; requires host approval to switch. | **On** | Off |
| **Access control** | **Limit submissions** | Caps submissions per student (`1`–`99`) and requires host approval for retries. | **On** (e.g., `3`) | Off |
| **Safe Exam Browser** | **SEB unlock password** | Encrypts the `.seb` config file so students cannot read or alter settings. | Required | Optional |
| **Safe Exam Browser** | **SEB quit password** | Password required to close Safe Exam Browser on student devices. | Required | Optional |
| **Safe Exam Browser** | **Enforce Browser Exam Key** | Rejects non-SEB browsers at the server (`403`) once `.seb` is generated. | **On** | Off |
| **Preferences** | **Auto-save preferences** | Remembers folder, autocomplete, SEB, and access settings between launches. | **On** | **On** |

---

## 6. Exam-Day Troubleshooting

- **Students cannot reach the page (`This site can't be reached`):**
  - **Did you switch Wi-Fi/LAN networks after generating `.seb`?** The `.seb` file locks in the host laptop's IP address at the time you generated it—if you changed networks, click **Generate .seb file** again before starting the session and distribute the updated `.seb` file.
  - Confirm the host laptop and student devices are on the **same Wi-Fi/LAN** (and that the network does not have *AP/client isolation* enabled, which blocks laptop-to-laptop traffic).
  - Allow **CodeLo** through **Windows Defender Firewall** on both Private and Public networks for port `3000`.
- **Students see `403 Access denied: Safe Exam Browser with the session .seb file is required`:**
  - **Enforce Browser Exam Key** is turned **On**, so regular browsers are blocked. Make sure students launch the **exact `.seb` file generated for this session** (if you re-clicked *Generate .seb file*, distribute the newly generated `.seb` file because each generation creates a fresh key).
- **A student forgot to click Upload before time ran out:**
  - As long as the countdown reached `0:00` naturally (and you did not click **End Session** early), CodeLo automatically submits the student's current code when time expires.
- **A student accidentally submitted the wrong draft at their limit:**
  - Have them click **Request Retry** on their screen, then click **Approve & Delete** in your **Retry requests** card.
