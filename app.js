// NorthStar Cut Coach (offline PWA)
// Data model: entries keyed by ISO date. Stored in localStorage.
// No external calls. AI prompts are generated for copy/paste.

const LS_KEY = "northstar_cutcoach_v1";
const LS_SETTINGS = "northstar_cutcoach_settings_v1";

const DEFAULT_SETTINGS = {
  targetProtein: 190,
  targetSteps: 10000,
  targetCalsLow: 1750,
  targetCalsHigh: 2000,
  carbMode: "very-low",
  confWeek: "Week 2 (Jan 14)",
};

function todayISO(){
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off*60000);
  return local.toISOString().slice(0,10);
}

function loadData(){
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || { entries:{} }; }
  catch { return { entries:{} }; }
}
function saveData(data){ localStorage.setItem(LS_KEY, JSON.stringify(data)); }

function loadSettings(){
  try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(LS_SETTINGS))||{}) }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
function saveSettings(s){ localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); }

function $(id){ return document.getElementById(id); }
function fmt(n, digits=1){
  if (n===null || n===undefined || n==="" || Number.isNaN(Number(n))) return "—";
  const x = Number(n);
  return x.toFixed(digits);
}

function parseNum(v){
  if (v===null || v===undefined || v==="") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function setTabs(){
  document.querySelectorAll(".tab").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p=>p.classList.remove("active"));
      btn.classList.add("active");
      $("tab-"+btn.dataset.tab)?.classList?.add("active");
      // correct IDs
      document.querySelectorAll("section.panel").forEach(s=>{
        if (s.id === "tab-"+btn.dataset.tab) s.classList.add("active");
      });
      document.querySelectorAll(".tab").forEach(b=>b.setAttribute("aria-selected", b===btn ? "true":"false"));
    });
  });
  // Fix panel IDs mismatch
  document.querySelectorAll("section.panel").forEach(s=>{
    if (!s.id.startsWith("tab-")) s.id = "tab-"+s.id;
  });
}

// chips
function setupChips(){
  const chips = document.querySelectorAll("#trainingChips .chip");
  const hidden = $("training");
  chips.forEach(ch=>{
    ch.addEventListener("click", ()=>{
      ch.classList.toggle("active");
      const vals = Array.from(chips).filter(c=>c.classList.contains("active")).map(c=>c.dataset.val);
      hidden.value = vals.join(", ");
      updateDailySummary();
    });
  });
}

function clearChips(){
  document.querySelectorAll("#trainingChips .chip").forEach(c=>c.classList.remove("active"));
  $("training").value = "";
}

function getEntryFromForm(){
  return {
    date: $("date").value,
    weight: parseNum($("weight").value),
    waist: parseNum($("waist").value),
    steps: parseNum($("steps").value),
    sleepHours: parseNum($("sleepHours").value),
    rhr: parseNum($("rhr").value),
    bodyBattery: parseNum($("bodyBattery").value),
    stress: parseNum($("stress").value),
    training: ($("training").value || "").split(",").map(s=>s.trim()).filter(Boolean),
    proteinHit: $("proteinHit").checked,
    alcohol: $("alcohol").checked,
    travel: $("travel").checked,
    hunger: parseNum($("hunger").value),
    notes: $("notes").value || ""
  };
}

function setFormFromEntry(e){
  $("date").value = e.date;
  $("weight").value = e.weight ?? "";
  $("waist").value = e.waist ?? "";
  $("steps").value = e.steps ?? "";
  $("sleepHours").value = e.sleepHours ?? "";
  $("rhr").value = e.rhr ?? "";
  $("bodyBattery").value = e.bodyBattery ?? "";
  $("stress").value = e.stress ?? "";
  $("proteinHit").checked = !!e.proteinHit;
  $("alcohol").checked = !!e.alcohol;
  $("travel").checked = !!e.travel;
  $("hunger").value = e.hunger ?? "";
  $("notes").value = e.notes ?? "";
  clearChips();
  const selected = new Set(e.training || []);
  document.querySelectorAll("#trainingChips .chip").forEach(c=>{
    if (selected.has(c.dataset.val)) c.classList.add("active");
  });
  $("training").value = (e.training||[]).join(", ");
  updateDailySummary();
}

