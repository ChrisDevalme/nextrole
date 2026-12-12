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

async function requestLinkPreview(kind, url) {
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
  return data;
}

function jobPreviewFields(data) {
  let description = data.description || "";
  if (!data.descriptionIsPlainText && description) {
    const template = document.createElement("template");
    template.innerHTML = description.replace(
      /<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi,
      "$&\n",
    );
    template.content
      .querySelectorAll("script, style")
      .forEach((element) => element.remove());
    description = template.content.textContent;
  }
  return {
    title: data.title,
    company: data.company,
    location: data.location,
    description: description.trim().slice(0, 40000),
  };
}

export async function previewJob(url) {
  return jobPreviewFields(await requestLinkPreview("job", url));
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
    const data = await requestLinkPreview(kind, url);
    if (input.value.trim() !== url) {
      status.textContent =
        "Link changed. Look up the new link to load details.";
      return;
    }
    if (kind === "job") {
      for (const [field, value] of Object.entries(jobPreviewFields(data))) {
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

export async function generateOpening(button, job) {
  const form = button.form;
  const status = form.querySelector("[data-preview-status]");
  const { recipient, recipientRole, recipientCompany, message } = form.elements;
  const previousDraft = message.value;
  const context = {
    audience: form.dataset.audience,
    jobTitle: job.title,
    company: job.company,
    jobContext: job.description?.slice(0, 600),
    recipientName: recipient.value.trim().split(/\s+/)[0],
    recipientRole: recipientRole.value,
    recipientCompany: recipientCompany.value,
  };
  status.textContent = "Writing an AI opening…";
  button.disabled = true;
  try {
    const response = await fetch("/api/outreach-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(context),
    });
    const data = await response.json().catch(() => null);
    if (
      !response.ok ||
      typeof data?.message !== "string" ||
      !data.message ||
      data.message.length > linkedinOpeningLimit
    )
      throw new Error(data?.error || "AI drafting is temporarily unavailable.");
    if (
      message.value !== previousDraft ||
      recipient.value.trim().split(/\s+/)[0] !== context.recipientName ||
      recipientRole.value !== context.recipientRole ||
      recipientCompany.value !== context.recipientCompany
    ) {
      status.textContent =
        "The draft or recipient changed. Generate again to use the current details.";
      return;
    }
    message.value = data.message;
    updateOpeningCount(form);
    status.textContent = "Review the AI opening before copying.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
