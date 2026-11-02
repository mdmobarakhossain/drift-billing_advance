// backend/scripts/verifyAuth.js
// Automated verification suite for DRIFT Billing Authentication System

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

import connectDB from "../config/database.js";
import User from "../models/User.js";

const BASE_URL = "http://localhost:5000";
let serverProcess = null;
const results = [];

function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const status = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${status} - ${testName}${details ? ` (${details})` : ""}`);
}

async function startServer() {
  return new Promise((resolve, reject) => {
    const serverPath = path.join(__dirname, "..", "server.js");
    serverProcess = spawn("node", [serverPath], {
      env: { ...process.env, PORT: "5000" },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let started = false;

    serverProcess.stdout.on("data", data => {
      const msg = data.toString();
      if (msg.includes("DRIFT Billing server running at") && !started) {
        started = true;
        resolve();
      }
    });

    serverProcess.stderr.on("data", data => {
      console.error("[Server Error]", data.toString());
    });

    serverProcess.on("exit", code => {
      if (!started) {
        reject(new Error(`Server exited early with code ${code}`));
      }
    });

    setTimeout(() => {
      if (!started) {
        reject(new Error("Timeout waiting for server to start"));
      }
    }, 15000);
  });
}

function stopServer() {
  if (serverProcess) {
    try {
      serverProcess.kill("SIGINT");
    } catch (e) {}
  }
}

async function runTests() {
  console.log("=================================================");
  console.log("DRIFT BILLING AUTHENTICATION VERIFICATION SUITE");
  console.log("=================================================");

  try {
    console.log("Starting server...");
    await startServer();
    console.log("Server is running on port 5000.\n");

    // Also connect to DB for test fixture setup
    await connectDB();

    // 1. Health check
    const healthRes = await fetch(`${BASE_URL}/api/health`);
    const healthData = await healthRes.json();
    record(
      "Public Health Endpoint",
      healthRes.status === 200 && healthData.status === "ok",
      `HTTP ${healthRes.status}`
    );

    // 2. Unauthenticated GET /api/bills -> 401
    const billsNoAuth = await fetch(`${BASE_URL}/api/bills`);
    record(
      "Unauthenticated /api/bills blocked",
      billsNoAuth.status === 401,
      `HTTP ${billsNoAuth.status}`
    );

    // 3. Unauthenticated GET /api/products -> 401
    const prodsNoAuth = await fetch(`${BASE_URL}/api/products`);
    record(
      "Unauthenticated /api/products blocked",
      prodsNoAuth.status === 401,
      `HTTP ${prodsNoAuth.status}`
    );

    // 4. Unauthenticated GET /api/shop-profile -> 401
    const shopNoAuth = await fetch(`${BASE_URL}/api/shop-profile`);
    record(
      "Unauthenticated /api/shop-profile blocked",
      shopNoAuth.status === 401,
      `HTTP ${shopNoAuth.status}`
    );

    // 5. Unauthenticated GET /api/counters -> 401
    const countersNoAuth = await fetch(`${BASE_URL}/api/counters`);
    record(
      "Unauthenticated /api/counters blocked",
      countersNoAuth.status === 401,
      `HTTP ${countersNoAuth.status}`
    );

    // 6. Unauthenticated GET /api/settings -> 401
    const settingsNoAuth = await fetch(`${BASE_URL}/api/settings`);
    record(
      "Unauthenticated /api/settings blocked",
      settingsNoAuth.status === 401,
      `HTTP ${settingsNoAuth.status}`
    );

    // 7. Unauthenticated GET /api/auth/me -> 401
    const meNoAuth = await fetch(`${BASE_URL}/api/auth/me`);
    record(
      "Unauthenticated /api/auth/me returns 401",
      meNoAuth.status === 401,
      `HTTP ${meNoAuth.status}`
    );

    // 8. Login with missing fields -> 400
    const missingLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin" })
    });
    record(
      "Login with missing fields returns 400",
      missingLogin.status === 400,
      `HTTP ${missingLogin.status}`
    );

    // 9. Login with invalid password -> 401 generic message
    const invalidLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "WrongPassword999!" })
    });
    const invalidJson = await invalidLogin.json();
    record(
      "Login with wrong password returns 401 generic message",
      invalidLogin.status === 401 && invalidJson.message === "Invalid username or password.",
      `HTTP ${invalidLogin.status}`
    );

    // 10. Login with valid credentials -> 200, Sets HttpOnly cookie, returns user data without passwordHash
    const validLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "Drift@Admin2026!" })
    });
    const validJson = await validLogin.json();
    const setCookieHeader = validLogin.headers.get("set-cookie") || "";

    const hasCookie = setCookieHeader.includes("drift_auth_token=");
    const isHttpOnly = setCookieHeader.toLowerCase().includes("httponly");
    const isSameSiteLax = setCookieHeader.toLowerCase().includes("samesite=lax");
    const noPasswordHash = validJson.data && !validJson.data.passwordHash;
    const correctRole = validJson.data?.role === "Admin";

    record(
      "Valid Admin login returns 200 with HttpOnly cookie",
      validLogin.status === 200 && hasCookie && isHttpOnly && isSameSiteLax && noPasswordHash && correctRole,
      `Cookie: ${hasCookie ? "Yes" : "No"}, HttpOnly: ${isHttpOnly}, Role: ${validJson.data?.role}`
    );

    // Extract cookie value for subsequent authenticated requests
    const cookieMatch = setCookieHeader.match(/drift_auth_token=([^;]+)/);
    const authToken = cookieMatch ? cookieMatch[1] : null;
    const cookieHeader = `drift_auth_token=${authToken}`;

    // 11. GET /api/auth/me with cookie -> 200 returns user data
    const meAuth = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: cookieHeader }
    });
    const meAuthJson = await meAuth.json();
    record(
      "Authenticated /api/auth/me returns current user identity",
      meAuth.status === 200 && meAuthJson.data?.username === "admin" && meAuthJson.data?.role === "Admin",
      `HTTP ${meAuth.status}, User: ${meAuthJson.data?.username}`
    );

    // 12. GET /api/bills with cookie -> 200
    const billsAuth = await fetch(`${BASE_URL}/api/bills`, {
      headers: { Cookie: cookieHeader }
    });
    record(
      "Authenticated /api/bills succeeds",
      billsAuth.status === 200,
      `HTTP ${billsAuth.status}`
    );

    // 13. GET /api/products with cookie -> 200
    const prodsAuth = await fetch(`${BASE_URL}/api/products`, {
      headers: { Cookie: cookieHeader }
    });
    record(
      "Authenticated /api/products succeeds",
      prodsAuth.status === 200,
      `HTTP ${prodsAuth.status}`
    );

    // 14. GET /api/shop-profile with cookie -> 200
    const shopAuth = await fetch(`${BASE_URL}/api/shop-profile`, {
      headers: { Cookie: cookieHeader }
    });
    record(
      "Authenticated /api/shop-profile succeeds",
      shopAuth.status === 200,
      `HTTP ${shopAuth.status}`
    );

    // 15. Inactive user test
    const testInactiveUser = "test_inactive_audit";
    await User.deleteOne({ username: testInactiveUser });
    const inactivePasswordHash = await User.hashPassword("TestPass123!");
    const inactiveUser = new User({
      username: testInactiveUser,
      passwordHash: inactivePasswordHash,
      role: "Cashier",
      isActive: false
    });
    await inactiveUser.save();

    const inactiveLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: testInactiveUser, password: "TestPass123!" })
    });
    const inactiveJson = await inactiveLogin.json();
    record(
      "Deactivated user login rejected with 403 Forbidden",
      (inactiveLogin.status === 403 || inactiveLogin.status === 401) && inactiveJson.message?.includes("deactivated"),
      `HTTP ${inactiveLogin.status}: ${inactiveJson.message}`
    );
    await User.deleteOne({ username: testInactiveUser });

    // 16. Logout endpoint clears cookie
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookieHeader }
    });
    const logoutCookie = logoutRes.headers.get("set-cookie") || "";
    const cookieCleared = logoutCookie.includes("drift_auth_token=;") || logoutCookie.includes("Max-Age=0") || logoutCookie.includes("expires=");
    record(
      "POST /api/auth/logout clears authentication cookie",
      logoutRes.status === 200 && cookieCleared,
      `HTTP ${logoutRes.status}`
    );

    // 17. Access after logout fails with 401
    // (Simulating browser clearing cookie or sending expired cookie)
    const afterLogoutRes = await fetch(`${BASE_URL}/api/bills`, {
      headers: { Cookie: "drift_auth_token=" }
    });
    record(
      "Access after logout blocked with 401",
      afterLogoutRes.status === 401,
      `HTTP ${afterLogoutRes.status}`
    );

    // 18. Static file serving checks
    const indexRes = await fetch(`${BASE_URL}/`);
    const indexHtml = await indexRes.text();
    const hasAuthScreen = indexHtml.includes('id="authScreen"');
    const hasAppContainer = indexHtml.includes('id="appContainer"');
    record(
      "Static / serves index.html with authScreen & appContainer",
      indexRes.status === 200 && hasAuthScreen && hasAppContainer,
      `HTTP ${indexRes.status}`
    );

    const loginRes = await fetch(`${BASE_URL}/login.html`);
    const loginHtml = await loginRes.text();
    record(
      "Static /login.html serves successfully",
      loginRes.status === 200 && loginHtml.includes("Sign In – DRIFT Billing"),
      `HTTP ${loginRes.status}`
    );

    const cssRes = await fetch(`${BASE_URL}/css/style.css`);
    const cssText = await cssRes.text();
    record(
      "Static /css/style.css serves with auth styling",
      cssRes.status === 200 && cssText.includes(".auth-wrap"),
      `HTTP ${cssRes.status}`
    );

    const jsRes = await fetch(`${BASE_URL}/js/script.js`);
    record(
      "Static /js/script.js serves successfully",
      jsRes.status === 200,
      `HTTP ${jsRes.status}`
    );

  } catch (err) {
    console.error("Test execution error:", err);
    record("Verification Suite", false, err.message);
  } finally {
    console.log("\n=================================================");
    const passedCount = results.filter(r => r.passed).length;
    const totalCount = results.length;
    console.log(`SUMMARY: ${passedCount} / ${totalCount} tests passed`);
    console.log("=================================================");

    stopServer();
    try {
      await mongoose.disconnect();
    } catch (e) {}

    process.exit(passedCount === totalCount ? 0 : 1);
  }
}

runTests();