function computeFlags(e, settings){
  const flags = [];
  // Basic readiness rules
  if (e.sleepHours !== null && e.sleepHours < 6.5) flags.push("Sleep < 6.5h");
  if (e.bodyBattery !== null && e.bodyBattery < 40) flags.push("Body Battery < 40");
  if (e.stress !== null && e.stress > 60) flags.push("High stress");
  if (e.alcohol) flags.push("Alcohol");
  if (e.travel) flags.push("Travel");
  if (!e.proteinHit) flags.push("Protein missed");
  return flags;
}

function dailyPrompt(e, settings){
  const flags = computeFlags(e, settings);
  const t = (e.training||[]).length ? e.training.join(" / ") : "None";
  return [
`Daily Check-in`,
`Date: ${e.date}`,
`Weight: ${e.weight ?? "—"} lb`,
`Steps: ${e.steps ?? "—"}`,
`Sleep: ${e.sleepHours ?? "—"} h`,
`Resting HR: ${e.rhr ?? "—"}`,
`Body Battery: ${e.bodyBattery ?? "—"}`,
`Stress: ${e.stress ?? "—"}`,
`Training: ${t}`,
`Protein hit: ${e.proteinHit ? "Yes":"No"}`,
`Alcohol: ${e.alcohol ? "Yes":"No"}`,
`Travel/Conference: ${e.travel ? "Yes":"No"}`,
`Hunger: ${e.hunger ?? "—"}/10`,
`Flags: ${flags.length ? flags.join(", ") : "None"}`,
`Notes: ${e.notes || "—"}`,
``,
`Context / Targets:`,
`Protein target: ${settings.targetProtein}g`,
`Steps target: ${settings.targetSteps}`,
`Calories target: ${settings.targetCalsLow}-${settings.targetCalsHigh}`,
`Carb mode (W1-2): ${settings.carbMode}`,
`Conference: ${settings.confWeek}`,
``,
`Ask: Give me (1) today’s food and training adjustment, (2) tomorrow’s recommended workout, and (3) one focus lever (sleep/steps/protein) based on this data.`
  ].join("\n");
}

function updateDailySummary(){
  const settings = loadSettings();
  const e = getEntryFromForm();
  if (!e.date){
    $("aiDaily").textContent = "Select a date to generate your AI summary.";
    return;
  }
  $("aiDaily").textContent = dailyPrompt(e, settings);
  $("recBox").classList.add("hidden");
  $("recBox").textContent = "";
}

