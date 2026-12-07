import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3000";
const CDP_PORT = 9223;
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const events = [];

  ws.addEventListener("message", (evt) => {
    const msg = JSON.parse(evt.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const reqId = ++id;
      pending.set(reqId, { resolve, reject });
      ws.send(JSON.stringify({ id: reqId, method, params }));
    });

  const evalJs = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page JS Exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  };

  return { ws, send, evalJs, events };
}

async function waitForSelector(evalJs, selector, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await evalJs(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
    if (found) return;
    await sleep(250);
  }
  const snippet = await evalJs(`document.body.innerText.slice(0, 500)`);
  throw new Error(`Timeout waiting for selector ${selector}. Body:\n${snippet}`);
}

async function setInputValue(evalJs, selector, value) {
  await waitForSelector(evalJs, selector);
  await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
}

async function main() {
  const prisma = new PrismaClient();
  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), "usms-chrome-"));
  const runTag = Date.now().toString().slice(-6);
  const testSuperEmail = `qa.super.${runTag}@verify.local`;
  const testUniCode = `QAVU${runTag}`;
  const testUniSlug = testUniCode.toLowerCase();
  const testAdminEmail = `admin.${runTag}@qavu.edu.local`;

  const chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${tempProfile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let client;
  try {
    // Wait for DevTools endpoint
    let targetWs = null;
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`).then((r) => r.json());
        const page = list.find((t) => t.type === "page");
        if (page?.webSocketDebuggerUrl) {
          targetWs = page.webSocketDebuggerUrl;
          break;
        }
      } catch {}
      await sleep(300);
    }
    assert.ok(targetWs, "Headless Chrome DevTools WebSocket failed to start");

    client = await createCdpClient(targetWs);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Network.enable");

    const consoleErrors = [];
    const pageExceptions = [];
    client.ws.addEventListener("message", (evt) => {
      const m = JSON.parse(evt.data.toString());
      if (m.method === "Runtime.exceptionThrown") {
        pageExceptions.push(JSON.stringify(m.params.exceptionDetails));
      }
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
        const txt = (m.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        consoleErrors.push(txt);
      }
    });

    const navigate = async (url) => {
      await client.send("Page.navigate", { url });
      await sleep(1200);
    };

    console.log("1) Initializing temporary Super Admin via /setup UI...");
    await navigate(`${BASE}/setup`);
    await waitForSelector(client.evalJs, 'input[type="email"]');
    await client.evalJs(`(() => {
      const inputs = Array.from(document.querySelectorAll("form input"));
      const setVal = (el, val) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        setter.call(el, val);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      // Inputs: platformName, shortName, name, email, phone, password
      setVal(inputs[2], "QA Super Admin");
      setVal(inputs[3], ${JSON.stringify(testSuperEmail)});
      if (inputs[4]) setVal(inputs[4], "+919800000001");
      setVal(inputs[5] || inputs[4], "VerifyPass#2026");
      document.querySelector('form button[type="submit"]').click();
    })()`);
    await sleep(2500);

    console.log("2) Signing in at /login as Platform Super Admin...");
    await navigate(`${BASE}/login?force=1`);
    await waitForSelector(client.evalJs, 'input[type="email"]');
    await client.evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll("button"));
      const platBtn = btns.find((b) => b.textContent && b.textContent.includes("Super Admin"));
      if (platBtn) platBtn.click();
    })()`);
    await sleep(300);
    await setInputValue(client.evalJs, 'input[type="email"]', testSuperEmail);
    await setInputValue(client.evalJs, 'input[type="password"]', "VerifyPass#2026");
    await client.evalJs(`document.querySelector('form button[type="submit"]').click()`);
    await sleep(3000);

    const currentUrl1 = await client.evalJs(`window.location.pathname`);
    console.log("   Post-login path:", currentUrl1);
    assert.equal(currentUrl1, "/super-admin", "Expected Super Admin login to redirect to /super-admin");

    const superAdminText = await client.evalJs(`document.body.innerText`);
    assert.ok(superAdminText.includes("SU155"), "Existing SU155 university must remain visible on Super Admin console");

    console.log("3) Opening Add University / Admin tab and testing duplicate SU155 error handling...");
    await client.evalJs(`(() => {
      const tab = Array.from(document.querySelectorAll('[role="tab"]')).find((el) => el.textContent?.includes("Add University / Admin"));
      tab.focus();
      tab.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      tab.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      tab.click();
    })()`);
    await waitForSelector(client.evalJs, 'input.uppercase');

    const fillAddUniForm = async (vals) => {
      await client.evalJs(`(() => {
        const card = Array.from(document.querySelectorAll("form")).find((f) => f.textContent?.includes("Create & Activate University") || f.querySelector('button[type="submit"]')?.textContent?.includes("Create"));
        const inputs = Array.from(card.querySelectorAll("input"));
        const setVal = (idx, val) => {
          const el = inputs[idx];
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
          setter.call(el, val);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        };
        setVal(0, ${JSON.stringify(vals.name)});
        setVal(1, ${JSON.stringify(vals.shortName)});
        setVal(2, ${JSON.stringify(vals.code)});
        setVal(3, ${JSON.stringify(vals.email)});
        setVal(4, ${JSON.stringify(vals.phone)});
        setVal(5, ${JSON.stringify(vals.address)});
        setVal(6, ${JSON.stringify(vals.city)});
        setVal(7, ${JSON.stringify(vals.state)});
        setVal(8, ${JSON.stringify(vals.registrar)});
        setVal(9, "UGC Recognized");
        setVal(10, ${JSON.stringify(vals.adminName)});
        setVal(11, ${JSON.stringify(vals.adminEmail)});
        setVal(12, ${JSON.stringify(vals.adminPassword)});
        card.querySelector('button[type="submit"]').click();
      })()`);
    };

    await fillAddUniForm({
      name: "Duplicate SU155 Check",
      shortName: "DUP",
      code: "SU155",
      email: `dup_${runTag}@verify.local`,
      phone: "+919811112222",
      address: "1 Test Road Campus",
      city: "Delhi",
      state: "Delhi",
      registrar: "Dr. Dup",
      adminName: "Dup Admin",
      adminEmail: `dupadmin_${runTag}@verify.local`,
      adminPassword: "AdminStrong#2026",
    });
    await sleep(2500);

    const dupBodyText = await client.evalJs(`document.body.innerText`);
    assert.ok(!dupBodyText.includes("441"), "Must NOT display React error #441 on duplicate submission");
    assert.ok(
      dupBodyText.includes("already exists") && dupBodyText.includes("SU155"),
      `Expected clear duplicate error message on screen, got snippet: ${dupBodyText.slice(0, 600)}`
    );
    console.log("   Duplicate code error rendered gracefully without React #441!");

    console.log("4) Creating & activating new university:", testUniCode);
    await fillAddUniForm({
      name: "QA Verification University",
      shortName: "QAVU",
      code: testUniCode,
      email: `registrar.${runTag}@qavu.edu.local`,
      phone: "+919876543210",
      address: "100 Tech Park Road",
      city: "Hyderabad",
      state: "Telangana",
      registrar: "Dr. QA Registrar",
      adminName: "QAVU Admin",
      adminEmail: testAdminEmail,
      adminPassword: "AdminStrong#2026",
    });
    await sleep(3000);

    const afterCreateText = await client.evalJs(`document.body.innerText`);
    assert.ok(!afterCreateText.includes("441"), "Must NOT show React error #441 after Create & Activate University");
    await client.evalJs(`(() => {
      const tab = Array.from(document.querySelectorAll('[role="tab"]')).find((el) => el.textContent?.includes("Universities ("));
      tab.focus();
      tab.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      tab.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      tab.click();
    })()`);
    await sleep(600);
    const uniListText = await client.evalJs(`document.body.innerText`);
    assert.ok(uniListText.includes(testUniCode), `New university ${testUniCode} must appear in Universities list`);
    assert.ok(uniListText.includes("ACTIVE"), "Created university must be ACTIVE");

    console.log("5) Signing out & logging in via dedicated /u/" + testUniSlug + "/login portal...");
    await client.evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll("button"));
      const signOutBtn = btns.find((b) => b.textContent?.toLowerCase().includes("sign out") || b.textContent?.toLowerCase().includes("logout"));
      if (signOutBtn) signOutBtn.click();
    })()`);
    await sleep(1500);
    await navigate(`${BASE}/u/${testUniSlug}/login?force=1`);
    await waitForSelector(client.evalJs, 'input[type="email"]');
    const portalLoginText = await client.evalJs(`document.body.innerText`);
    assert.ok(portalLoginText.includes("QA Verification University"), "Branded university login page must show QAVU title");

    await setInputValue(client.evalJs, 'input[type="email"]', testAdminEmail);
    await setInputValue(client.evalJs, 'input[type="password"]', "AdminStrong#2026");
    await client.evalJs(`document.querySelector('form button[type="submit"]').click()`);
    await sleep(3000);

    const adminDashPath = await client.evalJs(`window.location.pathname`);
    console.log("   University Admin landed on:", adminDashPath);
    assert.equal(adminDashPath, "/dashboard", "University Admin must land on /dashboard");
    const dashText = await client.evalJs(`document.body.innerText`);
    assert.ok(dashText.includes("QAVU") || dashText.includes(testUniCode), "Dashboard must render tenant university branding");
    assert.ok(!dashText.includes("Sanskriti University") && !dashText.includes("SU155"), "Tenant dashboard must NOT leak SU155 data");

    assert.equal(pageExceptions.length, 0, `Unexpected browser exceptions: ${pageExceptions.join("; ")}`);
    const react441Errors = consoleErrors.filter((e) => e.includes("441") || e.includes("Server Components render"));
    assert.equal(react441Errors.length, 0, `React #441 / RSC console errors detected: ${react441Errors.join("; ")}`);

    console.log("UI E2E PRODUCTION WORKFLOW VERIFICATION PASSED (0 React #441 errors, full Create/Activate/Login/Isolation verified)!");
  } finally {
    if (client) client.ws.close();
    chrome.kill("SIGKILL");
    await sleep(600);
    try {
      fs.rmSync(tempProfile, { recursive: true, force: true });
    } catch {}

    // Clean up ONLY the temporary QA university & QA Super Admin, preserving SU155 untouched
    await prisma.auditLog.deleteMany({ where: { actorEmail: { in: [testSuperEmail, testAdminEmail] } } });
    await prisma.university.deleteMany({ where: { code: testUniCode } });
    await prisma.user.deleteMany({ where: { email: { in: [testSuperEmail, testAdminEmail] } } });
    await prisma.$disconnect();
    console.log("Temporary QA data cleaned up cleanly; SU155 preserved.");
  }
}

main().catch((err) => {
  console.error("E2E UI TEST FAILED:", err);
  process.exit(1);
});
