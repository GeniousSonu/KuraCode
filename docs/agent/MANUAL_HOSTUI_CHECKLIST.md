# Owner Manual Verification Checklist: Inline Save Integration (FIX-HOSTUI-001)

**Task:** TASK FIX-HOSTUI-001 — Host UI Collision Elimination  
**Product:** KuraCode (Extension v0.3.5)  
**Date:** 2026-11-14  

---

## Prerequisites
1. Load the unpacked extension from `packages/extension/.output/chrome-mv3` (Chrome/Edge) or `.output/firefox-mv3` (Firefox) in a clean browser profile.
2. Ensure you are signed in to KuraCode (or using the local workspace).
3. The default Inline Save setting is **Hover only**.

---

## Test 1: Real Claude (`claude.ai`)
**Target:** Live Claude Chat conversation containing a generated code block (e.g. asking Claude: *"Write a TypeScript function to parse JSON with error handling"*).

### Steps
1. Navigate to [claude.ai](https://claude.ai) and open or generate a chat response containing a code snippet.
2. **Observe Native Copy Button:**
   - Look at the header of the code block (top-right).
   - Verify Claude's native `Copy` button is fully visible, unobscured, and styled normally.
3. **Click Native Copy Button:**
   - Click directly on Claude's native `Copy` button.
   - **Expected Result:** The button immediately responds (changes to "Copied!" with checkmark), clipboard receives the code, and NO KuraCode popup or unexpected behavior is triggered.
4. **Observe KuraCode Save Button:**
   - On Claude code blocks with a header toolbar, KuraCode integrates either as a clean sibling in the header or in the bottom-right corner of the code block.
   - Hover over the bottom-right or header of the code block.
   - **Expected Result:** KuraCode's `Save` button appears smoothly without covering or overlapping Claude's controls.
5. **Click KuraCode Save Button:**
   - Click `Save`.
   - **Expected Result:** The button transitions to green "Saved", and the snippet appears in your KuraCode extension library.
6. **Streaming Test (Active Generation):**
   - Prompt Claude to generate a long code block.
   - Observe the block while text is streaming in real time.
   - **Expected Result:** Zero jitter, zero layout flashing, zero duplicate buttons. Exactly one clean button is present once generation settles.

---

## Test 2: ChatGPT (`chatgpt.com` or `chat.openai.com`)
**Target:** Live ChatGPT conversation with a Python or Bash code block.

### Steps
1. Navigate to [chatgpt.com](https://chatgpt.com) and view any code snippet.
2. **Observe & Click Native Copy Button:**
   - Locate ChatGPT's header toolbar at the top of the black code block.
   - Click ChatGPT's native `Copy code` button.
   - **Expected Result:** Native button copies code cleanly; zero occlusion from KuraCode.
3. **Interact with KuraCode Save:**
   - Click KuraCode's `Save` button.
   - **Expected Result:** Snippet saves to KuraCode with title, language, and context URL.

---

## Test 3: GitHub (`github.com`)
**Target:** A GitHub file blob view (e.g. viewing any `.ts` or `.json` file in a repository).

### Steps
1. Navigate to any file on [github.com](https://github.com) (e.g. `https://github.com/torvalds/linux/blob/master/README`).
2. **Observe Native GitHub Controls:**
   - GitHub's raw button, copy raw button, download button, and blame buttons must be 100% clickable.
3. **Verify KuraCode Placement:**
   - KuraCode attaches cleanly at the bottom-right of the code block or as an unobtrusive toolbar sibling.
   - Click GitHub's native copy button; verify it is never intercepted.

---

## Test 4: User Controls & Per-Site Disable
### Steps
1. Open the KuraCode extension popup on `claude.ai`.
2. Click the **Settings** gear icon (or open extension Options).
3. **Toggle Active Website:**
   - Locate the row showing `Active Website: claude.ai`.
   - Click **"Disable on this site"**.
   - Return to the Claude tab.
   - **Expected Result:** All inline KuraCode buttons disappear immediately from `claude.ai`.
   - Re-open settings and click **"Enable on this site"**.
   - **Expected Result:** Inline buttons reappear cleanly.
4. **Change Global Mode:**
   - In Settings, change **Inline Save Button** from `Hover only` to `Off`.
   - **Expected Result:** Inline buttons are suppressed globally on all sites.
   - Change back to `Hover only (default)`.

---

## Reporting Overlaps
If an overlap or layout conflict is encountered on any external site:
1. Open the KuraCode popup -> Settings.
2. Click **"Copy Diagnostic"** under Page Diagnostics.
3. Attach the copied JSON telemetry (contains only block structure and dimensions; 0 code contents) and a screenshot to your bug report.