function ruleBasedRecs(e, settings){
  // Lightweight on-device “AI-ish” logic
  const recs = [];
  const red = (e.bodyBattery !== null && e.bodyBattery < 40) || (e.stress !== null && e.stress > 60) || (e.sleepHours !== null && e.sleepHours < 6.5);
  const travel = !!e.travel;
  const alcohol = !!e.alcohol;

  // Training
  if (red){
    recs.push("Training: Today is a recovery-biased day. Choose Walk + Mobility (or easy Zone 2). Skip intervals.");
  } else if (travel){
    recs.push("Training: Keep it short. 25–35 min brisk walk + 8 min mobility. If you lift: 2 sets each of squat, press, row (no failure).");
  } else {
    // If no training selected, suggest based on weekday
    recs.push("Training: If you haven’t trained yet, default to the plan (A/B/C rotation) or a 60–75 min Zone 2 gravel ride.");
  }

  // Nutrition
  if (!e.proteinHit){
    recs.push(`Nutrition: Make protein the win. Add 30–50g protein (Greek yogurt, shake, lean meat) and keep carbs clean.`);
  } else {
    recs.push("Nutrition: Keep protein high. Build meals as protein + vegetables + measured fat.");
  }
  if (alcohol){
    recs.push("Alcohol: If you drank today, tomorrow = no alcohol + extra hydration + Zone 2 (not intervals).");
  }
  if (travel){
    recs.push("Travel rule: 1 starch max/day. No bread basket. Dessert = skip. Hydrate early and often.");
  }

  // Steps / Sleep
  if (e.steps !== null && e.steps < settings.targetSteps){
    recs.push(`Steps: You’re under target. Add a 15–25 min walk after your next meal to close the gap.`);
  }
  if (e.sleepHours !== null && e.sleepHours < 7){
    recs.push("Sleep: Aim for earlier bedtime. Magnesium glycinate + phone off 30 min earlier = easiest fat-loss lever.");
  }

  // Hunger
  if (e.hunger !== null && e.hunger >= 7){
    recs.push("Hunger: Increase volume (salad/veg), add electrolytes, and consider +200 calories from protein/veg today rather than snacking on carbs.");
  }

  return recs.join("\n• ");
}

function setupDailyForm(){
  $("date").value = todayISO();
  updateDailySummary();

  // update summary on changes
  ["weight","waist","steps","sleepHours","rhr","bodyBattery","stress","proteinHit","alcohol","travel","hunger","notes","date"]
    .forEach(id=>{
      const el = $(id);
      if (!el) return;
      el.addEventListener("input", updateDailySummary);
      el.addEventListener("change", updateDailySummary);
    });

  $("dailyForm").addEventListener("submit", (ev)=>{
    ev.preventDefault();
    const data = loadData();
    const e = getEntryFromForm();
    if (!e.date) return;
    data.entries[e.date] = e;
    saveData(data);
    toast("Saved.");
    updateDailySummary();
  });

  $("loadToday").addEventListener("click", ()=>{
    const d = loadData();
    const key = $("date").value || todayISO();
    if (d.entries[key]) setFormFromEntry(d.entries[key]);
    else toast("No saved entry for that date.");
  });

  $("clearForm").addEventListener("click", ()=>{
    const date = $("date").value || todayISO();
    $("dailyForm").reset();
    $("date").value = date;
    clearChips();
    updateDailySummary();
  });

  $("copyDaily").addEventListener("click", async ()=>{
    await navigator.clipboard.writeText($("aiDaily").textContent);
    toast("Copied AI summary.");
  });

  $("recommend").addEventListener("click", ()=>{
    const settings = loadSettings();
    const e = getEntryFromForm();
    const txt = ruleBasedRecs(e, settings);
    $("recBox").textContent = "Recommendations:\n• " + txt;
    $("recBox").classList.remove("hidden");
  });
}

function toast(msg){
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.position="fixed";
  t.style.bottom="16px";
  t.style.left="50%";
  t.style.transform="translateX(-50%)";
  t.style.background="rgba(0,0,0,.75)";
  t.style.border="1px solid rgba(255,255,255,.12)";
  t.style.padding="10px 12px";
  t.style.borderRadius="999px";
  t.style.fontSize="13px";
  t.style.zIndex="999";
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 1300);
}

