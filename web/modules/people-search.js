import { authHeaders } from "./public-auth.js";
import { linkedinAudiences } from "./outreach.js";
import { personalizeOpening } from "./link-preview.js";

export async function searchPeople(button, job) {
  const form = button.form;
  const status = form.querySelector("[data-preview-status]");
  const results = form.querySelector("[data-people-results]");
  const name = form.elements.personSearch.value.trim();
  const audience = form.dataset.audience;
  const role = linkedinAudiences[audience].search || job.title;
  const keywords = [name || role, job.company].filter(Boolean).join(" ");
  results.replaceChildren();
  status.textContent = "Searching LinkedIn profiles…";
  button.disabled = true;
  try {
    const response = await fetch("/api/people-search", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ keywords }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.people))
      throw new Error(data?.error || "People search is unavailable.");
    if (name !== form.elements.personSearch.value.trim()) {
      status.textContent = "Search terms changed. Run the search again.";
      return;
    }
    for (const person of data.people) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "secondary";
      choice.textContent = [person.name, person.headline]
        .filter(Boolean)
        .join(" · ");
      choice.addEventListener("click", () => {
        form.elements.profile.value = person.url;
        form.elements.recipient.value = person.name;
        form.elements.recipientRole.value = person.headline;
        form.elements.recipientCompany.value = "";
        personalizeOpening(form, job);
        status.textContent =
          "Review the selected profile and opening before copying.";
      });
      results.append(choice);
    }
    status.textContent = data.people.length
      ? "Select a profile to generate an opening."
      : "No matching profiles. Try another name or paste a profile URL.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
