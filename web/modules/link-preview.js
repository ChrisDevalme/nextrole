import { authHeaders } from "./public-auth.js";
import { linkedinMessage, linkedinOpeningLimit } from "./outreach.js";

export function updateOpeningCount(form) {
  form.querySelector("[data-message-count]").textContent =
    form.elements.message.value.length + " / " + linkedinOpeningLimit;
}

export function personalizeOpening(form, job) {
  const { recipient, recipientRole, recipientCompany, message } = form.elements;
  message.value = linkedinMessage(job, form.dataset.audience, {
    name: recipient.value,
    role: recipientRole.value,
    company: recipientCompany.value,
  });
  updateOpeningCount(form);
}

export async function fillFromLink(button, kind, job) {
  const form = button.form;
  const status = form.querySelector("[data-preview-status]");
  const input = kind === "job" ? form.elements.url : form.elements.profile;
  const url = input.value.trim();
  if (!url || !input.reportValidity()) {
    status.textContent = "Enter a link to look up.";
    input.focus();
    return;
  }
  status.textContent = "Reading the link…";
  button.disabled = true;
  try {
    const response = await fetch("/api/link-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ kind, url }),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401)
      throw new Error(
        "Your NextRole session could not be verified. Sign in again, then retry the lookup.",
      );
    if (!response.ok || !data)
      throw new Error(data?.error || "Link lookup is unavailable.");
    if (input.value.trim() !== url) {
      status.textContent =
        "Link changed. Look up the new link to load details.";
      return;
    }
    if (kind === "job") {
      const description = document.createElement("template");
      description.innerHTML = data.description.replace(
        /<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi,
        "$&\n",
      );
      description.content
        .querySelectorAll("script, style")
        .forEach((element) => element.remove());
      for (const [field, value] of Object.entries({
        title: data.title,
        company: data.company,
        location: data.location,
        description: data.descriptionIsPlainText
          ? data.description
          : description.content.textContent.trim().slice(0, 40000),
      })) {
        if (value && !form.elements[field].value.trim())
          form.elements[field].value = value;
      }
      status.textContent =
        "Review the filled fields and complete any missing details before saving.";
    } else {
      if (data.name) form.elements.recipient.value = data.name;
      if (data.role) form.elements.recipientRole.value = data.role;
      if (data.company) form.elements.recipientCompany.value = data.company;
      personalizeOpening(form, job);
      status.textContent =
        "Review the profile details and opening before copying.";
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