// Workouts
const WORKOUTS = {
  A: {
    title: "Workout A — Squat + Push",
    ymca: [
      ["Squat (barbell back squat or leg press)", "4×6–8", "Rest 90–120s. RPE 7–8."],
      ["DB Bench Press", "4×8–10", "Controlled reps, stop 1–2 reps shy of failure."],
      ["Lat Pulldown (or assisted pull-ups)", "4×8–12", "Full stretch, chest tall."],
      ["Romanian Deadlift (barbell)", "3×10", "Hinge, flat back, slow down."],
      ["Plank", "3×45–60s", "Brace ribs down, glutes tight."]
    ],
    home: [
      ["Goblet Squat (heavy DB/KB)", "4×10–12", "Slow descent, strong drive up."],
      ["DB Floor/Bench Press", "4×8–10", "Neutral grip if shoulders prefer."],
      ["Inverted Row or Band Pulldown", "4×10–12", "Squeeze shoulder blades."],
      ["DB Romanian Deadlift", "3×12", "Hamstrings loaded; no rounding."],
      ["Dead Bug or Plank", "3×8/side or 45s", "Control and breathing."]
    ]
  },
  B: {
    title: "Workout B — Hinge + Overhead",
    ymca: [
      ["Trap Bar Deadlift (preferred)", "4×5–6", "Rest 2 min. Perfect form."],
      ["DB Overhead Press", "4×6–8", "Ribs down, no sway."],
      ["Walking Lunges", "3×10–12/leg", "Long stride, knee tracks toes."],
      ["Seated Cable Row", "3×10–12", "Pause at chest, slow return."],
      ["Farmer Carry", "4×30–40s", "Tall posture, steady breathing."]
    ],
    home: [
      ["DB Deadlift", "4×6–8", "Use heavy DBs; hinge first."],
      ["Standing DB Overhead Press", "4×8", "If low back tight, do seated."],
      ["Reverse Lunges", "3×10/leg", "Control down; push through front foot."],
      ["Chest-supported DB Row", "3×12", "Neutral spine, squeeze."],
      ["Suitcase Carry", "4×30s/side", "Anti-tilt, slow steps."]
    ]
  },
  C: {
    title: "Workout C — Metabolic + Joint Friendly",
    ymca: [
      ["Goblet Squat", "4×12", "Rest 60–90s."],
      ["Incline DB Press", "4×8–10", "Stop 1–2 reps shy."],
      ["Kettlebell Swings", "4×12–15", "Hinge snap, not squat."],
      ["Face Pulls", "3×15–20", "Elbows high, squeeze rear delts."],
      ["Captain’s Chair Knee Raise", "3×12", "No swinging."]
    ],
    home: [
      ["Goblet Squat (tempo 3 sec down)", "4×12", "Build control and time under tension."],
      ["Incline Push-ups or DB Press", "4×10", "Keep shoulders packed."],
      ["KB/DB Swings", "4×15", "Explosive hips, neutral spine."],
      ["Band Pull-aparts", "3×20", "Hands shoulder-width, controlled."],
      ["Lying Leg Raise", "3×12", "Low back stays down."]
    ]
  },
  Z2: {
    title: "Gravel Ride — Zone 2",
    both: [
      ["Warm-up", "10 min easy", "Nasal breathing if possible."],
      ["Main", "45–90 min Zone 2", "Conversational pace. 65–75% max HR."],
      ["Cool down", "5–10 min easy", "Finish feeling better than you started."]
    ]
  },
  INT: {
    title: "Gravel Ride — Intervals (Weeks 3+)",
    both: [
      ["Warm-up", "10 min easy", "Include 2×20 sec high-cadence spins."],
      ["Intervals", "6 rounds", "2 min hard / 3 min easy."],
      ["Cool down", "10 min easy", "Hydrate after."]
    ]
  },
  WALK: {
    title: "Walking / Hiking",
    both: [
      ["Daily target", "10–12k steps", "Split into 2–3 walks if needed."],
      ["Fat-loss walk", "30–45 min brisk", "After a meal is ideal."],
      ["Loaded option", "20–40 min", "Backpack 10–20 lb (optional)."]
    ]
  },
  RUN: {
    title: "Trail Run (Optional)",
    both: [
      ["Frequency", "1×/week max", "Skip if joints are cranky."],
      ["Duration", "20–40 min easy", "No hero pace. Stay relaxed."],
      ["Swap", "Zone 2 ride or hike", "If soreness is high."]
    ]
  },
  WARM: {
    title: "Warm-up + Mobility (8–10 min)",
    both: [
      ["Pulse raiser", "5 min", "Walk / easy bike."],
      ["World’s Greatest Stretch", "5/side", "Move slow, breathe."],
      ["Hip opener (90/90 or lunge)", "5/side", "Don't force range."],
      ["Thoracic rotations", "8/side", "Open the upper back."],
      ["Band pull-aparts", "15 reps", "Shoulders down, chest tall."]
    ]
  }
};

