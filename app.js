import { compare, fingerprint, validate } from "./compare.js";

const el = (id) => document.getElementById(id);
const states = { reference: null, candidate: null };
const revisions = { reference: 0, candidate: 0 };
const progress = { reference: "", candidate: "" };
const fields = { reference: "old", candidate: "new" };
const labels = {
  same: "Unchanged",
  renamed: "Name differs",
  changed: "Contents differ",
  missing: "Missing",
  added: "Added",
};
let exampleMode = false;
let comparison = [];

function say(message) {
  el("notice").textContent = message;
}
function add(parent, tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function sideStatus(side) {
  const files = states[side]?.files;
  const label = side === "reference" ? "reference" : "hand-in";
  const status =
    progress[side] ||
    (files
      ? files.length + " " + label + (files.length === 1 ? " file" : " files")
      : "No " + label + " files selected");
  el(fields[side] + "-status").textContent = status;
}

function renderRows() {
  const root = el("rows");
  root.replaceChildren();
  const visible = comparison.filter((row) => !el("filter").checked || row.kind !== "same");
  if (comparison.length && !visible.length) {
    const empty = add(root, "div", "There are no differences to display.", "empty");
    empty.setAttribute("role", "listitem");
    return;
  }
  for (const row of visible) {
    const line = add(root, "div", "", "data-row");
    line.setAttribute("role", "listitem");
    add(line, "span", labels[row.kind], "status " + row.kind);
    const name =
      row.kind === "renamed"
        ? row.before.name + " → " + row.after.name
        : (row.before || row.after).name;
    add(line, "span", name, "filename");
    const bytes = (n) => n.toLocaleString("en-US") + " B";
    const size =
      row.kind === "changed"
        ? bytes(row.before.size) + " → " + bytes(row.after.size)
        : bytes((row.before || row.after).size);
    add(line, "span", size, "suffix");
  }
}

function render() {
  sideStatus("reference");
  sideStatus("candidate");
  const busy = Boolean(progress.reference || progress.candidate);
  const ready = Boolean(states.reference && states.candidate);
  el("mode").textContent = exampleMode ? "EXAMPLE COMPARISON" : "YOUR COMPARISON";
  el("save").disabled = !states.reference || Boolean(progress.reference);
  el("save-report").disabled = !ready || busy;
  el("filter").disabled = !ready;
  el("reset").disabled = !states.reference && !states.candidate && !busy;
  comparison = ready ? compare(states.reference, states.candidate) : [];
  const differences = comparison.filter((row) => row.kind !== "same").length;
  if (ready) {
    el("summary").textContent = differences
      ? differences + (differences === 1 ? " difference" : " differences") + " across the two sets."
      : "Every name and fingerprint matches.";
  } else if (states.reference) {
    el("summary").textContent = "Choose your hand-in files to compare them with the reviewed copy.";
  } else if (states.candidate) {
    el("summary").textContent = "Choose the reviewed files or open a reference receipt to compare.";
  } else {
    el("summary").textContent =
      "Choose the reviewed files and the hand-in files to start a comparison.";
  }
  renderRows();
}

function clearSets() {
  for (const side of ["reference", "candidate"]) {
    revisions[side]++;
    states[side] = null;
    progress[side] = "";
    el(fields[side] + "-error").textContent = "";
  }
  exampleMode = false;
  el("filter").checked = false;
  for (const id of ["old-files", "new-files", "receipt"]) el(id).value = "";
}

async function select(side, load) {
  // Clear a sample session when the user begins a real comparison. Keep real data on a failed replacement.
  if (exampleMode) clearSets();
  const ticket = ++revisions[side];
  const current = () => ticket === revisions[side];
  const error = el(fields[side] + "-error");
  error.textContent = "";
  progress[side] = "Reading the selection…";
  say("");
  render();
  try {
    const report = (done, total) => {
      if (!current()) return;
      progress[side] = "Checking file " + (done + 1) + " of " + total + "…";
      sideStatus(side);
    };
    const next = await load(report, current);
    if (!current()) return;
    states[side] = next;
  } catch (problem) {
    if (!current()) return;
    error.textContent =
      (problem.message || "The file set could not be read.") +
      (states[side] ? " The previous selection is still available." : "");
  } finally {
    if (current()) {
      progress[side] = "";
      render();
    }
  }
}

async function example() {
  clearSets();
  exampleMode = true;
  const before = revisions.reference,
    after = revisions.candidate;
  const old = [
    ["report.txt", "Room 214\nMonday 09:00\n"],
    ["notes.txt", "Bring ruler and paper."],
    ["slides.txt", "Studio notes, week 4."],
    ["poster.txt", "Open studio invitation."],
  ];
  const next = [
    ["report.txt", "Room 219\nMonday 09:00\n"],
    ["brief.txt", "Bring ruler and paper."],
    ["slides.txt", "Studio notes, week 4."],
    ["map.txt", "Meet by the north door."],
  ];
  const toFiles = (list) => list.map(([name, data]) => new File([data], name));
  try {
    const results = await Promise.all([fingerprint(toFiles(old)), fingerprint(toFiles(next))]);
    if (before !== revisions.reference || after !== revisions.candidate) return;
    [states.reference, states.candidate] = results;
    say("");
    render();
  } catch {
    if (before === revisions.reference && after === revisions.candidate)
      say("Open this app over HTTPS or localhost to use SHA-256.");
  }
}

for (const [id, side] of [
  ["old-files", "reference"],
  ["new-files", "candidate"],
]) {
  el(id).addEventListener("change", (event) => {
    const files = Array.from(event.target.files);
    if (files.length) select(side, (progress, current) => fingerprint(files, progress, current));
    event.target.value = "";
  });
}
el("receipt").addEventListener("change", (event) => {
  const chosen = event.target.files[0];
  event.target.value = "";
  if (!chosen) return;
  select("reference", async () => {
    if (chosen.size > 1024 * 1024) throw new Error("This receipt is larger than 1 MiB.");
    let parsed;
    try {
      parsed = JSON.parse(await chosen.text());
    } catch {
      throw new Error("The selected file is not valid JSON.");
    }
    return validate(parsed);
  });
});

function download(value, file) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

el("save").onclick = () => {
  if (!states.reference) return;
  download(states.reference, "handin-check-receipt.json");
  say("Downloaded the reference receipt.");
};
el("save-report").onclick = () => {
  if (!comparison.length) return;
  download(
    {
      format: "handin-check-comparison/v1",
      example: exampleMode,
      reviewed: states.reference.files,
      handIn: states.candidate.files,
      differences: comparison,
    },
    "handin-check-comparison.json",
  );
  say("Downloaded the full comparison, including unchanged files.");
};
el("filter").onchange = renderRows;
el("reset").onclick = () => {
  clearSets();
  render();
  el("old-files").focus();
  say("Cleared both file sets.");
};
el("example").onclick = example;
render();
example();
