import { defineConfig, devices } from "@playwright/test";
import "./e2e/passwords.ts";

// Set E2E_PORT to a unique value when several checkouts run browser tests at once.
const port = Number(process.env.E2E_PORT ?? 4173);
// iPhone screen size and touch; Chromium stands in for Safari so it runs without system packages.
const iPhone = { ...devices["iPhone 15"], defaultBrowserType: "chromium" as const };
// Real Safari engine; kids.spec.ts adds Runi Lee, whom week.spec.ts needs. Needs WebKit's system libraries, so it runs only with WEBKIT=1, alone, on a fresh database.
// Headed when there is a display (this machine's headless WebKit lacks libraries): WEBKIT=1 DISPLAY=:99 npx playwright test
const webkit = process.env.WEBKIT === "1";
const iPhoneWebKit = { ...devices["iPhone 15"], headless: !process.env.DISPLAY };

export default defineConfig({
  testDir: "e2e",
  // CI runners are slower and the last Danish test switches language on a server that has every test's recipes in it.
  timeout: 60_000,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: webkit
    ? [{ name: "iphone-webkit", use: iPhoneWebKit, timeout: 60_000, testMatch: ["csp.spec.ts", "kids.spec.ts", "picker.spec.ts", "reach.spec.ts", "sheet.spec.ts", "week.spec.ts"] }]
    : [
        { name: "iphone", use: iPhone, testIgnore: ["breakfast.spec.ts", "browse.spec.ts", "danish.spec.ts", "lunch.spec.ts", "nemlig.spec.ts", "security.spec.ts"] },
        // "Log out everywhere else" ends peyton's logins in every other test running at the same time, so it runs alone.
        { name: "iphone-security", use: iPhone, testMatch: "security.spec.ts", dependencies: ["iphone"] },
        // Turns lunch on for the kitchen, which adds lunch lines to every week, so it runs alone.
        { name: "iphone-lunch", use: iPhone, testMatch: "lunch.spec.ts", dependencies: ["iphone-security"] },
        // Turns breakfast on and changes Peyton's usual breakfast, so it runs alone too.
        { name: "iphone-breakfast", use: iPhone, testMatch: "breakfast.spec.ts", dependencies: ["iphone-lunch"] },
        // Browse plans next week's Wednesday in the same kitchen as week.spec.ts, so it runs after the rest.
        { name: "iphone-browse", use: iPhone, testMatch: "browse.spec.ts", dependencies: ["iphone-breakfast"] },
        // Sets up nemlig.com for the kitchen from scratch, so it runs alone.
        { name: "iphone-nemlig", use: iPhone, testMatch: "nemlig.spec.ts", dependencies: ["iphone-browse"] },
        // Switches peyton to Danish and turns on nemlig.com for the kitchen, so it runs last, alone.
        { name: "iphone-danish", use: iPhone, testMatch: "danish.spec.ts", dependencies: ["iphone-nemlig"] },
      ],
  webServer: {
    command: "npm run build && node e2e/serve.ts",
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port) },
    // Never reuse: a server already on this port may be another checkout running other code.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