function renderWorkout(key, loc){
  const w = WORKOUTS[key];
  if (!w) return "";
  const isBoth = !!w.both;
  const rows = isBoth ? w.both : (loc === "ymca" ? w.ymca : w.home);
  const lines = rows.map(r=>`• ${r[0]} — ${r[1]}  (${r[2]})`).join("\n");
  return `<h3>${w.title}</h3>
    <div class="block"><div class="small">Location: ${isBoth ? "Any" : (loc==="ymca" ? "YMCA" : "Home")}</div>
    <pre class="pre" style="min-height:auto">${lines}</pre></div>`;
}

function setupTraining(){
  const locSel = $("location");
  const btns = document.querySelectorAll(".workout-btn");
  const details = $("workoutDetails");
  let currentKey = "A";

  function refresh(){
    const loc = locSel.value;
    details.innerHTML = renderWorkout(currentKey, loc);
  }

  btns.forEach(b=>{
    b.addEventListener("click", ()=>{
      currentKey = b.dataset.wk;
      refresh();
    });
  });

  locSel.addEventListener("change", refresh);
  refresh();

  $("copyWorkout").addEventListener("click", async ()=>{
    const loc = locSel.value;
    const tmp = document.createElement("div");
    tmp.innerHTML = renderWorkout(currentKey, loc);
    const text = tmp.querySelector("pre")?.textContent || "";
    await navigator.clipboard.writeText(`${WORKOUTS[currentKey].title}\n${text}`);
    toast("Copied workout.");
  });
}

// Weekly
function dateRange(endISO, days=7){
  const end = new Date(endISO+"T12:00:00");
  const start = new Date(end);
  start.setDate(start.getDate() - (days-1));
  const list = [];
  for(let i=0;i<days;i++){
    const d = new Date(start);
    d.setDate(start.getDate()+i);
    const iso = d.toISOString().slice(0,10);
    list.push(iso);
  }
  return list;
}

function avg(nums){
  const v = nums.filter(n=>n!==null && n!==undefined);
  if (!v.length) return null;
  return v.reduce((a,b)=>a+b,0)/v.length;
}
function sum(nums){
  const v = nums.filter(n=>n!==null && n!==undefined);
  if (!v.length) return 0;
  return v.reduce((a,b)=>a+b,0);
}

function weeklyTargets(phase){
  // strength weekly target sets per muscle group, and cardio targets
  if (phase==="w1-2") return { strengthSets:"8–10 per muscle group", steps:"70–90k", intervals:"0", z2:"1–2 rides", long:"1 long hike/ride" };
  if (phase==="w3-6") return { strengthSets:"10–12 per muscle group", steps:"70–90k", intervals:"1", z2:"1–2 rides", long:"1 long hike/ride" };
  if (phase==="w7-10") return { strengthSets:"12–14 per muscle group", steps:"70–100k", intervals:"1", z2:"1–2 rides", long:"1 long hike/ride" };
  return { strengthSets:"8–10 per muscle group", steps:"70–90k", intervals:"0–1", z2:"1–2 rides", long:"1 long hike/ride" };
}

