const samples = {
  roles: {
    title: "Find jobs",
    rows: [
      ["Engineering", "Frontend Engineer", "Studio North · Remote"],
      ["Product", "Product Designer", "Fieldwork · New York, NY"],
      ["Data", "Data Analyst", "Common Ground · Hybrid"],
    ],
  },
  tracker: {
    title: "Applications",
    rows: [
      ["Saved", "Frontend Engineer", "Studio North"],
      ["Applied", "Product Designer", "Fieldwork"],
      ["Interview", "Data Analyst", "Common Ground"],
    ],
  },
  planner: {
    title: "Planner",
    rows: [
      ["Today", "Review saved roles", "Job search"],
      ["Tomorrow", "Follow up with recruiter", "Fieldwork"],
      ["Friday", "Practice interview questions", "Common Ground"],
    ],
  },
};

function previewPanel(key) {
  const { title, rows } = samples[key];
  return `<div class="demo-content"><h3>${title}</h3>
    <ul class="demo-list">${rows.map(([status, name, details]) => `<li><div><strong>${name}</strong><small>${details}</small></div><span class="tag">${status}</span></li>`).join("")}</ul>
  </div>`;
}

export function authLanding(form) {
  return `<div class="auth-landing">
    <header class="landing-header"><a class="brand" href="/"><span aria-hidden="true">N</span> NextRole</a><a class="landing-link" href="#account">Account</a></header>
    <div class="landing-layout">
      <section class="landing-intro" aria-labelledby="landing-title">
        <h1 id="landing-title">Make your<br class="landing-break"> next move<span>.</span></h1>
        <p>Find promising roles, track your applications, and keep your follow-ups in one workspace.</p>
        <section class="landing-demo" aria-labelledby="demo-heading">
          <div class="demo-header"><h2 id="demo-heading">Workspace preview</h2><small>Sample data</small></div>
          <div class="demo-controls" role="group" aria-label="Preview views">
            <button type="button" data-demo="roles" aria-pressed="true">Find jobs</button>
            <button type="button" data-demo="tracker" aria-pressed="false">Applications</button>
            <button type="button" data-demo="planner" aria-pressed="false">Planner</button>
          </div>
          <div data-demo-panel aria-live="polite">${previewPanel("roles")}</div>
        </section>
      </section>
      <section id="account" class="panel sign-in-panel" aria-label="NextRole account">${form}</section>
    </div>
  </div>`;
}

export function bindLandingDemo(view) {
  const controls = view.querySelectorAll("[data-demo]");
  const panel = view.querySelector("[data-demo-panel]");
  for (const button of controls) {
    button.addEventListener("click", () => {
      for (const control of controls)
        control.setAttribute("aria-pressed", String(control === button));
      panel.innerHTML = previewPanel(button.dataset.demo);
    });
  }
}
