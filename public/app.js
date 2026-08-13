document.addEventListener("DOMContentLoaded", () => {
  const inputEditor = document.getElementById("input-editor");
  const outputEditor = document.getElementById("output-editor");

  const optRename = document.getElementById("opt-rename");
  const optPreserve = document.getElementById("opt-preserve");
  const optEncode = document.getElementById("opt-encode");
  const optScramble = document.getElementById("opt-scramble");
  const optOneLine = document.getElementById("opt-oneline");
  const optVmEnabled = document.getElementById("opt-vm-enabled");
  const optVmLevel = document.getElementById("opt-vm-level");
  const vmSubPanel = document.getElementById("vm-sub-panel");

  const btnObfuscate = document.getElementById("btn-obfuscate");
  const btnCopy = document.getElementById("btn-copy");

  const consoleLog = document.getElementById("terminal-console");
  const statusDot = document.getElementById("indicator");
  const statusTitle = document.getElementById("status-title");

  let debounceTimer;

  function syncVmPanel() {
    vmSubPanel.classList.toggle("vm-off", !optVmEnabled.checked);
  }

  optVmEnabled.addEventListener("change", syncVmPanel);
  syncVmPanel();

  inputEditor.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(liveValidate, 550);
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runObfuscate();
    }
  });

  btnObfuscate.addEventListener("click", runObfuscate);

  btnCopy.addEventListener("click", () => {
    const text = outputEditor.value.trim();
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      const orig = btnCopy.textContent;
      btnCopy.textContent = "Copied ✓";
      log("Output copied to clipboard.", "success");
      setTimeout(() => { btnCopy.textContent = orig; }, 2000);
    }).catch(e => log("Copy failed: " + e.message, "error"));
  });

  log("Engine initialized. Paste code and click Run.", "system");
  liveValidate();

  function log(msg, type = "system") {
    const el = document.createElement("div");
    el.className = "log-line log-" + type;
    const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    el.textContent = "[" + t + "] " + msg;
    consoleLog.appendChild(el);
    consoleLog.scrollTop = consoleLog.scrollHeight;
  }

  function clearResultLogs() {
    consoleLog.querySelectorAll(".log-error, .log-warning, .log-success")
      .forEach(el => el.remove());
  }

  function setStatus(color, text) {
    statusDot.className = "status-dot s-" + color;
    statusTitle.textContent = text;
  }

  async function liveValidate() {
    const code = inputEditor.value;
    if (!code.trim()) { setStatus("green", "Ready"); return; }
    try {
      const res = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) throw new Error("request failed");
      const data = await res.json();
      clearResultLogs();
      if (data?.errors?.length) {
        const hasErr = data.errors.some(e => e.severity === "error");
        setStatus(hasErr ? "red" : "amber", hasErr ? "Syntax Error" : "Warnings");
        data.errors.forEach(e => {
          const loc = e.line ? " [" + e.line + ":" + e.column + "]" : "";
          log(loc + " " + e.message, e.severity === "error" ? "error" : "warning");
        });
      } else {
        setStatus("green", "Syntax OK");
        log("Syntax check passed — no issues.", "success");
      }
    } catch (e) {
      setStatus("amber", "Offline");
      log("Live validation unavailable: " + e.message, "warning");
    }
  }

  async function runObfuscate() {
    const code = inputEditor.value.trim();
    if (!code) { log("No input code.", "warning"); return; }

    const btnText = btnObfuscate.querySelector(".run-btn-text");
    const spinner = btnObfuscate.querySelector(".run-spinner");
    const orig = btnText.textContent;
    btnText.textContent = "Running…";
    spinner.classList.remove("hidden");
    btnObfuscate.disabled = true;

    log("Starting obfuscation…", "system");

    const vmOn = optVmEnabled.checked;
    const payload = {
      code,
      options: {
        noRename: !optRename.checked,
        noPreserve: !optPreserve.checked,
        encodeStrings: optEncode.checked,
        scramble: optScramble.checked,
        oneLine: optOneLine.checked,
        vmType: vmOn ? "register" : "none",
        vmLevel: optVmLevel.value,
      },
    };

    try {
      const res = await fetch("/api/obfuscate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Obfuscation failed");

      outputEditor.value = data.output;
      btnCopy.disabled = false;
      setStatus("green", "Done");
      log("Obfuscation complete.", "success");
      if (vmOn) log("Register VM applied — hardening: " + optVmLevel.value + ".", "success");
    } catch (e) {
      log("Failed: " + e.message, "error");
      outputEditor.value = "";
      btnCopy.disabled = true;
      setStatus("red", "Failed");
    } finally {
      btnText.textContent = orig;
      spinner.classList.add("hidden");
      btnObfuscate.disabled = false;
    }
  }
});
