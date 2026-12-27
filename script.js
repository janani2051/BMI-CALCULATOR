(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const form = $("bmiForm");
  const unitSystem = $("unitSystem");
  const metricInputs = $("metricInputs");
  const imperialInputs = $("imperialInputs");
  const heightInput = $("height");
  const weightInput = $("weight");
  const feetInput = $("heightFeet");
  const inchesInput = $("heightInches");
  const poundsInput = $("weightPounds");
  const ageInput = $("age");
  const genderInput = $("gender");
  const waistInput = $("waist");
  const neckInput = $("neck");
  const hipInput = $("hip");
  const formError = $("formError");
  const STORAGE_KEY = "bmi:entries";
  const UNIT_KEY = "bmi:units";
  const LEGACY_KEY = "bmiCalculatorHistory";
  const KG_PER_LB = 0.45359237;
  const CM_PER_IN = 2.54;
  let lastMetric = { heightCm: null, weightKg: null };

  const round = (value, places = 1) => Number(value.toFixed(places));
  const validNumber = (value) => value !== "" && Number.isFinite(Number(value));
  const categoryFor = (bmi) => {
    if (bmi < 18.5) return { label: "Underweight", color: "#60a5fa", band: "Below the general adult range." };
    if (bmi < 25) return { label: "Normal weight", color: "#22c55e", band: "Within the general adult BMI range." };
    if (bmi < 30) return { label: "Overweight", color: "#f59e0b", band: "Above the general adult BMI range." };
    if (bmi < 35) return { label: "Obesity · Class I", color: "#ef4444", band: "Obesity class I range." };
    if (bmi < 40) return { label: "Obesity · Class II", color: "#ef4444", band: "Obesity class II range." };
    return { label: "Obesity · Class III", color: "#ef4444", band: "Obesity class III range." };
  };
  const calcBMI = (heightCm, weightKg) => weightKg / Math.pow(heightCm / 100, 2);

  function getHistory() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }
  function saveHistory(entries) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); return true; }
    catch { formError.textContent = "Your browser could not save history. Check browser storage settings."; return false; }
  }

  function currentMetricValues() {
    if (unitSystem.value === "metric") {
      return {
        heightCm: validNumber(heightInput.value) ? Number(heightInput.value) : null,
        weightKg: validNumber(weightInput.value) ? Number(weightInput.value) : null
      };
    }
    const feet = feetInput.value;
    const inches = inchesInput.value;
    return {
      heightCm: feet !== "" && inches !== "" ? (Number(feet) * 12 + Number(inches)) * CM_PER_IN : null,
      weightKg: validNumber(poundsInput.value) ? Number(poundsInput.value) * KG_PER_LB : null
    };
  }
  function syncMetricCache() { lastMetric = currentMetricValues(); }
  function showUnit(unit, shouldConvert = true) {
    if (shouldConvert) {
      if (unit === "imperial") {
        if (lastMetric.heightCm !== null) {
          const totalInches = lastMetric.heightCm / CM_PER_IN;
          const feet = Math.floor(totalInches / 12);
          feetInput.value = String(feet);
          inchesInput.value = String(round(totalInches - feet * 12, 3));
        } else { feetInput.value = ""; inchesInput.value = ""; }
        poundsInput.value = lastMetric.weightKg === null ? "" : String(round(lastMetric.weightKg / KG_PER_LB, 3));
      } else {
        heightInput.value = lastMetric.heightCm === null ? "" : String(round(lastMetric.heightCm, 3));
        weightInput.value = lastMetric.weightKg === null ? "" : String(round(lastMetric.weightKg, 3));
      }
    }
    metricInputs.hidden = unit !== "metric";
    imperialInputs.hidden = unit !== "imperial";
    localStorage.setItem(UNIT_KEY, unit);
  }

  [heightInput, weightInput, feetInput, inchesInput, poundsInput].forEach((input) => input.addEventListener("input", syncMetricCache));
  unitSystem.addEventListener("change", () => {
    const nextUnit = unitSystem.value;
    showUnit(nextUnit, true);
    formError.textContent = "";
  });
  genderInput.addEventListener("change", () => { $("hipGroup").hidden = genderInput.value !== "female"; });

  function validateAndGetMetric() {
    const values = currentMetricValues();
    if (values.heightCm === null || values.weightKg === null) throw new Error("Please enter both height and weight.");
    if (!Number.isFinite(values.heightCm) || values.heightCm < 50 || values.heightCm > 250) throw new Error("Height must be between 50 and 250 cm (or the equivalent imperial value).");
    if (!Number.isFinite(values.weightKg) || values.weightKg < 10 || values.weightKg > 300) throw new Error("Weight must be between 10 and 300 kg (or the equivalent imperial value).");
    if (unitSystem.value === "imperial") {
      const feet = Number(feetInput.value), inches = Number(inchesInput.value);
      if (feetInput.value === "" || inchesInput.value === "" || feet < 0 || inches < 0 || inches >= 12) throw new Error("Enter a valid height in feet and inches (0–11.99 inches).");
    }
    if (ageInput.value !== "" && (!Number.isInteger(Number(ageInput.value)) || Number(ageInput.value) < 18 || Number(ageInput.value) > 100)) throw new Error("Age is optional. If entered, use a whole number from 18 to 100.");
    return values;
  }

  function navyBodyFat({ waistCm, neckCm, hipCm, heightCm, sex }) {
    if (![waistCm, neckCm, heightCm].every(Number.isFinite) || waistCm <= neckCm || heightCm <= 0) return null;
    let result;
    if (sex === "male") {
      result = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
    } else if (sex === "female") {
      if (!Number.isFinite(hipCm) || waistCm + hipCm <= neckCm) return null;
      result = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.22100 * Math.log10(heightCm)) - 450;
    } else return null;
    return Number.isFinite(result) && result >= 0 && result <= 75 ? result : null;
  }

  function idealWeightDevine(heightCm, sex) {
    if (!sex) return null;
    const inchesOverFiveFeet = heightCm / CM_PER_IN - 60;
    const baseKg = sex === "male" ? 50 : 45.5;
    return baseKg + 2.3 * inchesOverFiveFeet;
  }

  function gaugePoint(bmi) {
    const min = 12, max = 42;
    const t = Math.max(0, Math.min(1, (bmi - min) / (max - min)));
    const angle = Math.PI - t * Math.PI;
    return { x: 150 + 125 * Math.cos(angle), y: 145 - 125 * Math.sin(angle) };
  }
  function arcPath(fromBmi, toBmi) {
    const a = gaugePoint(fromBmi), b = gaugePoint(toBmi);
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A 125 125 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }
  function updateGauge(bmi) {
    $("gaugeUnder").setAttribute("d", arcPath(12, 18.5));
    $("gaugeNormal").setAttribute("d", arcPath(18.5, 25));
    $("gaugeOver").setAttribute("d", arcPath(25, 30));
    $("gaugeObese").setAttribute("d", arcPath(30, 42));
    const p = gaugePoint(bmi);
    $("gaugeNeedle").setAttribute("x2", p.x.toFixed(2));
    $("gaugeNeedle").setAttribute("y2", p.y.toFixed(2));
  }

  function renderResult({ bmi, heightCm, weightKg, bodyFat }) {
    const category = categoryFor(bmi);
    const unit = unitSystem.value === "imperial" ? "lb" : "kg";
    const toDisplay = (kg) => unit === "lb" ? kg / KG_PER_LB : kg;
    const heightM = heightCm / 100;
    const healthyMin = 18.5 * heightM * heightM;
    const healthyMax = 24.9 * heightM * heightM;
    const bmiRounded = round(bmi, 1);

    $("resultSection").hidden = false;
    $("bmiValue").textContent = bmiRounded.toFixed(1);
    $("categoryPill").textContent = category.label;
    $("categoryPill").style.color = category.color;
    $("categoryPill").style.background = `${category.color}20`;
    $("bmiExplanation").textContent = category.band;
    $("healthyRange").textContent = `${round(toDisplay(healthyMin), 1)}–${round(toDisplay(healthyMax), 1)} ${unit}`;
    updateGauge(bmi);

    const ideal = idealWeightDevine(heightCm, genderInput.value);
    $("idealWeight").textContent = ideal === null ? "Not available" : `${round(toDisplay(ideal), 1)} ${unit}`;
    $("idealWeightNote").textContent = ideal === null ? "Select sex to calculate the Devine estimate." : "Devine formula estimate; not a personal target.";
    $("bodyFatValue").textContent = bodyFat === null ? "Not available" : `${round(bodyFat, 1)}%`;
    if (bodyFat !== null) $("bodyFatNote").textContent = "Estimated with the U.S. Navy circumference method. This is not a direct measurement.";
    else if (!genderInput.value) $("bodyFatNote").textContent = "Select sex and enter waist and neck; hip is also needed for the female formula.";
    else $("bodyFatNote").textContent = genderInput.value === "female" ? "Enter valid waist, neck and hip measurements to see the estimate." : "Enter valid waist and neck measurements to see the estimate.";
  }

  function svgEl(name, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }
  function renderChart(entries) {
    const svg = $("historyChart");
    svg.replaceChildren();
    if (!entries.length) {
      const empty = svgEl("text", { x: 300, y: 110, "text-anchor": "middle", class: "chart-empty" });
      empty.textContent = "Your BMI trend will appear here after your first calculation.";
      svg.appendChild(empty);
      return;
    }
    const ordered = entries.slice().reverse().slice(-12);
    const values = ordered.map(e => Number(e.bmi));
    const min = Math.min(15, Math.floor(Math.min(...values) - 2));
    const max = Math.max(30, Math.ceil(Math.max(...values) + 2));
    const x0 = 42, x1 = 580, y0 = 18, y1 = 178;
    for (let i = 0; i < 4; i++) {
      const y = y0 + (y1 - y0) * i / 3;
      svg.appendChild(svgEl("line", { x1: x0, y1: y, x2: x1, y2: y, class: "chart-grid" }));
      const label = svgEl("text", { x: 30, y: y + 4, "text-anchor": "end", class: "chart-label" });
      label.textContent = (max - (max - min) * i / 3).toFixed(0);
      svg.appendChild(label);
    }
    const points = values.map((v, i) => ({
      x: ordered.length === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (ordered.length - 1),
      y: y1 - ((v - min) / (max - min)) * (y1 - y0), v
    }));
    if (points.length > 1) svg.appendChild(svgEl("polyline", { points: points.map(p => `${p.x},${p.y}`).join(" "), class: "chart-line" }));
    points.forEach((p, i) => {
      svg.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: 5, class: "chart-point" }));
      if (i === 0 || i === points.length - 1) {
        const label = svgEl("text", { x: p.x, y: p.y - 11, "text-anchor": "middle", class: "chart-label" });
        label.textContent = p.v.toFixed(1); svg.appendChild(label);
      }
    });
  }
  function renderHistory() {
    const entries = getHistory();
    const list = $("historyList");
    list.replaceChildren();
    $("historyCount").textContent = `${entries.length} record${entries.length === 1 ? "" : "s"}`;
    $("clearHistory").hidden = entries.length === 0;
    renderChart(entries);
    if (entries.length > 1) {
      const change = Number(entries[0].bmi) - Number(entries[1].bmi);
      const direction = change > 0 ? "increased" : change < 0 ? "decreased" : "has not changed";
      $("historyDelta").textContent = `Since your previous entry, BMI ${direction}${change === 0 ? "." : ` by ${Math.abs(change).toFixed(1)} points.`}`;
    } else $("historyDelta").textContent = entries.length ? "This is your first saved measurement; there is no previous entry to compare." : "No previous measurement to compare.";

    entries.forEach(entry => {
      const row = document.createElement("div"); row.className = "history-item";
      const main = document.createElement("div"); main.className = "history-main";
      const strong = document.createElement("strong"); strong.textContent = `BMI ${Number(entry.bmi).toFixed(1)} · ${entry.category}`;
      const small = document.createElement("small"); small.textContent = `${new Date(entry.timestamp).toLocaleString()} · ${Number(entry.heightCm).toFixed(1)} cm · ${Number(entry.weightKg).toFixed(1)} kg`;
      main.append(strong, small);
      const side = document.createElement("div"); side.className = "history-side";
      const delta = document.createElement("span"); delta.textContent = entry.bodyFat == null ? "" : `Body fat estimate: ${Number(entry.bodyFat).toFixed(1)}%`;
      const del = document.createElement("button"); del.type = "button"; del.className = "delete-entry"; del.textContent = "Delete"; del.setAttribute("aria-label", `Delete BMI entry from ${new Date(entry.timestamp).toLocaleString()}`);
      del.addEventListener("click", () => { saveHistory(getHistory().filter(item => item.id !== entry.id)); renderHistory(); });
      side.append(delta, del); row.append(main, side); list.appendChild(row);
    });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault(); formError.textContent = "";
    try {
      const { heightCm, weightKg } = validateAndGetMetric();
      const bmi = calcBMI(heightCm, weightKg);
      if (!Number.isFinite(bmi)) throw new Error("Please check the height and weight values.");
      const sex = genderInput.value;
      const waist = validNumber(waistInput.value) ? Number(waistInput.value) : null;
      const neck = validNumber(neckInput.value) ? Number(neckInput.value) : null;
      const hip = validNumber(hipInput.value) ? Number(hipInput.value) : null;
      let bodyFat = null;
      if (waist !== null && neck !== null && sex) {
        bodyFat = navyBodyFat({ waistCm: waist, neckCm: neck, hipCm: hip, heightCm, sex });
        if (bodyFat === null) throw new Error("Please check your waist, neck and hip measurements. For the female estimate, waist + hip must be greater than neck.");
      }
      renderResult({ bmi, heightCm, weightKg, bodyFat });
      const category = categoryFor(bmi).label;
      const entry = { id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`), timestamp: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), heightCm: round(heightCm, 3), weightKg: round(weightKg, 3), bmi: round(bmi, 2), category, bodyFat: bodyFat === null ? null : round(bodyFat, 1), note: "" };
      const history = getHistory(); history.unshift(entry);
      if (saveHistory(history)) renderHistory();
      lastMetric = { heightCm, weightKg };
    } catch (error) { formError.textContent = error.message; }
  });

  $("clearHistory").addEventListener("click", () => {
    if (getHistory().length && window.confirm("Delete all saved BMI history from this browser?")) { saveHistory([]); renderHistory(); }
  });
  $("themeToggle").addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const dark = document.body.classList.contains("dark-mode");
    $("themeToggle").textContent = dark ? "☀️ Light mode" : "🌙 Dark mode";
  });

  // Load the preferred unit. Existing legacy BMI-only history is left untouched because it lacks height/weight.
  const savedUnit = localStorage.getItem(UNIT_KEY) || "metric";
  unitSystem.value = savedUnit === "imperial" ? "imperial" : "metric";
  showUnit(unitSystem.value, false);
  renderHistory();
})();
