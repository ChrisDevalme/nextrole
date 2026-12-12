export function isWorkspace(value) {
  const text = (input) => typeof input === "string";
  const jobs = (items) =>
    Array.isArray(items) &&
    items.every(
      (job) =>
        text(job?.id) &&
        text(job.title) &&
        text(job.company) &&
        Array.isArray(job.contacts) &&
        job.contacts.every(
          (contact) => text(contact?.id) && text(contact.name),
        ) &&
        Array.isArray(job.log) &&
        job.log.every((entry) => text(entry?.message)),
    );
  return (
    jobs(value?.jobs) &&
    (value.importedJobs === undefined || jobs(value.importedJobs)) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(
      (task) => text(task?.id) && text(task.title) && text(task.date),
    ) &&
    text(value.base) &&
    text(value.linkedin) &&
    value.variants &&
    typeof value.variants === "object" &&
    !Array.isArray(value.variants) &&
    Object.values(value.variants).every(text) &&
    (value.profile === undefined || text(value.profile?.name))
  );
}