function computeWeekly(endISO, phase){
  const data = loadData();
  const days = dateRange(endISO, 7);
  const entries = days.map(d=>data.entries[d]).filter(Boolean);

  const weights = entries.map(e=>e.weight).filter(v=>v!==null);
  const steps = entries.map(e=>e.steps).filter(v=>v!==null);
  const sleep = entries.map(e=>e.sleepHours).filter(v=>v!==null);
  const rhr = entries.map(e=>e.rhr).filter(v=>v!==null);
  const bb = entries.map(e=>e.bodyBattery).filter(v=>v!==null);
  const stress = entries.map(e=>e.stress).filter(v=>v!==null);

  const trainingFlat = entries.flatMap(e=>e.training||[]);
  const strengthCount = trainingFlat.filter(t=>t.startsWith("Strength")).length;
  const z2Count = trainingFlat.filter(t=>t==="Gravel Z2").length;
  const intCount = trainingFlat.filter(t=>t==="Gravel Intervals").length;
  const runHikeCount = trainingFlat.filter(t=>t==="Trail Run" || t==="Hike").length;

  const proteinDays = entries.filter(e=>e.proteinHit).length;
  const alcoholDays = entries.filter(e=>e.alcohol).length;
  const travelDays = entries.filter(e=>e.travel).length;

  const avgWeight = avg(weights);
  const avgSteps = avg(steps);
  const totalSteps = sum(steps);
  const avgSleep = avg(sleep);
  const avgRHR = avg(rhr);
  const avgBB = avg(bb);
  const avgStress = avg(stress);

  return {
    days, entries,
    avgWeight, avgSteps, totalSteps, avgSleep, avgRHR, avgBB, avgStress,
    strengthCount, z2Count, intCount, runHikeCount,
    proteinDays, alcoholDays, travelDays,
    targets: weeklyTargets(phase)
  };
}

