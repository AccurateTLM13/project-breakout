# Desktop-safe testing

Keep the user's physical mouse, keyboard and desktop available throughout automated work.

- Use headless, isolated browser contexts and page-scoped input simulation. Do not move the physical cursor, steal focus, send desktop keystrokes, or confine the pointer. Avoid native desktop automation when testing a website.
- Headless Chromium on Windows can still confine the system cursor. Disable real Pointer Lock before game entry, including in nested frames, reloads, retries and older builds. For the game, use the existing unlocked input path under WebDriver. For other artifacts, install a browser context init script before navigation or use an isolated desktop.
- Verify the pointer remains free during gameplay and after the browser exits. If confinement occurs, release the test's lock immediately, identify the responsible test and process, and isolate subsequent input. Keep the assignment running and leave unrelated processes alone. Do not run a permanent system-wide cursor reset.
- If a test specifically requires real pointer lock or physical input, use a separate desktop or obtain explicit user approval before taking control. Report what could not be tested with simulated input.