function renderKpis(w){
  const arr = [
    ["Avg weight", w.avgWeight===null ? "—" : fmt(w.avgWeight,1)+" lb"],
    ["Total steps", w.totalSteps ? Math.round(w.totalSteps).toLocaleString() : "—"],
    ["Avg steps/day", w.avgSteps===null ? "—" : Math.round(w.avgSteps).toLocaleString()],
    ["Strength sessions", String(w.strengthCount)],
    ["Z2 rides", String(w.z2Count)],
    ["Interval rides", String(w.intCount)],
    ["Trail run / hike", String(w.runHikeCount)],
    ["Protein days", `${w.proteinDays}/7`],
    ["Alcohol days", `${w.alcoholDays}/7`],
    ["Travel days", `${w.travelDays}/7`],
    ["Avg sleep", w.avgSleep===null ? "—" : fmt(w.avgSleep,1)+" h"],
    ["Avg RHR", w.avgRHR===null ? "—" : Math.round(w.avgRHR).toString()],
    ["Avg Body Battery", w.avgBB===null ? "—" : Math.round(w.avgBB).toString()],
    ["Avg stress", w.avgStress===null ? "—" : Math.round(w.avgStress).toString()],
  ];
  const el = $("kpis");
  el.innerHTML = arr.map(([k,v])=>`<div class="kpi"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
}

function weeklyPrompt(w, settings, endISO){
  const startISO = w.days[0];
  return [
`Weekly Check-in`,
`Week: ${startISO} to ${endISO}`,
`Avg weight: ${w.avgWeight===null ? "—" : fmt(w.avgWeight,1)} lb`,
`Total steps: ${w.totalSteps ? Math.round(w.totalSteps) : "—"} (avg/day: ${w.avgSteps===null ? "—" : Math.round(w.avgSteps)})`,
`Strength sessions: ${w.strengthCount}`,
`Gravel Z2 rides: ${w.z2Count}`,
`Gravel interval rides: ${w.intCount}`,
`Trail run / hike sessions: ${w.runHikeCount}`,
`Avg sleep: ${w.avgSleep===null ? "—" : fmt(w.avgSleep,1)} h`,
`Avg resting HR: ${w.avgRHR===null ? "—" : Math.round(w.avgRHR)}`,
`Avg Body Battery: ${w.avgBB===null ? "—" : Math.round(w.avgBB)}`,
`Avg stress: ${w.avgStress===null ? "—" : Math.round(w.avgStress)}`,
`Protein days hit: ${w.proteinDays}/7`,
`Alcohol days: ${w.alcoholDays}/7`,
`Travel days: ${w.travelDays}/7`,
``,
`Targets this phase:`,
`Strength volume: ${w.targets.strengthSets}`,
`Steps: ${w.targets.steps}`,
`Intervals: ${w.targets.intervals} / week`,
`Zone 2: ${w.targets.z2}`,
`Long session: ${w.targets.long}`,
``,
`Context / Targets:`,
`Protein target: ${settings.targetProtein}g`,
`Steps target: ${settings.targetSteps}`,
`Calories target: ${settings.targetCalsLow}-${settings.targetCalsHigh}`,
`Conference: ${settings.confWeek}`,
``,
`Ask: Adjust next week’s calories (ride vs non-ride), carbs, strength volume (sets), and cardio intensity. Give a 7-day plan and one recovery priority.`
  ].join("\n");
}

function weekRecs(w, settings){
  const recs = [];
  // Weight trend rule: if no data, be conservative
  if (w.avgWeight === null) recs.push("No weight data logged—add morning weigh-ins 4–6 days/week for trend accuracy.");
  // Steps
  if (w.totalSteps && w.totalSteps < 70000) recs.push("Increase steps: add 10–15 min walk after lunch and dinner until you’re ≥70k/week.");
  // Protein
  if (w.proteinDays < 6) recs.push("Protein consistency: aim for 6–7/7 days. Use a shake as a ‘protein insurance’ tool.");
  // Alcohol
  if (w.alcoholDays >= 2) recs.push("Alcohol is likely slowing the cut. Cap at 0–1 days/week while targeting 25 lb.");
  // Sleep
  if (w.avgSleep !== null && w.avgSleep < 7) recs.push("Sleep: push average ≥7.0h (biggest fat-loss lever at your activity level).");
  // Training balance
  if (w.strengthCount < 2) recs.push("Strength is low—hit at least 2 sessions next week to preserve muscle.");
  if (w.intCount > 1) recs.push("Too many intervals—stick to 1 interval session/week (or 0 during travel weeks).");
  if (w.z2Count === 0) recs.push("Add a Zone 2 ride: 45–75 min conversational pace.");
  // Readiness proxy
  if (w.avgBB !== null && w.avgBB < 50) recs.push("Recovery looks constrained (Body Battery low). Drop 1 accessory set per lift and prioritize walks + mobility for 4 days.");

  // Calorie suggestion rule-of-thumb
  let calAdj = "";
  if (w.avgWeight !== null && w.proteinDays >= 6 && w.totalSteps >= 70000){
    calAdj = "If weight is not dropping for 7–10 days, reduce non-ride days by ~150–200 calories or remove one starch serving.";
  } else {
    calAdj = "Focus on consistency before cutting further calories.";
  }
  recs.push(calAdj);

  return "Recommendations:\n• " + recs.join("\n• ");
}

function exportToCsv(){
  const data = loadData();
  const keys = Object.keys(data.entries).sort();
  const header = ["date","weight","waist","steps","sleepHours","rhr","bodyBattery","stress","training","proteinHit","alcohol","travel","hunger","notes"];
  const rows = [header.join(",")];
  keys.forEach(k=>{
    const e = data.entries[k];
    const row = [
      e.date,
      e.weight ?? "",
      e.waist ?? "",
      e.steps ?? "",
      e.sleepHours ?? "",
      e.rhr ?? "",
      e.bodyBattery ?? "",
      e.stress ?? "",
      (e.training||[]).join(" | "),
      e.proteinHit ? "1":"0",
      e.alcohol ? "1":"0",
      e.travel ? "1":"0",
      e.hunger ?? "",
      (e.notes||"").replaceAll('"','""')
    ];
    rows.push(row.map(v=>{
      const s = String(v ?? "");
      return s.includes(",") || s.includes("\n") ? `"${s}"` : s;
    }).join(","));
  });
  const blob = new Blob([rows.join("\n")], {type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href=url;a.download="northstar_cutcoach.csv";
  document.body.appendChild(a);a.click();a.remove();
  URL.revokeObjectURL(url);
}

function setupWeekly(){
  $("weekEnding").value = todayISO();
  $("computeWeek").addEventListener("click", ()=>{
    const end = $("weekEnding").value || todayISO();
    const phase = $("weekPhase").value;
    const w = computeWeekly(end, phase);
    renderKpis(w);
    const settings = loadSettings();
    $("aiWeekly").textContent = weeklyPrompt(w, settings, end);
    $("recWeekBox").classList.add("hidden");
    $("recWeekBox").textContent = "";
  });

  $("copyWeekly").addEventListener("click", async ()=>{
    await navigator.clipboard.writeText($("aiWeekly").textContent);
    toast("Copied weekly summary.");
  });

  $("recommendWeek").addEventListener("click", ()=>{
    const end = $("weekEnding").value || todayISO();
    const phase = $("weekPhase").value;
    const w = computeWeekly(end, phase);
    const settings = loadSettings();
    $("recWeekBox").textContent = weekRecs(w, settings);
    $("recWeekBox").classList.remove("hidden");
  });

  $("exportCsv").addEventListener("click", exportToCsv);

  // initial compute
  $("computeWeek").click();
}

// Settings
function setupSettings(){
  const s = loadSettings();
  $("targetProtein").value = s.targetProtein;
  $("targetSteps").value = s.targetSteps;
  $("targetCalsLow").value = s.targetCalsLow;
  $("targetCalsHigh").value = s.targetCalsHigh;
  $("carbMode").value = s.carbMode;
  $("confWeek").value = s.confWeek;

  $("saveSettings").addEventListener("click", ()=>{
    const ns = {
      targetProtein: Number($("targetProtein").value)||DEFAULT_SETTINGS.targetProtein,
      targetSteps: Number($("targetSteps").value)||DEFAULT_SETTINGS.targetSteps,
      targetCalsLow: Number($("targetCalsLow").value)||DEFAULT_SETTINGS.targetCalsLow,
      targetCalsHigh: Number($("targetCalsHigh").value)||DEFAULT_SETTINGS.targetCalsHigh,
      carbMode: $("carbMode").value,
      confWeek: $("confWeek").value || DEFAULT_SETTINGS.confWeek
    };
    saveSettings(ns);
    toast("Settings saved.");
    updateDailySummary();
    $("computeWeek").click();
  });

  $("resetSettings").addEventListener("click", ()=>{
    saveSettings(DEFAULT_SETTINGS);
    setupSettings();
    toast("Reset to defaults.");
  });

  $("exportJson").addEventListener("click", ()=>{
    const payload = { settings: loadSettings(), data: loadData() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href=url;a.download="northstar_cutcoach_backup.json";
    document.body.appendChild(a);a.click();a.remove();
    URL.revokeObjectURL(url);
  });

  $("importJson").addEventListener("change", async (ev)=>{
    const file = ev.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try{
      const payload = JSON.parse(text);
      if (payload.settings) saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
      if (payload.data) saveData(payload.data);
      toast("Imported.");
      // refresh UI values
      setupSettings();
      $("loadToday").click();
      $("computeWeek").click();
    }catch{
      toast("Import failed.");
    }
  });

  $("wipeData").addEventListener("click", ()=>{
    localStorage.removeItem(LS_KEY);
    toast("Data wiped.");
    $("computeWeek").click();
  });
}

// Init
document.addEventListener("DOMContentLoaded", ()=>{
  // fix tab IDs
  document.querySelectorAll("section.panel").forEach(s=>{
    // They already have correct IDs in HTML, no change
  });
  setTabs();
  setupChips();
  setupDailyForm();
  setupTraining();
  setupWeekly();
  setupSettings();
});
